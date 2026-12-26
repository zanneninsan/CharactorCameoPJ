// キャラ紹介PV（30秒・1920×1080・60fps）の撮影台。ゲーム本体からは読み込まない。
// ゲームを iframe の中で1回（60分の1秒）ずつ進め、台本（<キャラ>.js）の入力どおりに動かして、1コマずつ組み画面へ写す。
// 絵にするのは、切り出し・拡大縮小・字のせ・切り替えの効果だけ。キャラの絵を描き足したり、変形で表情を変えたりしない。
//
// 台本（default export）：
//   bpm, bars        長さは bars 小節（4拍子）。時刻はすべて「小節」で書き、コマへ丸める
//   char             キャラの ID、imgs / frames：使う絵と、動画から取り出したコマの連番
//   shots            [{ id, at, len, game | draw, … }]。at・len は小節。すき間なく並べる
//     game: { char, with, stage | level(L), clear, setup(G), keys:[[秒, 'KeyX', 秒数]], step(t, G), pre: 秒, cam:[[秒, 倍率, x, y]], flash }
//       char：このショットだけ、別のキャラで動かす（ID。省くと台本の char）。with：相手役（boss5・boss6）などで画面に出る、ほかのキャラの ID（絵を先に読む）
//       skip：[[秒, 回数], …] その時刻で、撮らずにゲームを進める（カットインの絵から爆発まで、のような間を詰める）
//       flash：画面の白い光の上限（0〜1）。効くのは2コマ目からで、光り始めの1コマは元の強さで写る。点滅の回数は、書き出したあと flash.py で確かめる
//       時刻はショットの頭が0。負の時刻は、撮らずに進める助走（pre 秒ぶん）
//     draw(g, t, P)  ゲームを使わない画（一枚絵・動画のコマ・締め）
//   chat             配信風のコメント欄 { events: [[小節, 種類, 人数, ばらけ秒]], shouts: [[小節, 字, 色]], hide: [[小節, 小節], …], drop: [外す文], lines: { 種類: [文] } }
//       種類に 'erise:ultimate' のように ID を付けると、そのキャラのコメントが出る。lines：台本で足す・差し替える文
//       ゲームのコメント欄（src/danmaku.js の配信風）を、PVを通して1つだけ動かし、左上に大きめに重ねる。カットで空にならず、寄りでも切れない
//   over(g, T, P)    全体に重ねる字と効果（T は小節）
//   se               自分で足す効果音 [{ at: 小節, name, vol, rate }]
const FPS = 60, W = 1920, H = 1080, TILE = 64;
const q = new URLSearchParams(location.search);
const PV = (await import(`./${(q.get('char') || 'vanilla').replace(/[^a-z]/g, '')}.js`)).default;
const stage = document.getElementById('stage');
const g = stage.getContext('2d', { willReadFrequently: true });
const barSec = 240 / PV.bpm;
const f0 = (s) => Math.round(s.at * barSec * FPS), f1 = (s) => Math.round((s.at + s.len) * barSec * FPS);
const TOTAL = Math.round(PV.bars * barSec * FPS);

// ---- 書体と絵 ----
export const F = { disp: '"PV Disp"', pop: '"PV Pop"', body: '"PV Body"', num: '"PV Num"' };
await Promise.all(['700 20px', '900 20px'].map((f) => document.fonts.load(`${f} "Zen Kaku Gothic New"`, 'コメントAa')));
await Promise.all(Object.values(F).map((f) => document.fonts.load(`40px ${f}`, '参戦Aa')));
const loadImg = (u) => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error(`絵を読めない: ${u}`)); i.src = u; });
const imgs = {};
await Promise.all(Object.entries(PV.imgs || {}).map(async ([k, u]) => { imgs[k] = await loadImg(u); }));

// ---- 乱数（コマの出方を、毎回同じにする） ----
const rng = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---- 字と効果 ----
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (u) => 1 - (1 - clamp(u)) ** 3;
const back = (u) => { const x = clamp(u) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; };
const lerp = (a, b, u) => a + (b - a) * u;
const key = (list, t) => { // [[時刻, 値…], …] の間をなめらかに
  if (t <= list[0][0]) return list[0].slice(1);
  for (let i = 1; i < list.length; i += 1) if (t < list[i][0]) { const a = list[i - 1], b = list[i], u = (t - a[0]) / (b[0] - a[0]), e = u * u * (3 - 2 * u); return a.slice(1).map((v, k) => lerp(v, b[k + 1], e)); }
  return list[list.length - 1].slice(1);
};
// 大きな字。o: { x, y（下の線）, size, font, fill:[上, 下] | 色, edge, lw, rim, rimW, align, skew, track, k（出かた 0〜1）, out（消え 0〜1）, from:'pop'|'left'|'right'|'up', stagger }
function text(str, o) {
  const k = o.k == null ? 1 : o.k, out = o.out || 0;
  if (k <= 0 || out >= 1) return 0;
  const size = o.size || 100, chars = [...str], track = o.track || 0;
  g.save();
  g.font = `${size}px ${o.font || F.pop}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round';
  const ws = chars.map((c) => g.measureText(c).width + track), total = ws.reduce((a, b) => a + b, 0) - track;
  const left = o.align === 'right' ? -total : o.align === 'left' ? 0 : -total / 2;
  g.translate(o.x, o.y); if (o.rot) g.rotate(o.rot); if (o.skew) g.transform(1, 0, -o.skew, 1, 0, 0);
  if (o.scale) g.scale(o.scale, o.scale);
  g.globalAlpha *= 1 - out;
  const st = o.stagger == null ? 0.5 : o.stagger, n = chars.length;
  const each = (fn) => { let x = left; chars.forEach((c, i) => {
    const u = clamp((k * (1 + st) - (n > 1 ? i / (n - 1) : 0) * st)), w = ws[i] - track;
    if (u > 0) { g.save(); const s = o.from === 'pop' || !o.from ? lerp(1.9, 1, back(u)) : 1;
      const dx = o.from === 'left' ? (1 - ease(u)) * -240 : o.from === 'right' ? (1 - ease(u)) * 240 : 0, dy = o.from === 'up' ? (1 - back(u)) * size * 0.8 : 0;
      g.globalAlpha *= clamp(u * 3); g.translate(x + w / 2 + dx, dy - size * 0.36); g.scale(s, s); fn(c, -w / 2, size * 0.36); g.restore(); }
    x += ws[i]; }); };
  const lw = o.lw == null ? size * 0.16 : o.lw, rimW = o.rimW == null ? 0 : o.rimW;
  if (rimW) { g.strokeStyle = o.rim || '#fff'; g.lineWidth = lw + rimW * 2; each((c, x, y) => g.strokeText(c, x, y)); }
  g.strokeStyle = o.edge || '#2a1420'; g.lineWidth = lw; each((c, x, y) => g.strokeText(c, x, y));
  if (Array.isArray(o.fill)) { each((c, x, y) => { const gr = g.createLinearGradient(0, y - size * 0.86, 0, y + size * 0.1); o.fill.forEach((f, i) => gr.addColorStop(i / (o.fill.length - 1), f)); g.fillStyle = gr; g.fillText(c, x, y); }); }
  else { g.fillStyle = o.fill || '#fff'; each((c, x, y) => g.fillText(c, x, y)); }
  g.restore();
  return total;
}
const alpha = (a, fn) => { if (a <= 0) return; g.save(); g.globalAlpha *= Math.min(1, a); fn(); g.restore(); };
const flash = (a, col = '#fff') => alpha(a, () => { g.fillStyle = col; g.fillRect(0, 0, W, H); });
// 画面を覆う大きさで絵を置く（fx・fy は切り出しの寄せ 0〜1、z は拡大）。box を渡すと、その四角の中だけ
function cover(im, { z = 1, fx = 0.5, fy = 0.5, box = [0, 0, W, H], dx = 0, dy = 0 } = {}) {
  const [bx, by, bw, bh] = box, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, s = Math.max(bw / iw, bh / ih) * z, w = iw * s, h = ih * s;
  g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip(); g.imageSmoothingQuality = 'high';
  g.drawImage(im, bx + (bw - w) * fx + dx, by + (bh - h) * fy + dy, w, h); g.restore();
}
// 斜めの帯で切り替える（u 0→1 で画面を横切る）
function wipe(u, cols, dir = 1) {
  if (u <= 0 || u >= 1) return;
  g.save(); if (dir < 0) { g.translate(W, 0); g.scale(-1, 1); }
  const bw = W + 640, n = cols.length; // まん中では、画面をすっかり覆う（切り替えの継ぎ目を見せない）
  cols.forEach((c, i) => { const x = lerp(-bw - 300, W + 40, u) + i * bw / n; g.fillStyle = c; g.beginPath(); g.moveTo(x + 260, 0); g.lineTo(x + 260 + bw / n + 4, 0); g.lineTo(x + bw / n + 4, H); g.lineTo(x, H); g.closePath(); g.fill(); });
  g.restore();
}
// 下からのぼる小さな飾り（止まって見える画を作らない）。shape：'dia'（ひし形）か 'bub'（あわ）
function motes(t, { n = 46, cols = ['#fff'], shape = 'dia', speed = 260, size = 15, avoid = [0, 0] } = {}) {
  const r = rng(11); g.save();
  for (let i = 0; i < n; i += 1) {
    const x0 = r() * W, y0 = r() * (H + 200), v = speed * (0.5 + r()), s = size * (0.4 + r() * 1.2), ph = r() * 6.3, c = cols[Math.floor(r() * cols.length)];
    const y = H + 60 - ((y0 + v * t) % (H + 200)), x = x0 + Math.sin(t * 2 + ph) * 34;
    if (x > avoid[0] && x < avoid[1]) continue; // 顔や体の上には出さない
    g.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * 4 + ph));
    if (shape === 'bub') { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.arc(x, y, s, 0, 7); g.stroke(); } else { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - s * 1.5); g.lineTo(x + s, y); g.lineTo(x, y + s * 1.5); g.lineTo(x - s, y); g.fill(); }
  }
  g.restore();
}
const P = { g, W, H, F, motes, imgs, text, alpha, flash, cover, wipe, clamp, ease, back, lerp, key, bar: barSec, video: (name, sec) => imgs[`${name}#${Math.max(0, Math.min(PV.frames[name].n - 1, Math.floor(sec * PV.frames[name].fps) - (PV.frames[name].from || 0)))}`] };

// ---- コメント欄（配信風） ----
// 出し方の記録は、ゲームと同じ所（localStorage）。撮影用のブラウザの中だけ。
const CHAT = { x: 24, y: 200, k: 1.9, rows: 5, warm: 3 };
let chat = null, chatF = 0, chatA = 1;
const chatRnd = rng(29);
const seeded = (fn) => { const keep = Math.random; Math.random = chatRnd; try { return fn(); } finally { Math.random = keep; } };
async function openChat() {
  if (chat || !PV.chat) return;
  const DM = await import('/src/danmaku.js'), CH = await import('/src/characters.js');
  DM.danmakuOpt.mode = 'chat';
  const own = Object.fromEntries(Object.entries(CH.CHARACTERS.find((c) => c.id === PV.char).danmaku).map(([k, v]) => [k, v.filter((s) => !(PV.chat.drop || []).includes(s))]));
  for (const [, type] of PV.chat.events || []) { const [id, k] = type.split(':'); if (k) { const v = CH.CHARACTERS.find((c) => c.id === id).danmaku?.[k]; if (v) own[type] = v.filter((x) => !(PV.chat.drop || []).includes(x)); } }
  Object.assign(own, PV.chat.lines);
  chat = DM.createDanmaku(1280, own); chatF = -CHAT.warm * FPS;
  seeded(() => chat.emit('start', 7, CHAT.warm - 0.4));
}
// コマ f まで進める（どのショットから撮っても、同じ並びになる）
function runChat(f) {
  const { events = [], shouts = [] } = PV.chat;
  seeded(() => { for (; chatF <= f; chatF += 1) {
    for (const [b, type, n, spread] of events) if (Math.round(b * barSec * FPS) === chatF) chat.emit(type, n, spread);
    for (const [b, str, col] of shouts) if (Math.round(b * barSec * FPS) === chatF) chat.shout(str, col);
    chat.update(1 / FPS);
    const T = (chatF + 0.5) / FPS / barSec, off = (PV.chat.hide || []).some(([a, b]) => T >= a && T < b);
    chatA = clamp(chatA + (off ? -1 : 1) / 6);
  } });
}
function drawChat() {
  if (chatA <= 0) return;
  // 欄は、もとの置き場所（16, 124）から描かれる。板ごと写してから薄くする（中の字の濃さを変えないため）
  const c = drawChat.c ||= Object.assign(document.createElement('canvas'), { width: Math.ceil(334 * CHAT.k), height: Math.ceil(200 * CHAT.k) }), q = c.getContext('2d');
  q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, c.width, c.height);
  q.setTransform(CHAT.k, 0, 0, CHAT.k, -12 * CHAT.k, -120 * CHAT.k); q.fillStyle = 'rgba(12,10,14,0.3)'; q.beginPath(); q.roundRect(16, 124, 318, 38 + CHAT.rows * 30, 8); q.fill();
  chat.draw(q, { rows: CHAT.rows });
  g.save(); g.globalAlpha = chatA; g.drawImage(c, CHAT.x - 4 * CHAT.k - (1 - chatA) * 60, CHAT.y - 4 * CHAT.k); g.restore();
}

// ---- ゲーム ----
let G = null;
async function boot() {
  localStorage.setItem('zanact.tutorial.v1', JSON.stringify({ done: true, how: 'clear' })); // 表示なしの撮影用ブラウザの中だけの記録
  const fr = document.createElement('iframe'); fr.src = '/index.html'; document.body.append(fr);
  await new Promise((ok) => { fr.onload = ok; });
  const w = fr.contentWindow; w.__freeze = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 600 && !(w.__app && w.__app.scene && w.__app.heavyReady); i += 1) await sleep(50);
  if (!w.__app?.heavyReady) throw new Error('ゲームの絵がそろわない');
  w.__freeze = true;
  const imp = (p) => w.eval(`import('${p}')`);
  const [L, SM, CH, A, D, DM, DP] = await Promise.all(['levels', 'save', 'characters', 'assets', 'debug-menu', 'danmaku', 'dopa'].map((n) => imp(`/src/${n}.js`)));
  DP.dopaOpt.on = false; DM.danmakuOpt.mode = 'chat'; // 演出はノーマル、コメントは配信風
  // キャラを替える。育ち（レベル・技）はキャラごとなので、そのキャラで始めるときの記録を作っておく
  const live = SM.save.data, starts = {}, load = async (id) => { if (!await A.assets.loadChar(CH.CHARACTERS.find((c) => c.id === id).key)) throw new Error(`キャラの絵を読めない: ${id}`); };
  const use = async (id, others = []) => {
    for (const x of [id, ...others]) await load(x);
    if (!starts[id]) { SM.save.data = live; CH.setChar(id); live.lv = 12; D.learnAll(); starts[id] = JSON.stringify(live); }
    G.start = starts[id]; SM.save.data = JSON.parse(G.start); G.C = CH.currentChar(A.assets);
  };
  const canvas = w.document.getElementById('game'), down = new Set();
  const ev = (t, c) => w.dispatchEvent(new w.KeyboardEvent(t, { code: c, bubbles: true }));
  G = { w, app: w.__app, start: '', use, canvas, L, D, A, CH, DM, save: SM.save, C: null, T: TILE,
    get W() { return w.__app.scene.world; }, get P() { return w.__app.scene.world.player; },
    kd: (c) => { if (!down.has(c)) { down.add(c); ev('keydown', c); } }, ku: (c) => { if (down.has(c)) { down.delete(c); ev('keyup', c); } }, up: () => { for (const c of [...down]) G.ku(c); },
    // 足もとの高さ（列 tx の、いちばん上の地面。from 行より下で探す）
    floor: (tx, from = 2) => { const wd = G.W; for (let y = from; y < wd.level.h; y += 1) if (wd.solid(tx, y)) return y * TILE; return null; },
    // 自機を置く。敵は foes：[[種類, 自機からの横, 高さ], …]
    put: (tx, face = 1) => { const p = G.P, wd = G.W; p.x = tx * TILE + 32; p.y = G.floor(tx); p.vx = p.vy = 0; p.facing = face; wd.camX = clamp(p.x - wd.viewW * 0.4, 0, wd.level.w * TILE - wd.viewW); wd.camY = Math.max(0, p.y - wd.viewH * 0.72); },
    foes: (list) => list.map(([t, dx, up = 0, hp]) => { const wd = G.W, p = G.P, x = p.x + dx, e = wd.spawnEnemy(t, x, (G.floor(Math.floor(x / TILE)) ?? p.y) - up); if (e && hp) { e.maxHp = hp; e.hp = hp; } return e; }) };
  await use(PV.char);
}
const events = []; let clock = null;
function* playShot(s) {
  const o = s.game, w = G.w, start = f0(s) / FPS;
  w.Math.random = rng(s.seed || 7);
  G.save.data = JSON.parse(G.start); // 経験値・レベル・コインを、撮り始めの値へ戻す（撮る順や、同時に撮る数で、絵が変わらないように）
  G.app.audio.record(events, () => clock);
  clock = null; G.up();
  const lv = o.level ? o.level(G.L) : G.L.stageLevel(o.stage);
  // from を 'story' にしない：話の頭のひとこと・小話・残機の扱いを出さない。絵と地形は、その話のまま
  G.app.go('play', { level: lv, from: 'challenge', skipEntry: true, onExit: () => {}, ...(o.params || {}) });
  const wd = G.W; wd.introT = 0; wd.turn = ''; wd.danmaku.draw = () => {}; // コメント欄は、上の drawChat がまとめて出す
  if (o.clear !== false) { wd.enemies.length = 0; wd.bosses.length = 0; wd.boss = null; wd.props = wd.props.filter((p) => !['sign', 'checkpoint', 'stall'].includes(p.t)); }
  G.P.damage = () => false; G.P.hp = G.P.maxHp;
  const dr = G.P.draw; G.P.draw = (g) => { const v = G.P.inv; G.P.inv = 0; try { dr(g); } finally { G.P.inv = v; } }; // 無敵の点滅を出さない（時間が止まる所で、姿が消えたまま固まるため）
  const zmax = Math.max(1, ...(o.cam || [[0, 1]]).map((c) => c[1])), rs = Math.min(3, 1.5 * zmax);
  const size = () => { if (G.canvas.width !== Math.round(1280 * rs)) { G.canvas.width = Math.round(1280 * rs); G.canvas.height = Math.round(720 * rs); } G.app.renderScale = G.canvas.width / 1280; };
  size(); o.setup?.(G); w.__tick(2); if (o.ready) o.ready(G);
  const pre = Math.round((o.pre || 0) * 60), n = f1(s) - f0(s), keys = (o.keys || []).map(([a, c, d = 0.05]) => [Math.round(a * 60), c, Math.max(1, Math.round(d * 60))]);
  for (let i = -pre; i < n; i += 1) {
    for (const [a, c, d] of keys) { if (i === a + d) G.ku(c); if (i === a) G.kd(c); }
    o.step?.(i / 60, G, i);
    for (const [a, c] of o.skip || []) if (i === Math.round(a * 60)) w.__tick(c);
    clock = i >= 0 ? start + i / 60 : null;
    size(); w.__tick(1); clock = null;
    if (o.flash != null) G.W.fx.flashAlpha = Math.min(G.W.fx.flashAlpha, o.flash); // 画面の白い光を、絵が見えるくらいに抑える。光り始めの1コマは、もう描き終わっているので元の強さで写る（当たりの強さとして残す）。効くのは2コマ目から
    if (i < 0) continue;
    const [z, , y] = key(o.cam || [[0, 1, 640, 360]], i / 60);
    // 横は、自機がコメント欄の右に立つように決める（x は使わない）。lead：もっと右・左へずらす
    const x = o.free ? key(o.cam, i / 60)[1] : 512 + 640 / z - (760 + 65 * z + (o.lead || 0)) / (1.5 * z);
    const k = G.canvas.width / 1280, vw = 1280 / z, vh = 720 / z, sx = clamp(x - vw / 2, 0, 1280 - vw), sy = clamp(y - vh / 2, 0, 720 - vh);
    g.imageSmoothingQuality = 'high'; g.drawImage(G.canvas, sx * k, sy * k, vw * k, vh * k, 0, 0, W, H);
    o.after?.(g, i / 60, P, G);
    yield f0(s) + i;
  }
  G.up(); G.app.audio.record(null);
}
function* drawShot(s) { for (let f = f0(s); f < f1(s); f += 1) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); s.draw(g, (f - f0(s)) / FPS, P); yield f; } }

// ---- 撮る ----
window.pvInfo = { fps: FPS, total: TOTAL, bar: barSec, shots: PV.shots.map((s) => ({ id: s.id, from: f0(s), to: f1(s), t: +(f0(s) / FPS).toFixed(3) })) };
// ids のショットを撮って、url へ生の RGBA を送る。stride：何コマに1枚送るか（下見用）
window.pvShoot = async (id, url, stride = 1) => {
  const s = PV.shots.find((x) => x.id === id);
  await openChat();
  if (s.game && !G) await boot();
  if (s.game) await G.use(s.game.char || PV.char, s.game.with);
  for (const k of s.game?.load || []) { // ゲームが、技の最中に読みこむ絵。止まった時間の中では間に合わないので、先に読む
    const A = G.A.assets; A.loadLazy(k[0], k[1]);
    for (let i = 0; i < 200 && !A.img(k[0]); i += 1) await new Promise((r) => setTimeout(r, 50));
    if (!A.img(k[0])) throw new Error(`読めない: ${k[1]}`);
  }
  for (const [name, v] of Object.entries(PV.frames || {})) if (s.uses?.includes(name) && !imgs[`${name}#0`]) await Promise.all(Array.from({ length: v.n }, async (_, i) => { imgs[`${name}#${i}`] = await loadImg(`${v.dir}/${String(i + 1).padStart(4, '0')}.png`); }));
  events.length = 0;
  let n = 0;
  for (const f of s.game ? playShot(s) : drawShot(s)) {
    if (chat) runChat(f);
    if (n % stride === 0) {
      if (chat) drawChat();
      g.save(); PV.over?.(g, (f + 0.5) / FPS / barSec, P); g.restore();
      const r = await fetch(`${url}?f=${f}`, { method: 'POST', body: g.getImageData(0, 0, W, H).data });
      if (!r.ok) throw new Error(`送信: ${r.status}`);
    }
    n += 1;
  }
  return { id, frames: n, events: events.slice() };
};
// 控えた効果音（全ショットぶん）を、1本の WAV にして送る
window.pvSound = async (list, url) => {
  if (!G) await boot();
  const own = (PV.se || []).map((e) => ({ t: e.at * barSec, name: e.name, vol: e.vol ?? 1, rate: e.rate ?? 1 }));
  const buf = await G.app.audio.renderSfx([...list, ...own], TOTAL / FPS);
  const n = buf.length, a = new Float32Array(n * 2), l = buf.getChannelData(0), r = buf.getChannelData(1);
  for (let i = 0; i < n; i += 1) { a[i * 2] = l[i]; a[i * 2 + 1] = r[i]; }
  await fetch(url, { method: 'POST', body: a.buffer });
  return { n, rate: buf.sampleRate, own: own.length };
};
window.pvReady = true;
