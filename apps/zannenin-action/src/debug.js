// デバッグ：確かめるための仕掛け（2026-12-25 ユーザー指定）。README の「デバッグ」。
// - ここには、効き目（項目の一覧・倍率・表示・記録を守る仕組み）だけを置く。メニューは debug-menu.js。
// - ほかのファイルには debug.hitMul() のような薄い呼び出し口だけを置く。
//   項目がすべて「切」なら、倍率は 1、ほかは何もしない（描画・音・乱数の並び・数字は、デバッグの無いときと同じ）。ここでは乱数を使わない。
// - 公開ページなので、ふだんは出ない。URL の ?debug=1 か、設定の画面での隠し操作で「デバッグ」の行が出る。
//
// 記録を汚さない決まり：
// - 項目が1つでも効いた回・「いまの話」の操作をした回・行き先から飛んだ回は「記録しない回」（w.dbg）になる。
//   そうなった瞬間の記録を控え（run.snap）、回が終わったら（play.js の exit）控えへ戻す。その間の保存は save.hold で止める。
//   ランク・称号・実績は、play/outcome.js が recordClear へ話のID を渡さない事で、数えない。
// - レベル・金貨・解放は、押した人がわざとやる書きかえなので、debug.write で本当の記録へ書く。
//   はじめて書くときに、書きかえる前の記録を zanact.debug.backup へ控える（「デバッグ前へ戻す」で戻る）。
import { save, cleanRecord } from './save.js';
import { keepOwner } from './keep-owner.js';
import { W, H, TILE, tileAt } from './level.js';
import { BODY } from './fonts.js';

// ---- 項目の一覧（値えらび）。opts の先頭が「切」。mark：効いている間、画面のすみに出す字 ----
export const DEBUG_ITEMS = [
  { id: 'hit', group: 'power', name: '与えるダメージ', opts: [[1, '1倍'], [5, '5倍'], [10, '10倍'], [20, '20倍']], mark: (v) => `与ダメ${v}倍` },
  { id: 'inv', group: 'power', name: '無敵', note: '攻撃もトゲも素通り', opts: [[false, 'なし'], [true, 'あり']], mark: () => '無敵' },
  { id: 'take', group: 'power', name: '受けるダメージ', note: '0倍は、ひるむだけ', opts: [[1, '1倍'], [0, '0倍'], [2, '2倍']], mark: (v) => `被ダメ${v}倍` },
  { id: 'gauge', group: 'power', name: 'ゲージ満タンのまま', opts: [[false, 'なし'], [true, 'あり']], mark: () => 'ゲージ満タン' },
  { id: 'lives', group: 'power', name: '残機が減らない', opts: [[false, 'なし'], [true, 'あり']], mark: () => '残機そのまま' },
  { id: 'boxes', group: 'view', name: '当たり判定の箱', note: '青 地形・緑 受ける・赤 攻撃・黄 敵', opts: [[false, 'なし'], [true, 'あり']], mark: () => '箱' },
  { id: 'perf', group: 'view', name: '重さと数', note: '1コマのms・敵・弾・粒', opts: [[false, 'なし'], [true, 'あり']], mark: () => '重さ' },
  { id: 'slow', group: 'view', name: '速さ', opts: [[1, 'ふつう'], [2, '1/2'], [4, '1/4']], mark: (v) => `速さ1/${v}` },
  { id: 'step', group: 'view', name: 'コマ送り', note: 'Nキー・画面・パッドで1コマ', opts: [[false, 'なし'], [true, 'あり']], mark: () => 'コマ送り（N・画面タップ）' },
];
const BY = new Map(DEBUG_ITEMS.map((i) => [i.id, i]));

// ---- 設定（localStorage の zanact.debug。{ shown, v: { 項目のid: 値 } }） ----
const KEY = 'zanact.debug', BACKUP = 'zanact.debug.backup';
let conf = null, on = false;
function load() {
  if (conf) return conf;
  conf = { shown: false, v: {} };
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (r && typeof r === 'object' && r.shown === true) {
      conf.shown = true;
      // 知らない項目・一覧に無い値は捨てる
      for (const it of DEBUG_ITEMS) if (r.v && it.opts.some(([x]) => x === r.v[it.id]) && r.v[it.id] !== it.opts[0][0]) conf.v[it.id] = r.v[it.id];
    }
  } catch { /* 読めなければ、出さない */ }
  on = conf.shown && Object.keys(conf.v).length > 0;
  return conf;
}
function keep() {
  on = conf.shown && Object.keys(conf.v).length > 0;
  try {
    if (conf.shown) localStorage.setItem(KEY, JSON.stringify(conf)); else localStorage.removeItem(KEY);
  } catch { /* 保存できなくても、この回のうちは効く */ }
}
const val = (id) => { load(); return on && id in conf.v ? conf.v[id] : BY.get(id).opts[0][0]; };

// ---- 記録しない回 ----
let run = null;   // { snap: 控え（JSON） }。記録しない回の間だけ
let last = false; // 直前の回が、記録しない回だったか（その回の ガチャ・結果・ゲームオーバーの画面の札に使う）
const AFTER = ['gacha', 'result', 'gameover'];

// ---- 重さ ----
const perf = { t: 0, step: 0, draw: 0, n: 0 };

export const debug = {
  // メニューに「デバッグ」の行を出すか
  get shown() { return load().shown; },
  // 出す・隠す（隠すと、項目もぜんぶ切る）
  show(v) { load(); conf.shown = !!v; if (!v) conf.v = {}; keep(); },
  // 項目が1つでも効いているか
  get on() { load(); return on; },
  get(id) { return val(id); },
  set(id, v) {
    const it = BY.get(id);
    if (!it || !it.opts.some(([x]) => x === v)) return;
    load();
    if (v === it.opts[0][0]) delete conf.v[id]; else conf.v[id] = v;
    keep();
  },
  next(id) { const it = BY.get(id), i = it.opts.findIndex(([x]) => x === val(id)); this.set(id, it.opts[(i + 1) % it.opts.length][0]); },
  label(id) { const it = BY.get(id), v = val(id); return `${it.name}：${it.opts.find(([x]) => x === v)[1]}`; },
  allOff() { load(); conf.v = {}; keep(); },
  marks() { return DEBUG_ITEMS.filter((it) => val(it.id) !== it.opts[0][0]).map((it) => it.mark(val(it.id))); },
  // URL の ?debug=1（出す）・?debug=0（隠す）
  fromUrl(search) { const m = /[?&]debug=([01])(?:&|$)/.exec(search || ''); if (m) this.show(m[1] === '1'); },

  // ---- 遊びへの効き目（enemies.js・player.js・play.js が呼ぶ） ----
  hitMul() { return val('hit'); },
  get invincible() { return !forced && val('inv'); },
  take(dmg) { const k = val('take'); return forced || k === 1 ? dmg : dmg * k; },
  get boxes() { return val('boxes'); },
  // 回のはじまり（build のしまい）。direct：行き先から飛んだ回
  begin(w, direct) { last = false; if (direct || this.on) this.taint(w); },
  // 毎コマ（step の頭）
  step(w) {
    if (!w.dbg) { if (!on) return; this.taint(w); }
    const p = w.player;
    if (val('gauge') && !p.dead) p.gauge = GAUGE_FULL;
    if (w.dbg.kill) {
      // ゲームオーバーにする：残機を0にして、よけられない一撃。技の最中で受けないコマは、次のコマでもう一度
      if (!p.dead) { if (!w.survival) w.lives = 0; p.inv = 0; forced = true; try { p.damage(p.maxHp * 99, null); } finally { forced = false; } }
    } else if (val('lives') && Number.isFinite(w.lives) && w.lives < w.diff.lives) { w.lives = w.diff.lives; w.lifeFlash = 0; }
  },
  // この回を、記録しない回にする。ここまでの分（印・経験値・金貨）は残し、ここから先を残さない
  taint(w) {
    if (w.dbg) return;
    w.dbg = { kill: false };
    if (!run) { save.store(); run = { snap: JSON.stringify(save.data) }; save.hold = true; }
  },
  // 回のおわり（play.js の exit の頭）。控えへ戻す
  end() {
    if (!run) return;
    save.data = JSON.parse(run.snap);
    run = null; save.hold = false; last = true;
  },
  get holding() { return !!run; },

  // ---- わざとやる書きかえ（レベル・解放など）。記録しない回の間でも、本当の記録へ書く ----
  // fn は save.data を書きかえる関数。safe：控えを取らない（難しさなど、ふつうの設定）
  // 書きかえた記録には、印（save.data.debugged）を1つ付ける。クラウドにも一緒に保存される（ランキングを作るときに外せるように。仮）
  write(change, safe = false) {
    if (!safe && !this.backup()) this.saveBackup();
    const fn = safe ? change : () => { change(); save.data.debugged = true; };
    if (!safe) save.tripEdit(fn); // 話の途中なら、入ったときの控えにも（書きかえた分は、やめても残る）
    if (run) {
      const cur = save.data;
      save.data = JSON.parse(run.snap);
      try { fn(); run.snap = JSON.stringify(save.data); save.hold = false; save.store(); } finally { save.hold = true; save.data = cur; }
      fn();
    } else { fn(); save.store(); }
  },
  // 書きかえる前の控え：{ at: 日時, data } か null。別のアカウントの物なら、無いのと同じ（src/keep-owner.js）
  backup() {
    try { const b = JSON.parse(localStorage.getItem(BACKUP) || 'null'); return b && b.data && typeof b.data === 'object' && keepOwner.mine(BACKUP) ? b : null; } catch { return null; }
  },
  saveBackup() {
    try { localStorage.setItem(BACKUP, JSON.stringify({ at: Date.now(), data: run ? JSON.parse(run.snap) : save.data })); keepOwner.mark(BACKUP); return true; } catch { return false; }
  },
  // 控えへ戻し、控えを片づける（遊んでいない間だけ）
  restore() {
    const b = this.backup();
    if (!b || run) return false;
    if (!save.swap(cleanRecord(b.data))) return false; // 置けなければ、控えも残す。 前の版で置いた控えには、いまの版の欄が無いことがある
    try { localStorage.removeItem(BACKUP); } catch { /* 残っても困らない */ }
    return true;
  },

  // ---- 進みの速さ（main.js の frame）。playing：遊んでいる最中か（メニューは遅くしない） ----
  time(dt, playing, step) {
    if (!on || !playing) { want = 0; pads = null; return dt; }
    if (!val('step')) { pads = null; return dt / val('slow'); }
    // パッドは、ボタンを押すたびに1コマ（止まっていても、ポーズに入れるように）。始めから押していたボタンは数えない
    const held = inp ? inp.rest() : new Set();
    if (pads) for (const b of held) if (!pads.has(b)) { want += 1; break; }
    pads = held;
    const n = Math.min(3, want); want -= n;
    return n * (step + 1e-9);
  },
  // コマ送りの合図：N・ピリオドのキー、ゲーム画面を押す。ポーズの合図でも1コマ進める（ポーズを受けられるように）
  init(canvas, input) {
    inp = input;
    window.addEventListener('keydown', (e) => { if (val('step') && (e.code === 'KeyN' || e.code === 'Period' || (!e.repeat && input.isPauseKey(e.code)))) want += 1; });
    canvas.addEventListener('pointerdown', () => { if (val('step')) want += 1; });
    const b = document.querySelector('#touch .b-pause');
    if (b) b.addEventListener('pointerdown', () => { if (val('step')) want += 1; });
  },

  // ---- 重さを測る（main.js の frame） ----
  tic() { if (on && val('perf')) perf.t = performance.now(); },
  toc(kind, n = 1) {
    if (!on || !val('perf')) return;
    const t = performance.now();
    if (n) perf[kind] += ((t - perf.t) / n - perf[kind]) * 0.1;
    perf.t = t;
  },

  // ---- 画面のすみの札（main.js が、いちばん手前に描く） ----
  draw(g, app) {
    if (!load().shown) return;
    const w = app.sceneName === 'play' && app.scene ? app.scene.world : null;
    if (!w && !AFTER.includes(app.sceneName)) last = false;
    const kept = w ? !w.dbg : !last;
    if (!on && kept) return;
    const parts = this.marks();
    if (!kept) parts.push(w ? 'この回は記録しない' : 'この回は記録していない');
    if (w && val('perf')) parts.push(`動き${perf.step.toFixed(1)}ms 描画${perf.draw.toFixed(1)}ms 敵${w.enemies.length} 弾${w.shots.length + w.eshots.length} 粒${w.fx.list.length}`);
    g.save();
    // 左下のすみ。横持ちのスマホで移動スティックが重なるときは、下のまん中（スティックと右下のボタンの間）
    const mid = !!app.padZone, max = mid ? 560 : 900, y = H - (app.sceneName === 'result' ? 58 : 13); // 結果の画面は、下の端に内訳の帯がある
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = `900 13px ${BODY}`; const wd = g.measureText('DEBUG').width + 12;
    g.font = `700 13px ${BODY}`; const text = parts.join('　'), tw = Math.min(max, g.measureText(text).width);
    const x = mid ? Math.round((W - wd - tw - 20) / 2) : 8;
    g.fillStyle = 'rgba(12,10,16,0.82)'; g.fillRect(x, y - 10, wd + tw + 20, 20);
    g.fillStyle = '#ff5d6c'; g.fillRect(x, y - 10, wd, 20);
    g.fillStyle = '#ffffff'; g.font = `900 13px ${BODY}`; g.fillText('DEBUG', x + 6, y + 1);
    g.font = `700 13px ${BODY}`; g.fillText(text, x + wd + 10, y + 1, max);
    g.restore();
  },
};
const GAUGE_FULL = 300; // player.js の GAUGE_MAX と同じ（player.js がこのファイルを読むので、ここからは読まない）
let want = 0;       // コマ送りで、これから進めるコマの数
let inp = null, pads = null; // 入力（input.js）と、前の描画で押していたパッドのボタン
let forced = false; // ゲームオーバーにする一撃の間だけ true（無敵・倍率を通さない）

// ---- 隠し操作 ----
// 設定の段を開いている間だけ見る（src/settings.js）。どちらかで、「デバッグ」の行が出る。
//   指・マウス：右上の版の番号（VER …）を、続けて7回押す（間が1秒あくと、数え直し）
//   キー・パッド：左 左 右 右 左 右 の順に押す（設定の段では、左右は使っていない）
const CODE = ['left', 'left', 'right', 'right', 'left', 'right'], VER_BOX = { x: W - 420, y: 90 };
let taps = 0, idle = 0, typed = 0;
export function secretStep(app) {
  if (debug.shown) return false;
  const p = app.pointer, input = app.input;
  idle += 1;
  if (idle > 60) { taps = 0; if (idle > 180) typed = 0; }
  if (p.clicked) { if (p.x > VER_BOX.x && p.y < VER_BOX.y) { taps += 1; idle = 0; } else taps = 0; }
  const k = input.pressed('left') ? 'left' : (input.pressed('right') ? 'right' : '');
  if (k) { typed = k === CODE[typed] ? typed + 1 : (typed === 2 && k === 'left' ? 2 : (k === 'left' ? 1 : 0)); idle = 0; }
  if (input.pressed('up') || input.pressed('down')) typed = 0;
  if (taps < 7 && typed < CODE.length) return false;
  taps = typed = 0;
  debug.show(true); app.audio.sfx('levelup');
  return true;
}

// ---- 位置 ----
// 自機を、指定のマスの上の辺に足が着く所へ運ぶ（tools/test-helper.js の warp も、これを呼ぶ）
export function warpTo(w, tx, ty) {
  const p = w.player;
  p.x = tx * TILE + TILE / 2; p.y = ty * TILE; p.vx = 0; p.vy = 0;
  w.camX = Math.max(0, p.x - W / 2);
}
// 置き物・敵の手前（左へ from〜to マス）で、立てる所。{ x, y }（y は体のあるマス）。無ければ null
export function spotBefore(level, at, from, to) {
  const free = (x, y) => { const c = tileAt(level, x, y); return c === '.' || c === '='; };
  for (let d = from; d >= to; d -= 1) {
    const x = at.x - d;
    if (x < 1) continue;
    for (const dy of [0, 1, -1, 2, -2]) {
      const y = at.y + dy, c = tileAt(level, x, y + 1);
      if ((c === '#' || c === '~') && free(x, y) && free(x, y - 1) && free(x, y - 2)) return { x, y };
    }
  }
  return null;
}
export const bossSpot = (level, e = level.ents.find((q) => q.t.startsWith('boss'))) => (e ? spotBefore(level, e, 13, 3) : null);
export const goalSpot = (level) => { const e = level.ents.find((q) => q.t === 'goal'); return e ? spotBefore(level, e, 4, 1) : null; };
