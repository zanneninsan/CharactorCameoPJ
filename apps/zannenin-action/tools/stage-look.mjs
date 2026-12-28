// ステージの全体図と、要所の画面を、表示なしのブラウザで写す（人が見て決める物。見回りには入れない）。
// 使い方：node tools/stage-look.mjs <ステージ> [--at x,y;x,y…] [--out 出力先。省くと _demo/stage-look] [--size 1280x720,640x360] [--port 4894]
//   --at：立たせるマス（床の1つ上）。x,y,n と書くと、立ってから n コマ進めて写す（省くと 50。消える床や風の、間を選ぶとき）
//   --menu：ステージの代わりに、話えらび（開く前・開いたあと・第一章）・くわしい画面・ホーム・称号・図鑑・実績の板を写す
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
      // [写真の名前, 終えた話の数, 画面, 渡す物, そのあとに押すキー]
      const LOOK = [['select-lock', 5, 'select', null, 'ArrowRight'], ['home', 19, 'home'], ['select', 19, 'select'], ['select-1', 19, 'select', null, 'ArrowLeft'], ['info-1', 19, 'storyinfo', { id: 'c2s1' }], ['info-7', 22, 'storyinfo', { id: 'c2s7' }], ['info-2', 22, 'storyinfo', { id: 'c2s2' }],
        ['home-all', 28, 'home'], ['select-all', 28, 'select'], ['medals', 22, 'medals'], ['dex', 22, 'dex'], ['chars', 22, 'chars']];
      for (const [name, n, scene, params, k] of LOOK) {
        await p.ev(`(async () => { const { save, cleanRecord, ALL_STAGES } = M; const l = ALL_STAGES.slice(0, ${n}).map((s) => s.id), of = (f) => Object.fromEntries(l.map((i, k) => [i, f(k)])); save.data = cleanRecord({ doctor: true, dex: { slime: 9, octo: 4 }, by: { zannenin: { cleared: of(() => true), best: of((k) => ({ time: 60 + k * 7, maxCombo: 9, rank: 'SAB'[k % 3], hard: k % 4 === 1 })), seals: of((k) => [7, 3, 1][k % 3]), ending: ${n} >= 19 } }, feats: { zannenin: { st: of(() => true), kills: 210, combo: 22, boss: 4 } } }); __app.go('${scene}', ${JSON.stringify(params || undefined)}); await wait(90); ${k ? `for (const t of ['keydown', 'keyup']) { dispatchEvent(new KeyboardEvent(t, { code: '${k}', key: '${k}' })); await wait(5); } await wait(20);` : ''} return 1; })()`);
        await shot(`${name}-${size}`);
      }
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
