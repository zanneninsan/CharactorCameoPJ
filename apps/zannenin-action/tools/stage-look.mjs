// ステージの全体図と、要所の画面を、表示なしのブラウザで写す（人が見て決める物。見回りには入れない）。
// 使い方：node tools/stage-look.mjs <ステージ> [--at x,y;x,y…] [--out 出力先。省くと _demo/stage-look] [--size 1280x720,640x360] [--port 4894]
//   --at：立たせるマス（床の1つ上）。x,y,n と書くと、立ってから n コマ進めて写す（省くと 50。消える床や風の、間を選ぶとき）
//   --menu：ステージの代わりに、章を出したときの話えらび・ホームを写す（src/chapters.js の showChapter2。記録は、第一章を終えた人と、途中の人）
// 幅が 1000 より小さい大きさは、指で使う端末のふり。
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const id = args[0] && !args[0].startsWith('--') ? args[0] : '', menu = args.includes('--menu'), out = path.resolve(ROOT, opt('out', '_demo/stage-look')), port = Number(opt('port', 4894));
if (!id && !menu) { console.log('ステージの番号か、--menu を付ける'); process.exit(1); }
const points = String(opt('at', '')).split(';').filter(Boolean).map((s) => s.split(',').map(Number));
fs.mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port)], { stdio: 'ignore', windowsHide: true });
process.once('exit', () => server.kill());
const br = await launch();
let failed = 0;
try {
  for (const [k, size] of opt('size', '1280x720,640x360').split(',').entries()) {
    const [w, h] = size.split('x').map(Number), touch = w < 1000, p = await br.page();
    await p.to('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
    await p.to('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await p.open(`http://localhost:${port}/`, { 'zanact.tutorial.v1': '{"done":true,"how":"skip"}' });
    await p.until("window.__app && window.__app.sceneName === 'title' && window.__app.heavyReady", 90000, '題名まで進まない');
    const shot = async (name) => { const { data } = await p.to('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(data, 'base64')); console.log(`${name}.png`); };
    await p.ev("Promise.all(['chapters','levels','level','save','debug'].map((n) => import(`/src/${n}.js`))).then(([c, l, v, s, d]) => { window.M = { ...c, ...l, ...v, ...s, warpTo: d.warpTo, debug: d.debug }; window.wait = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }); return 1; })");
    if (menu) {
      for (const [name, n, scene] of [['select-lock', 5, 'select'], ['home', 19, 'home'], ['select', 19, 'select']]) {
        await p.ev(`(async () => { const { save, cleanRecord, STAGES, showChapter2 } = M; showChapter2(true); const l = STAGES.slice(0, ${n}).map((s) => s.id); save.data = cleanRecord({ doctor: true, by: { zannenin: { cleared: Object.fromEntries(l.map((i) => [i, true])), best: Object.fromEntries(l.map((i) => [i, { time: 60, maxCombo: 9, rank: 'A' }])), seals: {}, ending: ${n} === 19 } } }); __app.go('${scene}'); await wait(90); if ('${name}' === 'select-lock') { __app.scene.chapter === 1 && dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight' })); await wait(5); dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', key: 'ArrowRight' })); await wait(20); } return 1; })()`);
        await shot(`${name}-${size}`);
      }
      await p.ev("(async () => { for (const t of ['keydown', 'keyup']) { dispatchEvent(new KeyboardEvent(t, { code: 'ArrowLeft', key: 'ArrowLeft' })); await wait(5); } await wait(20); return 1; })()"); await shot(`select-1-${size}`);
    } else {
      if (!k) { // 全体図は、端末の大きさに関わらないので1回だけ
        const url = await p.ev(`import('/tools/stage-map.js').then(async (m) => (await m.stageMap('${id}', 18, 108)).toDataURL('image/png'))`);
        fs.writeFileSync(path.join(out, `${id}-map.png`), Buffer.from(url.split(',')[1], 'base64')); console.log(`${id}-map.png`);
      }
      for (const [i, [x, y, n = 50]] of points.entries()) {
        await p.ev(`(async () => { const { findStage } = await import('/tools/stage-list.mjs'), { normalizeLevel, debug, warpTo } = M; window.__freeze = false; debug.show(true); debug.set('inv', true); __app.go('play', { level: normalizeLevel(await findStage('${id}')), from: /^(c2)?s\\d+$/.test('${id}') ? 'story' : 'editor', stageId: '${id}', skipEntry: true, onExit() {} }); await wait(3); window.__freeze = true; __tick(260); const w = window.W ? W() : __app.scene.world; warpTo(w, ${x}, ${y}); __tick(${n}); await wait(3); return 1; })()`);
        await shot(`${id}-${String(i + 1).padStart(2, '0')}-x${x}-${size}`);
      }
    }
    if (p.errors.length) { failed += 1; console.log(`エラー ${p.errors.length}件\n${[...new Set(p.errors)].slice(0, 6).join('\n')}`); }
    await p.close();
  }
} finally { await br.close(); server.kill(); }
process.exit(failed ? 1 : 0);
