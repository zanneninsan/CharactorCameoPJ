// ドパモード：遊びの画面の演出（音・映像）を、「褒め・おだて」の路線で大きく盛る（2026-12-25 ユーザー指定）。
// しばらくはノーマルと別に置いて見比べ、気に入った演出をノーマルへ移したら、このモードは消す想定。だから：
// - 演出は1つずつ名前（id）を持ち、DOPA_ITEMS に並ぶ。設定の「ドパの内わけ」で、1つずつ入り切りできる。
// - 中身はすべて、このファイルと dopa-lines.js（文）、audio.js の dp_ の音にある。
//   ほかのファイルには「w.dopa?.名前(…)」という薄い呼び出し口だけを置く。ノーマルでは w.dopa が null で、何も走らない。
// - 強さ・当たり・得点には関わらない（変わるのは、当たりの「止め」が 0.015〜0.03秒 長いことだけ）。乱数も自前のものを使う。
// 移し方・消し方は README の「ドパモード」。
//
// 見やすさの決まり：大きな字・光は、敵・自機・弾より奥に描く（drawFar・drawBack）。粒と数字は、敵より手前・弾より奥（drawMid）。
// 弾より手前に描くのは、画面のすみの札と連撃の看板、ふちの光だけ（drawHud）。
// 光の安全：画面全体の光（fx.flash）は、ドパの間、1秒に3回まで・濃さ 0.5 まで・長さ 0.45秒まで に抑える（guardFlash）。
import { W, H, ZOOM as Z } from './level.js';
import { drawFrame } from './assets.js';
import { DISP, POP, BODY, HIT, outlined, tracking } from './fonts.js';
import { charById } from './characters.js';
import { say } from './voice.js';
import { ACT, COUNTED, WORDS, HYPE, THANKS, THANKS_BOSS, COMBO, CEREMONY, CEREMONY_MORE, FEVER, LEVELUP, BOSS, BOSSKILL, CLEAR, ULTIMATE, LEARN, CHAT } from './dopa-lines.js';

// ---- 演出の一覧（設定の「ドパの内わけ」に、この順で並ぶ） ----
export const DOPA_ITEMS = [
  { id: 'praise', name: '小さな事を褒める', note: '歩く・跳ぶ・拾うまで、頭の上で褒める' },
  { id: 'count', name: 'ほめられた回数', note: '画面の上に、数と満足度の札' },
  { id: 'ceremony', name: 'ほめの式', note: '30回・88回…の節目に、後光とはんこ' },
  { id: 'crowd', name: '見ている人の褒め', note: 'コメントも、つっこみながら褒める' },
  { id: 'hit', name: '当たりの手ごたえ', note: '止め・揺れ・火花を厚く' },
  { id: 'numbers', name: '育つ数字', note: '連撃が続くほど、傷の数字が大きい' },
  { id: 'hitsound', name: '当たりの音階', note: '連撃が続くほど、音が上がる' },
  { id: 'combo', name: '連撃の大看板', note: '数が育つ。節目に称号と鳴り物' },
  { id: 'steps', name: '光る足あと', note: '歩く・跳ぶ・着地に、光と小さな音' },
  { id: 'kill', name: '撃破のお祝い', note: '紙ふぶき。続けて倒すと音が上がる' },
  { id: 'soul', name: '満足して昇る敵', note: '輪をのせて、お礼を言って昇る' },
  { id: 'coins', name: '金貨の音階', note: '続けて拾うと、音がのぼっていく' },
  { id: 'coinshow', name: '飛ぶ金貨', note: '金貨が、右上の数へ飛んで入る' },
  { id: 'special', name: '必殺の大歓声', note: '必殺技・奥義に、光の筋と歓声' },
  { id: 'recover', name: '立て直しの励まし', note: '転んでも、立っても褒める' },
  { id: 'levelup', name: 'レベルアップの祝典', note: 'らっぱ・紙ふぶき・大きな字' },
  { id: 'boss', name: 'ボスの登場と撃破', note: '会えた事を褒め、倒せば花火' },
  { id: 'clear', name: 'クリアの大団円', note: '花火と紙ふぶきで、着いた事を褒める' },
  { id: 'fever', name: '満足タイム', note: '満足度が満ちると、約10秒の金色' },
];
const IDS = new Set(DOPA_ITEMS.map((i) => i.id));
// チュートリアルは、もともと褒める作り（src/tutorial.js）。言葉で褒める演出は重ねず、手ごたえだけを足す
const WORDY = new Set(['praise', 'count', 'ceremony', 'crowd', 'recover', 'levelup', 'boss', 'clear', 'fever', 'special']);

// ---- 設定（localStorage の zanact.dopa。{ on, off: [切った演出の id] }。無い・読めないときは、ノーマル） ----
const KEY = 'zanact.dopa';
let conf = null; // 読んだ値を覚えておく（毎コマ読むので）
function load() {
  if (conf) return conf;
  conf = { on: false, off: new Set() };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && typeof v === 'object') {
      conf.on = v.on === true;
      if (Array.isArray(v.off)) for (const id of v.off) if (IDS.has(id)) conf.off.add(id);
    }
  } catch { /* 読めなければノーマル */ }
  return conf;
}
function store() { try { localStorage.setItem(KEY, JSON.stringify({ on: conf.on, off: [...conf.off] })); } catch { /* 保存できなくても動かす */ } }
export const dopaOpt = {
  get on() { return load().on; },
  set on(v) { load().on = !!v; store(); },
  get label() { return `演出：${load().on ? 'ドパ' : 'ノーマル'}`; },
  has(id) { return !load().off.has(id); },
  set(id, v) { if (!IDS.has(id)) return; if (v) load().off.delete(id); else load().off.add(id); store(); },
  setAll(v) { load().off = new Set(v ? [] : IDS); store(); },
  // 設定の行の右に出す字（「17 / 19」）
  get count() { return `${DOPA_ITEMS.length - load().off.size} / ${DOPA_ITEMS.length}`; },
};
// 「ドパの内わけ」の行（題名の設定と、ポーズの両方で使う）。行が多いので、呼ぶ側は maxRows でスクロールさせる
export function dopaRows(back) {
  const lab = (it) => `${it.name}：${dopaOpt.has(it.id) ? 'あり' : 'なし'}`;
  const rows = DOPA_ITEMS.map((it) => ({ label: lab(it), sub: it.note, onPick: (r) => { dopaOpt.set(it.id, !dopaOpt.has(it.id)); r.label = lab(it); } }));
  const all = (v) => { dopaOpt.setAll(v); DOPA_ITEMS.forEach((it, i) => { rows[i].label = lab(it); }); };
  return [
    { label: 'もどる', onPick: back },
    { label: 'ぜんぶ入れる', onPick: () => all(true) },
    { label: 'ぜんぶ切る', onPick: () => all(false) },
    ...rows,
  ];
}
// メニューの置き方（幅が要るので、ふつうの設定より広い）。y は呼ぶ側で決める
export const DOPA_MENU = { w: 640, lineH: 44, maxRows: 8, nav: 'side' };

// ---- 上限（重くしないため） ----
const MAX = { world: 90, screen: 70, far: 64, nums: 14, pops: 3, souls: 8 };
const FEVER_SEC = 10;
const SND_CAP = 5, SND_RATE = 13; // 音の数：いっぺんに5つまで、1秒に13まで

// 段（0〜5）ごとの字の色
const TIER = ['#fff3c4', '#ffe27a', '#ffc23a', '#ff9d4a', '#ff8fc4', '#a8f4ff'];
const PAPER = ['#ffd84a', '#ff8fc4', '#7fe0ff', '#fff3c4', '#ff9d4a', '#b9a0ff'];
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
const penta = (n) => PENTA[n % 5] * 2 ** Math.floor(n / 5);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (k) => 1 - (1 - k) ** 3;
const DROP_PRI = 2; // この強さより弱い褒めは、前の褒めが読める間（HOLD）を待つ
const HOLD = 1.25;

// ---- 光の絵（はじめに1回だけ描いて、使い回す） ----
const sprites = new Map();
function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function sprite(kind, col) {
  const key = kind + col;
  let c = sprites.get(key);
  if (c) return c;
  if (kind === 'glow') {
    c = canvasOf(48, 48); const g = c.getContext('2d');
    const gr = g.createRadialGradient(24, 24, 1, 24, 24, 24);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.22, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
  } else if (kind === 'star') {
    c = canvasOf(96, 96); const g = c.getContext('2d');
    g.translate(48, 48);
    for (let i = 0; i < 4; i += 1) {
      const r = i % 2 ? 26 : 46;
      g.fillStyle = col; g.beginPath(); g.moveTo(0, -5); g.lineTo(r, 0); g.lineTo(0, 5); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, -2.4); g.lineTo(r * 0.7, 0); g.lineTo(0, 2.4); g.fill();
      g.rotate(Math.PI / 2);
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.fill();
  } else if (kind === 'rays') {
    // 後光（まわる光の筋）
    c = canvasOf(512, 512); const g = c.getContext('2d');
    const gr = g.createRadialGradient(256, 256, 30, 256, 256, 256);
    gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2, d = 0.13;
      g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a - d) * 256, 256 + Math.sin(a - d) * 256); g.lineTo(256 + Math.cos(a + d) * 256, 256 + Math.sin(a + d) * 256); g.fill();
    }
  } else if (kind === 'edge') {
    // 画面のふちの光（満足タイム）
    c = canvasOf(W / 4, H / 4); const g = c.getContext('2d');
    const w = W / 4, h = H / 4, d = 26;
    for (const [x0, y0, x1, y1, x, y, bw, bh] of [[0, 0, 0, d, 0, 0, w, d], [0, h, 0, h - d, 0, h - d, w, d], [0, 0, d, 0, 0, 0, d, h], [w, 0, w - d, 0, w - d, 0, d, h]]) {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x, y, bw, bh);
    }
  }
  sprites.set(key, c);
  return c;
}

// ---- ふち取りの字の絵（同じ字は1回だけ描いて、使い回す） ----
// ふち取りの字を毎コマ描き直すのが、演出の中でいちばん重い（README「ドパモード」の測った数字）。
// (x, y) は字の下の線。align は 'center'・'left'・'right'。fill に関数を渡すと、塗り（グラデーションなど）を作らせる（key で見分ける）
const TEXTS = new Map(), TEXT_MAX = 180;
let ruler = null; // 字の幅を測るだけの画面
function textImage(font, str, fill, lw, res, track, key) {
  const id = `${font}|${str}|${key || fill}|${lw}|${res}|${track}`;
  let t = TEXTS.get(id);
  if (t) { TEXTS.delete(id); TEXTS.set(id, t); return t; }
  const px = parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)[1]), pad = lw + 4, up = Math.ceil(px * 1.05) + pad, down = Math.ceil(px * 0.35) + pad;
  ruler = ruler || canvasOf(1, 1).getContext('2d'); ruler.font = font; tracking(ruler, track);
  const w = ruler.measureText(str).width;
  const c = canvasOf(Math.max(1, Math.ceil((w + pad * 2) * res)), Math.max(1, Math.ceil((up + down) * res))), g = c.getContext('2d');
  g.scale(res, res); g.translate(pad, up); g.font = font; tracking(g, track); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  outlined(g, str, 0, 0, typeof fill === 'function' ? fill(g) : fill, lw);
  t = { c, w, pad, up, h: up + down };
  // 書体がまだ届いていないときの絵は、ためておかない
  if (document.fonts?.check && !document.fonts.check(font, str)) return t;
  TEXTS.set(id, t);
  if (TEXTS.size > TEXT_MAX) TEXTS.delete(TEXTS.keys().next().value);
  return t;
}
function drawText(g, font, str, x, y, fill, lw, { align = 'center', res = 1, track = 0, key = '' } = {}) {
  if (!str) return 0;
  const t = textImage(font, str, fill, lw, res, track, key);
  g.drawImage(t.c, x - t.pad - (align === 'right' ? t.w : align === 'left' ? 0 : t.w / 2), y - t.up, t.c.width / res, t.c.height / res);
  return t.w;
}

// 遊びの画面1回ぶんのドパ。w はプレイ画面の世界（play.js）。all：内わけで切ってある演出も出す（見本。src/dopa-doctor.js）
export function createDopa(w, app, { all = false } = {}) {
  const fx = w.fx;
  const guru = charById('zannenin'); // 語り手は教祖（遊んでいるキャラが だれでも。チュートリアルと同じ）
  // 自前の乱数（ゲームの乱数の並びを変えない）
  let seed = (Date.now() ^ 0x5bd1e995) >>> 0 || 1;
  const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const pickOf = (a) => a[Math.floor(rnd() * a.length)];
  const has = (id) => !(w.tut && WORDY.has(id)) && (all || dopaOpt.has(id));

  // 文を引く：袋に入れて混ぜ、空になるまで同じ文を出さない（入れ直した先頭が、直前の文にもならない）
  const bags = new Map(), last = new Map();
  const draw1 = (key, list) => {
    let b = bags.get(key);
    if (!b || !b.length) {
      b = list.map((_, i) => i);
      for (let i = b.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
      if (b.length > 1 && b[b.length - 1] === last.get(key)) b.unshift(b.pop());
      bags.set(key, b);
    }
    const i = b.pop(); last.set(key, i);
    return list[i];
  };

  const S = {
    t: 0, heat: 0, idle: 0, joy: 0, joyMax: 100, fever: 0, feverN: 0,
    count: 0, countPop: 0, nextCer: 0,
    steps: 0, dist: 0, nextWalk: 2, stepNote: 0, jumps: 0, kills: 0, standT: 0, nextStand: 2.4,
    airT: 0, coinN: 0, coinT: 9, killN: 0, killT: 9, hits: 0, popT: 0, hurt: false, hurtT: 0, comboSeen: 0, comboName: '', comboPop: 0,
    chatT: 0, tokens: SND_CAP, beatT: 0, rainT: 0, rainAcc: 0, burstT: 0, bursts: 0, rays: 0, raysCol: 'rgba(255,216,74,0.5)', raysA: 0, coinPing: 0, seen: new Set(),
  };
  const world = [], screen = [], papers = [], far = [], nums = [], pops = [], souls = [];
  let cur = null;               // いま頭の上に出ている褒め { big, sub, pri, t, tier }
  let banner = null; const queue = []; // 舞台の奥の、大きな字
  let prev = null;              // 前のコマの自機のようす

  const tier = () => (S.fever > 0 ? 5 : Math.min(5, Math.floor(S.heat / 17)));
  const sx = (x) => (x - w.camX) * Z, sy = (y) => (y - w.camY) * Z;

  // ---- 音（いっぺんに鳴る数と、1秒あたりの数を絞る） ----
  const snd = (name, vol = 1, rate = 1) => {
    if (S.tokens < 1) return false;
    S.tokens -= 1;
    app.audio.sfx(name, { vol, rate: clamp(rate, 0.3, 4) });
    return true;
  };

  // ---- 光の安全：画面全体の光を、1秒に3回まで・濃さ・長さに上限をつけて通す ----
  const flashes = [];
  const flash0 = fx.flash;
  fx.flash = (color = '#fff', alpha = 0.6, dur = 0.2) => {
    while (flashes.length && S.t - flashes[0] >= 1) flashes.shift();
    if (flashes.length >= 3) return;
    flashes.push(S.t);
    const dark = color === '#000'; // 暗くするほう（やり直しの暗転）は、濃さをそのまま通す
    flash0.call(fx, color, dark ? alpha : Math.min(alpha, 0.5), dark ? dur : Math.min(dur, 0.45));
  };
  // ドパが自分から光らせるのは、前の光から 0.8秒 空いているときだけ
  const glowFlash = (color, alpha, dur) => { if (!flashes.length || S.t - flashes[flashes.length - 1] >= 0.8) fx.flash(color, alpha, dur); };

  // ---- 粒 ----
  const put = (list, max, o) => { if (list.length >= max) return; o.t = 0; list.push(o); };
  const glow = (x, y, vx, vy, size, life, col, o) => put(world, MAX.world, { k: 'glow', x, y, vx, vy, size, life, col, drag: 0.9, g: 0, ...o });
  function sparkle(x, y, n, v, cols, o = {}) {
    for (let i = 0; i < n; i += 1) {
      const a = rnd() * Math.PI * 2, s = v * (0.35 + rnd() * 0.85);
      glow(x, y, Math.cos(a) * s, Math.sin(a) * s, 12 + rnd() * 16, 0.3 + rnd() * 0.35, cols[i % cols.length], o);
    }
  }
  const star = (x, y, size, life, col, rot = rnd() * 1.5) => put(world, MAX.world, { k: 'star', x, y, vx: 0, vy: 0, size, life, col, rot, drag: 1, g: 0 });
  const ring = (x, y, r, life, col, flat = 1) => put(world, MAX.world, { k: 'ring', x, y, vx: 0, vy: 0, size: r, life, col, flat, drag: 1, g: 0 });
  // 紙ふぶき：その場から噴き上がる（世界の座標）
  function confetti(x, y, n, v = 420) {
    for (let i = 0; i < n; i += 1) {
      const a = -Math.PI / 2 + (rnd() - 0.5) * 2.2, s = v * (0.45 + rnd() * 0.8);
      put(world, MAX.world, { k: 'paper', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: 6 + rnd() * 5, life: 0.8 + rnd() * 0.5, col: pickOf(PAPER), rot: rnd() * 6, spin: (rnd() - 0.5) * 16, drag: 0.965, g: 900 });
    }
  }
  // 舞台の奥の花火
  function burst(x = 150 + rnd() * (W - 300), y = 90 + rnd() * 220, power = 1) {
    const c1 = pickOf(PAPER), c2 = pickOf(PAPER), n = 20;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.1, s = (i % 2 ? 330 : 200) * power;
      put(far, MAX.far, { k: 'glow', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: 26 + rnd() * 16, life: 0.9 + rnd() * 0.4, col: i % 2 ? c1 : c2, drag: 0.955, g: 90 });
    }
    put(far, MAX.far, { k: 'glow', x, y, vx: 0, vy: 0, size: 260 * power, life: 0.3, col: c1, drag: 1, g: 0 });
    snd('dp_drum', 0.22, 1.5);
  }
  const fireworks = (n) => { S.bursts = Math.max(S.bursts, n); S.burstT = 0; };
  const rain = (sec) => { S.rainT = Math.max(S.rainT, sec); };
  const rays = (sec, col) => { S.rays = Math.max(S.rays, sec); if (col) S.raysCol = col; };

  // ---- 褒める ----
  const warm = (heat, joy = heat) => {
    S.heat = clamp(S.heat + heat, 0, 100); S.idle = 0;
    if (has('fever') && S.fever <= 0) S.joy = Math.min(S.joyMax, S.joy + joy);
  };
  function counted(n = 1) {
    if (w.tut) return;
    S.count += n; S.countPop = 0.22;
    if (!has('ceremony')) return;
    // 節目：いちどに いくつもまたいだら、いちばん大きい節目だけを祝う
    let hit = null;
    for (;;) {
      const c = CEREMONY[S.nextCer];
      const at = c ? c[0] : (CEREMONY[CEREMONY.length - 1][0] + 1000 * (S.nextCer - CEREMONY.length + 1));
      if (S.count < at) break;
      hit = c ? c.slice(1) : CEREMONY_MORE.map((s) => s.replace('{n}', at));
      S.nextCer += 1;
    }
    if (hit) show({ kind: 'ceremony', big: hit[0], sub: hit[1], note: hit[2], stamp: true, pri: 2 });
  }
  const bang = (t) => '！'.repeat(t >= 4 ? 3 : t >= 2 ? 2 : 1);
  // key：何をしたか。pri：強さ（強い褒めは、前の褒めに割りこむ）。n：COUNTED の数
  function praise(key, pri = 1, n = 0) {
    if (!has('praise') || w.cleared || w.survival?.praise) return false; // 生き残り戦の「突破！」と、字を重ねない
    const p = w.player;
    if (p.dead || w.cutin.active || (banner && !banner.low)) return false; // 大きな字が出ている間は、そちらに ゆずる
    if (cur && !(pri > cur.pri && cur.t > 0.3) && !(cur.t > (pri >= DROP_PRI ? 0.7 : HOLD))) return false;
    const t = tier();
    let [big, sub] = n ? draw1(`n:${key}`, COUNTED[key]).map((s) => s.replaceAll('{n}', n)) : draw1(key, ACT[key]);
    if (t >= 3 && pri < 4 && rnd() < 0.3) sub = draw1('hype', HYPE);
    cur = { big: big + bang(t), sub, pri, t: 0, tier: t };
    counted(1);
    snd('dp_praise', 0.4 + t * 0.04, penta(t) * 0.9);
    return true;
  }
  // 当てた所に、ぽんと出る短い褒め言葉
  function pop(x, y) {
    if (!has('praise') || pops.length >= MAX.pops || S.popT > 0) return;
    const t = tier();
    S.popT = 0.36; S.popN = (S.popN || 0) + 1;
    // 左・右・まん中へ順に散らす。大きな字が出ている間は、その下へ
    let py = y - 50 - (S.popN % 3) * 34;
    if (banner && !banner.low) py = Math.max(py, w.camY + 330 / Z);
    pops.push({ x: clamp(x + [-90, 90, 0][S.popN % 3] + (rnd() - 0.5) * 30, w.camX + 150, w.camX + W / Z - 150), y: py, str: draw1(`w${t}`, WORDS[t]) + (t >= 3 ? '！！' : '！'), size: 26 + t * 5, col: TIER[t], rot: (rnd() - 0.5) * 0.22, t: 0, life: 0.85 });
    counted(1);
  }
  function crowd(kind, n = 2, force = false) {
    if (!has('crowd') || !w.danmaku || (!force && S.chatT > 0)) return;
    S.chatT = force ? 0.5 : 1.5;
    // 同じ文が続かないように、袋から引いた文だけを渡す
    const list = []; for (let i = 0; i < Math.min(n, CHAT[kind].length); i += 1) list.push(draw1(`c:${kind}`, CHAT[kind]));
    w.danmaku.say(list, list.length, 1.3);
    counted(list.length);
  }
  // ---- 大きな字（舞台の奥。1つずつ出す） ----
  function show(b) {
    b.t = 0; b.life = b.life || 2.7;
    if (b.kind === 'clear') { queue.length = 0; banner = b; return; }
    if (queue.length >= 2) { const i = queue.findIndex((q) => q.pri < b.pri); if (i < 0) return; queue.splice(i, 1); }
    queue.push(b); queue.sort((x, y) => y.pri - x.pri);
  }
  const bannerFree = () => !(w.bossBanner > 0) && !(w.introT > 0) && !(w.msg && w.msg.t > 0) && !w.cutin.active && !w.player.dead && !w.cleared && w.player.state !== 'special' && !(w.survival && (w.survival.banner > 0 || w.survival.praise));
  // 大きな字が出た瞬間の、音と光
  function openBanner(b) {
    if (cur && !b.low) cur.t = Math.max(cur.t, 1.65); // 頭の上の褒めは、すぐ引っこめる
    const v = { ceremony: ['combo10', 'combo20', 'combo30'], fever: ['combo50', 'combo30'], levelup: null, combo: null }[b.kind];
    if (v) say(guru, pickOf(v), { polite: true });
    if (b.kind === 'combo') { snd('dp_combo', 0.75, 1 + Math.min(0.5, b.step * 0.06)); rays(1.4); return; }
    rays(b.life, b.kind === 'levelup' ? 'rgba(160,240,255,0.5)' : 'rgba(255,216,74,0.55)');
    rain(1.2);
    if (b.kind === 'fever') { snd('dp_fever', 0.9); glowFlash('#ffe9a0', 0.24, 0.35); fireworks(3); return; }
    snd('dp_fanfare', 0.8); snd('dp_clap', 0.6);
    if (b.kind === 'ceremony') { fireworks(2); glowFlash('#fff3c4', 0.22, 0.3); crowd('ceremony', 5, true); }
  }
  function startFever() {
    S.fever = FEVER_SEC; S.feverN += 1; S.joy = 0; S.joyMax = 100 + Math.min(80, S.feverN * 25); S.beatT = 0;
    const [big, sub, note] = draw1('fever', FEVER);
    show({ kind: 'fever', big: big + '！！', sub, note, pri: 3 });
    crowd('fever', 8, true);
  }

  // 字の出ている所（画面の座標）に重なるコメントを、薄くする。コメントごとに、なめらかに変える
  let zones = [];
  const fade = (c) => {
    const cw = c.w || c.text.length * c.size, h = c.size * 0.6;
    const over = zones.some((z) => c.x < z.x1 && c.x + cw > z.x0 && c.y - h < z.y1 && c.y + h > z.y0);
    c.dp = (c.dp ?? 1) + clamp((over ? 0.14 : 1) - (c.dp ?? 1), -0.12, 0.06);
    return c.dp;
  };
  // 流れるコメント1つ（danmaku.js から呼ばれる）。数が多いので、作り置きの字の絵で描く
  const flow = (g, c) => {
    g.globalAlpha = 0.9 * fade(c);
    drawText(g, `900 ${c.size}px ${BODY}`, c.text, c.x, c.y + c.size * 0.37, c.color, Math.max(4, c.size * 0.16), { align: 'left' });
  };

  const api = {
    flowDrawn: false,
    // ---- 毎コマ（止め・カットインの間も呼ばれる） ----
    tick(dt) {
      const p = w.player;
      S.t += dt; S.idle += dt;
      S.tokens = Math.min(SND_CAP, S.tokens + SND_RATE * dt);
      S.popT -= dt; S.chatT -= dt; S.coinT += dt; S.killT += dt; S.countPop -= dt; S.comboPop -= dt; S.coinPing -= dt;
      S.heat = Math.max(0, S.heat - dt * (S.idle > 1.6 ? 6 : 1.4));
      const raysOn = S.rays > 0 || S.fever > 0;
      S.rays -= dt; S.raysA += ((raysOn ? 1 : 0) - S.raysA) * Math.min(1, dt * 6);
      if (!w.cutin.active) { if (cur) { cur.t += dt; if (cur.t > 1.9) cur = null; } }
      for (const list of [world, screen, papers, far]) stepParts(list, dt);
      stepSimple(nums, dt); stepSimple(pops, dt);
      for (const n of nums) { n.x += n.vx * dt; n.y += n.vy * dt; n.vy += 700 * dt; }
      for (const o of pops) o.y -= 34 * dt;
      for (let i = souls.length - 1; i >= 0; i -= 1) {
        const s = souls[i]; s.t += dt;
        if (s.t < 0.24) { s.x = s.e.x; s.y = s.e.y; } else s.y -= (70 + s.t * 90) * dt;
        if (s.t > s.life) souls.splice(i, 1);
      }
      // 大きな字の順番
      if (banner) { banner.t += dt; stampStep(banner); if (banner.t > banner.life || (w.cleared && banner.kind !== 'clear')) banner = null; }
      if (!banner && queue.length && bannerFree()) { banner = queue.shift(); openBanner(banner); }
      if (w.cleared) queue.length = 0;
      // 花火・紙ふぶき（少しずつ出す）
      if (S.bursts > 0) { S.burstT -= dt; if (S.burstT <= 0) { S.burstT = 0.32 + rnd() * 0.12; S.bursts -= 1; burst(); } }
      if (S.rainT > 0) {
        S.rainT -= dt; S.rainAcc += dt * 34;
        while (S.rainAcc >= 1) { S.rainAcc -= 1; put(papers, MAX.screen, { k: 'paper', x: rnd() * W, y: -16, vx: (rnd() - 0.5) * 90, vy: 210 + rnd() * 190, size: 8 + rnd() * 6, life: 2.4, col: pickOf(PAPER), rot: rnd() * 6, spin: (rnd() - 0.5) * 10, drag: 1, g: 0 }); }
      }
      // 満足タイム
      if (S.fever > 0) {
        if (!has('fever')) S.fever = 0;
        else {
          S.fever -= dt; S.beatT -= dt;
          if (S.beatT <= 0) { S.beatT = 0.46; snd('dp_beat', 0.34); }
          if (!p.dead && rnd() < dt * 26) glow(p.x + (rnd() - 0.5) * 120 * p.k, p.y - rnd() * 190 * p.k, (rnd() - 0.5) * 40, -120 - rnd() * 120, 16 + rnd() * 16, 0.6, pickOf(['#ffd84a', '#fff3c4', '#ff9fd6']), { drag: 1 });
        }
      } else if (S.joy >= S.joyMax && has('fever') && !p.dead && !w.cleared && !w.cutin.active) startFever();
      // カットインの間は、前のようすも そのままにしておく（必殺技はカットインと同じコマで始まるので、明けてから「技に入った」と分かるように）
      if (w.cutin.active) return;
      watch(p, dt);
      prev = { x: p.x, vy: p.vy, ground: p.onGround, state: p.state, hp: p.hp, jumps: p.jumps, dead: p.dead, spec: p.spec, shots: w.shots.length, crouch: p.crouch };
    },

    // ---- 当たり ----
    // 傷の数字（enemies.js）。描くのを引き受けたら true（ふだんの数字は出さない）
    number(x, y, dmg, spec) {
      if (!has('numbers')) return false;
      const c = w.combo, big = !!spec.heavy;
      if (nums.length >= MAX.nums) nums.shift();
      nums.push({ x: x + (rnd() - 0.5) * 40, y: y - 26, vx: (spec.dir || 1) * (20 + rnd() * 90), vy: -270 - rnd() * 80, str: String(dmg) + (big ? '！' : ''), size: Math.min(big ? 84 : 62, 30 + Math.min(24, c * 0.7) + (big ? 24 : 0) + (S.fever > 0 ? 6 : 0)), col: big ? '#ffd84a' : TIER[Math.min(5, Math.floor(c / 10))], t: 0, life: 0.72 });
      return true;
    },
    // 1体に当たった（play/combat.js の hitEnemies）
    hit(e, spec) {
      const quiet = !!(spec.quiet || spec.noCombo);
      const b = e.box(), p = w.player;
      const x = b.x + b.w / 2 - Math.sign(b.x + b.w / 2 - p.x) * Math.min(b.w * 0.3, 40), y = clamp(p.y - 90 * p.k, b.y + 10, Math.max(b.y + 10, b.y + b.h - 10));
      const px = spec.shot || spec.special ? b.x + b.w / 2 : x, py = spec.shot || spec.special ? b.y + b.h / 2 : y;
      warm(quiet ? 0.4 : 2.2, quiet ? 0.3 : 1.3);
      const t = tier();
      if (has('hit') && !(quiet && rnd() > 0.3)) {
        const cols = t >= 3 ? ['#ffd84a', '#ff9fd6', '#7fe0ff'] : ['#ffd84a', '#fff3c4'];
        sparkle(px, py, spec.heavy ? 10 : 4 + Math.min(3, t), spec.heavy ? 620 : 420, cols);
        star(px, py, spec.heavy ? 230 : 120 + t * 14, spec.heavy ? 0.22 : 0.15, spec.heavy ? '#ffd84a' : TIER[t]);
        if (spec.heavy) ring(px, py, 170, 0.28, '#ffe9a0');
      }
      if (has('hitsound') && !quiet) {
        // 連撃2つごとに、五音の音階を1つ上がる。3オクターブ目からは、上のほうを行き来する
        const s = Math.floor(w.combo / 2), n = s < 13 ? s : 9 + (s % 5);
        snd('dp_hit', 0.55, penta(n) * 0.75);
        if (spec.heavy) snd('dp_thud', 0.7, 0.9 + rnd() * 0.1);
      }
      if (quiet) return;
      S.hits += 1;
      if (!e.dead && !spec.special) pop(px, py); // 倒した敵には、お礼の字が出る（重ねない）
      // 転んだあと、最初に当てた：立て直しを褒める
      if (S.hurt && has('recover') && S.t - S.hurtT > 0.25) {
        S.hurt = false; praise('recover', 5); crowd('recover', 3, true); snd('dp_rise', 0.7);
        ring(p.x, p.y - 80 * p.k, 200, 0.45, '#9dffb0'); sparkle(p.x, p.y - 80 * p.k, 12, 380, ['#9dffb0', '#fff3c4']);
      } else if (spec.heavy) praise('heavy', 2);
      else if (!spec.special) praise('hit', S.hits === 1 ? 3 : 1);
      crowd('hit', 1);
    },
    // 連撃の合いの手（キャラごとの言葉）。頭の上の褒めとして出すのを引き受けたら true
    comboWord(c, word) {
      if (!has('praise') || w.cutin.active || (banner && !banner.low)) return has('praise');
      const m = COMBO.filter(([n]) => n <= c).pop();
      cur = { big: word + (w.player.char.fx.comboMark ?? bang(tier())), sub: m ? m[2] : draw1('hype', HYPE), pri: 4, t: 0, tier: Math.max(1, tier()) };
      counted(1);
      return true;
    },
    // 攻撃1回ぶんの手ごたえ。n：当たった数。止めは、足しても 0.12秒まで（操作が遅れて感じないように）
    impact(n, spec) {
      if (!has('hit') || spec.ultimate) return;
      w.hitstop = Math.max(w.hitstop, spec.heavy ? 0.115 : 0.06);
      fx.shake(spec.heavy ? 11 : 4.5 + Math.min(2, n - 1), spec.heavy ? 0.2 : 0.13);
      fx.punch = Math.max(fx.punch, spec.heavy ? 0.06 : 0.012);
    },
    // ---- 倒した ----
    kill(e) {
      const boss = e.isBoss, x = e.x, y = e.y - e.h / 2;
      S.kills += 1; S.killN = S.killT < 1.3 ? S.killN + 1 : 1; S.killT = 0;
      warm(boss ? 40 : 7, boss ? 30 : 5);
      if (has('kill')) {
        confetti(x, y, boss ? 34 : 10, boss ? 700 : 460);
        ring(x, y, boss ? 420 : 150, 0.4, '#ffd84a'); star(x, y, boss ? 460 : 200, 0.26, '#fff3c4');
        snd('dp_kill', 0.6, 0.9 * penta(Math.min(7, S.killN - 1)));
      }
      if (has('soul') && !e.def.rival && souls.length < MAX.souls) souls.push({ e, x, y: e.y, h: e.h, sheet: e.drawSelf ? null : e.def.sheet, frame: e.frame, scale: e.scale, flip: e.facing > 0, str: draw1(boss ? 'tb' : 'th', boss ? THANKS_BOSS : THANKS), t: 0, life: boss ? 2.6 : 1.5, boss });
      if (boss) {
        if (has('boss')) {
          const [big, sub, note] = draw1('bosskill', BOSSKILL);
          show({ kind: 'boss', big: big + '！！', sub, note, stamp: true, pri: 4, life: 3 });
          fireworks(6); rain(3); rays(3); counted(88); crowd('bosskill', 10, true);
          app.audio.sfx('cheer', { vol: 0.7 });
        }
        return;
      }
      if (S.killN >= 2) { praise('multi', 3, S.killN); crowd('multi', 3); } else if (S.kills % 10 === 0) praise('kill', 3, S.kills); else praise('kill', 2);
      if (S.killN < 2) crowd('kill', 1);
    },
    // ---- 拾う ----
    // 金貨。音を引き受けたら true（ふだんの金貨の音は鳴らさない）
    coin(it) {
      S.coinN = S.coinT < 0.9 ? S.coinN + 1 : 1; S.coinT = 0;
      warm(0.8, 0.5);
      if (has('coinshow')) {
        star(it.x, it.y, 90, 0.18, '#ffd84a');
        put(screen, MAX.screen, { k: 'coin', x: sx(it.x), y: sy(it.y), x0: sx(it.x), y0: sy(it.y), vx: 0, vy: 0, size: 15, life: 0.5 + rnd() * 0.1, bend: (rnd() - 0.5) * 260, col: '#ffd84a', drag: 1, g: 0, end: () => { S.coinPing = 0.16; } });
      }
      if (S.coinN >= 5 && S.coinN % 5 === 0) praise('coin', 2, S.coinN); else praise('coin', 1);
      crowd('coin', 1);
      if (!has('coins')) return false;
      const n = S.coinN - 1, k = n < 12 ? n : 8 + (n % 5);
      snd('dp_coin', 0.6, 0.8 * penta(k));
      return true;
    },
    pickup(it) { if (it.type === 'coin') return; warm(4); praise(it.type === 'ramen' || it.type === 'tea' ? 'food' : 'pick', 3); if (has('coinshow')) { sparkle(it.x, it.y, 10, 320, ['#9dffb0', '#ffd84a', '#ff8fc4']); star(it.x, it.y, 170, 0.24, '#fff3c4'); } },
    // 小さな出来事（中間地点・宝箱・金の印・壊した壁・消した弾）
    event(key) {
      warm(key === 'parry' || key === 'break' ? 1 : 8);
      if (key === 'learn') { if (has('levelup')) show({ kind: 'levelup', big: LEARN[0] + '！', sub: LEARN[1], note: LEARN[2], pri: 3 }); return; }
      praise(key, key === 'parry' ? 1 : key === 'break' ? 2 : 4);
      if (key === 'checkpoint' && has('praise')) { const p = w.player; confetti(p.x, p.y - 60, 18); snd('dp_clap', 0.6); crowd('recover', 2); }
    },
    levelup() {
      warm(12);
      if (!has('levelup')) return;
      const [big, sub, note] = draw1('levelup', LEVELUP);
      show({ kind: 'levelup', big: big + '！', sub, note, pri: 3 });
      const p = w.player; confetti(p.x, p.y - 90 * p.k, 24, 560); star(p.x, p.y - 90 * p.k, 320, 0.3, '#a8f4ff'); crowd('levelup', 4, true);
    },
    bossIntro() {
      if (!has('boss')) return;
      warm(20, 10);
      const [big, sub, note] = draw1('boss', BOSS);
      show({ kind: 'bossintro', big: big + '！', sub, note, pri: 3, life: 2.4 });
      crowd('boss', 5, true);
    },
    hush() { cur = null; }, // 頭の上の褒めを、すぐ消す（生き残り戦の「突破！」「延長戦」の字が出るとき）
    get bannerOn() { return !!banner; }, // 大きな字を出しているか（生き残り戦の波の字が、よけて出る）
    clear() {
      cur = null;
      if (S.fever > 0) S.fever = Math.min(S.fever, 0.4);
      if (!has('clear')) return;
      const [big, sub, note] = draw1('clear', CLEAR);
      show({ kind: 'clear', big: big + '！！', sub, note, low: true, pri: 9, life: 2.6 });
      fireworks(6); rain(2.6); rays(2.6); counted(88); crowd('clear', 10, true);
      snd('dp_fanfare', 0.6); snd('dp_clap', 0.8); app.audio.sfx('cheer', { vol: 0.6 });
    },

    // ---- 描く ----
    // 舞台の奥（背景のすぐ上、足場の下）：後光・花火
    drawFar(g) {
      if (S.raysA > 0.02) {
        const p = w.player, f = S.fever > 0;
        // 後光は、満足タイムでは自機の うしろ、大きな字のときは 字の うしろ
        const x = f || !banner || banner.low ? clamp(sx(p.x), 0, W) : W / 2, y = f || !banner || banner.low ? clamp(sy(p.y - 90 * p.k), 60, H) : 200;
        const im = sprite('rays', S.raysCol);
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = S.raysA * (f ? 0.5 : 0.42);
        g.translate(x, y); g.rotate(S.t * 0.35); g.drawImage(im, -900, -900, 1800, 1800);
        g.restore();
      }
      drawParts(g, far, 1);
    },
    // 敵・自機の うしろ（世界の座標で呼ばれる）：大きな字・褒め・昇る敵
    drawBack(g) {
      zones = [];
      if (banner && !banner.low) zones.push({ x0: 250, x1: 1060, y0: 116, y1: 280 });
      else if (cur && cur.half) zones.push({ x0: cur.x - cur.half, x1: cur.x + cur.half, y0: cur.y - 60, y1: cur.y + 40 });
      g.save();
      g.translate(w.camX, w.camY); g.scale(1 / Z, 1 / Z); // 画面の座標に戻す
      // 弾幕コメントも、ドパの間は ここ（敵・弾の うしろ）に描く。大きな字に重なる物は薄くする。配信風のコメント欄は、ふだんどおり手前
      api.flowDrawn = !w.danmaku.chatBox({});
      if (api.flowDrawn) w.danmaku.draw(g, { flow });
      drawParts(g, papers, 1); // 降る紙ふぶき（弾と見まちがえないように、弾・敵より奥）
      if (banner && !banner.low && banner.kind !== 'boss') drawBanner(g, banner);
      if (cur && !w.player.dead) drawPraise(g);
      g.restore();
      for (const s of souls) drawSoul(g, s);
    },
    // 敵・自機より手前、弾より奥（世界の座標）：粒・傷の数字・短い褒め言葉
    drawMid(g) {
      // ボスを倒した知らせだけは、倒れていくボスの手前に出す（弾よりは奥）
      if (banner && banner.kind === 'boss') { g.save(); g.translate(w.camX, w.camY); g.scale(1 / Z, 1 / Z); drawBanner(g, banner); g.restore(); }
      drawParts(g, world, 1 / Z);
      for (const o of pops) {
        const k = o.t / o.life, s = (o.size / 40 / Z) * (1 + Math.max(0, 0.12 - o.t) * 5);
        g.save(); g.globalAlpha = Math.min(1, (1 - k) * 3); g.translate(o.x, o.y); g.rotate(o.rot); g.scale(s, s);
        drawText(g, `400 40px ${POP}`, o.str, 0, 0, o.col, 9); g.restore();
      }
      for (const o of nums) {
        const k = o.t / o.life, s = (o.size / 60 / Z) * 1.15 * (1 + Math.max(0, 0.1 - o.t) * 7);
        g.save(); g.globalAlpha = Math.min(1, (1 - k) * 3); g.translate(o.x, o.y); g.scale(s, s);
        drawText(g, `400 60px ${HIT}`, o.str, 0, 0, o.col, 13, { res: 1.4 }); g.restore();
      }
    },
    // 画面の手前：ふちの光・札・飛ぶ金貨
    drawHud(g) {
      if (S.fever > 0) {
        g.save(); g.globalCompositeOperation = 'lighter';
        g.globalAlpha = Math.min(1, S.fever / 0.6, (FEVER_SEC - S.fever) / 0.3) * (0.6 + Math.sin(S.t * 5) * 0.12); // ゆっくりした脈（1秒に1回より遅い）
        const im = sprite('edge', 'rgba(255,196,60,0.75)'), d = 26, iw = W / 4, ih = H / 4; // 光るのは四辺だけなので、まん中は描かない
        for (const [x, y, bw, bh] of [[0, 0, iw, d], [0, ih - d, iw, d], [0, d, d, ih - d * 2], [iw - d, d, d, ih - d * 2]]) g.drawImage(im, x, y, bw, bh, x * 4, y * 4, bw * 4, bh * 4);
        g.restore();
      }
      drawParts(g, screen, 1);
      if (has('count')) drawCard(g);
      if (banner && banner.low) drawBanner(g, banner);
      if (S.coinPing > 0 && has('coinshow')) { const s = 120 * (S.coinPing / 0.16); g.save(); g.globalCompositeOperation = 'lighter'; g.drawImage(sprite('star', '#ffd84a'), COIN_TO.x - s / 2, COIN_TO.y - s / 2, s, s); g.restore(); }
    },
    // 連撃の看板。描くのを引き受けたら true（ふだんの表示は出さない）
    combo(g) {
      if (!has('combo')) return false;
      const c = w.combo, t = Math.min(5, Math.floor(c / 12)), k = Math.min(1, w.comboT / 0.4);
      const size = 88 + Math.min(44, c * 0.9), pop = 1 + Math.max(0, w.comboT - 2.22) * 2.4;
      const y = 190 + (size - 88) * 0.75, x = W - 120, col = TIER[t];
      g.save(); g.globalAlpha = k; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.strokeStyle = '#151217';
      if (c >= 10) { const r = 210 + t * 26; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k * 0.55; g.translate(x - size * 0.45, y - size * 0.36); g.rotate(-S.t * 0.5); g.drawImage(sprite('rays', 'rgba(255,190,80,0.55)'), -r / 2, -r / 2, r, r); g.restore(); }
      g.textAlign = 'right';
      g.save(); g.translate(x, y); g.rotate(-0.04); g.scale((size / 88) * pop, (size / 88) * pop);
      const paint = (gg) => { const cg = gg.createLinearGradient(0, -64, 0, 0); cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.55, col); cg.addColorStop(1, t >= 4 ? '#ff5fa8' : '#d4902c'); return cg; };
      drawText(g, `400 88px ${HIT}`, String(c), 0, 0, paint, 10, { align: 'right', res: 1.4, key: `combo${t}` }); g.restore();
      drawText(g, `400 30px ${POP}`, '連撃', W - 44, y - 2, col, 6, { align: 'right' });
      g.fillStyle = 'rgba(21,18,23,0.7)'; g.fillRect(W - 220, y + 10, 196, 7); g.fillStyle = col; g.fillRect(W - 220, y + 10, 196 * Math.min(1, w.comboT / 2.4), 7);
      if (S.comboName && c >= 5) {
        const s = 1 + Math.max(0, S.comboPop) * 2;
        g.translate(W - 24, y + 48); g.scale(s, s);
        drawText(g, `400 28px ${POP}`, S.comboName, 0, 0, col, 7, { align: 'right' });
      }
      g.restore();
      return true;
    },
    destroy() { fx.flash = flash0; world.length = 0; screen.length = 0; papers.length = 0; far.length = 0; },
    cardBox,
    // 検査・計測用
    get state() { return { ...S, tier: tier(), cur, banner, queue: queue.length, parts: world.length + screen.length + papers.length + far.length }; },
    boost(o) { Object.assign(S, o); },
  };

  const COIN_TO = { x: W - 76, y: 36 };

  // ---- 自機のようすを見て、した事を褒める ----
  function watch(p, dt) {
    if (!prev) return;
    if (p.dead) { cur = null; S.standT = 0; return; }
    if (prev.dead) {
      // 戻ってきた
      S.hurt = false; warm(6);
      if (has('recover')) { praise('back', 6); crowd('recover', 5, true); snd('dp_rise', 0.8); confetti(p.x, p.y - 80 * p.k, 18); }
      return;
    }
    if (w.cleared) return;
    // 傷を受けた：転び方を褒める
    if (p.hp < prev.hp && p.state === 'hurt' && prev.state !== 'hurt') {
      warm(3, 4); S.hurt = true; S.hurtT = S.t;
      if (has('recover')) { praise('hurt', 5); crowd('hurt', 3, true); }
    }
    // 必殺技・奥義・お茶
    const casting = (st) => st === 'special' || st === 'tea'; // お茶だけは、別の状態になる（player.js の startSpecial）
    if (casting(p.state) && !casting(prev.state)) {
      warm(8); S.wasSpec = p.spec;
      if (has('special') && p.spec !== 'tea') { rays(p.spec === 'ultimate' ? 3 : 1.6); crowd('special', p.spec === 'ultimate' ? 8 : 4, true); app.audio.sfx('cheer', { vol: p.spec === 'ultimate' ? 0.55 : 0.3 }); }
    }
    if (casting(prev.state) && !casting(p.state)) {
      if (S.wasSpec === 'tea') praise('tea', 4);
      else if (S.wasSpec === 'ultimate' && has('special')) { const [big, sub, note] = draw1('ult', ULTIMATE); show({ kind: 'special', big: big + '！！', sub, note, stamp: true, pri: 3 }); rain(2); fireworks(3); counted(8); } else if (has('special')) { praise('special', 4); confetti(p.x, p.y - 80 * p.k, 16); }
      S.wasSpec = null;
    }
    // 連撃の節目
    const c = w.combo;
    if (c < S.comboSeen) { if (S.comboSeen >= 15 && c === 0) praise('comboend', 1); S.comboSeen = 0; S.comboName = ''; }
    if (c > S.comboSeen) {
      COMBO.forEach(([n, name, sub], i) => {
        if (n <= S.comboSeen || n > c) return;
        S.comboName = name; S.comboPop = 0.22;
        if (!has('combo') || w.tut) return;
        const p2 = w.player; ring(p2.x, p2.y - 80 * p2.k, 180 + i * 18, 0.4, TIER[Math.min(5, i)]);
        if (n >= 20) show({ kind: 'combo', big: `${n}連撃`, sub, note: `ただいまの格付け：${name}`, step: i, pri: 1, life: 2 });
        else snd('dp_combo', 0.6, 1 + i * 0.06);
        crowd('combo', n >= 30 ? 7 : 3, true);
      });
      S.comboSeen = c;
    }
    const moved = Math.abs(p.x - prev.x);
    // 跳ぶ・着く
    const foot = (n, v, col) => { for (let i = 0; i < n; i += 1) glow(p.x + (rnd() - 0.5) * 50 * p.k, p.y - 4, (i % 2 ? 1 : -1) * v * (0.4 + rnd()), -30 - rnd() * 90, 12 + rnd() * 12, 0.35, col); };
    if (p.jumps > prev.jumps) {
      warm(1); S.jumps += 1; praise('air2', 2);
      if (has('steps')) { ring(p.x, p.y, 90, 0.3, '#a8f4ff', 0.35); sparkle(p.x, p.y, 6, 260, ['#a8f4ff', '#fff3c4']); snd('dp_step', 0.8, 2.25); }
    } else if (prev.ground && !p.onGround && p.vy < -200 && p.state !== 'hurt') { // 当たって浮いたのは、跳んだうちに入れない
      warm(0.6); S.jumps += 1;
      if (S.jumps % 25 === 0) praise('jump', 3, S.jumps); else if (S.jumps < 3 || S.jumps % 2) praise('jump', S.jumps === 1 ? 3 : 1);
      if (S.jumps % 4 === 1) crowd('jump', 1);
      if (has('steps')) { ring(p.x, p.y, 80, 0.26, '#ffe9a0', 0.3); foot(5, 160, '#ffd84a'); snd('dp_step', 0.8, 1.5); }
    }
    if (!p.onGround) S.airT += dt;
    else {
      if (S.airT > 0.3) {
        if (S.airT > 0.7) praise('land', 1);
        if (has('steps')) { ring(p.x, p.y, 70 + Math.min(70, S.airT * 60), 0.3, '#fff3c4', 0.28); foot(6, 260, '#fff3c4'); snd('dp_thud', 0.28, 1.2); }
      }
      S.airT = 0;
    }
    // ダッシュ
    if (p.state === 'dash') {
      if (prev.state !== 'dash') { warm(1); praise('dash', 1); if (has('steps')) snd('dp_step', 0.7, 3); }
      if (has('steps')) glow(p.x - p.facing * 30, p.y - (20 + rnd() * 120) * p.k, -p.facing * 260, 0, 20, 0.28, pickOf(['#ffd84a', '#a8f4ff']), { drag: 0.94 });
    }
    // 歩く：歩幅ごとに1歩と数える
    if (p.onGround && p.state === 'run') {
      S.dist += moved; S.standT = 0;
      if (S.dist >= 100 * p.k) {
        S.dist = 0; S.steps += 1; warm(0.3, 0.12);
        if (has('steps')) {
          ring(p.x, p.y, 34, 0.3, TIER[tier()], 0.3); if (S.steps % 2) glow(p.x, p.y - 6, -p.facing * 40, -70, 20, 0.45, TIER[tier()]);
          S.stepNote = (S.stepNote + (S.steps % 8 === 0 ? 3 : 1)) % 8; snd('dp_step', 0.4, penta(S.stepNote) * 0.9);
        }
        if (S.steps === 10 || S.steps === 50 || S.steps % 100 === 0) praise('walk', 3, S.steps);
        else if (S.steps >= S.nextWalk) { S.nextWalk = S.steps + 9 + Math.floor(rnd() * 5); praise('walk', S.steps < 4 ? 3 : 0); if (rnd() < 0.5) crowd('walk', 1); }
      }
    }
    // 立っている・しゃがむ
    if (p.state === 'idle' && moved < 0.5 && !(w.introT > 0)) {
      S.standT += dt;
      if (S.standT > S.nextStand) { S.standT = 0; S.nextStand = Math.min(9, S.nextStand + 1.6); praise('stand', 0); crowd('stand', 1); }
    } else if (p.state !== 'idle') { S.standT = 0; S.nextStand = 2.4; }
    if (p.crouch && !prev.crouch) praise('crouch', 1);
    // 弾を撃った
    if (w.shots.length > prev.shots && !w.shots[w.shots.length - 1].said) { w.shots[w.shots.length - 1].said = true; if (!S.seen.has('shot')) { S.seen.add('shot'); praise('shot', 3); } else if (rnd() < 0.2) praise('shot', 0); }
  }

  // ---- 粒を進める・描く ----
  function stepSimple(list, dt) { for (let i = list.length - 1; i >= 0; i -= 1) { list[i].t += dt; if (list[i].t >= list[i].life) list.splice(i, 1); } }
  function stepParts(list, dt) {
    const f = dt * 60;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const e = list[i];
      e.t += dt;
      if (e.t >= e.life) { if (e.end) e.end(); list.splice(i, 1); continue; }
      if (e.k === 'coin') {
        const k = (e.t / e.life) ** 1.7;
        e.x = e.x0 + (COIN_TO.x - e.x0) * k; e.y = e.y0 + (COIN_TO.y - e.y0) * k + Math.sin(k * Math.PI) * e.bend;
        continue;
      }
      e.x += e.vx * dt; e.y += e.vy * dt; e.vy += e.g * dt;
      if (e.drag < 1) { const d = e.drag ** f; e.vx *= d; e.vy *= d; }
    }
  }
  // sc：大きさの倍率（世界の座標では 1/Z にして、画面の上の大きさをそろえる）
  function drawParts(g, list, sc) {
    if (!list.length) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const e of list) {
      const k = e.t / e.life;
      if (e.k === 'glow') { const s = e.size * sc * (1 - k * 0.5); g.globalAlpha = 1 - k * k; g.drawImage(sprite('glow', e.col), e.x - s / 2, e.y - s / 2, s, s); }
      else if (e.k === 'star') {
        const s = e.size * sc * (0.55 + easeOut(k) * 0.6); g.globalAlpha = 1 - k;
        g.save(); g.translate(e.x, e.y); g.rotate(e.rot); g.drawImage(sprite('star', e.col), -s / 2, -s / 2, s, s); g.restore();
      } else if (e.k === 'ring') {
        const r = e.size * sc * (0.25 + 0.75 * easeOut(k)); g.globalAlpha = (1 - k) * 0.85; g.strokeStyle = e.col; g.lineWidth = ((e.flat < 1 ? 4 : 8) * (1 - k) + 1) * sc;
        g.beginPath(); g.ellipse(e.x, e.y, r, r * e.flat, 0, 0, Math.PI * 2); g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
    for (const e of list) {
      const k = e.t / e.life;
      if (e.k === 'paper') {
        const a = e.rot + e.spin * e.t, h = e.size * sc, v = h * 0.62 * (0.35 + 0.65 * Math.abs(Math.sin(a * 1.7)));
        g.globalAlpha = Math.min(1, (1 - k) * 3); g.fillStyle = e.col;
        g.save(); g.translate(e.x, e.y); g.rotate(a); g.fillRect(-h, -v, h * 2, v * 2); g.restore();
      } else if (e.k === 'coin') {
        g.globalAlpha = 1; g.fillStyle = '#7a5410'; g.beginPath(); g.arc(e.x, e.y, e.size, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(e.x, e.y, e.size - 2.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(e.x - 3, e.y - 4, 4, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }

  // 大きなボスの体に隠れるときは、横へ逃がす。自機のいる側を先に見て、入らなければ反対側、どちらも無理なら そのまま
  function besideBoss(x, y, half, lo, hi) {
    for (const e of w.enemies) {
      if (!e.isBoss || e.dead || e.remove) continue;
      const b = e.box(); if (b.w < 150) continue;
      const l = sx(b.x) - 24, r = sx(b.x + b.w) + 24;
      if (x + half < l || x - half > r || y + 40 < sy(b.y) - 30 || y - 60 > sy(b.y + b.h)) continue;
      const cand = [l - half, r + half]; if (sx(w.player.x) > (l + r) / 2) cand.reverse();
      const ok = cand.find((v) => v >= lo && v <= hi); if (ok != null) return ok;
    }
    return x;
  }
  // 頭の上の褒め：大きい字と、教祖のひとこと。画面の端・コメント欄にはみ出さないように寄せる
  function drawPraise(g) {
    const p = w.player, c = cur, box = w.danmaku.chatBox({});
    const inK = Math.min(1, c.t / 0.12), out = clamp((1.9 - c.t) / 0.25, 0, 1);
    const size = 40 + c.tier * 6;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    if (c.half == null) {
      g.font = `400 ${size}px ${POP}`; const a = g.measureText(c.big).width;
      g.font = `900 22px ${BODY}`; c.half = Math.max(a, g.measureText(c.sub).width) / 2 + 14;
    }
    const left = box ? box.x + box.w + 8 : 16;
    const right = Math.max(left + c.half, W - 16 - c.half), x0 = clamp(sx(p.x), left + c.half, right);
    const y = clamp(sy(p.y - 226 * p.k), 190, 560) - Math.min(1, c.t * 4) * 6;
    const to = besideBoss(x0, y, c.half, left + c.half, right) - x0;
    c.off = c.off == null ? to : c.off + (to - c.off) * 0.2;
    const x = x0 + c.off;
    c.x = x; c.y = y;
    g.globalAlpha = out * inK; g.translate(x, y);
    // 字の うしろの、うすい光の帯（背景がこみ入っていても読めるように）
    g.fillStyle = 'rgba(21,18,23,0.5)'; g.beginPath(); g.roundRect(-c.half, 6, c.half * 2, 32, 16); g.fill();
    drawText(g, `900 22px ${BODY}`, c.sub, 0, 30, '#fff9e4', 5);
    const s = 1 + Math.max(0, 0.16 - c.t) * 4 + Math.sin(c.t * 14) * 0.02 * Math.max(0, 1 - c.t * 2);
    g.translate(0, -10); g.scale(s, s); g.rotate(-0.02);
    drawText(g, `400 ${size}px ${POP}`, c.big, 0, 0, TIER[c.tier], 9);
    g.restore();
  }

  // はんこを押す瞬間（大きな字が出てから 0.45秒）
  function stampStep(b) {
    if (!b.stamp || b.stamped || b.t < 0.45) return;
    b.stamped = true; snd('dp_drum', 0.9); fx.shake(7, 0.18);
  }
  function drawBanner(g, b) {
    const box = w.danmaku.chatBox({}), inK = clamp(b.t / 0.14, 0, 1), out = clamp((b.life - b.t) / 0.3, 0, 1);
    const cx = b.low ? W / 2 : box ? 676 : W / 2, y = b.low ? 612 : 196, maxW = b.low ? 900 : box ? 640 : 760;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    g.globalAlpha = Math.min(inK * 1.5, 1) * out; g.translate(cx, y);
    const gr = g.createLinearGradient(-maxW / 2 - 60, 0, maxW / 2 + 60, 0);
    gr.addColorStop(0, 'rgba(21,18,23,0)'); gr.addColorStop(0.18, 'rgba(21,18,23,0.62)'); gr.addColorStop(0.82, 'rgba(21,18,23,0.62)'); gr.addColorStop(1, 'rgba(21,18,23,0)');
    const hh = 142 * easeOut(inK);
    g.fillStyle = gr; g.fillRect(-maxW / 2 - 60, -hh / 2 + 4, maxW + 120, hh);
    g.fillStyle = 'rgba(255,216,74,0.8)'; g.fillRect(-maxW / 2 + 20, -hh / 2 + 4, maxW - 40, 2); g.fillRect(-maxW / 2 + 20, hh / 2 + 2, maxW - 40, 2);
    const fit = (text, font, y0, col, lw, room, pop = 1, track = 0) => {
      if (!text) return 0;
      const tw = textImage(font, text, col, lw, 1, track, '').w, s = Math.min(1, room / Math.max(1, tw)) * pop;
      g.save(); g.translate(0, y0); g.scale(s, s); drawText(g, font, text, 0, 0, col, lw, { track }); g.restore();
      return tw * s;
    };
    const pop = 1 + (1 - easeOut(inK)) * 0.9;
    const bw = fit(b.big, `400 58px ${POP}`, 2, b.kind === 'levelup' ? '#a8f4ff' : '#ffd84a', 11, maxW - 130, pop, 2);
    if (b.t > 0.16) { fit(b.sub, `800 25px ${DISP}`, 38, '#fff9e4', 6, maxW - 40); fit(b.note, `700 16px ${BODY}`, 63, '#ffe9a0', 4, maxW - 40); }
    if (b.stamp && b.t > 0.33) {
      // 「満足」の はんこ
      const k = clamp((b.t - 0.33) / 0.12, 0, 1), s = 2.2 - 1.2 * easeOut(k);
      g.translate(Math.min(maxW / 2 - 30, bw / 2 + 48), -16); g.rotate(0.2); g.scale(s, s); g.globalAlpha *= k;
      g.strokeStyle = '#ff5148'; g.fillStyle = 'rgba(120,16,16,0.55)'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 35, 0, Math.PI * 2); g.fill(); g.stroke();
      g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 29, 0, Math.PI * 2); g.stroke();
      g.font = `800 25px ${DISP}`; g.fillStyle = '#ff6a5e'; g.fillText('満', 0, -2); g.fillText('足', 0, 23);
    }
    g.restore();
  }
  function drawSoul(g, s) {
    if (s.t < 0.24) return;
    const k = (s.t - 0.24) / (s.life - 0.24), a = Math.min(1, k * 6) * (1 - k), top = s.y - s.h;
    g.save();
    if (s.sheet) { g.globalCompositeOperation = 'lighter'; drawFrame(g, s.sheet, s.frame, s.x + Math.sin(s.t * 5) * 8, s.y, s.scale * 0.85, s.flip, a * 0.6); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = a;
    g.strokeStyle = '#ffe98a'; g.lineWidth = 5; g.beginPath(); g.ellipse(s.x + Math.sin(s.t * 5) * 8, top + 4, Math.min(60, 14 + s.h * 0.2), 7, 0, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = Math.min(1, (1 - k) * 2.4);
    drawText(g, `400 ${s.boss ? 34 : 21}px ${POP}`, s.str, s.x, top - 48, '#ffffff', 5, { res: Z });
    g.restore();
  }
  // 「ほめられた回数」の札（体力の棒の右）。下の細い棒は、満足タイムまでの満足度
  // 札の四角（画面の座標）。部品「ほめられた回数」を切っていて、札を出さないときは null（立て札の吹き出しが、これをよける。play/draw-props.js）
  function cardBox() { return has('count') ? { x: 644, y: w.survival ? 74 : 14, w: 252, h: 48 } : null; }
  function drawCard(g) {
    const { x, y, w: bw, h: bh } = cardBox(), f = S.fever > 0;
    g.save(); g.textBaseline = 'alphabetic';
    g.fillStyle = f ? 'rgba(96,58,6,0.9)' : 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(x, y, bw, bh, 10); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
    g.textAlign = 'left'; g.font = `900 16px ${BODY}`; g.fillStyle = f ? '#ffd84a' : '#fff3c4'; g.fillText(f ? `満足タイム ${Math.ceil(S.fever)}` : 'ほめられた回数', x + 14, y + 27);
    const s = 1 + Math.max(0, S.countPop) * 1.6;
    g.save(); g.translate(x + bw - 14, y + 32); g.scale(s, s); drawText(g, `400 34px ${HIT}`, String(S.count), 0, 0, TIER[tier()], 5, { align: 'right' }); g.restore();
    if (has('fever')) {
      const k = f ? S.fever / FEVER_SEC : S.joy / S.joyMax;
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 12, y + bh - 9, bw - 24, 4);
      g.fillStyle = f ? '#ffd84a' : '#ff8fc4'; g.fillRect(x + 12, y + bh - 9, (bw - 24) * clamp(k, 0, 1), 4);
    }
    g.restore();
  }

  if (!w.tut) crowd('start', 5, true);
  return api;
}
