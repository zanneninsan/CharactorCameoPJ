// 登場のムービー（変身）。2026-12-25 追加（ユーザー指定：第一話は通常の残念院さんの姿で始まり、変身ムービーのあと魔法少女になる）。
// 持てるのは、characters.js に entry を書いたキャラだけ。書いていないキャラでは、何も出ない。
//   entry: { long, short, before, stage, vol }
//     long・short：長い版・短い版のファイル名（assets/entry/。作り方は tools/make-entry-video.sh）
//     before：ムービーの前に立たせておくキャラの id（見た目だけ。強さ・記録は、選んだキャラのまま）
//     stage：毎回流す、ものがたりの話の id。vol：音の大きさの倍率
// 流す所：
//   A. その話を始めるとき（毎回、長い版。同じ挑戦のやり直しでは、短い版）
//   B. ほかの話・うでだめしで、まだ一度も見ていないとき（1度だけ、長い版。印は save.data.entry[キャラのid]）。
//      小話のある話（prologue-lines.js の TALES）では流さない：小話の中で、もう変身した姿を見せているため。印も付けず、次の機会へ回す
//   C. キャラを選ぶ画面で、ほかのキャラから替えたとき（短い版。下の createEntryScene）
// 話の頭の順：導入・小話（prologue.js の startStory）→ ステージが始まる → 変身（ここ）→ 操作。
// 決まり：
//   - 立ち姿からムービーの終わりまで、時間・敵・当たりは進めない（play.js の update が、ここで止まる）
//   - 飛ばすのは、QUIET 秒なにも押していない所からの一押し（対バンの掛け合いと同じ約束。前の画面の決定で飛ばないように）。
//     はじめから連打しつづけている人も、MASH 秒たてば飛ばせる。飛ばした一押しは、ここで使い切る（ステージの攻撃にならない）
//   - 読めない・流せない・進まないときは、待たせすぎずに、短い光だけで替わる
import { W, H } from './level.js';
import { assets, drawFrame } from './assets.js';
import { BODY } from './fonts.js';
import { btnEdge } from './ui.js';
import { save } from './save.js';
import { say } from './voice.js';
import { charById, currentChar } from './characters.js';
import { idleFrame, playerScale } from './player-look.js';
import { hasTale } from './prologue-lines.js';
import { drawVeil } from './movie-veil.js';

const QUIET = 0.5;       // 飛ばす操作を受けるまでに、何も押さずにいる秒数
const MASH = 1.5;        // 押しつづけ・連打のままでも、飛ばす操作を受けはじめる秒数
const STAND = 1.0;       // ムービーの前に、立っている秒数
const LOAD_MAX = 4;      // 読み込みを待つ秒数（立っている間も含む）
const SCENE_LOAD_MAX = 1.5, SCENE_TRY = 1; // 同（キャラを選んだとき。短く）
const TRY = 2.5;         // 流し始めるまで中身を読まない端末がある（iPhone など）。長さが分かっていれば、この秒数で流してみる
const STALL = 3;         // 流れはじめてから、止まったままをあきらめる秒数
const FADE_IN = 0.3, FADE_OUT = 0.4;
const VW = H * 0.75, VX = (W - VW) / 2; // ムービー（縦3:4）を、切らずに画面の高さいっぱいで置く所
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const entrySeen = (id) => save.data.entry[id] === true;
// 話の頭で流す版：'long'／'short'／''（流さない）。p は play の params
export function pickEntry(c, p, seen) {
  const e = c && c.entry;
  if (!e || p.skipEntry || p.skipOpening || !['story', 'challenge', 'survival'].includes(p.from)) return '';
  const story = p.from === 'story', own = story && !!e.stage && p.stageId === e.stage;
  const kind = own ? (p.entryShown ? 'short' : 'long') : seen || (story && hasTale(p.stageId)) ? '' : 'long';
  return e[kind] ? kind : ''; // 片方だけ持っているキャラでは、無い版の所は出さない
}

// ---- 動画1本 ----
// 先に読みはじめておく1本（つぎに同じファイルを流すときに使う）
let warm = null;
function newVideo(file) {
  const el = document.createElement('video');
  el.playsInline = true; el.preload = 'auto'; el.src = `assets/entry/${file}`; el.load();
  return { file, el };
}
function drop(el) { try { el.pause(); el.removeAttribute('src'); el.load(); } catch { /* 何もしない */ } }
const REAL = typeof document !== 'undefined' && typeof HTMLMediaElement === 'function';
export function warmEntry(c, kind) {
  const file = c && c.entry && c.entry[kind];
  if (!REAL || !file || (warm && warm.file === file)) return;
  if (warm) drop(warm.el);
  warm = newVideo(file);
}
// ものがたりの話を始める前（導入の間）に、読みはじめる
export function warmEntryFor(p) {
  const c = currentChar(assets), kind = pickEntry(c, p, entrySeen(c.id));
  if (kind) warmEntry(c, kind);
}

// state：'load' → 'ready' →（start）→ 'play' → 'end'。だめなら 'fail'
function createMovie(app, file, vol, tryAt = TRY) {
  if (!REAL) return { state: 'fail', start() {}, update() {}, pause() {}, stop() {}, el: null }; // ブラウザの外（検査）
  let v;
  if (warm && warm.file === file && !warm.el.error) { v = warm.el; warm = null; } else v = newVideo(file).el;
  let line = null, still = 0, last = -1, paused = false, dead = false, ducked = false, wait = 0;
  // BGM は止めておく（ムービーに曲がある）。止める長さは残りの秒数なので、ポーズや読み込み待ちから戻るたびに掛け直す
  const duck = () => { ducked = true; app.audio.duck(Math.max(0.1, (Number.isFinite(v.duration) ? v.duration : 60) - v.currentTime), 0); };
  const unduck = () => { if (ducked) app.audio.duck(0.05, 1); ducked = false; }; // 止めた BGM を戻す（終わり方によらず、必ず1回）
  const o = {
    state: v.readyState >= 3 ? 'ready' : 'load', el: v, src: `assets/entry/${file}`,
    start() {
      line = app.audio.media ? app.audio.media(v, 'sfx') : null;
      this.state = 'play'; this.volume(); this.run();
    },
    volume() {
      if (line) line.set(vol);
      else try { v.volume = clamp01(vol * app.audio.getVolume('master') * app.audio.getVolume('sfx')); } catch { /* 変えられない端末は、そのまま */ }
    },
    // 音つきを断られたら（押した直後でないと許さない端末がある）、音なしで流し、ゲームの効果音を1つ鳴らす。それもだめなら 'fail'
    run() {
      if (dead || paused || document.hidden || this.state !== 'play') return;
      duck();
      v.play().catch((e) => {
        if (dead || paused || document.hidden || e.name === 'AbortError') return;
        if (v.muted) { this.state = 'fail'; return; }
        v.muted = true; app.audio.sfx('special_start'); this.run();
      });
    },
    update(dt) {
      if (dead) return;
      if (this.state === 'load' && (v.readyState >= 3 || ((wait += dt) > tryAt && v.readyState >= 1))) this.state = 'ready';
      if (this.state !== 'play') return;
      this.volume();
      if (v.ended) { this.state = 'end'; return; }
      if (v.currentTime !== last) { if (still > 0.2 && !v.paused) duck(); last = v.currentTime; still = 0; } else if ((still += dt) > STALL) this.state = 'fail';
    },
    pause(on) { paused = on; if (on) { v.pause(); unduck(); } else this.run(); },
    // 音を止めて、BGM を戻す（絵の最後のコマは残る）
    hush() { v.pause(); unduck(); },
    stop() {
      if (dead) return;
      dead = true; document.removeEventListener('visibilitychange', onVis); v.onerror = null;
      unduck();
      if (line) { line.close(); line = null; }
      drop(v);
    },
  };
  // 画面が隠れている間は止める（ゲームの側も止まっている）
  function onVis() { if (o.state === 'play' && !paused) { if (document.hidden) v.pause(); else o.run(); } }
  document.addEventListener('visibilitychange', onVis);
  v.onerror = () => { if (!dead) o.state = 'fail'; };
  if (v.error) o.state = 'fail';
  return o;
}

// 横の空き：同じ動画を小さく描いて引きのばし（ぼけて見える）、暗くして敷く。まん中は、金の線で区切った黒い枠に入れる。
// ぼかしの filter は使わない（Safari の Canvas に無い）
let blur = null;
function drawMovie(g, movie, a) {
  const v = movie.el;
  g.save(); g.globalAlpha = a;
  g.fillStyle = '#0b0910'; g.fillRect(0, 0, W, H);
  if (v && v.readyState >= 2 && v.videoWidth) {
    // 横長の登場映像は、縦長用の飾り枠を付けずに全体を収める。
    if (v.videoWidth > v.videoHeight && v.videoHeight > 0) {
      const scale = Math.min(W / v.videoWidth, H / v.videoHeight);
      const w = v.videoWidth * scale, h = v.videoHeight * scale;
      g.drawImage(v, (W - w) / 2, (H - h) / 2, w, h); drawVeil(g, movie.src, v.currentTime);
      g.restore();
      return;
    }
    // 一度に縮める・のばすと四角いむらが出るので、160 → 40 → 20 → 40 → 160 と、段をふむ
    blur ||= [160, 40, 20].map((n) => { const c = document.createElement('canvas'); c.width = n; c.height = Math.round(n * 0.5625); const b = c.getContext('2d'); b.imageSmoothingEnabled = true; b.imageSmoothingQuality = 'high'; return { c, b }; });
    const [m, n, l] = blur, vh = m.c.width * (v.videoHeight / v.videoWidth), put = (to, from) => to.b.drawImage(from.c, 0, 0, to.c.width, to.c.height);
    m.b.drawImage(v, 0, (m.c.height - vh) / 2, m.c.width, vh);
    put(n, m); put(l, n); put(n, l); put(m, n);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(m.c, 0, 0, W, H);
    g.fillStyle = 'rgba(11,9,16,0.62)'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0b0910'; g.fillRect(VX - 16, 0, VW + 32, H);
    g.drawImage(v, VX, 0, VW, H); drawVeil(g, movie.src, v.currentTime);
  } else { g.fillStyle = '#0b0910'; g.fillRect(VX - 16, 0, VW + 32, H); }
  for (const s of [-1, 1]) {
    const x = W / 2 + s * (VW / 2 + 16);
    g.fillStyle = '#d4a72c'; g.fillRect(x - 1.5, 0, 3, H);
    g.fillStyle = 'rgba(212,167,44,0.6)'; g.fillRect(x - s * 9 - 0.5, 0, 1, H);
    for (const [y, r] of [[H / 2, 13], [H / 2 - 46, 6], [H / 2 + 46, 6]]) {
      g.beginPath(); g.moveTo(x, y - r * 1.4); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.4); g.lineTo(x - r, y); g.closePath();
      g.fillStyle = '#0b0910'; g.fill(); g.strokeStyle = '#ffd84a'; g.lineWidth = 2; g.stroke();
    }
  }
  g.restore();
}
// 右下の案内（対バンの演出と同じ言葉と形）。受けない間は、薄く出す
function drawHint(app, g, armed) {
  const y = 664, w = 239, h = 39, x = Math.min(W - 23, Math.round(btnEdge(app, y, y + h))) - w;
  g.save(); g.globalAlpha = armed ? 0.9 : 0.35;
  g.fillStyle = 'rgba(8,8,22,0.81)'; g.fillRect(x, y, w, h);
  g.font = `700 20px ${BODY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  g.fillText('攻撃・タップでスキップ', x + w / 2, y + 27);
  g.restore();
}
// 飛ばす操作を受けるか。quiet：なにも押していない秒数、all：出てからの秒数
export const canSkip = (quiet, all) => quiet >= QUIET || all >= MASH;
const pressed = (app) => app.input.confirm || app.input.pressed('attack') || app.pointer.clicked;
const holding = (app) => app.input.down('attack') || app.pointer.down;

// ---- 話の頭（play.js から）。流す物が無ければ null ----
export function createEntry(app, w, params) {
  const p = w.player, me = p.char, kind = pickEntry(me, params, entrySeen(me.id));
  if (!kind) return null;
  const e = me.entry, b = e.before ? charById(e.before) : null;
  const before = b && assets.charReady(b.key) ? b : null; // 絵が読めていなければ、はじめから選んだキャラの姿
  const movie = createMovie(app, e[kind], e.vol || 1);
  let phase = 'stand', t = 0, all = 0, quiet = 0, out = 0;

  // 選んだキャラの姿になって、操作を始める。shown：ムービーを終わりまで見せた（見せていなければ、短い光でつなぐ）
  function finish(shown) {
    phase = 'out'; out = shown ? FADE_OUT : 0;
    params.entryShown = true;
    if (!entrySeen(me.id)) { save.data.entry[me.id] = true; save.store(); }
    if (shown) movie.hush(); else { movie.stop(); app.audio.sfx('special_start'); w.fx.flash('#e6f2ff', 0.75, 0.5); }
    const y = p.y - me.standH * 0.55, col = me.color || '#ffd84a';
    w.fx.ring(p.x, y, { r1: 240, life: 0.55, width: 14, color: col });
    w.fx.gems(p.x, y, 10, col, 1); w.fx.gems(p.x, y, 10, col, -1);
    w.say('start', 6); say(me, 'start');
  }
  return {
    get busy() { return phase === 'stand' || phase === 'movie'; },
    get phase() { return phase; },
    // いま見せている姿（体力の横の顔）。自機のキャラそのもの（p.char）は替えない：対バンの掛け合い・記録・声が、これを見て決まる
    get look() { return this.busy && before ? before : me; },
    // true の間は、ゲームを進めない
    update(dt) {
      if (phase === 'done') return false;
      if (phase === 'out') { out -= dt; if (out <= 0) { movie.stop(); phase = 'done'; } return false; }
      if (document.hidden) return true;
      t += dt; all += dt; movie.update(dt);
      const go = pressed(app), armed = canSkip(quiet, all);
      if (go || holding(app)) quiet = 0; else quiet += dt;
      if (go && armed) { finish(false); return true; }
      if (phase === 'stand') {
        w.danmaku.update(dt, null);
        if (movie.state === 'fail' && t >= STAND || t > LOAD_MAX) finish(false);
        else if (movie.state === 'ready' && t >= STAND) { phase = 'movie'; t = 0; movie.start(); }
      } else if (movie.state === 'end') finish(true);
      else if (movie.state === 'fail') finish(false);
      return true;
    },
    pause(on) { if (phase === 'movie') movie.pause(on); },
    // すぐに変身を済ませる（デバッグの「いまの話」の操作から）
    skip() { if (this.busy) finish(false); },
    // 立っている間の自機（世界の座標）。描いたら true
    drawPlayer(g) {
      if (!this.busy || !before) return false;
      const f = idleFrame(before, all), k = clamp01(t / STAND);
      drawFrame(g, before.skey + f.sheet, f.frame, p.x, p.y + 2, playerScale(f.sheet, before, f.frame), p.facing < 0);
      // 胸もとから、金の光がひろがっていく
      const y = p.y - before.standH * 0.6, r = 30 + 130 * k;
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(p.x, y, 2, p.x, y, r);
      gr.addColorStop(0, `rgba(255,226,140,${0.75 * k})`); gr.addColorStop(0.35, `rgba(255,206,90,${0.3 * k})`); gr.addColorStop(1, 'rgba(255,190,60,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, y, r, 0, Math.PI * 2); g.fill(); g.restore();
      return true;
    },
    // 画面いっぱいに描く分
    draw(g) {
      if (phase === 'movie') drawMovie(g, movie, clamp01(t / FADE_IN));
      else if (phase === 'out' && out > 0) drawMovie(g, movie, out / FADE_OUT);
      if (this.busy) drawHint(app, g, canSkip(quiet, all));
    },
    destroy() { movie.stop(); phase = 'done'; },
  };
}

// ---- キャラを選んだとき：短い版だけを流す画面 ----
// 流す物があるか（ほかのキャラから替えたときだけ）
export const hasPickEntry = (c, prevId) => REAL && !!(c.entry && c.entry.short) && c.id !== prevId;
export function createEntryScene(app) {
  let movie = null, t = 0, all = 0, quiet = 0, onExit = null, playing = false;
  const leave = () => { const go = onExit; onExit = null; if (go) go(); };
  return {
    enter(p) {
      t = all = quiet = 0; playing = false; onExit = p.onExit;
      movie = createMovie(app, p.char.entry.short, p.char.entry.vol || 1, SCENE_TRY);
    },
    exit() { if (movie) movie.stop(); movie = null; },
    touchHide: () => 'cine',
    update(dt) {
      if (!movie || document.hidden) return;
      t += dt; all += dt; movie.update(dt);
      const go = pressed(app) || app.input.pressed('ok') || app.input.pressed('cancel'), armed = canSkip(quiet, all);
      if (go || holding(app) || app.input.down('ok') || app.input.down('cancel')) quiet = 0; else quiet += dt;
      if (go && armed) { leave(); return; }
      if (!playing) {
        if (movie.state === 'ready') { playing = true; t = 0; movie.start(); }
        else if (movie.state === 'fail' || t > SCENE_LOAD_MAX) leave();
      } else if (movie.state === 'end' || movie.state === 'fail') leave();
    },
    draw(g) {
      g.fillStyle = '#0b0910'; g.fillRect(0, 0, W, H);
      if (!movie || !playing) return;
      drawMovie(g, movie, clamp01(t / 0.2));
      drawHint(app, g, canSkip(quiet, all));
    },
  };
}
