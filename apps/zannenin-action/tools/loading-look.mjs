// 読み込み画面を、画面なしの Edge（か Chrome）で撮る・測る（README「読み込み画面」）。依存パッケージは無い（Node 22 以上。動画は ffmpeg も）。
// 使い方（apps/zannenin-action で）:
//   node tools/loading-look.mjs measure [--runs 5] [--net 4g] [--with 名前=上書きフォルダ]...
//       題名が出るまでの時間を測る。形を並べて、1回ずつ交互に開く（はじめて／2回目＝控えあり）。--net：none・4g・3g
//   node tools/loading-look.mjs shots --out <フォルダ> [--with …]   進み 0・40・100% と、題名へ替わる途中の絵（PC・小さい窓・スマホ横・縦）
//   node tools/loading-look.mjs video --out <フォルダ> [--with …]   動きを見る短い動画（1コマずつ描かせて撮るので、PC が混んでいても、こま落ちしない）
//   --with 名前=フォルダ：そのフォルダにあるファイル（index.html・src/main.js など）だけを差し替えた形。省くと「いま＝手元のまま」の1つ
//   --reduced：動きをへらす設定のふり
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2];
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const forms = process.argv.flatMap((a, i) => (a === '--with' ? [process.argv[i + 1].split(/=(.*)/s).slice(0, 2)] : [])).map(([name, dir]) => ({ name, dir: path.resolve(dir) }));
if (!forms.length) forms.push({ name: 'いま', dir: '' });
const outDir = path.resolve(arg('out', '_demo/loading'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NET = { none: null, '4g': [150, 1600], '3g': [300, 700] }; // 往復の遅れ（ミリ秒）と、下りの速さ（kbps）。4g は、DevTools の「Slow 4G」にあたる
const SIZES = { pc: [1280, 720], small: [640, 360], phone: [667, 375, true], tall: [390, 844, true] };

// ---- 配る側：GitHub Pages に近づけて、字のファイルは縮めて（gzip）、控えは10分使えるようにする
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', mp3: 'audio/mpeg', mp4: 'video/mp4', webm: 'video/webm' };
const packed = new Map();
function serve(form) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    let file = path.join(form.dir || ROOT, p); if (!fs.existsSync(file)) file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) && !(form.dir && file.startsWith(form.dir))) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(file).slice(1), zip = /^(html|js|css|json)$/.test(ext);
    if (!packed.has(file)) packed.set(file, zip ? zlib.gzipSync(fs.readFileSync(file)) : fs.readFileSync(file));
    const body = packed.get(file);
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Content-Length': body.length, 'Cache-Control': 'max-age=600', ...(zip ? { 'Content-Encoding': 'gzip' } : {}) });
    res.end(body);
  });
  return new Promise((r) => { server.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })); });
}

// ---- 開く側
async function browser() {
  const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
  if (!exe) throw new Error('Edge か Chrome が見つからない');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'zanact-load-'));
  const br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1300,900', 'about:blank'], { stdio: 'ignore' });
  const pf = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(pf); i += 1) await sleep(100);
  await sleep(200);
  const base = `http://127.0.0.1:${fs.readFileSync(pf, 'utf8').split('\n')[0]}`;
  return {
    async page() {
      const pg = await (await fetch(`${base}/json/new?about:blank`, { method: 'PUT' })).json();
      const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
      let seq = 0; const wait = new Map(), on = new Map(), errors = [];
      ws.addEventListener('message', (e) => {
        const m = JSON.parse(e.data);
        if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (w) { if (m.error) w[1](new Error(m.error.message)); else w[0](m.result); } return; }
        if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        if (on.has(m.method)) on.get(m.method)(m.params);
      });
      const send = (method, params = {}) => new Promise((ok, ng) => { seq += 1; wait.set(seq, [ok, ng]); ws.send(JSON.stringify({ id: seq, method, params })); });
      const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
      const until = async (x, ms = 60000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(25)) if (await ev(x).catch(() => false)) return; throw new Error(`待ちきれない：${x}`); };
      await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
      if (process.argv.includes('--reduced')) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      return { send, ev, until, errors, on: (k, f) => on.set(k, f), shot: async (file, q) => { const r = await send('Page.captureScreenshot', q ? { format: 'jpeg', quality: q } : { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); }, close: () => fetch(`${base}/json/close/${pg.id}`).then(() => ws.close()) };
    },
    async close() { br.kill(); await sleep(500); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* 使用中なら残す */ } },
  };
}
const resize = (pg, [w, h, touch]) => Promise.all([
  pg.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: touch ? 2 : 1, mobile: !!touch }),
  pg.send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: touch ? 5 : 1 }),
]);

// ---- 測る
// 開いてからのミリ秒：paint＝何かが初めて映った、run＝プログラムが動きだした、title＝題名へ進んだ。ks＝棒の進みの記録
const WATCH = `(() => { const T = window.__T = { ks: [] }; let a;
  Object.defineProperty(window, '__app', { configurable: true, get: () => a, set(v) { a = v; T.run = performance.now(); const go = v.go; v.go = function (n, p) { if (!T.title) { T.title = performance.now(); T.name = n; } return go.call(this, n, p); }; } });
  let l; Object.defineProperty(window, '__load', { configurable: true, get: () => l, set(v) { l = v; const set = v.set; v.set = (k) => { T.ks.push([Math.round(performance.now()), +k.toFixed(3)]); set(k); }; const font = v.font; v.font = () => { T.font = performance.now(); font(); }; } });
})()`;
async function measure() {
  const net = NET[arg('net', 'none')], runs = Number(arg('runs', '5')), rows = [];
  for (const f of forms) f.srv = await serve(f);
  const br = await browser();
  try {
    // 起動したてのブラウザは、最初の1枚に1秒近くかかる。先に1枚描かせてから測る
    const warm = await br.page(); await warm.send('Page.navigate', { url: 'data:text/html,<body style="background:linear-gradient(red,blue)">a' }); await sleep(500); await warm.send('Page.captureScreenshot'); await warm.close();
    for (let n = 0; n < runs; n += 1) {
      for (const f of forms.map((_, i) => forms[(i + n) % forms.length])) {
        for (const turn of ['はじめて', '2回目']) {
          const pg = await br.page();
          await resize(pg, SIZES.pc); if (turn === 'はじめて') await pg.send('Network.clearBrowserCache');
          if (net) await pg.send('Network.emulateNetworkConditions', { offline: false, latency: net[0], downloadThroughput: (net[1] * 1000) / 8, uploadThroughput: (net[1] * 500) / 8 });
          await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
          await pg.send('Page.navigate', { url: f.srv.url });
          await pg.until('window.__T && window.__T.title', 180000); await pg.until("performance.getEntriesByName('first-paint').length", 5000).catch(() => {});
          const r = await pg.ev(`({ ...__T, paint: (performance.getEntriesByName('first-paint')[0] || {}).startTime })`);
          rows.push({ f: f.name, turn, ...r });
          console.log(`${n + 1}回目 ${f.name} ${turn}：映る ${Math.round(r.paint)}　動く ${Math.round(r.run)}${r.font ? `　字 ${Math.round(r.font)}` : ''}　題名 ${Math.round(r.title)}${n || !r.ks.length ? '' : `　棒 ${r.ks.map(([t, k]) => `${t}:${Math.round(k * 100)}%`).join(' ')}`}${pg.errors.length ? `　エラー ${pg.errors[0]}` : ''}`);
          await pg.close();
        }
      }
    }
  } finally { await br.close(); }
  const mid = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? Math.round((s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2) : null; };
  console.log(`\n中央の値（ミリ秒、${runs}回、回線 ${arg('net', 'none')}）`);
  for (const turn of ['はじめて', '2回目']) for (const f of forms) { const r = rows.filter((x) => x.f === f.name && x.turn === turn); console.log(`${turn}　${f.name}：映る ${mid(r.map((x) => x.paint))}　動く ${mid(r.map((x) => x.run))}　題名 ${mid(r.map((x) => x.title))}（${Math.round(Math.min(...r.map((x) => x.title)))}〜${Math.round(Math.max(...r.map((x) => x.title)))}）`); }
  for (const f of forms) f.srv.close();
}

// ---- 撮る。絵と書体を止めておき、棒は手で進める。題名からは、時計も手で進める（1コマずつ、同じ絵が撮れる）
const CLOCK = `(() => { const real = window.setTimeout, q = []; let now = 0, hand = false, l; const seen = new Map();
  // 進みと字の合図は、こちらで出す（ゲームからの合図は捨てる）
  Object.defineProperty(window, '__load', { configurable: true, get: () => l, set(v) { l = v; window.__hand = { ...v }; v.set = v.font = v.off = () => {}; } });
  window.setTimeout = (f, ms = 0, ...a) => (hand ? (q.push({ at: now + ms, f: () => f(...a) }), 0) : real(f, ms, ...a));
  window.__clock = { hold() { hand = true; }, free() { hand = false; for (const j of q.splice(0)) real(j.f, 0); },
    by(d) { const ms = now += d; for (const j of q.splice(0)) if (j.at <= ms) j.f(); else q.push(j);
      for (const a of document.getAnimations()) { if (!seen.has(a)) { seen.set(a, ms); a.pause(); } a.currentTime = ms - seen.get(a); } } };
})()`;
async function stage(pg, f, size, hold = 'assets/ui') {
  const held = [];
  await resize(pg, size);
  await pg.send('Fetch.enable', { patterns: [{ urlPattern: `*${hold}*` }] });
  pg.on('Fetch.requestPaused', (p) => { held.push(p.requestId); });
  await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  await pg.send('Page.navigate', { url: f.srv.url });
  return async () => { pg.on('Fetch.requestPaused', (p) => { pg.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {}); }); for (const id of held.splice(0)) await pg.send('Fetch.continueRequest', { requestId: id }).catch(() => {}); };
}
// 題名まで進めて、時計を手に戻す
async function toTitle(pg, go) { await pg.ev('window.__freeze = true; __clock.free()'); await go(); await pg.until("window.__app && __app.sceneName === 'title'"); await pg.ev('__clock.hold(); __tick(1); window.__hand && __hand.off(true); __clock.by(0)'); }
const old = (f) => !!f.dir && !fs.readFileSync(path.join(f.dir, 'index.html'), 'utf8').includes('window.__load'); // 0.22.9 までの形（比べ用）
async function shots() {
  const br = await browser();
  try {
    for (const f of forms) {
      f.srv = await serve(f); fs.mkdirSync(path.join(outDir, f.name), { recursive: true });
      for (const [sn, size] of Object.entries(SIZES)) {
        const file = (n) => path.join(outDir, f.name, `${sn}-${n}.png`);
        if (old(f)) { // 前の形は、棒が 0・50・100% にしかならない。読めていない物を替えて、そこで止める
          for (const [n, hold] of [['000', 'assets/'], ['050', 'title-kv'], ['100', 'assets/fonts']]) { const pg = await br.page(); await stage(pg, f, size, hold); await pg.until('!!window.__app'); await sleep(n === '050' ? 900 : 400); await pg.shot(file(n)); await pg.close(); }
          continue;
        }
        const pg = await br.page(), go = await stage(pg, f, size);
        await pg.until('!!window.__app'); await pg.ev('__clock.hold()');
        for (const k of [0, 0.4, 1]) { if (k === 0.4) await pg.ev('__hand.font()'); await pg.ev(`__hand.set(${k}); __clock.by(0); __clock.by(1100)`); await pg.shot(file(`${k * 100}`.padStart(3, '0'))); }
        await toTitle(pg, go);
        for (let t = 100; t <= 900; t += 100) { await pg.ev('__tick(6); __clock.by(100)'); if ([100, 200, 300, 400, 900].includes(t)) await pg.shot(file(`to-title-${String(t).padStart(3, '0')}`)); }
        if (pg.errors.length) console.log(f.name, sn, 'エラー', pg.errors);
        await pg.close();
      }
      f.srv.close(); console.log(f.name, '→', path.join(outDir, f.name));
    }
  } finally { await br.close(); }
}
// 1秒30コマ。棒の進みは、4G で測った並び（本体のファイル → 小さい書体 → 絵 → 大きい書体）を、見やすい長さに縮めた物
const STEPS = [[200, 0.06], [400, 0.13], [600, 0.2], [800, 0.25], [1000, 0.45], [1300, 0.52], [1550, 0.66], [1900, 0.8], [2300, 0.93], [2600, 1]];
async function video() {
  const br = await browser();
  try {
    for (const f of forms) {
      f.srv = await serve(f); fs.mkdirSync(outDir, { recursive: true });
      const pg = await br.page(), go = await stage(pg, f, SIZES[arg('size', 'pc')]), dst = path.join(outDir, `${f.name}.mp4`);
      await pg.until('!!window.__app'); await pg.ev('__clock.hold(); __hand.set(0); __clock.by(0)');
      const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '30', '-i', '-', '-vf', 'scale=out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-threads', '2', '-crf', '16', '-movflags', '+faststart', dst], { stdio: ['pipe', 'inherit', 'inherit'] });
      const snap = async () => { const r = await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 95 }); ff.stdin.write(Buffer.from(r.data, 'base64')); };
      const steps = [...STEPS];
      for (let i = 0; i < 96; i += 1) { while (steps.length && steps[0][0] <= (i * 1000) / 30) await pg.ev(`__hand.set(${steps.shift()[1]})`); if (i === 58) await pg.ev('__hand.font()'); await pg.ev('__clock.by(1000 / 30)'); await snap(); }
      await toTitle(pg, go);
      for (let i = 0; i < 36; i += 1) { await pg.ev('__tick(2); __clock.by(1000 / 30)'); await snap(); }
      ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await pg.close(); f.srv.close(); console.log('→', dst);
    }
  } finally { await br.close(); }
}

if (mode === 'measure') await measure();
else if (mode === 'shots') await shots();
else if (mode === 'video') await video();
else { console.error('measure・shots・video のどれかを付ける'); process.exit(2); }
process.exit(0);
