// スペシャルステージ（ライバル戦）を、ブラウザを開かずに自動操作で測る。
// 使い方（apps/zannenin-action で）:
//   node tools/headless-duel.mjs [--which 1|2|3] [--char <ID>] [--diff easy|normal|hard|lunatic] [--lv 30] [--skills max|none]
//                                [--skill 0.6] [--runs 3] [--sec 400] [--diag] [--hits]
//   which：1＝対バン（エリセ・ヴーガ）、2＝対戦（夜桜はなび）、3＝第一章のラスボス（うーぱ。第十九話）。char：自機（省くと残念院さん）。skill：よける割合。
// 中身：画面まわり（window・document・絵・音・保存）を何もしない代用品に差し替えて src/main.js を読み、
// tools/test-helper.js の startSpecial・duelBot・duelDiag をそのまま呼ぶ。ゲームの進み方（update）は本物と同じ。
// 確かめられるのは、時間・やられ回数・落ちないこと（描く処理も、何も描かない代用品へ向けて全部通る）。
// 見た目（絵・字・配置・スマホの大きさ）は確かめられない。そちらは、確認用サーバーとブラウザで見る。
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = pathToFileURL(ROOT).href;
process.chdir(ROOT);

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const a = process.argv[i];
  if (!a.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next == null || next.startsWith('--')) args[a.slice(2)] = true; else { args[a.slice(2)] = next; i += 1; }
}
const which = Number(args.which || 2), runs = Number(args.runs || 3), skill = Number(args.skill ?? 0.6), maxSec = Number(args.sec || 400);

// ブラウザの「/src/…」「/tools/…」という読み込みを、このフォルダへ向ける（test-helper.js がこの形で読む）。
// --src <フォルダ>：src/ だけを、別の写し（前の版など）に替えて動かす。絵・道具は、このフォルダの物のまま（tools/frame-same.mjs が使う）。
const SRC = typeof args.src === 'string' ? pathToFileURL(path.resolve(args.src)).href : '';
register(`data:text/javascript,${encodeURIComponent(`const base = ${JSON.stringify(BASE)}, src = ${JSON.stringify(SRC)}; export async function resolve(s, c, n) { const r = s.startsWith('/src/') || s.startsWith('/tools/') ? { url: base + s, shortCircuit: true } : await n(s, c); return src && r.url.startsWith(base + '/src/') ? { ...r, url: src + r.url.slice(base.length + 4) } : r; }`)}`);

// 何を呼んでも・何を読んでも、自分を返すだけの物（描く先、画面の部品の代わり）。
function hole() {
  const f = function () { return p; };
  const p = new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () { /* 空 */ };
      if (k === 'then') return undefined; // await されても止まらないように
      if (k === 'width' || k === 'height' || k === 'length') return 0;
      return p;
    },
    set() { return true; },
    apply() { return p; },
    construct() { return p; },
  });
  return p;
}
const ctx = () => new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return (s) => ({ width: String(s).length * 12 });
    if (k === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(0, w * h * 4)), width: w, height: h });
    if (k === 'canvas') return { width: 1280, height: 720 };
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createConicGradient' || k === 'createPattern') return () => ({ addColorStop() {} });
    return () => {};
  },
  set(t, k, v) { t[k] = v; return true; },
});
function element() {
  const el = {
    style: hole(), dataset: {}, width: 1280, height: 720, children: [], hidden: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    getContext: () => ctx(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    addEventListener() {}, removeEventListener() {}, appendChild() {}, removeChild() {}, remove() {}, setAttribute() {}, removeAttribute() {},
    querySelector: () => null, querySelectorAll: () => [], focus() {}, blur() {}, select() {}, setSelectionRange() {}, play() { return Promise.resolve(); }, pause() {}, load() {},
    setPointerCapture() {}, releasePointerCapture() {}, requestFullscreen() { return Promise.resolve(); },
  };
  return el;
}

const et = new EventTarget();
const store = new Map();
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, writable: true, configurable: true });
def('window', globalThis);
def('addEventListener', et.addEventListener.bind(et));
def('removeEventListener', et.removeEventListener.bind(et));
def('dispatchEvent', et.dispatchEvent.bind(et));
def('KeyboardEvent', class extends Event { constructor(type, o = {}) { super(type); this.code = o.code || ''; this.key = o.key || ''; this.repeat = false; } });
def('innerWidth', 1280); def('innerHeight', 720); def('devicePixelRatio', 1);
// --touch：タッチ端末のふりをする（マウス操作の代わりに、移動とボタンの数の設定が出る）
def('matchMedia', (q) => ({ matches: !!args.touch && /coarse/.test(q), addEventListener() {}, addListener() {} }));
def('requestAnimationFrame', () => 0);
def('cancelAnimationFrame', () => {});
def('location', { hash: '', search: '', pathname: '/', href: 'http://localhost/', reload() {} });
def('history', { replaceState() {}, pushState() {} });
def('navigator', { getGamepads: () => [], userAgent: 'node', maxTouchPoints: 0, vibrate() {} });
def('localStorage', { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } });
def('document', {
  getElementById: () => element(), createElement: () => element(), querySelector: () => null, querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {}, documentElement: element(), body: element(), visibilityState: 'visible', hidden: false,
});
// --fail <正規表現>：道が当てはまるファイルを、読めないことにする（README「読み込みの失敗」。途中で window.__fail を替えてよい）
globalThis.__fail = typeof args.fail === 'string' ? new RegExp(args.fail) : null;
if (globalThis.__fail) { const real = setTimeout; def('setTimeout', (f, ms, ...a) => real(f, (ms || 0) / 10, ...a)); } // やり直しの間（src/retry.js）を、10分の1に縮める
const lost = (rel) => !!globalThis.__fail && globalThis.__fail.test(rel);
// 絵：大きさだけ持つ。PNG は実物の大きさを読む（JPEG は描くだけなので、決め打ち）。
def('Image', class {
  set src(u) {
    const rel = decodeURIComponent(String(u).split('?')[0]), f = path.join(ROOT, rel);
    this.__src = rel; let ok = false; // __src：どの絵か（tools/frame-trace.mjs が、描いた絵を見分けるのに使う）
    try {
      if (lost(rel)) throw new Error('fail');
      const fd = fs.openSync(f, 'r'); const b = Buffer.alloc(24); fs.readSync(fd, b, 0, 24, 0); fs.closeSync(fd);
      if (b.toString('latin1', 1, 4) === 'PNG') { this.width = b.readUInt32BE(16); this.height = b.readUInt32BE(20); } else { this.width = 1536; this.height = 1024; }
      this.naturalWidth = this.width; this.naturalHeight = this.height; this.complete = true; ok = true;
    } catch { ok = false; }
    queueMicrotask(() => { if (ok) { if (this.onload) this.onload(); } else if (this.onerror) this.onerror(); });
  }
});
// 読み込み：手元のファイルを読む。動画のカットインと音の一覧は「無い」ことにする（鳴らさない・流さない）。
def('fetch', async (u) => {
  const rel = decodeURIComponent(String(u).split('?')[0]);
  if (lost(rel)) return { ok: false, status: 503, json: async () => null, text: async () => '' };
  if (/cutins\.json$|audio\/manifest\.json$/.test(rel)) return { ok: true, status: 200, json: async () => ({}), text: async () => '{}' }; // 中身が空の一覧（読めないことにすると、やり直しで待つ）
  try { const t = fs.readFileSync(path.join(ROOT, rel), 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(t), text: async () => t }; } catch { return { ok: false, status: 404, json: async () => null, text: async () => '' }; }
});

const errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); };
console.warn = () => {};

await import('/src/main.js');
for (let i = 0; i < 400 && !window.__app.scene; i += 1) await new Promise((r) => setTimeout(r, 10));
if (!window.__app.scene) { origErr('題名の画面まで進めませんでした', errors.slice(0, 5)); process.exit(1); }
(await import('/src/tutorial-flag.js')).tutorialFlag.mark('skip');
await import('/tools/test-helper.js');
// --run <ファイル>：ここまでの用意（画面なしで動くゲーム）だけを使って、別の点検を走らせる（例：tools/debug-play.mjs）
if (typeof args.run === 'string') { await (await import(pathToFileURL(path.resolve(args.run)).href)).default(errors); process.exit(process.exitCode || 0); }
const { save, SKILLS } = await import('/src/save.js');
const A = await import('/src/assets.js');
const C = await import('/src/characters.js');

// 育ち具合：先にキャラを替えてから、そのキャラの成長を書く（成長はキャラごと）。
const charId = typeof args.char === 'string' ? args.char : '';
save.data.char = charId;
const ch = C.charById(charId);
if (ch.key) { const ok = await A.assets.loadChar(ch.key); if (!ok) { origErr('自機の絵を読めませんでした:', ch.key); process.exit(1); } }
save.data.diff = typeof args.diff === 'string' ? args.diff : 'normal';
const lv0 = Number(args.lv || 30);
save.data.lv = lv0;
save.data.exp = 0;
save.data.skills = {};
if ((args.skills || 'max') === 'max') for (const s of SKILLS) save.data.skills[s.id] = s.max;

// --hits：自機が何に当たったかを、もとの傷の大きさ（技ごとに決まっている）ごとに数える。
const hits = {};
function tap() {
  if (!args.hits) return;
  const w = window.W(), orig = w.hitPlayer;
  w.hitPlayer = (rect, dmg, fromX) => { const ok = orig(rect, dmg, fromX); if (ok) hits[dmg] = (hits[dmg] || 0) + 1; return ok; };
}
const out = [];
for (let n = 0; n < runs; n += 1) {
  // 育ち具合は、毎回そろえ直す（勝つと経験値が入り、次の回のレベルが上がってしまうため）。
  save.data.lv = lv0; save.data.exp = 0;
  let r;
  if (args.diag) r = JSON.parse(await window.duelDiag(skill, maxSec, which));
  else {
    await window.startSpecial(true, 30, which);
    tap();
    r = JSON.parse(window.duelBot(60 * maxSec, skill, 0));
  }
  // 勝ったあと：クリアの演出（対バンは、そのあとの掛け合いも）を抜けて、結果画面まで進むか（止まれば scene が play のまま残り、下でエラーに数える）
  if (r.cleared) {
    for (let k = 0; k < 60 * 30 && window.__app.sceneName === 'play'; k += 1) window.__tick(1);
    // ガチャ（引いた物を見せる画面。src/gacha-scene.js）：連打では抜けず、手を止めてからの一押しで進むこと
    if (window.__app.sceneName === 'gacha') {
      for (let k = 0; k < 60 && window.__app.sceneName === 'gacha'; k += 1) window.tapk('Enter', 4);
      r.gacha = window.__app.sceneName === 'gacha';
      if (!r.gacha) errors.push('ガチャの画面が、連打だけで終わってしまう');
      for (let k = 0; k < 20 && window.__app.sceneName === 'gacha'; k += 1) { window.__tick(60); window.tapk('Enter'); }
    } else errors.push(`勝ったあと、ガチャの画面が出ない（${window.__app.sceneName}）`);
    r.scene = window.__app.sceneName;
    if (r.scene !== 'result') errors.push(`勝ったあと、結果画面へ進まない（${r.scene}）`);
  }
  out.push(r);
  const best = save.data.best[which === 3 ? 's19' : (which === 2 ? 'special2' : 'special1')];
  console.log(JSON.stringify({ run: n + 1, t: r.t, cleared: r.cleared, scene: r.scene, deaths: r.deaths, dmg: r.dmg, pmax: r.pmax, minHpPct: r.minHpPct, boss: r.boss, awakeAt: r.awakeAt, ultAt: r.ultAt, ultStopped: r.ultStopped, ultFired: r.ultFired, acts: r.acts, rows: r.rows, err: r.err, best: best ? 1 : 0, rank: best ? best.rank : null }));
  if (window.__app.sceneName !== 'title') { try { window.__app.go('title'); window.__tick(5); } catch (e) { errors.push(String(e && e.stack || e)); } }
}
const cl = out.filter((r) => r.cleared);
const avg = (k) => (cl.length ? Math.round(cl.reduce((a, r) => a + r[k], 0) / cl.length) : null);
console.log(JSON.stringify({ which, char: charId || 'zannenin', diff: save.data.diff, lv: lv0, skills: args.skills || 'max', skill, runs, cleared: cl.length, avgT: avg('t'), avgDeaths: cl.length ? +(cl.reduce((a, r) => a + r.deaths, 0) / cl.length).toFixed(2) : null, errors: errors.length }));
if (args.hits) console.log(JSON.stringify({ hits }));
if (errors.length) { origErr([...new Set(errors)].slice(0, 6).join('\n---\n')); process.exitCode = 1; }
process.exit();
