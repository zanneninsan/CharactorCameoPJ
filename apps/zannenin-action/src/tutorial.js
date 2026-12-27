// チュートリアル（操作のおけいこ）。2026-12-23 追加。文言・並び・数はすべて仮。
//
// - 専用の小さな部屋（tutorialLevel）を、ふつうのプレイ画面（play.js）で動かす。ここは、その進行役。
// - はじめに操作の形（タッチ：移動のしかたとボタンの数。PC：キーボードかマウスか）をえらぶ。
//   えらんだあとも、画面に出しっぱなしの切り替えの札で、いつでも何度でも変えられる（押すと、その場で変わる）。
// - 動作を1つずつ、その動作を使わないと進めない形で練習する（的は、決まった技でしか割れない）。
// - 体力は減らない。経験値・金貨・図鑑・記録・実績は動かさない。
// - 済みの目印（tutorial-flag.js）を立てるのは play.js（最後までやった・とばした、のとき。次の画面へ進む前）。
// - はじめての人は、題名の画面から先へ進もうとしたときに、ここへ回される（main.js の go。終わると、進もうとしていた先へ行く）。
// - 「世界一丁寧なチュートリアル」というネタの文（※の注意書き・ほめ言葉・弾幕コメント・修了証）は tutorial-lines.js。
//   操作の説明（下の text・hint）は、分かりやすさを優先して、ふざけない。語り手は教祖（ていねいな「です・ます」）。
import { TILE, W, H, ZOOM } from './level.js';
import { assets, drawFrame } from './assets.js';
import { DISP, POP } from './fonts.js';
import { save } from './save.js';
import { padOpt } from './pad.js';
import { mouseOpt, touchOpt, TOUCH_CAPABLE } from './input.js';
import { K, MK } from './ctltext.js';
import { GAUGE_MAX } from './player.js';
import { say as voiceSay } from './voice.js';
import { charById } from './characters.js';
import { NOTE, PRAISE, WORDS, CLAP, MISS, WAIT, PAD, CHAT, SEALS, FIN, LESSON_VOICES, praiseVoice, lessonVoice } from './tutorial-lines.js';
import { createSpeaker } from './talk.js';

const T = TILE;
// 部屋の大きさ（マス）。両はしは壁、穴は無い。
const LW = 20, LH = 14, GY = 12;

export function tutorialLevel() {
  const tiles = [];
  for (let y = 0; y < LH; y += 1) {
    let row = '';
    for (let x = 0; x < LW; x += 1) row += (y >= GY || x === 0 || x === LW - 1) ? '#' : '.';
    tiles.push(row);
  }
  return { version: 1, name: '操作のおけいこ', theme: 'cathedral', w: LW, h: LH, tiles, ents: [{ t: 'start', x: 6, y: GY - 1 }] };
}

// プレイ画面へ渡す設定。first：はじめての人に自動で挟んだ回（やめる、の代わりに、スキップを出す）
export function tutorialParams(app, opt = {}) {
  return { level: tutorialLevel(), from: 'tutorial', first: !!opt.first, bgm: 'title', onExit: opt.onExit || (() => app.go('home')) };
}

// ---- 切り替えの札に出す、操作の形 ----
const ICON = {
  stick: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="4.2" fill="currentColor"/></svg>',
  dpad: '<svg viewBox="0 0 24 24"><path d="M9 2.5h6v6.5h6.5v6H15v6.5H9V15H2.5V9H9z" fill="currentColor"/></svg>',
  combo: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.4" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><rect x="9.5" y="1" width="5" height="3.6" rx="1" fill="currentColor"/><rect x="9.5" y="19.4" width="5" height="3.6" rx="1" fill="currentColor"/><rect x="1" y="9.5" width="3.6" height="5" rx="1" fill="currentColor"/><rect x="19.4" y="9.5" width="3.6" height="5" rx="1" fill="currentColor"/></svg>',
  full: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="18.5" cy="18" r="3.6"/><circle cx="10" cy="19" r="3.2"/><circle cx="19" cy="9.8" r="2.7"/><circle cx="11.5" cy="11" r="2.7"/><circle cx="4" cy="12.5" r="2.5"/><circle cx="5.5" cy="5" r="2.2"/></svg>',
  lite: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="17.5" cy="17.5" r="4.4"/><circle cx="7.5" cy="18" r="3.9"/><circle cx="8" cy="8" r="3.3"/><circle cx="17.5" cy="8" r="3.1"/></svg>',
  compact: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="17" cy="17" r="5"/><circle cx="6.5" cy="17.5" r="4.4"/><circle cx="14" cy="6.5" r="3.8"/></svg>',
  off: '<svg viewBox="0 0 24 24"><rect x="1.5" y="5.5" width="21" height="13" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 9.5h2M9 9.5h2M13 9.5h2M17 9.5h2M5 12.5h2M9 12.5h2M13 12.5h2M17 12.5h2M7.5 15.5h9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  aim: '<svg viewBox="0 0 24 24"><rect x="6.5" y="2" width="11" height="17" rx="5.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 2v6.5M6.5 8.5h11" stroke="currentColor" stroke-width="1.4"/><path d="M19.5 15.5l3 6-2.4-.6-1.4 2z" fill="currentColor"/></svg>',
  keys: '<svg viewBox="0 0 24 24"><rect x="9" y="2" width="11" height="17" rx="5.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M14.5 2v6.5M9 8.5h11" stroke="currentColor" stroke-width="1.4"/><path d="M1.5 17.5l3-2.6v5.2zM7 17.5l-1.5 0" fill="currentColor" stroke="currentColor" stroke-width="1.4"/><rect x="1" y="20.5" width="8" height="2.4" rx="1" fill="currentColor"/></svg>',
};
const GROUPS = TOUCH_CAPABLE ? [
  { kind: 'move', name: '移動', opts: [
    { v: 'stick', label: 'スティック', note: '指をすべらせて、8方向へ。走りながら上下を入れやすい。' },
    { v: 'dpad', label: '十字キー', note: '上下左右がはっきり分かれた十字。押した腕が光る。' },
    { v: 'combo', label: 'スティック＋十字', short: '両方', note: 'スティックの先に、十字のボタン。好きなほうで動かせる。' },
  ] },
  { kind: 'btns', name: 'ボタン', opts: [
    { v: 'full', label: 'よくばり', sub: '6つ', note: '動作ごとに、ボタンが1つずつ。' },
    { v: 'lite', label: 'ほどほど', sub: '4つ', note: '跳・攻・技・避の4つ。弾は「攻」を長押し、奥義は「技」を長押し。' },
    { v: 'compact', label: 'ひかえめ', sub: '3つ', note: '跳・攻・技の3つ。ダッシュは、同じ向きへ すばやく2回。' },
  ] },
] : [
  { kind: 'mouse', name: '操作', opts: [
    { v: 'off', label: 'キーボード', note: '移動も動作も、キーで。' },
    { v: 'aim', label: 'マウス', sub: 'カーソルの向き', note: '左クリックで攻撃、右クリックで弾。カーソルのある側へ出る。移動はキー。' },
    { v: 'keys', label: 'マウス', sub: '向きはキー', note: 'クリックで攻撃と弾。向きは、移動のキーで決める。' },
  ] },
];
const current = (kind) => (kind === 'move' ? touchOpt.move : kind === 'btns' ? touchOpt.btns : mouseOpt.mode);
function choose(kind, v) {
  if (kind === 'move') touchOpt.move = v;
  else if (kind === 'btns') touchOpt.btns = v;
  else mouseOpt.mode = v;
}
// いまの操作の形。選んである物の名前（full は組の名前つき）と、ひとことの説明（ポーズの「操作の設定」でも使う）
export const schemeNotes = () => GROUPS.map((gr) => {
  const o = gr.opts.find((x) => x.v === current(gr.kind)) || gr.opts[0], name = o.sub ? `${o.label}（${o.sub}）` : o.label;
  return { name, full: `${gr.name}：${name}`, note: o.note };
});
export const schemeName = () => schemeNotes().map((s) => s.name).join(' ／ ');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kb = (s) => `<kbd>${esc(s)}</kbd>`;
const tb = (s) => `<kbd class="tb">${esc(s)}</kbd>`;
const ms = (s) => `<kbd class="ms">${esc(s)}</kbd>`;

// 案内に出す、動作ごとの押し方（HTML）。dev：'pad' のときは、ゲームパッドのボタンの名前で出す。
function controls(dev) {
  if (TOUCH_CAPABLE && dev !== 'pad') {
    const few = touchOpt.few, pad = { stick: 'スティック', dpad: '十字キー', combo: 'スティックか十字' }[touchOpt.move];
    const sp = tb(few ? '技' : '必');
    return {
      kind: 'touch', few, compact: touchOpt.compact,
      lr: `${pad}の左右`, up: `${pad}の上`, down: `${pad}の真下`, upSide: `${pad}のななめ上`, downSide: `${pad}のななめ下`,
      jump: tb('跳'), attack: tb('攻'), shot: few ? `${tb('攻')}の長押し` : tb('弾'), dash: touchOpt.compact ? '同じ向きへ すばやく2回' : tb('避'),
      special: sp, ultimate: few ? `${sp}の長押し` : tb('超'), pause: tb('Ⅱ'),
    };
  }
  if (dev === 'pad') {
    const b = (a) => { const i = padOpt.get(a).find((x) => x != null); return i == null ? 'なし' : padOpt.label(i); };
    return {
      kind: 'pad', lr: '十字キーか左スティックの左右', up: '上', down: '真下', upSide: 'ななめ上', downSide: 'ななめ下',
      jump: kb(b('jump')), attack: kb(b('attack')), shot: kb(b('shot')), dash: kb(b('dash')), special: kb(b('special')), ultimate: kb(b('ultimate')), pause: kb(b('pause')),
    };
  }
  if (mouseOpt.on) {
    const L = MK('left'), R = MK('right');
    return {
      kind: 'mouse', aim: mouseOpt.aim,
      lr: `${kb(L)}${kb(R)}`, up: kb(MK('up')), down: kb(MK('down')), upSide: `${kb(MK('up'))}と、${kb(L)}か${kb(R)}`, downSide: `${kb(MK('down'))}と、${kb(L)}か${kb(R)}`,
      jump: kb(MK('jump')), attack: ms('左クリック'), shot: ms('右クリック'), dash: kb(MK('dash')), special: kb(MK('special')), ultimate: kb(MK('ultimate')), pause: kb(MK('pause')),
    };
  }
  const L = K('left'), R = K('right');
  return {
    kind: 'key',
    lr: `${kb(L)}${kb(R)}`, up: kb(K('up')), down: kb(K('down')), upSide: `${kb(K('up'))}と、${kb(L)}か${kb(R)}`, downSide: `${kb(K('down'))}と、${kb(L)}か${kb(R)}`,
    jump: kb(K('jump')), attack: kb(K('attack')), shot: kb(K('shot')), dash: kb(K('dash')), special: kb(K('special')), ultimate: kb(K('ultimate')), pause: kb(K('pause')),
  };
}

// 段ごとに、光らせる画面のボタン（タッチ）。ボタンの少ない配置では、押すボタンが変わる。
function needOf(id, c) {
  const shot = c.few ? 'attack' : 'shot';
  return {
    stand: '', move: 'move', jump: 'jump', crouch: 'move', dash: c.compact ? 'move' : 'dash', attack: 'attack', air: 'jump attack', dup: 'move attack',
    akick: 'jump move attack', sweep: 'move attack', slide: c.compact ? 'move attack' : 'dash attack', shot, aim: `move ${shot}`, special: 'special', ultimate: c.few ? 'special' : 'ultimate', pause: 'pause',
  }[id] || '';
}

export function createTutorial(w, app, opt = {}) {
  const p = w.player, fx = w.fx, audio = app.audio;
  const FY = GY * T;                               // 床の高さ
  const X0 = T + 34, X1 = (LW - 1) * T - 34, CX = (LW * T) / 2; // 動ける範囲と、まん中
  const KK = p.k;                                  // 背丈の比（技の届く高さに掛ける）
  const clampX = (x) => Math.max(X0 + 30, Math.min(X1 - 30, x));
  const st = {
    i: -1, L: null, s: {}, count: 0, need: 0, phase: 'run', t: 0, doneT: 0, toast: 0, toastText: '',
    leave: null,      // 'clear'｜'skip'｜'quit'：play.js が見て、画面を出る
    objs: [], dev: 'key', skipArm: 0, layT: 0, paused: false,
    toastSub: '', toastMore: '', toastSeal: '', sealHit: false,
    clapN: 0, clapT: 0,   // 「ほめられた回数」の横に出す「＋88」
    fwLeft: 0, fwT: 0,    // 課を終えたときの、祝いの花火（残りの数と、次までの秒）
    missMsg: '', missT: 0, missLife: 0, missTone: 'miss', // 画面の札：やり直しの わけ（miss）と、進まないときの教祖のひとこと（wait）
    // 修了証に書く数（かかった秒数、ほめられた回数、割った的、跳んだ回数、やり直した回数）
    stat: { time: 0, praise: 0, steps: 0, targets: 0, jumps: 0, retries: 0 },
    padSeen: false, padT: 0, // ゲームパッドを、このおけいこで触ったか。つながったときのひとことを出す残りの秒数
    waitT: 0, waitI: 0, chatT: 4, air: false, doneN: 0, finT: 0, gradT: 0, praise: '', praiseT: 0,
  };
  const TOAST = 2.7; // ほめ言葉を出している秒数（そのあと、次の課へ）。大げさに ほめるぶん、長め
  const SEAL_AT = 0.5; // 大きな字が出てから、はんこを押すまでの秒数
  const CLAP_SEC = 1.1; // 「＋88」を出しておく秒数
const MISS_SEC = 1.9; // やり直しの わけを出しておく秒数
  const PAD_SEC = 4; // パッドがつながったときの ひとことを出しておく秒数
  // 見ている人の弾幕コメント（設定で切ってあれば、流れない）
  const chat = (list, n = 2, spread = 1.2) => { if (list && w.danmaku && w.danmaku.say) w.danmaku.say(list, n, spread); };
  // 語り手は教祖。ほめ言葉の声は、残念院さんの声（遊んでいるキャラが だれでも）
  const guru = charById('zannenin');
  // 教祖の声（ほめ言葉・やり直し・待ち・式のおわり）。やり直しと待ちは、何か言っている間は言わない
  const sp = createSpeaker(audio);
  const aside = (text) => { const v = lessonVoice(text); if (v) { sp.warm([v]); sp.aside(v, { pri: 3, polite: true, gap: 4, group: 'lesson' }); } };
  const PRAISE_VOICE = ['combo5', 'combo10', 'combo20', 'combo30', 'combo50'];

  // ---- 的（決まった技でしか割れない）。敵の一覧（w.enemies）に入れて、攻撃の当たりをそのまま使う ----
  function addTarget(o) {
    const e = {
      tut: true, variant: 'target', def: {}, isBoss: false, fly: true, dead: false, remove: false,
      x: o.x, cy: FY - o.up, r: o.r || 34, label: o.label || '', color: o.color || '#ffd84a', shield: !!o.shield,
      t: 0, ph: Math.random() * 6, shake: 0, sayT: 0, goneT: 0,
    };
    e.w = e.r * 2; e.h = e.r * 2; e.y = e.cy + e.r;
    // wide：当たりを、見た目の円より左右へ広げる量。tall：上へ広げる量（省くと、見た目のまま）
    const wide = o.wide || 0, tall = o.tall || 0;
    e.box = () => ({ x: e.x - e.r - wide, y: e.cy - e.r - tall, w: (e.r + wide) * 2, h: e.r * 2 + tall });
    e.takeHit = (spec) => {
      if (e.dead || st.phase === 'done') return false;
      const res = o.accept ? o.accept(spec) : true;
      if (res !== true) {
        // ちがう技：はじいて、割り方を教える
        e.shake = 0.25;
        if (e.sayT <= 0) { e.sayT = 0.7; audio.sfx('guard'); fx.spark(e.x, e.cy, '#cfe6ff', 6, 300); { const msg = res || 'その技では 割れませんわ'; fx.text(inView(e.x, msg.length * 11 + 14), e.cy - e.r - 18, msg, { size: 20, color: '#cfe6ff', life: 1.1 }); } }
        return false;
      }
      e.dead = true; e.goneT = 0.16; st.stat.targets += 1;
      audio.sfx(spec.heavy ? 'hit_heavy' : 'hit1'); audio.sfx('break_block', { vol: 0.5 });
      fx.hit(e.x, e.cy, true); fx.ring(e.x, e.cy, { r1: e.r * 3.2, life: 0.3, color: e.color, width: 8 }); fx.debris(e.x, e.cy, e.color, 10, 420);
      if (o.onBreak) o.onBreak(e);
      return true;
    };
    e.update = (dt) => { e.t += dt; if (e.shake > 0) e.shake -= dt; if (e.sayT > 0) e.sayT -= dt; if (e.dead) { e.goneT -= dt; if (e.goneT <= 0) e.remove = true; } };
    e.draw = (g) => drawTarget(g, e);
    w.enemies.push(e); st.objs.push(e);
    fx.ring(e.x, e.cy, { r0: e.r * 2.4, r1: e.r, life: 0.22, color: e.color, width: 5 });
    return e;
  }
  // 稽古人形（動かない・倒れない）。当たった技を onHit へ渡す。
  function addDummy(x, onHit) {
    const e = { tut: true, variant: 'dummy', def: {}, isBoss: false, fly: false, dead: false, remove: false, x, y: FY, w: 76, h: 156, t: 0, wob: 0, wobV: 0 };
    e.box = () => ({ x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h });
    e.takeHit = (spec, dir) => {
      if (e.dead) return false;
      e.wobV += dir * (spec.heavy ? 11 : 6);
      fx.hit(e.x + (Math.random() - 0.5) * 24, e.y - 96 + (Math.random() - 0.5) * 30, !!spec.heavy);
      audio.sfx(spec.heavy ? 'hit_heavy' : (Math.random() < 0.5 ? 'hit1' : 'hit2'));
      if (onHit) onHit(spec, dir);
      return true;
    };
    e.update = (dt) => { e.t += dt; e.wobV += -e.wob * 90 * dt; e.wobV *= Math.max(0, 1 - 5 * dt); e.wob += e.wobV * dt; e.wob = Math.max(-0.5, Math.min(0.5, e.wob)); };
    e.draw = (g) => drawDummy(g, e);
    w.enemies.push(e); st.objs.push(e);
    fx.ring(e.x, e.y - 80, { r0: 160, r1: 50, life: 0.25, width: 6 });
    return e;
  }
  const UP_WIDE = 40, UP_TALL = 60; // 「上」の的の当たりを、左右と上へ広げる量（tools/tutorial-play.mjs が、全キャラで割れる幅を見る）
  const MELEE_HINT = { shot: '弾ではなく、攻撃で', special: '必殺技ではなく、攻撃で' };
  // 打撃の、決まった技だけを受ける
  // spec.partner：飛んでいった相棒の打撃（遠くへ届くので弾と同じに扱われるが、ここでは出した技として見る。値は、共通の技の名前）
  const isShot = (spec) => !!spec.shot && !spec.partner;
  const moveOf = (spec) => spec.partner || p.move?.like || p.moveId;
  const byMove = (ids, hint) => (spec) => {
    if (isShot(spec)) return MELEE_HINT.shot;
    if (spec.special) return MELEE_HINT.special;
    return ids.includes(moveOf(spec)) || hint;
  };

  // 的を置ける高さの上限（床からの高さ）。手引きの札がゲーム画面の上に重なるぶん、下げる（的が札の後ろに隠れないように）。
  // 札の高さは、端末の向きと文の長さで変わるので、段が始まるたびに、置いた札の下端から計算する。r：的の半径。
  function ceil(r = 34) {
    if (!card || !root || root.classList.contains('portrait')) return 400;
    const cr = app.canvas.getBoundingClientRect();
    if (!cr.height) return 400;
    const cardB = ((card.getBoundingClientRect().bottom - cr.top) / cr.height) * H; // 札の下端（720 の座標）
    const floorB = (FY - (LH * T - w.viewH)) * ZOOM;                                // 床（720 の座標。カメラは下に着いている）
    return (floorB - cardB) / ZOOM - r - 8;
  }
  // want：置きたい高さ、min：これより下げると練習にならない高さ（下げすぎない）
  const upTo = (want, r = 34, min = 0) => Math.max(min, Math.min(want, ceil(r)));

  // 頭の上に出す文字の x。half：文字の幅の半分。画面（カメラ）の内側へ寄せる。
  const inView = (x, half) => Math.max(w.camX + half, Math.min(w.camX + w.viewW - half, x));
  function later(sec, fn) { st.s.timers = st.s.timers || []; st.s.timers.push({ t: sec, fn }); }
  // 「ほめられた回数」を足す（横に「＋n」を出す）
  function clap(n) { st.stat.praise += n; st.clapN = n; st.clapT = CLAP_SEC; }
  // 課を終えたときの、祝いの花火（画面のあちこちに、色ちがいの輪と火花）
  const FW_COLORS = ['#ffd84a', '#ff9c8a', '#9fe8ff', '#c8ffb0', '#e2b8ff', '#fff3c4'];
  function firework(dt) {
    if (st.fwLeft <= 0) return;
    st.fwT -= dt;
    if (st.fwT > 0) return;
    st.fwT = 0.13; st.fwLeft -= 1;
    const x = w.camX + w.viewW * (0.08 + Math.random() * 0.84), y = w.camY + w.viewH * (0.1 + Math.random() * 0.5);
    const c = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
    fx.ring(x, y, { r1: 80 + Math.random() * 70, life: 0.4, color: c, width: 6 });
    fx.spark(x, y, c, 12, 520); fx.debris(x, y, c, 8, 420);
  }
  function ok(n = 1) {
    if (st.phase !== 'run' || !st.need) return;
    st.count = Math.min(st.need, st.count + n);
    st.stat.steps += 1; clap(CLAP.step); st.waitT = 0; st.waitI = 0;
    // 1つ進むたびに、ほめる（世界一ていねいなので）。進むほど、言うことも 字も 大きくなる
    const wi = st.stat.steps - 1;
    const word = WORDS[wi < WORDS.length ? wi : WORDS.length - 10 + ((wi - WORDS.length) % 10)];
    const big = Math.min(1, wi / 20);
    // 最後の1つは、まん中の大きな字（complete）に任せる（頭の上の字と重なるので）
    if (st.count < st.need) {
      const tx = `${st.count} / ${st.need}　${word}`, size = Math.round(26 + 8 * big);
      fx.text(inView(p.x, Math.min(w.viewW / 2 - 4, tx.length * size * 0.5)), p.y - p.h - 44, tx, { size, color: '#ffd84a', life: 1.1 });
      fx.ring(p.x, p.y - p.h * 0.5, { r1: 120 + 90 * big, life: 0.3, width: 6 });
      fx.spark(p.x, p.y - p.h - 20, '#fff3c4', 6 + Math.round(8 * big), 380);
    }
    audio.sfx('coin', { vol: 0.7 });
    chat(CHAT.ok, 2, 0.6);
    renderPips();
    if (st.count >= st.need) complete();
  }
  function miss(msg, chatList) {
    if (st.phase !== 'run') return;
    st.count = 0; st.stat.retries += 1;
    chat(chatList || CHAT.miss, 2, 0.8);
    // やり直しの わけは、画面の札で出す（drawScreen。頭の上の字だと、流れる弾幕コメントに隠れて読めない）
    st.missMsg = msg; st.missT = st.missLife = MISS_SEC; st.missTone = 'miss'; aside(msg);
    audio.sfx('ui_cancel');
    renderPips();
  }
  // しゃがみの課：しゃがまずに やりすごした（ダッシュ・ジャンプ・立ったまま）
  function dodged(j) {
    if (j.dash) miss(MISS.crouchDash, CHAT.missDash);
    else if (j.jump) miss(MISS.crouchJump, CHAT.missJump);
    else miss(MISS.crouchStand);
  }
  function complete() {
    const pr = PRAISE[st.L.id] || ['できた！', '', ''];
    const stand = !!st.L.stand; // 「立つ」の課は、いちばん かんたんなので、いちばん 大げさに祝う
    st.phase = 'done'; st.doneT = TOAST; st.toast = TOAST; st.missT = 0; st.toastText = pr[0]; st.toastSub = pr[1]; st.toastMore = pr[2] || '';
    // はんこ（修了証に並ぶ印と同じ字）を、大きな字の横へ押す
    st.toastSeal = SEALS[LESSONS.slice(0, st.i + 1).filter((l) => !l.pick && !l.free).length - 1] || ''; st.sealHit = false;
    // まだ読めていなければ、いつもの短いほめ言葉
    const pv = praiseVoice(st.L.id);
    if (pv && audio.voiceReady?.(pv)) { st.praise = pv; st.praiseT = 0; } else voiceSay(guru, PRAISE_VOICE[st.doneN % PRAISE_VOICE.length]);
    st.doneN += 1;
    clap(stand ? CLAP.stand : CLAP.done);
    chat(st.L.id === 'stand2' ? CHAT.doneStand2 : (stand ? CHAT.doneStand : CHAT.done), stand ? 14 : 9, 2.0);
    audio.sfx('checkpoint'); audio.sfx('cheer', { vol: 0.75 }); fx.flash('#fff3c4', 0.34, 0.4); fx.shake(5, 0.25);
    fx.ring(p.x, p.y - p.h * 0.5, { r1: 240, life: 0.45, width: 12 });
    fx.ring(p.x, p.y - p.h * 0.5, { r1: 440, life: 0.7, width: 8 });
    st.fwLeft = stand ? 16 : Math.min(12, 5 + Math.floor(st.doneN / 2)); st.fwT = 0;
    if (root) root.classList.add('ok');
  }
  function cleanup() {
    for (const e of st.objs) { if (!e.dead) fx.spark(e.x, e.cy != null ? e.cy : e.y - 80, '#fff3c4', 5, 240); e.dead = true; e.remove = true; }
    st.objs = [];
    for (const s of w.eshots) if (s.tut) s.dead = true;
    st.s = {};
  }

  // ---- おけいこの段 ----
  // 「立つ」の課（何もしないで立つ。「動かない」も、ちゃんと判定する）。sec：立っている秒数。
  // 1課目（2秒）と、忘れた頃の おさらい（5秒）で使う。
  const standLesson = (id, title, sec, text, hint) => ({
    id, title, need: 1, stand: sec, text: () => text, hint: () => hint,
    setup() { st.s.still = 0; st.s.said = 0; st.s.half = false; },
    update(dt) {
      const s = st.s;
      const calm = p.onGround && Math.abs(p.vx) < 4 && !p.move && !p.crouch && p.state === 'idle';
      if (calm) {
        s.still += dt;
        if (sec >= 4 && !s.half && s.still >= sec / 2) { s.half = true; chat(CHAT.standHalf, 3, 1.2); }
        if (s.still >= sec) ok();
      } else {
        if (s.still > 0.5 && s.said <= 0) {
          s.said = 1.5;
          const m = MISS[id] || MISS.stand;
          miss(typeof m === 'function' ? m(Math.max(1, Math.ceil(sec - s.still))) : m);
        }
        s.still = 0; s.half = false;
      }
      if (s.said > 0) s.said -= dt;
    },
  });
  const N = (c, a) => c[a];
  const LESSONS = [
    {
      id: 'pick', title: '操作をえらぶ', pick: true,
      text: () => (TOUCH_CAPABLE
        ? '移動のしかたと、ボタンの数を、<b>下の札</b>で えらびましょう。いま出ているボタンで、そのまま動かせます。'
        : '遊び方を、<b>下の札</b>で えらびましょう。えらぶと、その場で切り替わります。そのまま動かして 試せます。'),
      hint: () => `おけいこの間は、いつでも 何度でも 切り替えられます。お急ぎの方は、右上の「${opt.first ? 'スキップ' : 'やめる'}」へ。`,
    },
    // ていねいすぎる1課目：何もしないで立つ
    standLesson('stand', '立つ', 2, 'まずは、立ちましょう。何も押さずに、<b>2秒</b>、じっと立っていてください。', '……もう、立てていますわね。その調子ですわ。'),
    {
      id: 'move', title: '左右にうごく', need: 2,
      text: (c) => `${c.lr} で、左右へ歩きます。光っている所まで、歩いていきましょう。`,
      setup() {
        const far = p.x < CX ? CX + 340 : CX - 340;
        st.s.marks = [{ x: far }, { x: CX * 2 - far }]; st.s.k = 0;
      },
      update() {
        const b = st.s.marks[st.s.k];
        if (b && p.onGround && Math.abs(p.x - b.x) < 46) { fx.ring(b.x, FY - 60, { r1: 150, life: 0.35 }); st.s.k += 1; ok(); }
      },
    },
    {
      id: 'jump', title: 'ジャンプ', need: 3,
      text: (c) => `${c.jump} で、ジャンプ。長く押すほど、高く跳びます。頭の上の光の玉を、3つ 取りましょう。`,
      // キャラや覚えた技で増える動きも、ここで知らせる（ふわり降下：魔法少女。二段ジャンプ：布教所で覚える技）
      hint: () => (p.stats.glide ? '落ちている間も 押しつづけると、ふわりと降ります。' : save.skill('doubleJump') ? '空中で もう一度押すと、二段ジャンプ。' : ''),
      setup() { st.s.orbs = [{ x: CX - 270, up: p.h + 62 }, { x: CX, up: p.h + 62 }, { x: CX + 270, up: upTo(p.h + 100, 28, p.h + 62) }].map((o) => ({ ...o, got: false, t: Math.random() * 6 })); },
      update(dt) {
        for (const o of st.s.orbs) {
          o.t += dt;
          const oy = FY - o.up;
          if (!o.got && Math.abs(p.x - o.x) < p.w / 2 + 28 && oy + 28 > p.y - p.h && oy - 28 < p.y) { o.got = true; audio.sfx('pickup'); fx.spark(o.x, oy, '#ffd84a', 12, 380); fx.ring(o.x, oy, { r1: 90, life: 0.25, width: 6 }); ok(); }
        }
      },
    },
    {
      id: 'crouch', title: 'しゃがむ', need: 3,
      text: (c) => `${c.down} で、しゃがみます。頭の高さへ飛んでくる水でっぽうを、しゃがんで <b>3回つづけて</b> よけましょう。`,
      hint: () => '赤い線が、撃つ合図です。ジャンプやダッシュで よけても、数えません。',
      setup() {
        // 立っていると当たり、しゃがむと頭の上を通る高さ
        st.s.jetH = (p.crouchH + p.h) / 2 + 4; st.s.state = 'wait'; st.s.tt = 1.0; st.s.jets = [];
        if (p.x > X1 - 320) st.s.note = true;
      },
      update(dt) {
        const s = st.s;
        // 撃ってくる相手は、いつも画面の右はしに見える所にいる（部屋が画面より広いので、自機について来る）
        s.sx = Math.min(X1 - 8, w.camX + w.viewW - 70);
        s.tt -= dt;
        if (s.state === 'wait' && s.tt <= 0) { s.state = 'aim'; s.tt = 0.75; }
        else if (s.state === 'aim' && s.tt <= 0) {
          s.state = 'wait'; s.tt = 1.05; s.kick = 0.2;
          audio.sfx('puff', { vol: 0.7 });
          const jet = { kind: 'jet', x: s.sx - 52, y: FY - s.jetH, vx: -600, vy: 0, g: 0, r: 10, dmg: 8, life: 4, t: 0, tut: true };
          w.eshots.push(jet); s.jets.push(jet);
        }
        if (s.kick > 0) s.kick -= dt;
        for (const j of s.jets) {
          if (j.judged) continue;
          const near = Math.abs(j.x - p.x) < p.w / 2 + 14;
          // しゃがみ以外で やりすごしたときは、どうよけたかも覚える（教祖が、ていねいに指摘する）
          if (near && !j.dead) { j.seen = true; if (p.crouch) j.low = true; else { j.high = true; if (p.state === 'dash') j.dash = true; else if (!p.onGround) j.jump = true; } }
          if (j.dead) {
            j.judged = true;
            // 壁まで届かずに消えた＝当たった。壁ぎわに立っていたときは、壁で消えるので、通りすぎたのと同じに数える。
            if (j.x > T + 12) miss(MISS.crouchHit);
            else if (j.seen && j.low && !j.high) ok();
            else if (j.seen) dodged(j);
          } else if (j.x < p.x - p.w / 2 - 14) {
            j.judged = true;
            if (j.seen && j.low && !j.high) ok();
            else if (j.seen) dodged(j);
          }
        }
        s.jets = s.jets.filter((j) => !j.judged);
      },
    },
    {
      id: 'dash', title: 'ダッシュ', need: 3,
      text: (c) => `${c.dash} で、ダッシュ。その間は、攻撃をすり抜けます。せまる墨の壁を、<b>3回つづけて</b> すり抜けましょう。`,
      hint: (c) => `壁へ向かって、ぶつかる直前に。向きは ${c.lr} で決まります。`,
      setup() { st.s.walls = []; st.s.tt = 1.2; },
      update(dt) {
        const s = st.s;
        s.tt -= dt;
        // 壁は、自機から遠いほうの端から来る（近いほうから出ると、見てからでは間に合わない）。dir：進む向き。
        if (s.tt <= 0) { const dir = p.x > CX ? 1 : -1; s.tt = 2.5; s.walls.push({ x: dir > 0 ? X0 - 90 : X1 + 90, dir, w: 58, t: 0 }); audio.sfx('wave', { vol: 0.5 }); }
        for (const c of s.walls) {
          c.t += dt; c.x += c.dir * 390 * dt;
          const half = c.w / 2 + p.w / 2;
          const over = Math.abs(c.x - p.x) < half;
          if (over) {
            if (p.state === 'dash') c.dashed = true;
            else if (!c.hit && p.inv <= 0 && p.damage(w.dmgOf(8), c.x - c.dir * 60)) c.hit = true;
          } else if ((c.x - p.x) * c.dir > half && !c.judged) {
            c.judged = true;
            if (c.hit) miss(MISS.dashHit);
            else if (c.dashed) ok();
          }
          if (c.x < X0 - 120 || c.x > X1 + 120) c.gone = true;
        }
        s.walls = s.walls.filter((c) => !c.gone);
      },
    },
    {
      id: 'attack', title: '攻撃', need: 2,
      text: (c) => `${c.attack} で、攻撃。つづけて押すと、3段つながります。人形に、<b>3段目まで</b> を2回 当てましょう。`,
      hint: (c) => (c.kind === 'touch' && c.few ? '「攻」は、押しっぱなしにすると 弾になります。トン、トン、トンと 押しましょう。' : c.kind === 'mouse' ? '左クリックは、押しっぱなしでも つながります。' : '当てるたびに、青いゲージが 少したまります。'),
      setup() {
        const x = clampX(p.x < CX ? p.x + 270 : p.x - 270);
        addDummy(x, (spec) => { if (!isShot(spec) && !spec.special && moveOf(spec) === 'a3') { fx.text(x, FY - 200, '三段！', { size: 30, color: '#ffd84a', life: 0.8 }); ok(); } });
      },
    },
    {
      id: 'air', title: '空中の攻撃', need: 3,
      text: (c) => `ジャンプしてから ${c.attack}。空中でも、攻撃できます。高い所の的を、3つ 割りましょう。`,
      setup() { st.s.k = 0; this.next(); },
      next() {
        const xs = [CX + 230, CX - 230, CX + 40];
        addTarget({ x: xs[st.s.k % 3], up: upTo(p.h + 96, 34, p.h + 56), label: '空', accept: byMove(['air', 'adup'], '跳んでから、攻撃で'), onBreak: () => { st.s.k += 1; ok(); if (st.phase === 'run') later(0.45, () => this.next()); } });
      },
    },
    {
      id: 'dup', title: '突き上げ', need: 2,
      text: (c) => `${c.upSide} を入れながら ${c.attack} で、ななめ上へ 突き上げます。飛んでいる相手に届きます。的を、2つ 割りましょう。`,
      hint: () => (save.skill('launcher') ? '覚えた「打ち上げ」（真上＋攻撃）でも 割れます。' : '真上＋攻撃の「打ち上げ」は、布教所で覚える技です。'),
      setup() { st.s.k = 0; this.next(); },
      next() {
        const xs = [CX + 250, CX - 250];
        addTarget({ x: xs[st.s.k % 2], up: upTo(220 * KK, 34, 180 * KK), label: '突', accept: byMove(['dup', 'up'], 'ななめ上＋攻撃で'), onBreak: () => { st.s.k += 1; ok(); if (st.phase === 'run') later(0.45, () => this.next()); } });
      },
    },
    {
      id: 'akick', title: '飛び蹴り', need: 2,
      text: (c) => `空中で ${c.downSide} を入れながら ${c.attack} で、ななめ下へ 飛び蹴り。地面の的を、2つ 割りましょう。`,
      hint: () => '跳んでから、的のほうへ ななめ下。',
      setup() { st.s.k = 0; this.next(); },
      next() {
        const xs = [p.x < CX ? CX + 300 : CX - 300, p.x < CX ? CX - 300 : CX + 300];
        addTarget({ x: xs[st.s.k % 2], up: 56, label: '蹴', accept: byMove(['akick'], '空中で ななめ下＋攻撃'), onBreak: () => { st.s.k += 1; ok(); if (st.phase === 'run') later(0.45, () => this.next()); } });
      },
    },
    // 足払い・すべりこみ蹴り（2026-12-23 追加。移動の入力と組み合わせる攻撃）
    {
      id: 'sweep', title: '足払い', need: 2,
      text: (c) => `しゃがんだまま（${c.down}） ${c.attack} で、足払い。前と後ろの足もとを、まとめて払います。低い的を、2つ 割りましょう。`,
      hint: () => '背の低い相手や、足もとの相手に 届きます。',
      setup() { st.s.k = 0; this.next(); },
      next() {
        const xs = [p.x < CX ? CX + 240 : CX - 240, p.x < CX ? CX - 240 : CX + 240];
        addTarget({ x: xs[st.s.k % 2], up: 44, label: '払', accept: byMove(['csweep'], 'しゃがんで 攻撃で'), onBreak: () => { st.s.k += 1; ok(); if (st.phase === 'run') later(0.45, () => this.next()); } });
      },
    },
    {
      id: 'slide', title: 'すべりこみ蹴り', need: 2,
      text: (c) => `${c.dash} のダッシュ中に ${c.attack} で、すべりこみ蹴り。低い姿勢のまま、一気に間合いを詰めます。はなれた的を、2つ 割りましょう。`,
      hint: () => 'ダッシュしたら、すぐに攻撃。的から 少し はなれて 始めましょう。',
      setup() { st.s.k = 0; this.next(); },
      next() {
        const xs = [p.x < CX ? CX + 320 : CX - 320, p.x < CX ? CX - 320 : CX + 320];
        addTarget({ x: xs[st.s.k % 2], up: 50, label: '滑', accept: byMove(['dslide'], 'ダッシュ中に 攻撃で'), onBreak: () => { st.s.k += 1; ok(); if (st.phase === 'run') later(0.45, () => this.next()); } });
      },
    },
    {
      id: 'shot', title: '弾を撃つ', need: 3,
      text: (c) => `${c.shot} で、遠くへ弾を撃ちます。はなれた的を、3つ 割りましょう。`,
      hint: (c) => (c.kind === 'mouse' && c.aim ? '弾は、カーソルの向きへ飛びます。' : c.kind === 'touch' && c.few ? '「攻」を押しつづけると、弾を撃ちつづけます。' : '弾は、向いているほうへ飛びます。'),
      setup() { st.s.k = 0; this.next(); },
      next() {
        const far = p.x < CX ? X1 - 70 : X0 + 70;
        const xs = [far, CX * 2 - far, far];
        const up = ((p.char.shotH && p.char.shotH.nen) || 124) * KK;
        addTarget({ x: xs[st.s.k % 3], up, r: 38, label: '弾', color: '#8fd0ff', accept: (spec) => isShot(spec) || '弾で', onBreak: () => { st.s.k += 1; ok(); if (st.phase === 'run') later(0.45, () => this.next()); } });
      },
    },
    {
      id: 'aim', title: '弾のねらい', need: 4,
      text: (c) => (c.kind === 'mouse' && c.aim
        ? `弾は、カーソルの向きへ飛びます。上の的は、カーソルを上へ。足もとの低い的は、カーソルを足もとへ。4つ 割りましょう。`
        : `${c.up} を入れて撃つと、弾は上へ。しゃがんで（${c.down}）撃つと、低く飛びます。上の的と低い的を、4つ 割りましょう。`),
      hint: (c) => (c.kind === 'mouse' && c.aim ? `撃つのは ${c.shot}。` : `撃つのは ${c.shot}。上の的は、真下から。左右も入れると、ななめに飛びます。`),
      setup() { st.s.k = 0; this.next(); },
      next() {
        const k = st.s.k, hi = k % 2 === 0;
        const side = k < 2 ? 1 : -1;
        // 上の的は、真上へ撃った弾の出る高さより下へは下げない（画面が小さくて札が重なるときも）。
        // 弾の出る高さは、背丈と shotH で変わる。的がそれより低いと、真下から撃った弾が的の上から出て、当たらない
        // 下げた的は、背の高いキャラの頭の横に来る。当たりが見た目の円だけだと、ほぼ真下（幅80ほど）でしか割れないので、左右と上へ広げる（0.25.2）
        const muzzle = (((p.char.shotH && p.char.shotH.nen) || 124) + 78) * KK;
        const o = hi ? { x: CX + side * 150, up: upTo(258, 36, Math.max(170, muzzle - 26)), r: 36, wide: UP_WIDE, tall: UP_TALL, label: '上' } : { x: clampX(CX + side * 420), up: 52, r: 26, label: '低' };
        addTarget({ ...o, color: '#8fd0ff', accept: (spec) => isShot(spec) || '弾で', onBreak: () => { st.s.k += 1; ok(); if (st.phase === 'run') later(0.45, () => this.next()); } });
      },
    },
    // 忘れた頃に、もう一度「立つ」（今度は5秒）。派手な「必殺技」を待っている所へ置く
    standLesson('stand2', 'もういちど、立つ', 5, 'ここで、おさらいです。何も押さずに、<b>5秒</b>、じっと立っていてください。', '1課目より、3秒 長くなっています。あせらず、どうぞ。'),
    {
      id: 'special', title: '必殺技', need: 3,
      text: (c) => `${c.special} で、必殺技（青いゲージを1本つかいます）。結界つきの的を、まとめて 割りましょう。`,
      hint: () => 'ゲージは、攻撃を当てると たまります。おけいこの間は、すぐ戻ります。',
      setup() {
        const dir = p.x < CX ? 1 : -1, x0 = clampX(p.x + dir * 260);
        for (let i = 0; i < 3; i += 1) addTarget({ x: clampX(x0 + dir * i * 150), up: 118 * KK, label: '必', color: '#c9a2ff', shield: true, accept: (spec) => (!!spec.special && !spec.ultimate) || '必殺技でしか 割れませんわ', onBreak: () => ok() });
        p.gauge = 100; st.s.wait = 0;
      },
      update(dt) {
        // 1本ぶんを保つ（満タンにはしない。ボタンの少ない配置では、満タンのとき「技」の押し方が変わるため）
        if (p.gauge >= 200) p.gauge = 199;
        if (p.gauge < 100 && p.state !== 'special' && p.state !== 'tea') { st.s.wait += dt; if (st.s.wait > 0.9) { st.s.wait = 0; p.gauge = 100; audio.sfx('pickup', { vol: 0.6 }); fx.text(p.x, p.y - p.h - 40, 'ゲージ＋1', { color: '#6fb7ff', size: 20 }); } }
      },
    },
    {
      id: 'ultimate', title: '奥義', need: 5,
      text: (c) => `ゲージが3本たまると、${c.ultimate} で奥義。画面じゅうに届きます。的を、いちどに 割りましょう。`,
      hint: () => 'おけいこの間は、ゲージを満タンにしてあります。',
      setup() {
        const spots = [[X0 + 110, 150], [CX - 240, 250], [CX, 200], [CX + 240, 250], [X1 - 110, 150]];
        for (const [x, up] of spots) addTarget({ x, up: upTo(up), label: '超', color: '#fff3c4', shield: true, accept: (spec) => !!spec.ultimate || '奥義でしか 割れませんわ', onBreak: () => ok() });
        p.gauge = GAUGE_MAX; st.s.wait = 0;
      },
      update(dt) {
        if (p.gauge < GAUGE_MAX && p.state !== 'special' && p.state !== 'tea') { st.s.wait += dt; if (st.s.wait > 1.2) { st.s.wait = 0; p.gauge = GAUGE_MAX; audio.sfx('gauge_full', { vol: 0.6 }); } }
      },
    },
    {
      id: 'pause', title: 'ひとやすみ', need: 1,
      text: (c) => `休むのも、おけいこです。${c.pause} で、ポーズ（ひとやすみ）。いちど開いて、「つづける」で 戻りましょう。`,
      setup() { w.pausedOnce = false; },
      update() { if (w.pausedOnce) { w.pausedOnce = false; ok(); } },
    },
    {
      id: 'free', title: '自習', free: true,
      text: () => 'これで、ぜんぶですわ。……本当に、ぜんぶです。的は 何度でも出ますので、気のすむまで どうぞ。操作の形も、まだ変えられます。',
      hint: () => '操作は、あとから「設定」や、ポーズ中にも 変えられます。',
      setup() { for (let i = 0; i < 3; i += 1) this.spawn(i); },
      spawn(i) {
        const spots = [[CX + 260, 112 * KK, '攻'], [CX - 210, p.h + 96, '空'], [X1 - 80, 124 * KK, '弾']];
        const [x, up, label] = spots[i];
        addTarget({ x, up: upTo(up), label, onBreak: () => later(1.2, () => this.spawn(i)) });
      },
      update(dt) { p.addGauge(dt * 45); },
    },
  ];
  const COUNTED = LESSONS.filter((l) => !l.pick && !l.free).length;

  function start(i) {
    cleanup();
    st.praise = ''; sp.cut(); // 前の課の声を、持ち越さない（はじめの声など、ほかの声は切らない）
    st.i = i; st.L = LESSONS[i]; st.count = 0; st.need = st.L.need || 0; st.t = 0;
    st.phase = st.L.pick ? 'pick' : (st.L.free ? 'free' : 'run');
    st.waitT = 0; st.waitI = 0; st.missT = 0;
    if (i === 0) { st.stat = { time: 0, praise: 0, steps: 0, targets: 0, jumps: 0, retries: 0 }; st.doneN = 0; }
    if (root) root.classList.remove('ok', 'grad', 'fin');
    chat(CHAT.start[st.L.id], 3, 2.2);
    // 声は、使う少し前に読む：この課と次の課のほめ言葉。やり直し・待ちの ひとことは、はじめに。式のおわりは、最後の課で
    sp.warm([st.L, LESSONS[i + 1]].filter(Boolean).map((l) => praiseVoice(l.id)));
    if (i === 0) sp.warm(LESSON_VOICES.map((v) => v[1]).filter((v) => /_(miss|wait)_/.test(v)));
    if (i >= LESSONS.length - 2) sp.warm([lessonVoice(FIN.thanks + (opt.first ? FIN.first : FIN.again))]);
    // 先に札を置く（的を出す高さを、札の下端から決めるため）
    render(); layout();
    if (p.clearEffects) p.clearEffects(); // 必殺技のあとに続く効果は、段が替わったら消す（次の段の的を、勝手に割らないように）
    if (st.L.setup) st.L.setup();
  }

  // ---- 画面の札（DOM）。字が小さくならないよう、キャンバスの上に、端末の大きさのまま出す ----
  let root = null, card = null, sw = null;
  function build() {
    root = document.createElement('div');
    root.id = 'tut';
    root.className = TOUCH_CAPABLE ? 'touch' : 'pc';
    root.innerHTML = `
      <section class="tut-card">
        <div class="tut-head"><span class="tut-step"></span><h3 class="tut-title"></h3><span class="tut-pips"></span><button type="button" class="tut-skip" tabindex="-1"></button></div>
        <div class="tut-body"></div>
        <div class="tut-acts"></div>
      </section>
      <section class="tut-switch">
        <div class="tut-now"><b>いまの操作</b><span></span></div>
        ${GROUPS.map((gr) => `<div class="tut-seg" data-kind="${gr.kind}"><span class="tut-k">${gr.name}</span>${gr.opts.map((o) => `<button type="button" tabindex="-1" data-v="${o.v}"><i>${ICON[o.v]}</i><span><b>${o.short ? `<u>${o.label}</u><s>${o.short}</s>` : o.label}</b>${o.sub ? `<em>${o.sub}</em>` : ''}</span></button>`).join('')}</div>`).join('')}
      </section>
      <section class="tut-grad"></section>
      <section class="tut-fin"></section>`;
    card = root.querySelector('.tut-card'); sw = root.querySelector('.tut-switch');
    // 押した瞬間に効かせる。ボタンへフォーカスを移さない（Space や Enter で、押したことにならないように）。
    root.addEventListener('pointerdown', (e) => {
      // 「完」の画面は、どこを押しても先へ進む
      if (st.phase === 'fin') { e.preventDefault(); e.stopPropagation(); if (!e.button) confirm(); return; }
      const b = e.target.closest('button');
      if (!b || !root.contains(b)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.button) return;
      if (st.phase === 'grad' || st.phase === 'fin') { if (b.dataset.act === 'go') confirm(); return; }
      if (b.parentElement.classList.contains('tut-seg')) pickScheme(b.parentElement.dataset.kind, b.dataset.v);
      else if (b.classList.contains('tut-skip')) pressSkip();
      else if (b.dataset.act === 'go') confirm();
      else if (b.dataset.act === 'again') { audio.sfx('ui_ok'); start(0); }
    });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.appendChild(root);
    window.addEventListener('resize', layoutSoon);
    const tEl = document.getElementById('touch');
    if (tEl) tEl.classList.add('tut');
  }
  function pickScheme(kind, v) {
    if (st.dev === 'pad') { st.dev = 'key'; render(); } // 札で えらんだら、案内も その形へ戻す（パッドを触れば、またパッドの名前になる）
    if (current(kind) === v) return;
    choose(kind, v);
    audio.sfx('ui_ok');
    if (opt.onScheme) opt.onScheme();
    render(); flash(sw);
  }
  // いまの操作の名前（札の「いまの操作」と、修了証）
  const usingName = () => (st.dev === 'pad' ? 'ゲームパッド' : schemeName());
  // 札をいちど光らせる（案内の中身が替わったしるし）
  function flash(el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  // ゲームパッドのボタンが、はじめて押された：ひとこと ほめて、案内が替わったことを知らせる
  function padHello() {
    st.padSeen = true; st.padT = PAD_SEC;
    clap(CLAP.pad); chat(CHAT.pad, 6, 1.6);
    audio.sfx('checkpoint'); fx.ring(p.x, p.y - p.h * 0.5, { r1: 240, life: 0.45, width: 10 }); fx.spark(p.x, p.y - p.h - 20, '#fff3c4', 14, 420);
  }
  function pressSkip() {
    // 押しまちがいで抜けないよう、2回押して決める
    if (st.skipArm > 0) { st.leave = opt.first ? 'skip' : 'quit'; return; }
    st.skipArm = 3; audio.sfx('ui_move'); renderHead();
  }
  // 「はじめる」「おわる」。Enter やゲームパッドのポーズのボタンでも押せる（play.js が呼ぶ）。押せたら true。
  function confirm() {
    if (st.paused) return false;
    if (st.phase === 'pick') { audio.sfx('ui_ok'); start(1); return true; }
    if (st.phase === 'free') { openGrad(); return true; }
    // 修了証と「完」は、出てすぐには送れない（前の画面の連打で、読む前に流れないように）
    if (st.phase === 'grad') { if (st.gradT <= 0) openFin(); return true; }
    if (st.phase === 'fin') { if (st.finT < FIN_SEC - 0.5) st.leave = 'clear'; return true; }
    return false;
  }
  // ---- 修了式：修了証を出す → 「完」→ 出る ----
  const FIN_SEC = 5.6;
  const keyTag = () => { const c = controls(st.dev); return c.kind === 'key' || c.kind === 'mouse' ? '<small>Enter</small>' : (c.kind === 'pad' ? `<small>${esc(padOpt.label(padOpt.get('pause').find((x) => x != null)))}</small>` : ''); };
  function openGrad() {
    cleanup();
    st.phase = 'grad'; st.gradT = 0.9;
    // ここまで来たら「済み」。修了証を見ている間に閉じても、次に開いたとき もう一度は出さない
    if (opt.onClear) opt.onClear();
    audio.sfx('medal'); voiceSay(guru, 'clear');
    chat(CHAT.grad, 8, 3.5);
    const a = st.stat, sec = Math.max(1, Math.round(a.time));
    const rows = [
      ['かかった時間', `${Math.floor(sec / 60)}分${String(sec % 60).padStart(2, '0')}秒`, sec < 180 ? '手ぎわが よろしい' : 'ていねいで よろしい'],
      ['ほめられた回数', `${a.praise.toLocaleString('ja-JP')}回`, 'まだ ほめ足りませんわ'],
      ['割った的', `${a.targets}枚`, '的も 本望です'],
      ['跳んだ回数', `${a.jumps}回`, 'お元気で なにより'],
      ['やり直した回数', `${a.retries}回`, a.retries ? 'よくあることです' : 'お見事です'],
      ['総合評価', 'S', '全員 S です'],
    ];
    root.querySelector('.tut-grad').innerHTML = `
      <div class="tg-paper">
        <p class="tg-top">満足教　操作のおけいこ</p>
        <h2>修了証</h2>
        <p class="tg-to"><b>あなた</b> 殿<span>操作：${esc(usingName())}</span></p>
        <p class="tg-body">あなたは、「立つ」に始まる 全${COUNTED}課を、<br><b>世界一 ていねいに</b> 修められました。<br>よって ここに、これを 証します。</p>
        <dl class="tg-stats">${rows.map(([k, v, n]) => `<div><dt>${k}</dt><dd>${esc(v)}<small>${n}</small></dd></div>`).join('')}</dl>
        <div class="tg-seals">${SEALS.map((c, i) => `<i style="animation-delay:${(0.5 + i * 0.09).toFixed(2)}s">${c}</i>${i === 8 ? '<b class="tg-brk"></b>' : ''}`).join('')}</div>
        <p class="tg-sign"><span>満足教　教祖</span><i>満足</i></p>
        <p class="tg-note">※ この修了証に、効力は ありません。</p>
        <div class="tut-acts"><button type="button" tabindex="-1" data-act="go" class="go">${opt.first ? '本編へ すすむ' : '式を おえる'}${keyTag()}</button></div>
      </div>`;
    root.classList.remove('ok'); root.classList.add('grad');
    const tEl = document.getElementById('touch');
    if (tEl) tEl.dataset.need = '';
  }
  function openFin() {
    st.phase = 'fin'; st.finT = FIN_SEC;
    audio.sfx('ui_ok'); sp.say(lessonVoice(FIN.thanks + (opt.first ? FIN.first : FIN.again)));
    root.querySelector('.tut-fin').innerHTML = `
      <div>
        <p class="tf-1">操作のおけいこ</p>
        <p class="tf-2">完</p>
        <p class="tf-3">${FIN.thanks}</p>
        <p class="tf-4">${opt.first ? FIN.first : FIN.again}</p>
      </div>`;
    root.classList.remove('grad'); root.classList.add('fin');
  }
  function renderHead() {
    if (!root) return;
    const L = st.L;
    const n = LESSONS.slice(0, st.i + 1).filter((l) => !l.pick && !l.free).length;
    root.querySelector('.tut-step').textContent = L.pick ? 'はじめに' : (L.free ? 'おしまい' : `${n} / ${COUNTED}`);
    root.querySelector('.tut-title').textContent = L.title;
    const skip = root.querySelector('.tut-skip');
    skip.textContent = st.skipArm > 0 ? 'もう一度' : (opt.first ? 'スキップ' : 'やめる');
    skip.hidden = !!L.free; // 自習の課は、下の「修了式へ」で出る
    skip.classList.toggle('arm', st.skipArm > 0);
    renderPips();
  }
  function renderPips() {
    if (!root) return;
    let h = '';
    for (let i = 0; i < st.need; i += 1) h += `<i class="${i < st.count ? 'on' : ''}"></i>`;
    root.querySelector('.tut-pips').innerHTML = h;
  }
  function render() {
    if (!root || !st.L) return;
    const L = st.L, c = controls(st.dev);
    root.classList.toggle('pick', st.phase === 'pick');
    root.classList.toggle('free', st.phase === 'free');
    root.classList.toggle('bypad', st.dev === 'pad');
    renderHead();
    let body = `<p class="tut-text">${L.text.call(L, c)}</p>`;
    const hint = L.hint ? L.hint.call(L, c) : '';
    if (L.pick || L.free) {
      // えらんである形の説明（パッドを触っている間は、キーや画面のボタンの説明なので出さない）
      if (c.kind !== 'pad') body += `<ul class="tut-notes">${schemeNotes().map((s) => `<li><b>${s.full}</b>${s.note}</li>`).join('')}</ul>`;
      // キーの一覧は、PC だけ（タッチは、画面のボタンに字が書いてある）
      if (!TOUCH_CAPABLE) body += `<dl class="tut-keys">${[['移動', c.lr], ['しゃがむ', c.down], ['ジャンプ', c.jump], ['攻撃', c.attack], ['弾', c.shot], ['ダッシュ', c.dash], ['必殺技', c.special], ['奥義', c.ultimate]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
    }
    if (hint) body += `<p class="tut-hint">${hint}</p>`;
    // ※の注意書き（世界一ていねいなので、要らない注意も書く）
    if (NOTE[L.id]) body += `<p class="tut-aside">${esc(NOTE[L.id])}</p>`;
    root.querySelector('.tut-body').innerHTML = body;
    const key = c.kind === 'key' || c.kind === 'mouse' ? '<small>Enter</small>' : (c.kind === 'pad' ? `<small>${esc(padOpt.label(padOpt.get('pause').find((x) => x != null)))}</small>` : '');
    root.querySelector('.tut-acts').innerHTML = L.pick ? `${padLine()}<button type="button" tabindex="-1" data-act="go" class="go">これで はじめる${key}</button>`
      : (L.free ? `<button type="button" tabindex="-1" data-act="again">もういちど最初から</button><button type="button" tabindex="-1" data-act="go" class="go">修了式へ${key}</button>` : '');
    // 画面のボタン：いま習っている動作のボタンを光らせる（css/game.css の #touch.tut[data-need]）
    const tEl = document.getElementById('touch');
    if (tEl) tEl.dataset.need = c.kind === 'touch' ? needOf(L.id, c) : '';
    sw.querySelector('.tut-now span').textContent = usingName();
    for (const seg of sw.querySelectorAll('.tut-seg')) for (const b of seg.querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === current(seg.dataset.kind));
    layoutSoon();
  }
  // 「操作をえらぶ」の札の下、「これで はじめる」の左に出す、ゲームパッドの案内
  function padLine() {
    const on = st.dev === 'pad', size = TOUCH_CAPABLE ? 'short' : 'full';
    return `<p class="tut-pad${on ? ' on' : ''}">${on ? PAD.on[size] : (st.padSeen ? PAD.back : PAD.ask[size])}</p>`;
  }
  let layRaf = 0;
  function layoutSoon() { if (!layRaf && typeof requestAnimationFrame === 'function') layRaf = requestAnimationFrame(() => { layRaf = 0; layout(); }); }
  // 札の置き場所（画面の座標で、手引きの札と切り替えの札を1つずつ置く）。
  // PC・スマホ横：手引きは、体力の棒の右（画面の上）。切り替えは、床の下（画面の下。スマホ横は、スティックとボタンの間）。遊ぶ場所に重ねない。
  // スマホ縦：手引きは、ゲーム画面のすぐ下。切り替えは、ボタンの下（画面の下の端）。
  function layout() {
    // 札が出ていない間（ポーズ中・修了式）は、置き直さない。高さ0の札から計算すると、ボタンを持ち上げる量（--tbx）が狂う。
    if (!root || root.hidden || !card.offsetHeight || !sw.offsetHeight) return;
    const r = app.canvas.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    const tEl = document.getElementById('touch');
    const portrait = TOUCH_CAPABLE && !!tEl && tEl.classList.contains('portrait');
    root.classList.toggle('portrait', portrait);
    root.classList.toggle('land', TOUCH_CAPABLE && !portrait);
    root.classList.remove('tight');
    // o：{ left, width, top } か { left, width, bottom }（bottom は、画面の下からの距離）
    const place = (el, o) => {
      el.style.left = `${Math.round(o.left)}px`; el.style.width = `${Math.round(o.width)}px`;
      el.style.top = o.top == null ? 'auto' : `${Math.round(o.top)}px`;
      el.style.bottom = o.bottom == null ? 'auto' : `${Math.round(o.bottom)}px`;
    };
    if (!TOUCH_CAPABLE) {
      const u = r.width / W;
      root.style.setProperty('--fs', `${Math.max(10.5, Math.min(19, 16.5 * u)).toFixed(1)}px`);
      const left = r.left + r.width * 0.34;
      place(card, { left, width: r.right - left - 12 * u, top: r.top + 8 * u });
      const ww = Math.min(r.width * 0.94, Math.max(380, r.width * 0.5));
      place(sw, { left: r.left + (r.width - ww) / 2, width: ww, bottom: vh - r.bottom + 10 * u });
      return;
    }
    // タッチ：スティックと、出ているボタンの場所をよける
    const stick = tEl && tEl.querySelector('.stick');
    let sr, bl, bt, bb;
    const measure = () => {
      sr = stick ? stick.getBoundingClientRect() : { left: 0, right: 0, top: vh, bottom: vh, width: 0, height: 0 };
      bl = vw; bt = vh; bb = 0;
      if (tEl) for (const b of tEl.querySelectorAll('.btns button')) { const q = b.getBoundingClientRect(); if (q.width > 0) { bl = Math.min(bl, q.left); bt = Math.min(bt, q.top); bb = Math.max(bb, q.bottom); } }
    };
    root.classList.remove('min');
    if (tEl) { tEl.style.removeProperty('--tbx'); tEl.style.removeProperty('--gbx'); }
    measure();
    if (portrait) {
      // 上から：ゲーム画面 → 手引きの札 → スティックとボタン → 切り替えの札（画面の下の端）。
      // 切り替えの札は、いつもボタンの下。下の空きが足りない分だけ、ボタンを持ち上げる（--tbx。css/game.css）。
      // 切り替えの札の高さは段で変えない（.tight・.min でも同じ）ので、持ち上げる量は、画面の大きさだけで決まる。
      // 手引きの札は、ボタンに重なるなら、字と間を詰め（.tight）、それでも重なるなら補足を隠す（.min）。
      // そこまでしても入らない小さな画面だけ、札をゲーム画面の下の端（床の絵）へ はみ出させる。
      const top = r.bottom + 4;
      place(card, { left: 6, width: vw - 12, top });
      place(sw, { left: 6, width: vw - 12, bottom: 6 });
      const ctrlBottom = Math.max(sr.bottom - sr.height * 0.1, bb) + 6;
      const lift = Math.max(0, Math.ceil(ctrlBottom - sw.getBoundingClientRect().top));
      if (lift > 0 && tEl) { tEl.style.setProperty('--tbx', `${lift}px`); measure(); }
      const ctrlTop = Math.min(sr.top + sr.height * 0.1, bt) - 6;
      const over = () => top + card.offsetHeight > ctrlTop;
      if (over()) root.classList.add('tight');
      if (over()) root.classList.add('min');
      if (over()) {
        // はみ出す量だけ、札を上へ。題の行の右に並ぶポーズ・全画面のボタンも、同じだけ上へ（--gbx）。札の中のボタンに重ねない。
        const up = Math.min(top, Math.ceil(top + card.offsetHeight - ctrlTop));
        place(card, { left: 6, width: vw - 12, top: top - up });
        if (tEl) tEl.style.setProperty('--gbx', `${up}px`);
      }
    } else {
      const left = r.left + r.width * 0.34, right = Math.min(r.right, vw) - 62;
      place(card, { left, width: Math.max(220, right - left), top: r.top + 6 });
      const gl = sr.right - sr.width * 0.1 + 6, gr = bl - 8;
      if (gr - gl < 360) root.classList.add('tight');
      place(sw, { left: gl, width: Math.max(200, gr - gl), bottom: 6 });
    }
  }

  // ---- 絵（キャンバス） ----
  function drawTarget(g, e) {
    const bob = Math.sin(e.t * 2.4 + e.ph) * 4;
    const jx = e.shake > 0 ? Math.sin(e.t * 90) * 5 : 0;
    const k = e.dead ? 1 + (0.16 - Math.max(0, e.goneT)) * 5 : Math.min(1, e.t / 0.18);
    const cx = e.x + jx, cy = e.cy + bob, r = e.r * k;
    g.save();
    if (e.dead) g.globalAlpha = Math.max(0, e.goneT / 0.16);
    g.globalCompositeOperation = 'lighter';
    const gl = g.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * 2.1);
    gl.addColorStop(0, `${e.color}55`); gl.addColorStop(1, `${e.color}00`);
    g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, r * 2.1, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-over';
    // 盤
    const face = g.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
    face.addColorStop(0, '#3a3040'); face.addColorStop(1, '#151217');
    g.fillStyle = face; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = e.color; g.lineWidth = 4; g.stroke();
    g.strokeStyle = `${e.color}88`; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, r * 0.76, 0, Math.PI * 2); g.stroke();
    // 上下左右の、金の十字の先
    g.fillStyle = e.color;
    for (let i = 0; i < 4; i += 1) { const a = i * Math.PI / 2 + e.t * 0.5; g.save(); g.translate(cx + Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7)); g.rotate(a); g.fillRect(-3, -2.5, 9, 5); g.restore(); }
    // 割り方の字
    g.font = `800 ${Math.round(r * 0.95)}px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(e.label, cx, cy + r * 0.05);
    // 結界（必殺技・奥義でしか割れない的）：回る六角
    if (e.shield) {
      g.strokeStyle = `${e.color}cc`; g.lineWidth = 2.5; g.beginPath();
      for (let i = 0; i <= 6; i += 1) { const a = i * Math.PI / 3 - e.t * 1.2; const x = cx + Math.cos(a) * (r + 15), y = cy + Math.sin(a) * (r + 15); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    g.restore();
  }
  function drawDummy(g, e) {
    g.save();
    g.translate(e.x, e.y); g.rotate(e.wob * 0.5);
    // 台と柱
    g.fillStyle = '#151217'; g.fillRect(-34, -12, 68, 12); g.fillStyle = '#d4a72c'; g.fillRect(-34, -12, 68, 3);
    g.fillStyle = '#5a4026'; g.fillRect(-7, -128, 14, 118);
    g.fillStyle = '#7a5a36'; g.fillRect(-7, -128, 5, 118);
    // 腕（金の十字の形）
    g.fillStyle = '#5a4026'; g.fillRect(-44, -104, 88, 12); g.fillStyle = '#7a5a36'; g.fillRect(-44, -104, 88, 4);
    // 胴（わら束）
    g.fillStyle = '#c9a36a'; g.beginPath(); g.roundRect(-24, -96, 48, 64, 10); g.fill();
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 2; for (let i = -16; i <= 16; i += 8) { g.beginPath(); g.moveTo(i, -92); g.lineTo(i + 2, -36); g.stroke(); }
    g.fillStyle = '#b02a2a'; g.fillRect(-25, -70, 50, 7);
    // 頭
    g.fillStyle = '#d9b77a'; g.beginPath(); g.arc(0, -134, 22, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#151217'; g.font = `800 22px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('的', 0, -133);
    g.restore();
  }
  // 自機より奥に描くもの
  function drawWorld(g) {
    const L = st.L, s = st.s;
    if (!L || st.phase === 'done') return;
    if (L.stand && st.phase === 'run') {
      // 頭の上で、立っていた秒数を数える
      const k = Math.min(1, (s.still || 0) / L.stand), cx = p.x, cy = p.y - p.h - 50;
      g.save(); g.lineWidth = 7; g.lineCap = 'round';
      g.strokeStyle = 'rgba(21,18,23,0.75)'; g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#ffd84a'; g.beginPath(); g.arc(cx, cy, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.stroke();
      g.fillStyle = '#fff3c4'; g.font = `800 24px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(Math.max(1, Math.ceil(L.stand - (s.still || 0)))), cx, cy + 2);
      g.restore();
    }
    if (L.id === 'move' && s.marks) {
      const b = s.marks[s.k];
      if (b) {
        const a = 0.55 + Math.sin(st.t * 5) * 0.2;
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createLinearGradient(0, FY - 330, 0, FY);
        gr.addColorStop(0, 'rgba(255,216,74,0)'); gr.addColorStop(1, `rgba(255,216,74,${a * 0.6})`);
        g.fillStyle = gr; g.fillRect(b.x - 46, FY - 330, 92, 330);
        g.fillStyle = `rgba(255,243,196,${a})`; g.beginPath(); g.ellipse(b.x, FY - 3, 58, 9, 0, 0, Math.PI * 2); g.fill();
        g.restore();
        // 矢印
        const ay = FY - 250 + Math.sin(st.t * 6) * 10;
        g.fillStyle = '#ffd84a'; g.strokeStyle = '#151217'; g.lineWidth = 4; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(b.x - 24, ay); g.lineTo(b.x + 24, ay); g.lineTo(b.x, ay + 30); g.closePath(); g.stroke(); g.fill();
      }
    }
    if (L.id === 'jump' && s.orbs) {
      for (const o of s.orbs) {
        if (o.got) continue;
        const oy = FY - o.up + Math.sin(o.t * 3) * 5;
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(o.x, oy, 3, o.x, oy, 46);
        gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.35, 'rgba(255,216,74,0.8)'); gr.addColorStop(1, 'rgba(255,216,74,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(o.x, oy, 46, 0, Math.PI * 2); g.fill();
        g.restore();
        g.fillStyle = '#fff3c4'; g.fillRect(o.x - 3, oy - 13, 6, 26); g.fillRect(o.x - 10, oy - 6, 20, 6);
      }
    }
    if (L.id === 'crouch' && s.jetH) {
      const y = FY - s.jetH, sx = (s.sx || X1 - 8) + (s.kick > 0 ? 10 : 0);
      if (s.state === 'aim') {
        g.save();
        g.strokeStyle = `rgba(255,96,96,${0.6 + Math.sin(st.t * 26) * 0.25})`; g.lineWidth = 5; g.setLineDash([20, 12]); g.lineDashOffset = st.t * 160;
        g.beginPath(); g.moveTo(sx - 50, y); g.lineTo(X0 - 30, y); g.stroke();
        g.restore();
      }
      // 撃ってくる相手（たつのこ）。口の高さが、弾の高さ。
      const sh = assets.sheet('e-seahorse');
      const feet = y + 86 + Math.sin(st.t * 2.4) * 3;
      if (sh && sh.bbox && sh.bbox[0]) drawFrame(g, 'e-seahorse', s.state === 'aim' ? 2 : (s.kick > 0 ? 3 : Math.floor(st.t * 3) % 2), sx, feet, 112 / sh.bbox[0].h);
      else { g.fillStyle = '#f0a040'; g.beginPath(); g.arc(sx, y, 26, 0, Math.PI * 2); g.fill(); }
    }
  }
  // 自機より手前に描くもの
  function drawWorldFront(g) {
    const L = st.L, s = st.s;
    if (!L || st.phase === 'done') return;
    if (L.id === 'dash' && s.walls) {
      for (const c of s.walls) {
        const top = FY - 620, x = 0;
        const wob = (yy, k = 1) => Math.sin(c.t * 14 + yy * 0.045) * 5 * k;
        g.save();
        g.translate(c.x, 0); if (c.dir > 0) g.scale(-1, 1); // 絵は左へ進む向きで描いてある
        g.globalAlpha = Math.min(1, c.t / 0.2);
        g.fillStyle = 'rgba(18,22,58,0.93)';
        g.beginPath(); g.moveTo(x - c.w / 2 - 6, FY);
        for (let yy = FY; yy >= top; yy -= 24) g.lineTo(x - c.w / 2 - 10 + wob(yy), yy);
        for (let yy = top; yy <= FY; yy += 24) g.lineTo(x + c.w / 2 + wob(yy + 60, 0.6), yy);
        g.closePath(); g.fill();
        g.fillStyle = 'rgba(56,72,184,0.9)';
        g.beginPath(); g.moveTo(x - 6, FY);
        for (let yy = FY; yy >= top; yy -= 24) g.lineTo(x - 12 + wob(yy + 20), yy);
        for (let yy = top; yy <= FY; yy += 24) g.lineTo(x + 6 + wob(yy + 90, 0.6), yy);
        g.closePath(); g.fill();
        // 進む側のふち（白い泡）
        g.strokeStyle = 'rgba(200,220,255,0.85)'; g.lineWidth = 3; g.beginPath();
        for (let yy = FY; yy >= top; yy -= 24) { const px = x - c.w / 2 - 10 + wob(yy); if (yy === FY) g.moveTo(px, yy); else g.lineTo(px, yy); }
        g.stroke();
        g.restore();
      }
    }
  }
  // 画面に重ねて描くもの（できた！）
  function drawScreen(g) {
    if (st.phase === 'grad' || st.phase === 'fin') return;
    // ほめられた回数（左上、体力の下）
    if (st.stat.praise > 0) {
      const tx = `ほめられた回数　${st.stat.praise.toLocaleString('ja-JP')}`;
      g.save();
      g.font = `800 20px ${DISP}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      // 札にする（うしろを流れる弾幕コメントと重なっても読めるように）
      const tw = g.measureText(tx).width;
      g.fillStyle = 'rgba(21,18,23,0.82)'; g.strokeStyle = 'rgba(212,167,44,0.9)'; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect(16, 143, tw + 22, 30, 15); g.fill(); g.stroke();
      g.fillStyle = '#ffd84a'; g.fillText(tx, 27, 159);
      // 足された数（「＋88」）を、横に浮かべる
      if (st.clapT > 0) {
        const u = 1 - st.clapT / CLAP_SEC, bigN = st.clapN > 1;
        g.globalAlpha = Math.min(1, (1 - u) * 3);
        g.font = `800 ${bigN ? 30 : 20}px ${DISP}`;
        const ax = 16 + tw + 22 + 10, ay = 159 - 10 * u;
        g.lineWidth = 6; g.strokeStyle = '#151217'; g.strokeText(`＋${st.clapN}`, ax, ay);
        g.fillStyle = bigN ? '#fff3c4' : '#ffd84a'; g.fillText(`＋${st.clapN}`, ax, ay);
      }
      g.restore();
    }
    if (st.missT > 0 && st.missMsg) {
      const wait = st.missTone === 'wait';
      const t = st.missLife - st.missT, a = Math.min(1, t / 0.1, st.missT / 0.25);
      g.save();
      g.globalAlpha = a; g.font = `800 26px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const mw = g.measureText(st.missMsg).width + 44, my = 318 - 6 * (1 - Math.min(1, t / 0.1));
      g.fillStyle = wait ? 'rgba(21,18,23,0.9)' : 'rgba(40,14,20,0.9)'; g.strokeStyle = wait ? '#d4a72c' : '#ff9c8a'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(W / 2 - mw / 2, my - 22, mw, 44, 22); g.fill(); g.stroke();
      g.fillStyle = wait ? '#fff3c4' : '#ffd9d2'; g.fillText(st.missMsg, W / 2, my + 1);
      g.restore();
    }
    // ゲームパッドがつながった：教祖のひとことと、案内が替わったこと（やり直しの わけ の、すぐ下）
    if (st.padT > 0 && st.toast <= 0) {
      const t = PAD_SEC - st.padT, a = Math.min(1, t / 0.12, st.padT / 0.3), y = 384 + 8 * (1 - Math.min(1, t / 0.12));
      g.save();
      g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
      const f1 = `800 26px ${DISP}`, f2 = `800 22px ${DISP}`;
      g.font = f1; let bw = g.measureText(PAD.say[0]).width; g.font = f2; bw = Math.max(bw, g.measureText(PAD.say[1]).width) + 40; // 右のはしは、スマホ横持ちの「超」のボタンの手前まで
      g.fillStyle = 'rgba(21,18,23,0.92)'; g.strokeStyle = '#ffd84a'; g.lineWidth = 2.5;
      g.beginPath(); g.roundRect(W / 2 - bw / 2, y - 42, bw, 84, 16); g.fill(); g.stroke();
      g.font = f1; g.fillStyle = '#ffd84a'; g.fillText(PAD.say[0], W / 2, y - 16);
      g.font = f2; g.fillStyle = '#fff3c4'; g.fillText(PAD.say[1], W / 2, y + 20);
      g.restore();
    }
    if (st.toast > 0) {
      const t = TOAST - st.toast, k = Math.min(1, t / 0.14), a = Math.min(1, st.toast / 0.25);
      // うしろに後光（ゆっくり回る光の筋）
      g.save();
      g.globalAlpha = a * 0.17 * Math.min(1, t / 0.3);
      g.translate(W / 2, 350); g.rotate(t * 0.45);
      g.fillStyle = '#ffe9a0';
      for (let i = 0; i < 12; i += 1) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(-56, -780); g.lineTo(56, -780); g.closePath(); g.fill(); }
      g.restore();
      g.save();
      g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const px = Math.round(108 * (1.5 - 0.5 * k));
      g.font = `400 ${px}px ${POP}`; g.lineJoin = 'round';
      g.lineWidth = 14; g.strokeStyle = '#151217'; g.strokeText(st.toastText, W / 2, 372);
      const tg = g.createLinearGradient(0, 280, 0, 372); tg.addColorStop(0, '#fff3c4'); tg.addColorStop(1, '#ffb52c');
      g.fillStyle = tg; g.fillText(st.toastText, W / 2, 372);
      // その下に、教祖のひとこと（少し遅れて出る）
      if (st.toastSub && t > 0.3) {
        g.globalAlpha = a * Math.min(1, (t - 0.3) / 0.2);
        g.font = `800 34px ${DISP}`;
        g.lineWidth = 8; g.strokeStyle = '#151217'; g.strokeText(st.toastSub, W / 2, 430);
        g.fillStyle = '#fff3c4'; g.fillText(st.toastSub, W / 2, 430);
      }
      // さらに下に、大げさな ひとこと
      if (st.toastMore && t > 0.75) {
        g.globalAlpha = a * Math.min(1, (t - 0.75) / 0.2);
        g.font = `800 26px ${DISP}`;
        g.lineWidth = 7; g.strokeStyle = '#151217'; g.strokeText(st.toastMore, W / 2, 474);
        g.fillStyle = '#ffd84a'; g.fillText(st.toastMore, W / 2, 474);
      }
      // はんこ（どん、と押す）
      if (st.toastSeal && t > SEAL_AT) {
        const u = Math.min(1, (t - SEAL_AT) / 0.12), sc = 2.4 - 1.4 * u;
        g.font = `400 108px ${POP}`;
        const tw = g.measureText(st.toastText).width;
        g.globalAlpha = a * u;
        g.translate(Math.min(W - 64, W / 2 + tw / 2 + 52), 300); g.rotate(-0.2); g.scale(sc, sc);
        g.fillStyle = 'rgba(255,246,224,0.94)'; g.strokeStyle = '#c8322c'; g.lineWidth = 6;
        g.beginPath(); g.arc(0, 0, 44, 0, Math.PI * 2); g.fill(); g.stroke();
        g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 35, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#c8322c'; g.font = `800 46px ${DISP}`; g.textBaseline = 'middle'; g.fillText(st.toastSeal, 0, 3);
      }
      g.restore();
    }
  }

  function update(dt, input) {
    st.t += dt;
    // ほめ言葉を言っている間は、大きな字を残して、次の課へ進むのを待つ
    const praising = st.phase === 'done' && (!!st.praise || sp.busy);
    if (st.toast > 0) {
      st.toast = praising ? Math.max(st.toast - dt, Math.min(st.toast, 0.3)) : st.toast - dt;
      if (!st.sealHit && st.toastSeal && TOAST - st.toast >= SEAL_AT) { st.sealHit = true; audio.sfx('over_stamp', { vol: 0.7 }); fx.shake(4, 0.14); }
    }
    // ほめ言葉の声：技の名前などを言っている途中なら、言い終わるのを少し待つ
    if (st.praise && ((st.praiseT += dt) > 1.2 || audio.voiceLeft() <= 0)) { sp.say(st.praise); st.praise = ''; }
    sp.tick(dt);
    if (st.clapT > 0) st.clapT -= dt;
    if (st.missT > 0) st.missT -= dt;
    if (st.skipArm > 0) { st.skipArm -= dt; if (st.skipArm <= 0) renderHead(); }
    // おけいこなので、体力は減らない
    if (p.hp < p.maxHp && p.state !== 'hurt') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * dt * 0.8);
    // 案内に出す名前：ゲームパッドを触ったらパッドの名前、キー（タッチ端末は、画面のボタンとスティック）を触ったら、そちらの名前
    if (st.phase !== 'grad' && st.phase !== 'fin') {
      const other = TOUCH_CAPABLE ? input._touch.size || input._stick.size : input._keys && input._keys.size;
      const dev = input.padHeld && input.padHeld.length ? 'pad' : (other ? 'key' : st.dev);
      if (dev !== st.dev) {
        st.dev = dev; render(); flash(card); flash(sw);
        if (dev === 'pad' && !st.padSeen) padHello();
      }
    }
    if (st.padT > 0 && st.toast <= 0) st.padT -= dt; // 「できた！」の大きな字が出ている間は、待つ
    st.layT -= dt; if (st.layT <= 0) { st.layT = 0.5; layoutSoon(); }
    // 修了式：修了証は、押すまで待つ。「完」は、時間で先へ進む
    if (st.phase === 'grad') { st.gradT -= dt; return; }
    if (st.phase === 'fin') { st.finT -= dt; if (st.finT <= 0 && !sp.busy) st.leave = 'clear'; return; }
    // 修了証に書く数
    if (st.phase !== 'pick') st.stat.time += dt;
    const airNow = !p.onGround;
    if (airNow && !st.air && p.vy < 0) st.stat.jumps += 1;
    st.air = airNow;
    // 見ている人の、とりとめのないコメント
    st.chatT -= dt;
    if (st.chatT <= 0) { st.chatT = 3 + Math.random() * 3.5; chat(CHAT.idle, 1, 0.2); }
    // しばらく進まないとき：教祖は、ていねいに待つ
    if (st.phase === 'run') {
      st.waitT += dt;
      const wv = WAIT[st.waitI];
      if (wv && st.waitT >= wv[0]) { st.waitI += 1; st.missMsg = wv[1]; st.missT = st.missLife = MISS_SEC + 1.2; st.missTone = 'wait'; aside(wv[1]); chat(CHAT.wait, 2, 1); }
    }
    const s = st.s;
    if (s.timers) { for (const tm of s.timers) { tm.t -= dt; if (tm.t <= 0 && !tm.done) { tm.done = true; if (st.phase !== 'done') tm.fn(); } } s.timers = s.timers.filter((tm) => !tm.done); }
    if (st.phase === 'done') {
      st.doneT -= dt;
      firework(dt);
      if (st.doneT <= 0 && !praising) start(Math.min(LESSONS.length - 1, st.i + 1));
      return;
    }
    if (st.L && st.L.update) st.L.update.call(st.L, dt, input);
  }

  build();
  start(0);
  return {
    update, drawWorld, drawWorldFront, drawScreen, confirm,
    get leave() { return st.leave; },
    set leave(v) { st.leave = v; },
    get lesson() { return st.L ? st.L.id : ''; },
    get state() { return st; },
    // ポーズ中は、札を隠す（ポーズのメニューに重ならないように）。戻るときは描き直す（ポーズで操作の形を替えると、押す物の名前と、光らせるボタンが変わる）
    setPaused(v) {
      st.paused = !!v; sp.pause(!!v); if (root) root.hidden = !!v;
      if (v) return;
      if (st.phase !== 'grad' && st.phase !== 'fin') render();
      layoutSoon();
    },
    // 段を飛ばす（確かめ用）
    goto(id) { const i = LESSONS.findIndex((l) => l.id === id); if (i >= 0) start(i); },
    // 札をいますぐ置き直す（確かめ用。ふだんは、次の描画の前に置き直す）
    layout() { layout(); },
    destroy() {
      sp.stop(); sp.drop(LESSON_VOICES.map((v) => v[1]));
      window.removeEventListener('resize', layoutSoon);
      if (layRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(layRaf);
      const tEl = document.getElementById('touch');
      if (tEl) { tEl.classList.remove('tut'); delete tEl.dataset.need; tEl.style.removeProperty('--tbx'); tEl.style.removeProperty('--gbx'); }
      if (root) root.remove();
      root = null;
    },
  };
}
