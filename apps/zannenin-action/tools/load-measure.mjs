// 読み込みの量と、描く時間を、画面なしの Edge（か Chrome）で測る（README「キャラクターの画面で読む絵」「画面の外のアイテムは描かない」）。依存パッケージは無い（Node 22 以上）。
// 使い方（apps/zannenin-action で。始める前に load-check で PC の空きを見て、1本ずつ）:
//   node tools/load-measure.mjs chars   はじめて開いた人が、キャラクターの画面を開いて 0.15秒で閉じたあとの、追加の取得量（件数・MiB・中身の内訳）
//   node tools/load-measure.mjs pace    キャラクターの画面の待ち時間（回線のまね：下り30Mbps・往復40ms）：速く送って止めたとき・1体ずつ見たときに立ち姿が出るまで、決めてからホームへ進むまで
//   node tools/load-measure.mjs draw    アイテムの描画：1回の描画の時間（第一話・第十六話・金貨598枚の面）と、同じ入力の絵（カメラを動かした数か所）
//   --with 名前=フォルダ：そのフォルダにあるファイルだけを差し替えた形を、並べて測る（前の版の src を取り出して「前」にする）。--only-with を付けると、いまの形は測らない
//   --colors：色ちがいを全部解放した記録で　--runs 3：くり返す回数（pace・draw）　--out ファイル：結果を JSON で残す
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), mode = process.argv[2];
const has = (n) => process.argv.includes(`--${n}`), arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const forms = process.argv.flatMap((a, i) => (a === '--with' ? [process.argv[i + 1].split(/=(.*)/s).slice(0, 2)] : [])).map(([name, dir]) => ({ name, dir: path.resolve(dir) }));
if (!has('only-with')) forms.push({ name: 'いま', dir: '' });
const runs = Number(arg('runs', 3)), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIB = 1048576, mib = (n) => (n / MIB).toFixed(2), mid = (a) => { const s = [...a].sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', mp3: 'audio/mpeg', mp4: 'video/mp4' };

// 確認用サーバー（tools/serve.mjs）と同じく、縮めず・控えなしで配る。form.dir にあるファイルは、そちらを配る
function serve(form) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const file = [form.dir, ROOT].filter(Boolean).map((d) => ({ d, f: path.join(d, p) })).find(({ d, f }) => f.startsWith(d) && fs.existsSync(f) && fs.statSync(f).isFile());
    if (!file) { res.writeHead(404); res.end(); return; }
    const body = fs.readFileSync(file.f);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p).slice(1)] || 'application/octet-stream', 'Content-Length': body.length, 'Cache-Control': 'no-store' }); res.end(body);
  });
  return new Promise((r) => { server.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })); });
}
const STORE = { 'zanact.tutorial.v1': '{"done":true,"how":"skip"}' };
if (has('colors')) STORE['zanact.save.v1'] = JSON.stringify({ feats: Object.fromEntries(['erise', 'hanabi'].map((id) => [id, { st: { s1: true, s2: true, s3: true }, kills: 9999, combo: 99, boss: 9, s: true, nd: true, hard: true, sp: true }])) });

// まっさらなブラウザで開いて、本編の絵がそろうまで待つ。net：{ 往復ms, 下りMbps }（そろってから、しぼる）
async function open(form, { net = null, before = '' } = {}, shared = null) {
  const srv = await serve(form), br = shared || await launch({ size: '1300,900' });
  try {
    const pg = await br.page();
    await pg.to('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await pg.to('Page.addScriptToEvaluateOnNewDocument', { source: `performance.setResourceTimingBufferSize(5000);${before}` });
    await pg.open(srv.url, STORE);
    await pg.until("location.protocol === 'http:' && window.__app && __app.sceneName === 'title' && (__app.heavyReady || __app.heavyFailed)", 90000, '本編の絵がそろわない');
    if (await pg.ev('__app.heavyFailed')) throw new Error('読めない絵がある');
    if (net) await pg.to('Network.emulateNetworkConditions', { offline: false, latency: net[0], downloadThroughput: (net[1] * 1e6) / 8, uploadThroughput: 1.25e6 });
    return { pg, close: async () => { if (shared) await pg.close(); else await br.close(); srv.close(); } };
  } catch (e) { if (!shared) await br.close(); srv.close(); throw e; }
}
// 新しい通信が 2.5秒 無くなるまで待って、ここまでに落とした物の一覧を返す
const FILES = "performance.getEntriesByType('resource').map((r) => [new URL(r.name).pathname.slice(1), r.encodedBodySize])";
async function settle(pg) { let n = -1; for (;;) { const m = await pg.ev(`${FILES}.length`); if (m === n) return pg.ev(FILES); n = m; await sleep(2500); } }
const kind = (p) => (/^assets\/sprites\/.*\.json$/.test(p) ? '切り出しの表' : /p-idle\./.test(p) ? '待機の絵' : /^assets\/sprites\//.test(p) ? 'ほかの動きの絵' : /^assets\/ui\//.test(p) ? '一枚絵' : /^assets\/audio\//.test(p) ? '声' : 'ほか');

async function chars() {
  const out = [];
  for (const f of forms) {
    const { pg, close } = await open(f);
    try {
      await pg.ev("__app.audio.unlock(); __app.go('home'); true");
      const base = (await settle(pg)).length;
      await pg.ev("new Promise((ok) => { __app.go('chars'); setTimeout(() => { __app.go('home'); ok(true); }, 150); })");
      const all = await settle(pg), more = all.slice(base), sum = (a) => a.reduce((n, [, b]) => n + b, 0), by = {};
      for (const x of more) (by[kind(x[0])] ||= []).push(x);
      const row = { form: f.name, before: { n: base, mib: +mib(sum(all.slice(0, base))) }, added: { n: more.length, mib: +mib(sum(more)) }, kinds: Object.fromEntries(Object.entries(by).map(([k, a]) => [k, { n: a.length, mib: +mib(sum(a)) }])), files: more.map((x) => x[0]), errors: pg.errors };
      out.push(row);
      console.log(`${f.name}：ホームまで ${row.before.n}件 ${row.before.mib}MiB　キャラクターの画面を開いてすぐ閉じたあと ＋${row.added.n}件 ＋${row.added.mib}MiB`);
      for (const [k, v] of Object.entries(row.kinds)) console.log(`　${k}：${v.n}件 ${v.mib}MiB`);
      if (pg.errors.length) console.log('　エラー', pg.errors.slice(0, 3));
    } finally { await close(); }
  }
  return out;
}

// 立ち姿が出ているか（「読み込み中…」の字を描いていないか）を、描くたびに見る。どの版でも同じ見方
const EYE = `(() => { const c = CanvasRenderingContext2D.prototype, f = c.fillText; window.__wait = 0; c.fillText = function (s, ...a) { if (String(s) === '読み込み中…') window.__wait = performance.now(); return f.call(this, s, ...a); }; })();`;
const PAGE = `(() => {
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  window.key = async (code) => { __app.input._keys.add(code); await nap(50); __app.input._keys.delete(code); };
  window.menu = () => __app.scene && window.__menu;
  // いまの行の立ち姿が出るまでのミリ秒
  window.seen = async (t0) => { await nap(40); for (;;) { if (performance.now() - __wait > 60) return Math.max(0, Math.round(Math.max(t0, __wait) - t0)); await nap(8); } };
  window.nap = nap; return true;
})()`;
async function pace() {
  const out = [], step = 120, br = await launch({ size: '1300,900' }); // 控えを残さない配り方なので、窓を替えれば、まっさらから読む
  for (let n = 0; n < runs; n += 1) for (const f of forms.map((_, i) => forms[(i + n) % forms.length])) {
    const one = async (what, code) => { const { pg, close } = await open(f, { net: [40, 30], before: EYE }, br); try { await pg.ev(PAGE); await pg.ev("__app.go('home'); true"); await sleep(600); const v = await pg.ev(code); out.push({ form: f.name, what, v, errors: pg.errors }); console.log(`${n + 1}回目 ${f.name}　${what}：${JSON.stringify(v)}${pg.errors.length ? ` エラー ${pg.errors[0]}` : ''}`); } finally { await close(); } };
    // いちばん下のキャラまで、${step}ミリ秒ごとに送って止める
    await one('速く送って止めた', `(async () => { __app.go('chars'); await nap(60); const m = window.__menu, end = m.items.filter((x) => x.c).length - 1; while (m.index < end) { m.index += 1; await nap(${step}); } return seen(performance.now() - ${step}); })()`);
    // 1体ずつ 1秒見て、下へ（値は、体ごとの待ち）
    await one('1秒ずつ見た', "(async () => { __app.go('chars'); await nap(60); const m = window.__menu, end = m.items.filter((x) => x.c).length - 1, r = []; while (m.index < end) { m.index += 1; const t0 = performance.now(); r.push(await seen(t0)); await nap(Math.max(0, 1000 - (performance.now() - t0))); } return r; })()");
    // エリセまで送って、すぐ・2秒見てから 決める。決められるまで決定を押す（前の形は、読めるまで決められない）
    for (const look of [0, 2000]) await one(`決める（見る時間 ${look / 1000}秒）`, `(async () => { __app.go('chars'); await nap(60); const m = window.__menu; m.index = m.items.findIndex((x) => x.c && x.c.id === 'erise'); await nap(${look} + 40); const t0 = performance.now(); let last = -1e9; for (;;) { if (__app.sceneName !== 'chars') return Math.round(performance.now() - t0); if (performance.now() - last > 250) { last = performance.now(); m.items[m.index].onPick(m.items[m.index]); } await nap(8); if (performance.now() - t0 > 60000) return -1; } })()`);
  }
  await br.close();
  console.log(`\n中央の値（ミリ秒、${runs}回、下り30Mbps・往復40ms）`);
  for (const what of [...new Set(out.map((x) => x.what))]) for (const f of forms) { const v = out.filter((x) => x.what === what && x.form === f.name).map((x) => x.v); console.log(`${what}　${f.name}：${Array.isArray(v[0]) ? v[0].map((_, i) => mid(v.map((a) => a[i]))).join(' ') : mid(v)}`); }
  return out;
}

// 乱数と時計を止めて、同じ入力なら同じ絵になるようにする
const SEED = "(() => { let s = 12345; Math.random = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();";
const STAGE = `(async () => {
  const L = await import('/src/levels.js'), B = (await import('/src/level.js')).blankLevel;
  window.start = (id) => {
    const level = id === 'coins' ? B(400, 14) : L.stageLevel(id);
    if (id === 'coins') for (let i = 0; i < 598; i += 1) level.ents.push({ t: 'coin', x: 8 + i % 385, y: 7 + Math.floor(i / 385) });
    __app.go('play', { from: id === 'coins' ? 'user' : 'story', stageId: id === 'coins' ? undefined : id, level, skipEntry: true, skipOpening: true });
    return __app.scene.world;
  };
  return true;
})()`;
const LOOKS = [0, 0.13, 0.31, 0.52, 0.74, 0.9]; // カメラを置く所（面の長さに対する割合）
async function draw() {
  const out = [];
  for (let n = 0; n < runs; n += 1) for (const f of forms.map((_, i) => forms[(i + n) % forms.length])) {
    const { pg, close } = await open(f);
    try {
      await pg.ev(STAGE);
      for (const id of ['s1', 's16', 'coins']) {
        const v = await pg.ev(`(async () => {
          const w = start('${id}'), sc = __app.scene, d = sc.draw, t = []; let k = 0;
          sc.draw = function (g) { const a = performance.now(); d.call(this, g); if ((k += 1) > 40) t.push(performance.now() - a); };
          await new Promise((ok) => { const go = () => (t.length < 240 ? requestAnimationFrame(go) : ok()); go(); });
          sc.draw = d; t.sort((a, b) => a - b);
          return { items: w.items.length, mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(3), p95: +t[Math.floor(t.length * 0.95)].toFixed(2), max: +t.at(-1).toFixed(2) };
        })()`);
        out.push({ form: f.name, id, ...v }); console.log(`${n + 1}回目 ${f.name} ${id}：アイテム ${v.items}　平均 ${v.mean}ms　p95 ${v.p95}　最大 ${v.max}`);
      }
      if (pg.errors.length) console.log('エラー', pg.errors.slice(0, 3));
    } finally { await close(); }
  }
  for (const id of ['s1', 's16', 'coins']) console.log(id, forms.map((f) => `${f.name} ${mid(out.filter((x) => x.form === f.name && x.id === id).map((x) => x.mean)).toFixed(3)}ms`).join('　'));
  return out;
}
// 同じ入力の絵：同じ面を止めて進め、カメラを置いた所ごとに、画面の画素を比べる（前後を同時に動かす）。
// 要約がちがっても、同じ版どうしで 1〜2 の差が出ることがある（描く側の丸め）ので、画素の差の大きさで決める。ちがえば、終わりの印を 1 にする
const NEAR = 2; // 1つの色（0〜255）で、ここまでの差は同じと見る
async function same() {
  const dir = arg('shots', ''), pics = {}, res = {};
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const opened = await Promise.all(forms.map((f) => open(f, { before: SEED })));
  try {
    await Promise.all(forms.map(async (f, n) => {
      const { pg } = opened[n], my = pics[f.name] = {};
      await pg.ev('window.__freeze = true; true'); await sleep(100); await pg.ev(STAGE);
      await pg.ev('performance.now = () => 5e6; Date.now = () => 1.8e12; true'); // 時計で光る物もそろえる
      for (const id of ['s1', 's16', 'coins']) for (const at of LOOKS) {
        // 乱数を巻き戻してから始め、自機をその場所へ置いて、30コマ進める。金貨は落ちた物・吸い寄せの物も混ぜる
        my[`${id}@${at}`] = await pg.ev(`(async () => { ${SEED} const w = start('${id}'); __tick(5); const p = w.player; p.x = Math.max(p.x, w.level.w * 64 * ${at}); w.camX = Math.max(0, p.x - 400); p.inv = 99; for (let i = 0; i < 6; i += 1) w.spawnItem(['coin', 'ramen', 'kiku'][i % 3], p.x - 500 + i * 200, p.y - 60, 0, -200); __tick(30); return __app.canvas.toDataURL('image/png'); })()`);
        if (dir) await pg.shot(path.join(dir, `${f.name}-${id}-${Math.round(at * 100)}.jpg`));
      }
      if (pg.errors.length) console.log('エラー', pg.errors.slice(0, 3));
    }));
    let bad = 0; const [base, ...rest] = forms.map((f) => f.name);
    for (const key of Object.keys(pics[base])) for (const name of rest) {
      const d = pics[base][key] === pics[name][key] ? { max: 0, dots: 0 } : await opened[0].pg.ev(`(async () => {
        const px = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
        const a = await px('${pics[base][key]}'), b = await px('${pics[name][key]}'); let max = 0, dots = 0;
        for (let i = 0; i < a.length; i += 4) { const v = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (v) dots += 1; if (v > max) max = v; }
        return { max, dots };
      })()`);
      const ok = d.max <= NEAR; if (!ok) bad += 1; res[`${key} ${name}`] = d;
      console.log(`${ok ? '同じ' : 'ちがう'}　${key}　${base} と ${name}：いちばん大きい差 ${d.max}（差のある画素 ${d.dots}）`);
    }
    console.log(`絵の見比べ：${Object.keys(res).length}か所のうち、ちがう ${bad}`); if (bad) process.exitCode = 1;
  } finally { for (const o of opened) await o.close(); }
  return res;
}

const JOB = { chars, pace, draw, same }[mode];
if (!JOB) { console.log('chars・pace・draw・same のどれかを渡す（このファイルの頭に説明）'); process.exit(1); }
const result = await JOB();
if (arg('out', '')) { fs.mkdirSync(path.dirname(path.resolve(arg('out'))), { recursive: true }); fs.writeFileSync(arg('out'), `${JSON.stringify(result, null, 1)}\n`); }
