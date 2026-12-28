// 話のくわしい画面（src/scenes/storyinfo.js）のうしろに敷く、その話の場面の絵を、本物のゲームから写して assets/story/<話>.webp に書き出す。
// 使い方：node tools/make-story-shots.mjs [s1,s4…（省くと、下の表の全部）] [--look 出力先] [--at x,床の行;x…] [--port 4895]
//   --look：書き出さずに、話ごとに --at の場面（省くと、12マスごと）を並べた1枚を、出力先に作る（場面を選ぶとき）
// 写さない物：自機（選んでいるキャラと合わないため）・ボス（名前を伏せている人もいるため）・金の印（隠し場所が分かるため）・体力などの表示・コメント・立て札の吹き出し
// 舞台の中身や絵を大きく変えたら、その話を写し直す（README「話えらびと、話のくわしい画面」）
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

// 話ごとの場面：[見せたい物のマス x, その足もとの床の行（省くと、いちばん上の床）]。見せたい物が、画面の右下（箱と行に隠れない所）に来る
export const SPOTS = {
  s1: [18, 11], s2: [99, 9], s3: [41, 14], s4: [116, 11], s5: [113, 11], s6: [91, 10],
  s7: [103, 13], s8: [19, 15], s9: [15, 14], s10: [92, 12], s11: [91, 12], s12: [56, 11],
  s13: [97, 10], s14: [74, 10], s15: [28, 10], s16: [20, 12], s17: [86, 16], s18: [20, 13], s19: [32, 11],
  // 第二章：その話のしかけが見える所
  c2s1: [163, 31], c2s2: [166, 22], c2s3: [121, 18], c2s4: [230, 10], c2s5: [22, 42], c2s6: [129, 11], c2s7: [18, 62], c2s8: [38, 37], c2s9: [56, 42],
};
const FOCUS = { x: 1010, y: 696 }; // 見せたい物の足もとを置く、画面の上の場所

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
  const look = opt('look', ''), port = Number(opt('port', 4895)), ids = args[0] && !args[0].startsWith('--') ? args[0].split(',') : Object.keys(SPOTS), out = look ? path.resolve(look) : path.join(ROOT, 'assets/story');
  const at = String(opt('at', '')).split(';').filter(Boolean).map((s) => s.split(',').map(Number));
  fs.mkdirSync(out, { recursive: true });
  const server = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port)], { stdio: 'ignore', windowsHide: true });
  process.once('exit', () => server.kill());
  const br = await launch();
  let failed = 0;
  try {
    const p = await br.page();
    await p.to('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await p.open(`http://localhost:${port}/`, { 'zanact.tutorial.v1': '{"done":true,"how":"skip"}' });
    await p.until("window.__app && window.__app.sceneName === 'title' && window.__app.heavyReady", 90000, '題名まで進まない');
    await p.ev(`(async () => {
      const { TILE: T, ZOOM: Z, W, H, normalizeLevel } = await import('/src/level.js'), { findStage } = await import('/tools/stage-list.mjs');
      const wait = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
      window.shots = async (id, spots, look) => {
        const app = window.__app, lv = normalizeLevel(await findStage(id)); window.__freeze = false;
        app.go('play', { level: lv, from: 'story', stageId: id, skipEntry: true, onExit() {} }); await wait(3); window.__freeze = true;
        const w = window.W ? window.W() : app.scene.world, L = w.level, solid = (x, y) => '#=B'.includes((L.tiles[y] || [])[x] || ' ');
        const list = spots.length ? spots : Array.from({ length: Math.ceil(L.w / 12) }, (_, i) => [i * 12 + 8]), done = [];
        w.enemies = w.enemies.filter((e) => !e.isBoss); w.seals = [];
        for (const [x, row] of list) {
          let r = row; if (r === undefined) { r = 0; while (r < L.h - 1 && !solid(x, r)) r += 1; }
          const lim = (v, m) => Math.max(0, Math.min(m, v)), c = document.createElement('canvas'); c.width = W; c.height = H;
          w.camX = lim((x + 0.5) * T - ${FOCUS.x} / Z, L.w * T - W / Z); w.camY = lim(r * T - ${FOCUS.y} / Z, L.h * T - H / Z);
          const px = w.player.x, stop = {}, box = w.danmaku.chatBox; w.player.x = -9999; w.danmaku.chatBox = () => { throw stop; }; // 舞台を描き終えた所（コメントの手前）で止める
          try { app.scene.draw(c.getContext('2d')); } catch (e) { if (e !== stop) throw e; } finally { w.player.x = px; w.danmaku.chatBox = box; }
          done.push([x, r, c]);
        }
        if (!look) return done[0][2].toDataURL('image/webp', 0.82);
        const cols = 3, k = 0.5, s = document.createElement('canvas'), g = s.getContext('2d'); s.width = W * k * cols; s.height = Math.ceil(done.length / cols) * H * k;
        done.forEach(([x, r, c], i) => { const X = (i % cols) * W * k, Y = Math.floor(i / cols) * H * k; g.drawImage(c, X, Y, W * k, H * k); g.fillStyle = '#000'; g.fillRect(X, Y, 130, 26); g.fillStyle = '#fff'; g.font = '18px sans-serif'; g.fillText(id + ' x' + x + ' 行' + r, X + 4, Y + 19); });
        return s.toDataURL('image/webp', 0.8);
      };
      return 1;
    })()`);
    for (const id of ids) {
      const url = await p.ev(`shots(${JSON.stringify(id)}, ${JSON.stringify(look ? at : [SPOTS[id]])}, ${!!look})`), buf = Buffer.from(url.split(',')[1], 'base64');
      fs.writeFileSync(path.join(out, `${id}.webp`), buf); console.log(`${id}.webp ${Math.round(buf.length / 1024)}KB`);
    }
    if (p.errors.length) { failed = 1; console.log([...new Set(p.errors)].slice(0, 6).join('\n')); }
    await p.close();
  } finally { await br.close(); server.kill(); }
  process.exit(failed);
}
