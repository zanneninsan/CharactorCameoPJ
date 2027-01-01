// ランキングとプロフィール（--view account なら、アカウント。--view lock なら、ガチャの景品の錠）の画面を、表示なしのブラウザで写す（人が見て決める物。見回りには入れない）。
// 使い方：node tools/rank-look.mjs [出力先フォルダ。省くと _demo/ranking] [--size 1280x720,640x360,360x644] [--only top,far] [--view rank|account|lock]
// 幅が 1000 より小さい大きさは、指で使う端末のふり。中身は tools/rank-view.js・tools/account-view.js・tools/lock-view.js の SHOTS、雲は偽物。
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const view = opt('view', 'rank'), DIR = { account: '_demo/account', lock: '_demo/gacha-lock' };
const out = path.resolve(ROOT, args[0] && !args[0].startsWith('--') ? args[0] : DIR[view] || '_demo/ranking'), only = opt('only', ''), port = Number(opt('port', 4893));
fs.mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port)], { stdio: 'ignore', windowsHide: true });
process.once('exit', () => server.kill());
const br = await launch();
let failed = 0;
try {
  for (const size of opt('size', '1280x720,640x360,360x644').split(',')) {
    const [w, h] = size.split('x').map(Number), touch = w < 1000, p = await br.page();
    await p.to('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
    await p.to('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await p.open(`http://localhost:${port}/`, { 'zanact.tutorial.v1': '{"done":true,"how":"skip"}' });
    await p.until("window.__app && window.__app.sceneName === 'title'", 60000, '題名まで進まない');
    const names = (await p.ev(`import('/tools/${view}-view.js').then((v) => { window.V = v; return Object.keys(v.SHOTS); })`)).filter((n) => !only || only.split(',').includes(n));
    for (const n of names) {
      const s = await p.ev(`V.go('${n}')`);
      const { data } = await p.to('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(out, `${size}-${n}.png`), Buffer.from(data, 'base64'));
      console.log(`${size} ${n}：${s}`);
    }
    if (p.errors.length) { failed += 1; console.log(`エラー ${p.errors.length}件\n${[...new Set(p.errors)].slice(0, 6).join('\n')}`); }
    await p.close();
  }
} finally { await br.close(); server.kill(); }
process.exit(failed ? 1 : 0);
