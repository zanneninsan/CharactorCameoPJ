// ザンネーン博士。ものがたりの話の前に1度だけ出てきて、ドパモード（src/dopa.js）を怪しくすすめる。2026-12-25 追加
//（ユーザー指定：「第３話の開始前に、怪しいザンネーン博士が、ドパモードを進めてくる。既に３話クリアしている人には、
//   次のステージ開始時に１度だけ進めてくる。その場でオフにしても、設定画面からドパが選べる旨伝える。」）。
// 文は src/doctor-lines.js（すべてゲームの中だけの仮）。出る条件・印・消し方は README「ドパモード」の「ザンネーン博士」。
// 決まり：
//   - 呼び出し口は startStory（src/prologue.js）だけ。やり直し・腕試し・自作・チュートリアルでは出ない。
//   - 見た印（save.data.doctor）は、えらんだとき、または場面を出るときに付ける。付いたら、二度と出ない。
//   - 飛ばしたときも、最後の1行（設定から選べる、と伝える）は出す。
//   - 一押しを受けるのは、QUIET 秒なにも押していない所からだけ（はじまりの話と同じ約束）。
//   - 見本は、本物のドパ（createDopa）を、立っているだけの小さな舞台で動かす。ドパの中身が変われば、見本も変わる。
//   - 画面が隠れている間は進めない。
import { W, H, ZOOM as Z } from './level.js';
import { assets, drawFrame } from './assets.js';
import { DISP, BODY, POP, tracking, outlined } from './fonts.js';
import { btnEdge, padEdge, createMenu } from './ui.js';
import { save } from './save.js';
import { currentChar, BASE_STAND_H } from './characters.js';
import { playerScale, idleFrame } from './player.js';
import { createFx } from './fx.js';
import { createDanmaku, danmakuOpt } from './danmaku.js';
import { createDopa, dopaOpt, DOPA_ITEMS } from './dopa.js';
import { DOCTOR, BADGE, TALK, DEMO, ASK, YES, NO, ENDS, GRAPH, PRICE, lineTime } from './doctor-lines.js';

// 出すか。第三話の前か、もう第三話を終えた人の、つぎの話の前。1度見たら出さない
export const doctorDue = (data, stageId) => data.doctor !== true && (stageId === 's3' || !!data.cleared.s3);

const ART = { a: ['doctor-a', 'assets/ui/doctor-a.webp'], b: ['doctor-b', 'assets/ui/doctor-b.webp'] };
// 絵は、まだ見ていない人が話を始めるときに読む（全員の最初の読み込みを重くしない）。間に合わなければ、届いてから出てくる
export const warmDoctor = () => { for (const [name, url] of Object.values(ART)) assets.loadLazy(name, url); };

const QUIET = 0.5;
const COARSE = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const HINT = COARSE ? '決定・タップで つぎへ　／　戻るで とばす' : '決定・クリックで つぎへ　／　Escで とばす';
const BOX_Y = 520;               // 字を置く所の上の端
const SKIP = { y: H - 52, w: 132, h: 36 };
const DEMO_SEC = 6.2;
const WAIT_SEC = 3;              // 博士の絵が届くのを待つ長さの上限（暗いまま待つ。届かなくても、字だけで進める）
const HERO = { x: 300, y: 492 }; // 自機の足もと（画面の座標）
const DOC = { x: 985, h: 700, top: 74 }; // 博士のまん中・絵の高さ・頭の上
// 店の前の絵の、使う所（背景の絵の中の位置）。歩道の高さ 716 が、HERO.y に来る
const SHOT = { x: 330, w: 900 }, K = W / SHOT.w;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => 1 - (1 - clamp01(v)) ** 3;
const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
const skipBox = (app) => ({ ...SKIP, x: Math.min(W - 24, Math.round(btnEdge(app, SKIP.y, SKIP.y + SKIP.h))) - SKIP.w });

export function createDoctorScene(app) {
  let onExit = null, done = false;
  let mode = 'talk', seq = [], i = 0;      // talk（すすめる）→ demo（見本）→ ask（えらぶ）→ end（ひとこと）
  let t = 0, all = 0, quiet = 0, shift = 0, docA = 0, docAt = 0, img = 'a', wait = 0;
  let menu = null, w = null, dopa = null;

  const cur = () => (mode === 'ask' ? ASK : mode === 'demo' ? null : seq[i]);
  const mark = () => { if (save.data.doctor !== true) { save.data.doctor = true; save.store(); } };
  const dropDopa = () => { if (dopa) dopa.destroy(); dopa = null; };
  const open = () => {
    const p = cur(), pic = p.img || 'a';
    t = 0;
    if (pic !== img) { img = pic; docAt = all; }
    w.danmaku.say(p.say, Math.min(3, p.say.length), 1.8);
    if (p.card) app.audio.sfx(p.card === 'name' ? 'special_start' : 'dp_combo', { vol: 0.6 });
  };
  const leave = () => {
    if (done) return;
    done = true; mark(); onExit();
  };
  const finish = (key) => {
    if (key !== 'yes') dropDopa();
    w.player.state = 'pose';
    mode = 'end'; seq = ENDS[key]; i = 0; quiet = 0; open();
  };
  function startDemo() {
    mode = 'demo'; t = 0;
    w.player.state = 'idle';
    // 内わけで切ってある演出も、見本では ぜんぶ見せる
    dopa = createDopa(w, app, { all: true });
    dopa.boost({ standT: 9 }); // 立っていることを、すぐ褒める
  }
  function startAsk() {
    mode = 'ask'; quiet = 0;
    w.player.state = 'pose'; // もう「立っている」とは数えない
    menu = createMenu(app, [
      { label: YES, onPick: () => choose(true) },
      { label: NO, onPick: () => choose(false) },
    ], { x: 404, y: 296, w: 330, lineH: 74, cancelTo: NO });
    open();
  }
  function choose(on) {
    if (on) {
      dopaOpt.on = true;
      // 内わけを ぜんぶ切ってあると、入れても なにも起きない。はじめの状態（ぜんぶ入り）へ戻す
      if (DOPA_ITEMS.every((it) => !dopaOpt.has(it.id))) dopaOpt.setAll(true);
      dopa.boost({ rainT: 3, bursts: 5, rays: 2.4 });
      app.audio.sfx('cheer', { vol: 0.6 });
    }
    mark(); finish(on ? 'yes' : 'no');
  }
  const next = () => {
    if (mode === 'demo') { startAsk(); return; }
    if (i < seq.length - 1) { i += 1; open(); return; }
    if (mode === 'talk') startDemo(); else leave();
  };
  // 飛ばす：設定から選べる、と伝える最後の1行へ。もうそこなら、出る
  const skip = () => {
    if (mode !== 'end') finish('skip');
    else if (i < seq.length - 1) { i = seq.length - 1; open(); } else leave();
  };

  // ---- 描く ----
  function drawBack(g) {
    const bg = assets.img('bg-shimokita');
    g.fillStyle = '#1b1024'; g.fillRect(0, 0, W, H);
    if (bg) g.drawImage(bg, SHOT.x, 716 - HERO.y / K, SHOT.w, H / K, 0, 0, W, H);
    // 夕方の絵を、深夜の色へ
    g.save();
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#5a3f8e'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(16,8,34,0.3)'; g.fillRect(0, 0, W, H);
    // 博士の うしろの、怪しい灯り
    g.globalCompositeOperation = 'lighter';
    const x = DOC.x + shift, r = g.createRadialGradient(x, 330, 40, x, 330, 470), a = 0.42 + Math.sin(all * 1.7) * 0.05;
    r.addColorStop(0, `rgba(190,90,255,${a})`); r.addColorStop(0.55, `rgba(90,200,150,${a * 0.34})`); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, W, H);
    g.restore();
  }
  function drawHero(g) {
    const p = w.player, c = p.char, f = idleFrame(c, all);
    g.fillStyle = 'rgba(8,4,16,0.5)'; g.beginPath(); g.ellipse(p.x, p.y + 2, 48 * p.k, 7, 0, 0, Math.PI * 2); g.fill();
    drawFrame(g, c.skey + f.sheet, f.frame, p.x, p.y + 3, playerScale(f.sheet, c), false);
  }
  function drawDoctor(g) {
    const im = assets.img(ART[img][0]) || assets.img(ART.a[0]);
    if (!im || docA <= 0) return;
    const h = DOC.h, wd = (im.width / im.height) * h, k = ease((all - docAt) / 0.35);
    // 出てくるときは、右から すべりこむ。話しはじめに、少しだけ はずむ
    const hop = mode === 'demo' ? 0 : Math.sin(clamp01(t / 0.3) * Math.PI) * 9;
    g.save(); g.globalAlpha *= docA;
    g.translate(DOC.x + shift + (1 - ease(docA)) * 160, DOC.top + h); g.rotate(Math.sin(all * 1.3) * 0.008); g.scale(1, 0.97 + k * 0.03);
    g.drawImage(im, -wd / 2, -h - hop, wd, h + 14);
    g.restore();
  }
  function drawBadge(g) {
    g.save(); g.translate(26, 24);
    g.fillStyle = 'rgba(163,34,43,0.94)'; g.beginPath(); g.roundRect(0, 0, 208, 44, 6); g.fill();
    g.strokeStyle = '#ffd84a'; g.lineWidth = 2; g.stroke();
    g.font = `800 23px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; tracking(g, 3); g.fillStyle = '#fff6e2'; g.fillText(BADGE, 105, 23); tracking(g, 0);
    g.restore();
  }
  // 値札：ギザギザの星に、大きな名前
  function drawName(g, a, pt) {
    g.save(); g.globalAlpha *= a; g.translate(600, 232); g.rotate(-0.05); g.scale(1.5 - a * 0.5, 1.5 - a * 0.5);
    g.fillStyle = '#ffd84a'; g.beginPath();
    for (let n = 0; n < 44; n += 1) { const r = n % 2 ? 1 : 0.88, b = (n / 44) * Math.PI * 2 + pt * 0.12; g.lineTo(Math.cos(b) * 240 * r, Math.sin(b) * 138 * r); }
    g.closePath(); g.fill(); g.strokeStyle = '#a3222b'; g.lineWidth = 5; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    g.font = `400 60px ${POP}`; outlined(g, PRICE.name, 0, 8, '#ff5fa8', 12, '#fff6e2');
    g.font = `800 25px ${DISP}`; g.fillStyle = '#4a2a10'; g.fillText(PRICE.was, -88, 62);
    const wd = g.measureText(PRICE.was).width; g.strokeStyle = '#c8202e'; g.lineWidth = 4; g.beginPath(); g.moveTo(-88 - wd / 2 - 6, 60); g.lineTo(-88 + wd / 2 + 6, 47); g.stroke();
    g.font = `400 50px ${POP}`; outlined(g, PRICE.now, 74, 70, '#c8202e', 8, '#fff6e2');
    g.restore();
  }
  // 効き目のグラフ：ドパの棒だけ、紙の外まで伸びる
  function drawGraph(g, a, pt) {
    const pw = 336, ph = 250, base = 78;
    g.save(); g.globalAlpha *= a; g.translate(568, 280 + (1 - a) * 24); g.rotate(0.025);
    g.save(); g.shadowColor = 'rgba(8,4,16,0.6)'; g.shadowBlur = 22; g.shadowOffsetY = 9; g.fillStyle = '#fff9ec'; g.fillRect(-pw / 2, -ph / 2, pw, ph); g.restore();
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#2a1f24';
    g.font = `800 21px ${DISP}`; g.fillText(GRAPH.title, -pw / 2 + 18, -ph / 2 + 32);
    g.font = `700 14px ${BODY}`; g.fillStyle = '#7a6a60'; g.fillText(GRAPH.by, -pw / 2 + 18, -ph / 2 + 54);
    g.strokeStyle = '#2a1f24'; g.lineWidth = 3; g.beginPath(); g.moveTo(-pw / 2 + 24, base); g.lineTo(pw / 2 - 20, base); g.stroke();
    g.textAlign = 'center'; g.font = `700 20px ${BODY}`; g.fillStyle = '#2a1f24'; g.fillText(GRAPH.rows[0], -78, base + 30); g.fillText(GRAPH.rows[1], 76, base + 30);
    g.fillStyle = '#9aa0b4'; g.fillRect(-104, base - 5, 52, 5);
    const h = ease((pt - 0.5) / 1.1) * 290, bar = g.createLinearGradient(0, base, 0, base - 290);
    bar.addColorStop(0, '#ff5fa8'); bar.addColorStop(0.6, '#ff9d4a'); bar.addColorStop(1, '#ffd84a');
    g.fillStyle = bar; g.fillRect(42, base - h, 68, h);
    if (h > 40) { g.fillStyle = '#ffd84a'; g.beginPath(); g.moveTo(24, base - h); g.lineTo(76, base - h - 40); g.lineTo(128, base - h); g.closePath(); g.fill(); }
    if (pt > 1.5) { g.globalAlpha *= ease((pt - 1.5) / 0.3); g.font = `800 19px ${DISP}`; g.fillStyle = '#c8202e'; g.translate(-64, -6); g.rotate(-0.06); g.fillText(GRAPH.over, 0, 0); }
    g.restore();
  }

  // 下の字：名前・1〜2行・小さな ※
  function drawText(g, p, pt) {
    const grad = g.createLinearGradient(0, BOX_Y - 80, 0, H);
    grad.addColorStop(0, 'rgba(14,10,20,0)'); grad.addColorStop(0.4, 'rgba(14,10,20,0.86)'); grad.addColorStop(1, 'rgba(14,10,20,0.97)');
    g.fillStyle = grad; g.fillRect(0, BOX_Y - 80, W, H - BOX_Y + 80);
    // えらぶ間は、左下に移動スティックが出る
    const x = Math.max(92, Math.round(padEdge(app, BOX_Y, BOX_Y + 146)) + 26), ink = 'rgba(14,10,20,0.95)';
    const fit = (y0, y1, wd) => Math.min(1, (Math.min(W - 40, btnEdge(app, y0, y1)) - x) / wd);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#b06cff'; g.fillRect(x - 26, BOX_Y - 4, 4, 146);
    g.font = `800 23px ${DISP}`; tracking(g, 3); outlined(g, DOCTOR, x, BOX_Y + 14, '#d9b0ff', 5, ink); tracking(g, 0);
    // 2行とも同じ大きさに（スマホの「戻る」「決定」に掛かる長さなら、入るまで縮める）
    g.font = `700 38px ${BODY}`;
    const k = Math.min(...p.text.map((s, n) => fit(BOX_Y + 28 + n * 50, BOX_Y + 72 + n * 50, g.measureText(s).width)));
    p.text.forEach((s, n) => {
      const a = ease((pt - 0.1 - n * 0.45) / 0.35);
      if (a <= 0) return;
      g.save(); g.globalAlpha *= a; g.translate(x + (1 - a) * 14, BOX_Y + 62 + n * 50); g.scale(k, k); outlined(g, s, 0, 0, '#fff', 7, ink); g.restore();
    });
    const a = ease((pt - 1) / 0.4);
    if (a > 0) {
      g.save(); g.globalAlpha *= a * 0.92; g.font = `700 20px ${BODY}`;
      const m = fit(BOX_Y + 124, BOX_Y + 146, g.measureText(p.note).width);
      g.translate(x, BOX_Y + 142); g.scale(m, m); outlined(g, p.note, 0, 0, '#e6d6f4', 4, ink); g.restore();
    }
  }
  function drawFoot(g) {
    const box = skipBox(app), on = inside(app.pointer, box), cy = box.y + box.h / 2;
    g.save();
    g.textBaseline = 'middle';
    g.globalAlpha = quiet >= QUIET ? 0.92 : 0.4; // 押しても受けない間は、薄く
    g.font = `700 16px ${BODY}`; g.textAlign = 'right';
    outlined(g, HINT, box.x - 20, cy + 1, '#fff3c4', 4, 'rgba(14,10,20,0.9)');
    g.fillStyle = on ? 'rgba(74,58,30,0.92)' : 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(box.x, box.y, box.w, box.h, 6); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#fff3c4'; g.font = `800 17px ${DISP}`; g.textAlign = 'left'; tracking(g, 2); g.fillText('とばす', box.x + 20, cy + 1); tracking(g, 0);
    for (const dx of [0, 14]) { const x = box.x + 88 + dx; g.beginPath(); g.moveTo(x, cy - 7); g.lineTo(x + 11, cy); g.lineTo(x, cy + 7); g.closePath(); g.fill(); }
    g.restore();
  }

  return {
    // p.onExit：終わったあとに行く所（始めようとしていた話）
    enter(p = {}) {
      warmDoctor();
      onExit = p.onExit || (() => app.go('title'));
      done = false; all = 0; quiet = 0; shift = 0; docA = 0; docAt = 0; img = 'a'; menu = null; dopa = null;
      wait = assets.img(ART.a[0]) ? 0 : WAIT_SEC;
      const c = currentChar(assets);
      // 見本のための、小さな舞台：自機が立っているだけ。コメントは、弾幕のときだけ流す（配信風の欄は、札やメニューと重なるので出さない）
      const dm = createDanmaku(W), flow = () => danmakuOpt.mode === 'flow';
      w = {
        fx: createFx(), cutin: { active: false }, shots: [], enemies: [], items: [], hitstop: 0, combo: 0, comboT: 0, camX: 0, camY: 0, cleared: false,
        player: { char: c, x: HERO.x / Z, y: HERO.y / Z, k: c.standH / BASE_STAND_H, hp: 1, maxHp: 1, state: 'pose', vx: 0, vy: 0, onGround: true, dead: false, facing: 1, crouch: false, jumps: 0, spec: null },
        danmaku: { say: (...a) => { if (flow()) dm.say(...a); }, update: (dt) => dm.update(dt, null), chatBox: () => null, draw: (...a) => { if (flow()) dm.draw(...a); } },
      };
      if (dopaOpt.on) { mode = 'end'; seq = ENDS.already; } else { mode = 'talk'; seq = TALK; }
      i = 0; open();
      app.audio.bgm('shop');
    },
    exit() { dropDopa(); w = null; menu = null; },
    // えらぶ間だけ、スティックを出す（上下で えらべるように）。動作のボタンは使わない
    touchHide: () => (mode === 'ask' ? '' : 'cine'),
    // 検査・確認用
    get state() { return { mode, i, t, quiet, dopa: dopa && dopa.state }; },
    update(dt) {
      if (done || !w || (typeof document !== 'undefined' && document.hidden)) return;
      const input = app.input, p = app.pointer;
      if (wait > 0) { wait = assets.img(ART.a[0]) ? 0 : wait - dt; return; }
      t += dt; all += dt;
      if (assets.img(ART.a[0]) && all > 0.35) docA = Math.min(1, docA + dt / 0.45);
      shift += ((mode === 'demo' ? 100 : mode === 'ask' ? 60 : 0) - shift) * Math.min(1, dt * 6);
      w.fx.update(dt); w.danmaku.update(dt);
      if (dopa && mode !== 'ask') dopa.tick(dt);
      // 見本の山：「30回 褒められた」の式
      if (mode === 'demo' && t >= 1.7 && t - dt < 1.7) dopa.boost({ count: 29, standT: 9 });

      const armed = quiet >= QUIET;
      const held = p.down || input.down('ok') || input.down('attack') || input.down('cancel');
      if (mode === 'ask') {
        if (armed) { menu.update(input); return; }
        if (held || p.clicked) quiet = 0; else quiet += dt;
        p.clicked = false;
        return;
      }
      // 攻撃と「戻る」が同じキーのとき（はじめの割り当ての X など）は、1つ送るほうにする
      const back = input.pressed('cancel') && !input.pressed('attack');
      const tap = p.clicked, off = back || (tap && inside(p, skipBox(app))), go = tap || input.pressed('ok') || input.pressed('attack');
      if (off || go || held) quiet = 0; else quiet += dt;
      if (tap) p.clicked = false;
      if (armed && off) { app.audio.sfx('ui_ok'); skip(); return; }
      if (armed && go) { app.audio.sfx('ui_ok'); next(); return; }
      if (t >= (mode === 'demo' ? DEMO_SEC : lineTime(seq[i]))) next();
    },
    draw(g) {
      if (!w) return;
      const p = cur(), show = dopa && mode !== 'ask';
      drawBack(g);
      if (show) dopa.drawFar(g); else w.danmaku.draw(g);
      g.save(); g.scale(Z, Z);
      if (show) dopa.drawBack(g);
      drawHero(g);
      if (show) dopa.drawMid(g);
      g.restore();
      drawDoctor(g);
      if (p && p.card) (p.card === 'name' ? drawName : drawGraph)(g, ease((t - 0.35) / 0.3), t);
      drawBadge(g);
      if (mode === 'demo') {
        dopa.drawHud(g);
        g.font = `700 24px ${BODY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        outlined(g, DEMO, HERO.x + 130, 600, '#fff3c4', 5, 'rgba(14,10,20,0.92)');
      }
      if (p) drawText(g, p, t);
      if (mode === 'ask') { g.save(); g.globalAlpha = quiet >= QUIET ? 1 : 0.35 + quiet; menu.draw(g); g.restore(); } else drawFoot(g);
      const fx = w.fx;
      if (fx.flashT > 0) { g.save(); g.globalAlpha = fx.flashAlpha * clamp01(fx.flashT / fx.flashDur); g.fillStyle = fx.flashColor; g.fillRect(0, 0, W, H); g.restore(); }
      if (all < 0.5) { g.fillStyle = `rgba(12,9,18,${1 - all / 0.5})`; g.fillRect(0, 0, W, H); }
    },
  };
}
