// ガチャの画面。2026-12-25 追加（ユーザー指定）。見た目・秒数・文言は仮。
//   gacha     …… 引いた物を見せる（演出あり：動画（gacha-video.js）か、動画が無い・読めないときは、ガチャ機の絵を動かす短い演出／演出なし：すぐに見せる）。クリアのあとと、チケットで引いたときの両方で使う
//   gachabox  …… おたのしみの「満足教幸運ガチャ」。チケットで引く。「出るもの」（確率）もここ
//   gachalist …… おたのしみの「コレクション」。集めた景品の一覧。上の札で、ジャンルを切り替える。ムービーと曲は、選ぶと全画面で流れる（YouTube にだけある物は、札を出す）
//                 条件を満たしていない物は、錠つき。選ぶと、条件だけを札で出す（src/gacha-lock.js）
//   drawGachaNote・drawLostNote …… 結果の画面に出す、小さな札
// 何が出たかは、この画面に来る前に決まっていて、記録も済んでいる（src/gacha.js）。ここは見せるだけ。
import { W, H } from './level.js';
import { assets } from './assets.js';
import { save } from './save.js';
import { DISP, BODY, NUM, tracking, outlined, drawWord, drawGlow, wordSize } from './fonts.js';
import { createMenu, padEdge, padFit, btnTop, btnEdge, HEAD_DODGE, extMark, EXT_NOTE } from './ui.js';
import { watchDevice } from './ctltext.js';
import { createShare, openPage } from './share.js';
import { uiIdle } from './idle.js';
import { backdrop, heading } from './ui/screen.js';
import { GACHA_NAME, clamp01, rareColor, rareFrame, star, stars, starsW } from './gacha-mark.js';
import { PRIZES, RARITY, prizeById, youtubeOf } from './gacha-prizes.js';
import { typeOf, canPlay, padlock, GENRES } from './gacha-types.js';
import { viewOf, lockNews } from './gacha-lock.js';
import { createGalleryMovie, button, keyCap, capName, TUBE_LABEL, WATCH_LABEL } from './gallery-movie.js';
import { loadGachaVideos, pickGachaVideo, createGachaVideo } from './gacha-video.js';
import { useTickets, openPrizes, ownedCount, ownedPrizes, gachaMode, genrePrizes, genreCount } from './gacha.js';

const TAU = Math.PI * 2;
const easeOut = (v) => 1 - (1 - clamp01(v)) ** 3;
const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
// ガチャ機の絵（tools/make-gacha-machine.py）。つまみ・出口の場所は、絵の幅・高さに対する割合
const MACHINE = ['gacha/machine', 'assets/gacha/machine.webp'];
const KNOB = { x: 0.5, y: 0.694, r: 0.1 }, OUTLET = { x: 0.5, y: 0.87 };
// 機械を、中央 (cx, cy)・高さ h で描く。turn：つまみの角度
function drawMachine(g, cx, cy, h, turn = 0) {
  const im = assets.img(MACHINE[0]), w = im ? (h * im.width) / im.height : h * 0.61, x = cx - w / 2, y = cy - h / 2;
  if (!im) { g.fillStyle = '#120d12'; g.fillRect(x, y, w, h); g.strokeStyle = '#d4a72c'; g.lineWidth = 6; g.strokeRect(x, y, w, h); return { x, y, w, h }; }
  g.drawImage(im, x, y, w, h);
  if (turn) { // つまみの円の中だけを、回して重ねる
    const kx = x + w * KNOB.x, ky = y + h * KNOB.y;
    g.save(); g.translate(kx, ky); g.beginPath(); g.arc(0, 0, w * KNOB.r, 0, TAU); g.clip(); g.rotate(turn); g.drawImage(im, x - kx, y - ky, w, h); g.restore();
  }
  return { x, y, w, h };
}

export function coinIcon(g, x, y, r) {
  g.fillStyle = '#7a5a12'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(x, y, r * 0.86, 0, TAU); g.fill();
  g.fillStyle = '#b8860b'; g.fillRect(x - r * 0.1, y - r * 0.5, r * 0.2, r); g.fillRect(x - r * 0.34, y - r * 0.26, r * 0.68, r * 0.2);
}
function badge(g, text, x, y, h, bg, fg = '#151217') {
  g.font = `800 ${Math.round(h * 0.62)}px ${DISP}`; const w = g.measureText(text).width + h * 0.7;
  g.fillStyle = bg; g.beginPath(); g.roundRect(x, y, w, h, h * 0.2); g.fill();
  g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, x + h * 0.35, y + h * 0.54); g.textBaseline = 'alphabetic';
  return w;
}
// 景品の比に合わせて、枠（中央 cx, cy・最大 mw×mh）に収める
function fitBox(prize, cx, cy, mw, mh) {
  const z = typeOf(prize).size(prize), s = Math.min(mw / z.w, mh / z.h), w = z.w * s, h = z.h * s;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

// ---- 引いた物を見せる ----
// 飛ばす操作：手を止めて QUIET 秒たってからの一押しだけを受ける（クリアの勢いの連打で、出た物を見ないまま結果まで飛ばない）。
const QUIET = 0.35;
const TURN_T = [0.9, 1.2, 1.6, 2.0]; // つまみを回す秒数（いちばん上のレア度で決まる。動画が無いときの演出なので、短くする）
const OPEN_T = 0.5;                  // カプセルが出て、光るまで
const SHOW_MIN = 0.7;                // 出た物を、少なくとも見せる秒数
const WAIT_MAX = 6;                  // 絵の読み込みを待つ上限
const FLIP = 0.17;                   // まとめて引いたとき、札をめくる間隔

// 「シェア」のボタン（出そろってから出る）。どこを押しても進む画面なので、右手の連打が当たりにくい左上に置く。hit：指を受ける範囲（まとめて引いたときの、1枚目の札には掛からない）
export const SHARE_BTN = { x: 14, y: 24, w: 112, h: 56, hit: { x: 0, y: 4, w: 130, h: 96 } };
export function createGachaScene(app) {
  const share = createShare(app); // 「シェア」（src/share.js）
  let shared = false; // シェアの画像を、作りはじめたか
  let p, list, top, phase, t, quiet, bgmOn, total, step, flips, clock, sparks, vid = null, hot = 0, cue = 0;
  let lit = 0, litMax = 0; // 開いた瞬間の光（1 → 0）と、そのはじめの濃さ
  loadGachaVideos();
  const multi = () => list.length > 1;
  const setPhase = (n) => { phase = n; t = 0; };
  const ready = () => list.every((x) => (multi() ? typeOf(x.view).thumbReady(x.view) : typeOf(x.view).ready(x.view)));
  function burst(n, cx, cy, sp) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * TAU, v = sp * (0.3 + Math.random() * 0.7);
      sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.9 + Math.random() * 1.2, t: 0, s: 3 + Math.random() * 6, hue: Math.random() * 360 });
    }
  }
  function show() {
    const se = !vid || vid.ent.se;
    // 動画は、画面いっぱいの光で終わる。同じ濃さの光から始めて、景品の絵が、その光の中から出てくるようにする
    litMax = vid && vid.state === 'done' ? 1 : 0.8; lit = p.fast ? 0 : 1;
    if (vid) vid.end();
    setPhase('show'); flips = 0;
    if (!multi()) { if (se) app.audio.sfx(top >= 2 ? 'gacha_big' : 'gacha_get'); burst([10, 24, 60, 110][top], W / 2, 320, [260, 380, 560, 700][top]); }
  }
  const canShare = () => shared && phase === 'show' && showDone();
  const showDone = () => (multi() ? flips >= list.length && t > SHOW_MIN : t > SHOW_MIN);
  return {
    // results：[{ id, isNew, dup, coins }]、fast：演出なし、next：見せおわったら呼ぶ、clear：クリアのあと（曲を結果の画面のものへ替える）、dbg：デバッグの、記録しない回（よそへ見せないので、シェアを出さない）
    enter(params) {
      share.reset(); shared = false;
      // prize：出た景品、view：画面に出す姿（錠つきなら、見せてよい物だけの写し）。この画面で描くのは view だけ
      p = params; list = (p.results || []).map((r) => ({ ...r, prize: prizeById(r.id) })).filter((r) => r.prize).map((r) => ({ ...r, view: viewOf(r.prize) })); lockNews.check();
      top = Math.max(0, ...list.map((r) => r.prize.r)); total = list.reduce((a, r) => a + r.coins, 0);
      quiet = 0; clock = 0; bgmOn = !p.clear; step = 0; flips = 0; sparks = [];
      const ent = !p.fast && list.length ? pickGachaVideo(top, multi()) : null;
      if (vid) vid.stop();
      vid = ent ? createGachaVideo(app, ent) : null; hot = 0; cue = 0; lit = 0;
      if (!p.fast && !vid) assets.loadLazy(...MACHINE);
      for (const { view } of list) { const ty = typeOf(view); ty.loadThumb(view); if (!multi()) ty.load(view); } // 小さい絵は、結果の画面の札でも使う
      setPhase('wait');
    },
    exit() { share.reset(); if (vid) { vid.stop(); vid = null; } },
    update(dt) {
      if (!list.length) { p.next(); return; }
      if (share.open) { quiet = 0; share.update(app.input); return; } // シェアのメニューの間は、うしろを止める。閉じた一押しで進まないよう、手が止まるのを待ち直す
      clock += dt; t += dt; watchDevice(app.input);
      if (!shared && !p.dbg && phase === 'show' && showDone()) { shared = true; share.prepareGacha(list); } // 渡す画像は、押される前に作っておく
      const input = app.input, press = input.pressed('ok') || input.pressed('attack') || input.pressed('cancel') || app.pointer.clicked;
      const go = press && quiet >= QUIET;
      // シェア：ボタンを押す・必殺技のボタン（決定・戻ると同じボタンに割り当ててあるときは、そちらが先）。連打の続きでは開かない
      const onShare = canShare() && (app.pointer.clicked ? inside(app.pointer, SHARE_BTN.hit) : input.pressed('special') && !press);
      if (onShare) { const ok = quiet >= QUIET; quiet = 0; app.pointer.clicked = false; if (ok) { app.audio.sfx('ui_ok'); share.start(); } return; }
      if (press) { quiet = 0; app.pointer.clicked = false; } else quiet += dt;
      if (vid) vid.update(dt);
      // 結果の画面の曲（動画の間は流さない）
      if (!bgmOn && clock > 0.8 && (!vid || phase === 'show')) { bgmOn = true; app.audio.bgm(app.audio.hasBgm && app.audio.hasBgm('result') ? 'result' : 'title'); }
      for (const s of sparks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 420 * dt; s.vx *= 0.985; }
      sparks = sparks.filter((s) => s.t < s.life);
      if (phase === 'show' && lit > 0) lit = Math.max(0, lit - dt / 0.5);
      if (phase === 'wait') {
        // 動画が読めない・なかなか届かないときは、機械の絵の演出にする
        if (vid && !go && (vid.state === 'fail' || t > WAIT_MAX)) { vid.stop(); vid = null; assets.loadLazy(...MACHINE); t = Math.min(t, WAIT_MAX - 1.5); }
        if (go || (ready() && (vid ? vid.state === 'ready' : p.fast || assets.img(MACHINE[0]))) || t > WAIT_MAX) {
          if (p.fast || go) show(); else if (vid) { setPhase('video'); vid.start(); } else { setPhase('turn'); app.audio.duck(TURN_T[top] + 0.6, 0.35); }
        }
      } else if (phase === 'video') {
        // 動画の動きに合わせた効果音（videos.json の cues）。端末が重くて何コマか飛んでも、過ぎた分は鳴らさずに進める
        const at = vid.el.currentTime, cues = vid.ent.cues;
        for (; !go && cue < cues.length && at >= cues[cue][0]; cue += 1) if (at < cues[cue][0] + 0.25) app.audio.sfx(cues[cue][1]);
        if (go || vid.state !== 'play') show(); // 景品を出す時刻・終わり・途中で読めなくなった、のどれでも、出た物へ進む
        else if (vid.ent.hot && !hot && vid.el.currentTime >= vid.ent.hot[0]) { hot = 1; app.audio.sfx('gacha_hot', { vol: 0.72 }); }
      } else if (phase === 'turn') {
        // 機械のうしろの光が、レア度の段まで1段ずつ上がる
        const due = Math.min(top, Math.floor(t / (TURN_T[top] / (top + 1))));
        if (t < dt * 1.5) app.audio.sfx('gacha_step');
        if (due > step) { step = due; app.audio.sfx('gacha_step', { rate: 1 + step * 0.22 }); burst(8 + step * 8, W / 2, H * KNOB.y, 260 + step * 90); }
        if (go) show();
        else if (t >= TURN_T[top]) { step = top; setPhase('open'); app.audio.sfx('gacha_open'); }
      } else if (phase === 'open') {
        if (go || t >= OPEN_T) show();
      } else {
        if (multi() && flips < list.length) {
          if (go || p.fast) { flips = list.length; t = 0; app.audio.sfx(top >= 2 ? 'gacha_big' : 'gacha_get'); }
          else if (t >= FLIP) {
            const x = list[flips]; flips += 1; t = 0;
            app.audio.sfx(x.prize.r >= 2 ? 'gacha_get' : 'gacha_flip');
            if (x.prize.r >= 2) { const c = cell(flips - 1); burst(18, c.x + c.w / 2, c.y + c.h / 2, 320); }
          }
        } else if (go && showDone()) { app.audio.sfx('ui_ok'); p.next(); }
      }
    },
    touchHide: () => (share.open ? '' : 'cine'), // 演出：スティックもボタンも出さない。画面のどこを押しても進む。シェアのメニューの間は、結果の画面と同じに出す
    get phase() { return phase; }, get list() { return list; }, get vid() { return vid; }, share, get canShare() { return canShare(); }, // 動作確認用
    draw(g) {
      if (!list.length) { g.fillStyle = '#151217'; g.fillRect(0, 0, W, H); return; }
      if (vid && phase !== 'show') { vid.draw(g); if (hot) drawHot(g, vid.el.currentTime - vid.ent.hot[0], vid.ent.hot[1] - vid.el.currentTime); if (phase === 'wait' && t > 0.6) loading(g); hint(g); return; }
      room(g, phase === 'show' || phase === 'open' ? top : step, clock, phase !== 'wait');
      if (phase !== 'show') drawTurn(g);
      else if (multi()) drawMulti(g); else drawSingle(g);
      // 光の粒
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const s of sparks) {
        g.globalAlpha = clamp01((s.life - s.t) * 2); g.fillStyle = top === 3 ? `hsl(${s.hue} 100% 74%)` : (top ? '#ffe28a' : '#e9eefc');
        g.save(); g.translate(s.x, s.y); g.rotate(s.t * 5 + s.hue); g.fillRect(-s.s / 2, -s.s / 2, s.s, s.s); g.restore();
      }
      g.restore();
      // 開いた瞬間の光は、1回だけ（画面全体の点滅はさせない）
      if (phase === 'show' && lit > 0) { g.save(); g.globalAlpha = litMax * lit ** 2; g.fillStyle = '#fff7dc'; g.fillRect(0, 0, W, H); g.restore(); }
      hint(g);
      if (canShare()) { g.save(); g.textBaseline = 'alphabetic'; button(g, SHARE_BTN, 'シェア', '', capName('special')); g.restore(); }
      share.draw(g);
    },
  };

  function loading(g) { g.font = `700 18px ${BODY}`; g.textAlign = 'center'; outlined(g, 'よみこみ中', W / 2, 660, '#fff3c4', 4); }
  function room(g, r, tt, rays) {
    const bg = g.createRadialGradient(W / 2, 330, 40, W / 2, 330, 820);
    bg.addColorStop(0, ['#3a3350', '#1c4263', '#6b4a12', '#5a2a63'][r]); bg.addColorStop(0.55, '#26101c'); bg.addColorStop(1, '#0d070b');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (!rays) return;
    g.save(); g.translate(W / 2, 330); g.rotate(tt * 0.12); g.globalCompositeOperation = 'lighter';
    const n = [10, 14, 18, 24][r];
    for (let i = 0; i < n; i += 1) {
      g.globalAlpha = [0.05, 0.08, 0.13, 0.15][r]; g.fillStyle = r === 3 ? `hsl(${(i / n) * 360} 100% 66%)` : RARITY[r].color;
      const a = (i / n) * TAU, d = TAU / n / 4;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - d) * 900, Math.sin(a - d) * 900); g.lineTo(Math.cos(a + d) * 900, Math.sin(a + d) * 900); g.closePath(); g.fill();
    }
    g.restore();
  }

  // 動画の機械の両わきに出す「激熱」（前に作った動画の「激熱」にならった字。あの動画は別の機械なので、字だけをゲームで描く）。a：出てからの秒、left：消えるまでの秒
  function drawHot(g, a, left) {
    if (a < 0 || left <= 0) return;
    const k = easeOut(a / 0.16), z = 1 + (1 - k) * 1.1, q = Math.max(0, 1 - a / 0.35) * 9;
    g.save(); g.globalAlpha = clamp01(a / 0.06) * clamp01(left / 0.12); g.font = `800 300px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const gr = g.createLinearGradient(0, -140, 0, 140);
    for (const [at, c] of [[0, '#fff8d8'], [0.38, '#ffd84a'], [0.55, '#b87708'], [0.62, '#ffe27a'], [1, '#c98a12']]) gr.addColorStop(at, c);
    for (const [ch, x] of [['激', 214], ['熱', W - 214]]) {
      g.save(); g.translate(x + Math.sin(a * 90) * q, 330 + Math.cos(a * 77) * q); g.scale(z, z);
      g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 26; g.lineWidth = 30; g.strokeStyle = '#1b0d05'; g.strokeText(ch, 0, 0); g.shadowBlur = 0;
      g.lineWidth = 12; g.strokeStyle = '#fff3c4'; g.strokeText(ch, 0, 0); g.fillStyle = gr; g.fillText(ch, 0, 0); g.restore();
    }
    g.restore();
  }

  // ガチャ機：つまみが、段のたびに半回転する。機械のうしろの光は、いまの段の色。最後に、カプセルが出口から飛び出して光る
  function drawTurn(g) {
    const k = phase === 'open' ? clamp01(t / OPEN_T) : 0, near = phase === 'turn' ? clamp01(t / TURN_T[top]) : k > 0 ? 1 : 0;
    const each = TURN_T[top] / (top + 1), turn = phase === 'turn' ? (step + easeOut((t - step * each) / Math.min(0.6, each))) * Math.PI : 0;
    const c = rareColor(phase === 'open' ? top : step, clock), h = 640, cy = H / 2 - 4;
    g.save();
    if (phase === 'turn') g.translate(Math.sin(clock * 61) * near * (0.6 + step * 0.9), 0); // 力をためるように、わずかに震える
    const zoom = 1 + near * 0.04 + k * 0.1; g.translate(W / 2, H / 2); g.scale(zoom, zoom); g.translate(-W / 2, -H / 2);
    if (phase !== 'wait') { g.shadowColor = c; g.shadowBlur = 30 + step * 14 + near * 20; }
    const m = drawMachine(g, W / 2, cy, h); g.shadowBlur = 0;
    if (turn) drawMachine(g, W / 2, cy, h, turn);
    if (k > 0) {
      const e = easeOut(k), x = W / 2, y = m.y + h * OUTLET.y + (H / 2 - m.y - h * OUTLET.y) * e, r = 26 + e * 120;
      g.save(); g.translate(x, y); g.rotate(-0.5 + e * 2.2); g.shadowColor = c; g.shadowBlur = 50;
      g.fillStyle = '#151217'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.shadowBlur = 0;
      g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, Math.PI, TAU); g.fill();
      g.fillStyle = '#ffd84a'; g.fillRect(-r, -r * 0.07, r * 2, r * 0.14); g.restore();
      g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 0, x, y, 200 + e * 500);
      gr.addColorStop(0, '#fffdf0'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = e * e * 0.9; g.fillStyle = gr; g.fillRect(-W, -H, W * 3, H * 3);
    }
    g.restore();
    if (phase === 'wait' && t > 0.6) loading(g);
    // 段の印（星）。いまの段まで、機械の右に灯る
    if (phase === 'turn') { const s = 24; stars(g, W / 2 + 250, H / 2, s, step, clock); }
  }

  function drawSingle(g) {
    const x = list[0], q = x.view, r = q.r, k = easeOut(t / 0.32), ty = typeOf(q);
    const b = fitBox(q, W / 2, 312, 860, 500);
    if (top === 3) for (const gx of [(b.x - 12) / 2, W - (b.x - 12) / 2]) drawGlow(g, '満足', gx, 312, 124, k * (0.8 + Math.sin(clock * 3) * 0.12)); // 両わきに、光る「満足」
    g.save();
    g.translate(W / 2, 312); const s = 0.7 + 0.3 * k + (1 - k) * 0.1; g.scale(s, s); g.translate(-W / 2, -312); g.globalAlpha = clamp01(t / 0.12);
    g.shadowColor = rareColor(r, clock); g.shadowBlur = 24 + r * 12; g.fillStyle = '#151217'; g.fillRect(b.x - 8, b.y - 8, b.w + 16, b.h + 16); g.shadowBlur = 0;
    ty.draw(g, q, b, t);
    // 絵の上を、光の帯が1回なでる（大満足より上）
    if (r >= 2 && t > 0.35 && t < 1.05) {
      g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); g.globalCompositeOperation = 'lighter';
      const sx = b.x + (b.w + 400) * ((t - 0.35) / 0.7) - 200, gr = g.createLinearGradient(sx - 110, 0, sx + 110, 60);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(b.x, b.y, b.w, b.h); g.restore();
    }
    rareFrame(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, r, clock, 8);
    g.restore();
    // 下の帯：星・レア度・名前。かぶりは、替わった金貨
    const a = clamp01((t - 0.15) / 0.2);
    g.save(); g.globalAlpha = a;
    g.fillStyle = 'rgba(15,9,13,0.88)'; g.fillRect(0, 584, W, 100); g.fillStyle = rareColor(r, clock); g.fillRect(0, 584, W, 3);
    // 縦長の絵では、左右の字が重なるので、字の幅は絵より広く取る
    const S = 15, sw = starsW(S, r), lx = b.w < 700 ? W / 2 - 430 : b.x, rx = b.w < 700 ? W / 2 + 430 : b.x + b.w;
    stars(g, lx + S, 612, S, r, clock, (i) => clamp01((t - 0.3 - i * 0.12) / 0.14));
    g.textAlign = 'left'; g.font = `800 20px ${DISP}`; g.fillStyle = rareColor(r, clock); g.fillText(RARITY[r].name, lx + sw + 12, 619);
    g.font = `800 34px ${DISP}`; tracking(g, 2); g.fillStyle = '#fff3c4'; g.fillText(q.name, lx, 664, 470); const nw = Math.min(470, g.measureText(q.name).width); tracking(g, 0);
    g.font = `700 16px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.75)'; g.fillText(q.who, lx + nw + 18, 662);
    if (x.dup) {
      g.textAlign = 'right'; g.font = `900 34px ${NUM}`; g.fillStyle = '#ffd84a'; const cw = g.measureText(`+${x.coins}`).width; g.fillText(`+${x.coins}`, rx, 664);
      coinIcon(g, rx - cw - 24, 652, 15);
      g.font = `700 16px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText('持っているので、金貨に替わった', rx, 618);
    } else {
      g.textAlign = 'right'; g.font = `700 16px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(`コレクション ${ownedPrizes()} / ${PRIZES.length}`, rx, 662);
      if (ty.note) { g.fillStyle = '#ffd84a'; g.fillText(ty.note(q), rx, 618); }
    }
    g.restore();
    if (x.isNew && t > 0.45) { const z = 1 + (1 - easeOut((t - 0.45) / 0.18)) * 0.8; g.save(); g.translate(b.x - 14, b.y - 14); g.rotate(-0.08); g.scale(z, z); badge(g, 'はじめて！', 0, 0, 40, '#ff5a7a', '#fff'); g.restore(); }
    if (r === 2 && t > 0.3 && wordSize('大満足', 80)) { const z = easeOut((t - 0.3) / 0.2); drawWord(g, '大満足', b.x + b.w + 30, b.y + 34 + (1 - z) * -20, 84 * (1.4 - 0.4 * z), 'right', z); }
  }

  function cell(i) { const cw = 204, ch = 196, x0 = (W - cw * 5) / 2, y0 = 108; return { x: x0 + (i % 5) * cw + 8, y: y0 + Math.floor(i / 5) * ch + 6, w: cw - 16, h: 125 }; }
  function drawMulti(g) {
    g.textAlign = 'center'; g.font = `800 34px ${DISP}`; tracking(g, 4); outlined(g, `ガチャ ${list.length}回`, W / 2, 72, '#ffd84a', 7); tracking(g, 0);
    list.forEach((x, i) => {
      const c = cell(i), q = x.view, age = i < flips ? (i === flips - 1 ? t : 9) : -1, k = clamp01(age / 0.14);
      g.save(); g.translate(c.x + c.w / 2, 0); g.scale(age < 0 ? 1 : Math.max(0.02, Math.abs(1 - 2 * Math.min(1, k)) || 0.02), 1); g.translate(-c.x - c.w / 2, 0);
      if (age < 0 || k < 0.5) { g.fillStyle = '#17111a'; g.fillRect(c.x, c.y, c.w, c.h); g.strokeStyle = '#d4a72c'; g.lineWidth = 4; g.strokeRect(c.x + 3, c.y + 3, c.w - 6, c.h - 6); star(g, c.x + c.w / 2, c.y + c.h / 2, 18); g.fillStyle = 'rgba(212,167,44,0.6)'; g.fill(); } else {
        g.shadowColor = rareColor(q.r, clock); g.shadowBlur = 6 + q.r * 7; g.fillStyle = '#151217'; g.fillRect(c.x, c.y, c.w, c.h); g.shadowBlur = 0;
        typeOf(q).thumb(g, q, c, true); rareFrame(g, c.x, c.y, c.w, c.h, q.r, clock + i * 0.2, 4);
      }
      g.restore();
      if (age < 0 || k < 1) return;
      stars(g, c.x + 12, c.y + c.h, 9, q.r, clock);
      g.textAlign = 'left'; g.font = `800 16px ${DISP}`; g.fillStyle = '#fff3c4'; g.fillText(q.name, c.x + 2, c.y + c.h + 29, c.w - 4);
      if (x.isNew) badge(g, 'はじめて', c.x - 5, c.y - 5, 25, '#ff5a7a', '#fff');
      else if (x.dup) { coinIcon(g, c.x + 10, c.y + c.h + 45, 8); g.font = `900 16px ${NUM}`; g.textAlign = 'left'; g.fillStyle = '#ffd84a'; g.fillText(`+${x.coins}`, c.x + 24, c.y + c.h + 51); }
    });
    if (flips < list.length) return;
    const a = clamp01(t / 0.25); g.save(); g.globalAlpha = a;
    g.fillStyle = 'rgba(15,9,13,0.88)'; g.fillRect(0, 540, W, 74); g.fillStyle = rareColor(top, clock); g.fillRect(0, 540, W, 3);
    const fresh = list.filter((x) => x.isNew).length;
    g.textAlign = 'center'; g.font = `800 24px ${DISP}`; g.fillStyle = '#fff3c4';
    g.fillText(`はじめて ${fresh}　　金貨 +${total}　　コレクション ${ownedPrizes()} / ${PRIZES.length}`, W / 2, list.some((x) => x.view.lock) ? 576 : 586);
    if (list.some((x) => x.view.lock)) { g.font = `700 16px ${BODY}`; g.fillStyle = '#ffd84a'; g.fillText('錠の付いた物は、条件を満たすと、コレクションで見られる', W / 2, 602); }
    g.restore();
  }

  function hint(g) {
    const done = phase === 'show' && showDone(), ok = quiet >= QUIET && (phase !== 'show' || done || multi());
    if (phase === 'show' && !done && !(multi() && flips < list.length)) return;
    g.save(); g.globalAlpha = (ok ? 0.95 : 0.35) * (done ? 0.7 + Math.sin(clock * 4) * 0.3 : 0.8);
    g.font = `700 17px ${BODY}`; g.textAlign = 'right'; outlined(g, done ? (p.clear ? '決定・タップで 結果へ' : '決定・タップで もどる') : '決定・タップで とばす', W - 40, 708, '#fff3c4', 4);
    g.restore();
  }
}

// ---- おたのしみの「満足教幸運ガチャ」 ----
export function createGachaBoxScene(app) {
  let menu = null, odds = false, t = 0;
  const g0 = () => save.data.gacha;
  const back = () => app.go('home', { at: 'gacha' });
  const pull = (n) => { const results = useTickets(n); if (!results) { app.audio.sfx('ui_cancel'); return; } app.go('gacha', { results, fast: g0().fast, next: () => app.go('gachabox', { at: n }) }); };
  const fastLabel = () => `引くときの演出：${g0().fast ? 'なし' : 'あり'}`;
  function build(at = 0) {
    const n = g0().tickets;
    menu = createMenu(app, [
      { label: '1回引く', sub: 'チケット 1枚', disabled: n < 1, onPick: () => pull(1) },
      { label: '10回まとめて引く', sub: 'チケット 10枚', disabled: n < 10, onPick: () => pull(10) },
      { label: fastLabel(), onPick: (it) => { g0().fast = !g0().fast; save.store(); it.label = fastLabel(); } },
      { label: '出るもの', sub: '確率', onPick: () => { odds = !odds; } },
      { label: 'コレクション', sub: `${ownedPrizes()} / ${PRIZES.length}`, onPick: () => app.go('gachalist', { back: 'gachabox' }) },
      { label: 'もどる', onPick: back },
    ], { x: 90, y: 304, w: 460, lineH: 58, onCancel: back });
    // 引いて戻ったときは、続けて引けるように、同じ行へ（足りなければ、引ける行か、その次へ）
    const i = at === 10 && n >= 10 ? 1 : (at && n >= 1 ? 0 : -1); if (i >= 0) menu.index = i;
  }
  return {
    enter(params) { t = 0; assets.loadLazy(...MACHINE); build(params && params.at); app.audio.bgm('title'); },
    exit() {},
    update(dt) { t += dt; menu.update(app.input); },
    draw(g) {
      backdrop(g);
      heading(g, GACHA_NAME, 'ステージを終えるたびに、1回引ける');
      // チケットの枚数
      const n = g0().tickets, tx = Math.max(90, Math.round(padEdge(app, 126, 280)));
      g.fillStyle = 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(tx, 126, 460, 150, 8); g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
      ticket(g, tx + 92, 201, 1, Math.sin(t * 1.6) * 0.05);
      g.textAlign = 'left'; g.font = `800 20px ${DISP}`; g.fillStyle = '#d4a72c'; tracking(g, 2); g.fillText('ガチャチケ', tx + 186, 170); tracking(g, 0);
      g.font = `900 58px ${NUM}`; g.fillStyle = '#ffd84a'; g.fillText(String(n), tx + 184, 226, 190); const nw = Math.min(190, g.measureText(String(n)).width);
      g.font = `800 22px ${DISP}`; g.fillStyle = '#fff3c4'; g.fillText('枚', tx + 196 + nw, 224);
      g.font = `700 14px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.75)';
      g.fillText(gachaMode().id === 'stock' ? 'ステージを終えると、1枚もらえる。' : '設定で「ガチャチケを貯める」を選ぶと、もらえる。', tx + 186, 256, 262);
      // 右の枠：横持ちのスマホでは、右へよけたメニュー・全画面のボタン・「戻る」「決定」に掛からない大きさに縮める
      const pl = menu.place(), x = Math.max(610, Math.ceil(pl.mx + pl.mw + 18)), w = (app.btnZone ? 1166 : 1220) - x, h = Math.min(442, btnTop(app, x, x + w) - 136);
      if (odds) drawOdds(g, x, 126, w, h); else drawMachinePanel(g, x, 126, w, h);
      menu.draw(g);
    },
  };
  function drawMachinePanel(g, x, y, w, h) {
    const cx = x + w / 2, ch = h - 42, cy = y + ch / 2;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const bg = g.createRadialGradient(cx, cy, 20, cx, cy, w * 0.6); bg.addColorStop(0, '#7a5a16'); bg.addColorStop(0.5, '#2a1812'); bg.addColorStop(1, '#0d070b');
    g.fillStyle = bg; g.fillRect(x, y, w, h);
    g.translate(cx, cy); g.rotate(t * 0.05); g.fillStyle = 'rgba(255,216,74,0.13)'; // うしろの集中線
    for (let i = 0; i < 18; i += 1) { const a = (i / 18) * TAU, d = TAU / 80; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - d) * w, Math.sin(a - d) * w); g.lineTo(Math.cos(a + d) * w, Math.sin(a + d) * w); g.closePath(); g.fill(); }
    g.restore();
    drawMachine(g, cx, cy, ch - 16);
    g.fillStyle = 'rgba(15,9,13,0.88)'; g.fillRect(x, y + h - 42, w, 42);
    g.strokeStyle = '#d4a72c'; g.lineWidth = 3; g.strokeRect(x, y, w, h);
    g.font = `700 16px ${BODY}`; g.fillStyle = '#fff3c4'; g.textAlign = 'center'; g.fillText('絵・アイコン・ムービー・曲が出る。持っている物がもう一度出たら、金貨に替わる。', cx, y + h - 15, w - 24);
  }
  function drawOdds(g, x, y, w, h) {
    const hh = (h - 62) / 4, up = PRIZES.find((p) => p.w > 1), met = openPrizes(); // met：いま見られる物。先に言ってよい文かを決めるのだけに使う
    g.fillStyle = 'rgba(21,18,23,0.86)'; g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
    g.textAlign = 'left'; g.font = `800 22px ${DISP}`; g.fillStyle = '#ffd84a'; tracking(g, 2); g.fillText('出るもの', x + 24, y + 38); tracking(g, 0);
    g.font = `700 14px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.75)'; g.textAlign = 'right'; g.fillText(up ? `同じ段の中では、ムービーと曲が${up.w}倍 出やすい` : '同じ段の中は、どれも同じ出やすさ', x + w - 24, y + 36, w - 190);
    [...RARITY].reverse().forEach((q, i) => {
      const r = RARITY.length - 1 - i, yy = y + 54 + i * hh, all = PRIZES.filter((p) => p.r === r);
      g.fillStyle = 'rgba(212,167,44,0.4)'; g.fillRect(x + 20, yy, w - 40, 1);
      stars(g, x + 38, yy + 30, 12, r, t);
      g.textAlign = 'left'; g.font = `800 24px ${DISP}`; g.fillStyle = rareColor(r, t); g.fillText(q.name, x + 150, yy + 39);
      g.textAlign = 'right'; g.font = `900 30px ${NUM}`; g.fillStyle = '#fff'; g.fillText(`${q.rate}%`, x + w - 24, yy + 40);
      g.textAlign = 'left'; g.font = `700 15px ${BODY}`; g.fillStyle = '#fff3c4';
      g.fillText(ODDS_NOTE[r] + (r === 2 && met.some((p) => p.need === 's19') ? '・ラスボスとの場面' : '') + [...new Set(all.filter((p) => p.type !== 'still').map((p) => `・${typeOf(p).label}`))].join(''), x + 28, yy + 68, w - 300);
      g.textAlign = 'right'; g.fillText(`${ownedPrizes(all)} / ${all.length}　かぶりは金貨 ${q.coins}`, x + w - 24, yy + 68);
    });
  }
}
const ODDS_NOTE = ['舞台の背景・力尽きて・ゲームオーバー', '必殺技・ステージクリア', '告知の絵', '奥義・題名の絵'];

// ガチャチケの絵（もぎりの付いた、金の札）。k は大きさ
export function ticket(g, x, y, k, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot - 0.1); g.scale(k, k);
  g.fillStyle = '#7a1230'; g.beginPath(); g.roundRect(-62, -34, 124, 68, 6); g.fill(); g.strokeStyle = '#ffd84a'; g.lineWidth = 3; g.stroke();
  g.setLineDash([5, 5]); g.beginPath(); g.moveTo(30, -32); g.lineTo(30, 32); g.stroke(); g.setLineDash([]);
  star(g, 46, 0, 10); g.fillStyle = '#ffd84a'; g.fill();
  g.font = `800 25px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff3c4'; g.fillText('ガチャ', -16, 1);
  g.restore();
}

// ---- おたのしみの「コレクション」 ----
const COLS = 6, CW = 193, CH = 164, BOX = { x: 52, y: 150, w: 1176, h: CH * 3 }; // 一覧の枠（この中だけに描く）。ちょうど3行
// ジャンルの札（2026-12-27 ユーザー指定）。見える高さは 40、指を受ける高さは 88（見出しの帯まで）。右端は、スマホの全画面のボタンの手前まで
export const tabRect = (i) => ({ x: 124 + i * 208, y: 104, w: 200, h: 40 });
export const tabHit = (i) => ({ x: 120 + i * 208, y: 60, w: 208, h: 88 });
const TAB_MENU = { ...HEAD_DODGE, y: 14 }; // 見出しの帯へ移した「もどる」。札の指を受ける範囲より上に置く
export function createGachaListScene(app) {
  // focus：カーソルのある所（'list' 一覧・'tabs' ジャンルの札・'menu' もどる）。gi：いまのジャンル（この画面を出ても、ゲームを閉じるまで覚えておく）
  let menu = null, sel = 0, focus = 'list', gi = 0, big = null, from = '', t = 0;
  let note = '', noteT = 0, seq = 0; // note：YouTube を開けなかったわけ。seq：開くのを待っている間に、画面が変わったかを見る番号
  let mov = null, movOf = null, sorry = 0; // mov：流しているムービー・曲。sorry：「読みこめなかった」を出しておく残りの秒数
  let scroll = 0, target = 0, drag = null, order = [], views = []; // order：並べる景品、views：その、画面に出す姿（錠つきなら写し）。並びは同じ
  let shut = null; // 錠つきの物をえらんだときの札（その姿）
  const fit = () => padFit(app, 148, BOX.x);
  const back = () => (from === 'gachabox' ? app.go('gachabox') : app.go('home', { at: 'list' }));
  const rows = () => Math.ceil(order.length / COLS), clamp = (v) => Math.max(0, Math.min(Math.max(0, rows() * CH - BOX.h), v));
  const known = (p) => !!p && ownedCount(p.id) > 0;
  const fill = () => { order = genrePrizes(GENRES[gi].id).sort((a, b) => b.r - a.r); views = order.map((p) => viewOf(p)); }; // 上の段から。同じ段の中は、表の並びのまま
  // ジャンルを替える：送りは頭へ、カーソルは1つ目へ。to：替えたあとに、カーソルを置く所（中身が無ければ、札）
  const pickGenre = (i, to) => { gi = (i + GENRES.length) % GENRES.length; fill(); sel = 0; target = 0; scroll = 0; drag = null; focus = order.length ? to : 'tabs'; menu.index = -1; app.audio.sfx('ui_move'); };
  const tabAt = (p) => GENRES.findIndex((_, i) => inside(p, tabHit(i)));
  // YouTube を、別のタブで開く。流している物は、先に止める
  const openTube = (q) => {
    if (mov) mov.pause(); app.audio.sfx('ui_ok'); note = '';
    const at = seq; openPage(youtubeOf(q), () => at === seq).then((why) => { if (at !== seq || !why) return; if (mov) mov.say(why); else { note = why; noteT = 5; } });
  };
  // 大きく見せた画面の、YouTube のボタン。YouTube にだけある物（only）は、これが主役なので、札の下のまん中に大きく
  const only = (q) => !!typeOf(q).play && !canPlay(q);
  const bigTube = (q) => { if (only(q)) { const x1 = Math.min(850, btnEdge(app, 556, 644) - 6); return { x: x1 - 420, y: 574, w: 420, h: 52, hit: { x: x1 - 426, y: 556, w: 432, h: 88 } }; } const x1 = Math.min(1240, btnEdge(app, 628, 716) - 6); return { x: x1 - 352, y: 650, w: 352, h: 48, hit: { x: x1 - 358, y: 628, w: 364, h: 88 } }; };
  const reveal = () => { const y = Math.floor(sel / COLS) * CH; if (y < target) target = clamp(y); if (y + CH > target + BOX.h) target = clamp(y + CH - BOX.h); };
  // えらんだ物を開く：錠つきなら、条件の札だけ（大きくも見せず、流しもしない）。絵は大きく、ムービーと曲は、すぐに流す（still=true なら、絵で止める。となりへ送ったとき）。YouTube にだけある物は、札で止める（勝手には開かない）
  const open = (i, still = false) => { if (!known(order[i])) { app.audio.sfx('ui_cancel'); return; } sel = i; if (views[i].lock) { shut = views[i]; t = 0; app.audio.sfx('ui_ok'); return; } const q = order[i]; typeOf(q).load(q); app.audio.sfx('ui_ok'); if (canPlay(q) && !still) play(q); else { big = q; t = 0; } };
  // 流す：ゲームの曲を止める。閉じたら（終わったら・読めなかったら）、もとの曲へ戻して、開いた所へ戻る。
  // 音を出せるのは人が押した直後だけの端末があるので、押した流れの中で呼ぶ
  const play = (q) => { app.audio.stopBgm(0.3); sorry = 0; seq += 1; movOf = q; mov = createGalleryMovie(app, q); mov.start(); };
  const close = () => { seq += 1; const failed = mov.state === 'fail'; mov.stop(); mov = null; t = 0; app.pointer.clicked = false; app.audio.bgm('title'); if (failed) { big = null; sorry = 4; } };
  // 大きく見ている間の、となりの持っている物（錠つきは飛ばす）
  const near = (d) => { for (let i = sel + d; i >= 0 && i < order.length; i += d) if (known(order[i]) && !views[i].lock) { open(i, true); reveal(); return; } app.audio.sfx('ui_cancel'); };
  // ホイールと、なぞる操作（一覧だけ）。この画面が出ている間だけ聞く
  const lp = (e) => fit().map(app.toLogical(e));
  function onWheel(e) { e.preventDefault(); if (big || mov || shut) return; const r = app.canvas.getBoundingClientRect(); target = clamp(target + e.deltaY * (e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? BOX.h : H / Math.max(1, r.height))); }
  function onDown(e) { const p = lp(e); if (!big && !mov && !shut && !e.button && inside(p, BOX)) drag = { id: e.pointerId, y: p.y, s: target, far: 0, i: at(p) }; }
  function onMove(e) { if (!drag || e.pointerId !== drag.id) return; const d = lp(e).y - drag.y; drag.far = Math.max(drag.far, Math.abs(d)); if (drag.far > 10) { target = clamp(drag.s - d); scroll = target; } }
  // なぞらずに離したら、その絵を開く（押した瞬間に開くと、なぞって送れない）
  function onUp(e) { if (!drag || e.pointerId !== drag.id) return; const q = drag; drag = null; if (e.type === 'pointerup' && q.far <= 10 && q.i >= 0 && !big && !mov && !shut) { focus = 'list'; menu.index = -1; sel = q.i; open(q.i); app.pointer.clicked = false; } }
  function at(p) { if (!inside(p, BOX)) return -1; const cx = Math.floor((p.x - BOX.x) / CW), i = Math.floor((p.y - BOX.y + scroll) / CH) * COLS + cx; return cx >= 0 && cx < COLS && i >= 0 && i < order.length ? i : -1; }
  const toMenu = () => { focus = 'menu'; menu.index = 0; app.audio.sfx('ui_move'); };
  const toTabs = () => { focus = 'tabs'; menu.index = -1; app.audio.sfx('ui_move'); };
  const toList = () => { focus = 'list'; menu.index = -1; app.audio.sfx('ui_move'); };
  return {
    enter(params) {
      from = (params && params.back) || ''; big = null; mov = null; shut = null; sorry = 0; drag = null; t = 0; seq += 1; note = '';
      const news = lockNews.check() > 0; if (news) gi = 0; // 錠が外れた物があれば、「全部」で、その物の所から
      fill(); focus = order.length ? 'list' : 'tabs';
      sel = news ? order.findIndex((q) => lockNews.has(q.id)) : Math.max(0, Math.min(sel, order.length - 1)); target = clamp(target); reveal(); scroll = target;
      menu = createMenu(app, [{ label: 'もどる', onPick: back }], { x: 960, y: 652, w: 260, lineH: 50, onCancel: back, fit, dodge: TAB_MENU });
      menu.index = -1;
      const c = app.canvas; c.addEventListener('wheel', onWheel, { passive: false }); c.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
      app.audio.bgm('title');
    },
    exit() {
      const c = app.canvas; c.removeEventListener('wheel', onWheel); c.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
      drag = null; seq += 1; shut = null; lockNews.done();
      if (mov) { mov.stop(); mov = null; }
    },
    // 流している間は、スティックもボタンも消す（下の帯の「とじる」で閉じる。再生を断られて待っている間も、帯は出たまま）
    touchHide: () => (mov ? 'cine' : big || shut ? 'pad' : ''),
    update(dt) {
      t += dt; if (!drag) scroll += (target - scroll) * Math.min(1, dt * 16);
      const input = app.input, p = app.pointer; watchDevice(input);
      sorry = Math.max(0, sorry - dt); noteT = Math.max(0, noteT - dt);
      if (mov) {
        mov.update(dt);
        const act = mov.control(input, p, dt);
        if (act === 'close') { app.audio.sfx('ui_cancel'); close(); } else if (act === 'youtube') openTube(movOf); else if (mov.state !== 'play') close();
        return;
      }
      if (shut) { if (t > 0.15 && (input.pressed('ok') || input.pressed('cancel') || p.clicked)) { p.clicked = false; shut = null; app.audio.sfx('ui_cancel'); } return; }
      if (big) {
        if (input.pressed('left')) { near(-1); return; }
        if (input.pressed('right')) { near(1); return; }
        // YouTube を開く：ボタンを押す・必殺技のボタン。YouTube にだけある物は、決定でも
        if (youtubeOf(big) && !input.pressed('cancel') && ((input.pressed('ok') ? only(big) && t > 0.15 : input.pressed('special')) || (p.clicked && inside(p, bigTube(big).hit)))) { p.clicked = false; openTube(big); return; }
        if (t > 0.15 && (input.pressed('ok') || input.pressed('cancel') || p.clicked)) {
          const edge = p.clicked ? (p.x < 150 ? -1 : (p.x > W - 150 ? 1 : 0)) : 0; p.clicked = false;
          if (edge) near(edge); else if (canPlay(big) && !input.pressed('cancel')) { app.audio.sfx('ui_ok'); play(big); } else { seq += 1; big = null; app.audio.sfx('ui_cancel'); }
        }
        return;
      }
      if (!this.tabs()) fit().point(() => this.step());
    },
    // ジャンルの札：押す・早道のボタン（どこにいても替わる）。札は縮めないので、画面の上の位置で当てる。何かしたら true
    tabs() {
      const input = app.input, p = app.pointer, i = p.clicked ? tabAt(p) : -1;
      if (i >= 0) { p.clicked = false; pickGenre(i, 'list'); return true; }
      const d = (input.pressed('dash') ? 1 : 0) - (input.pressed('ultimate') ? 1 : 0);
      if (!d || input.pressed('ok') || input.pressed('cancel')) return false; // 決定・戻ると同じボタンに割り当ててあるときは、そちらが先
      pickGenre(gi + d, 'list'); return true;
    },
    step() {
      const input = app.input, p = app.pointer;
      if (p.moved || p.clicked) {
        const i = drag && drag.far > 10 ? -1 : at(p);
        if (i >= 0) { if (focus !== 'list' || sel !== i) { sel = i; toList(); } p.clicked = false; } else if (focus !== 'menu' && menu.over()) { focus = 'menu'; menu.index = 0; }
      }
      if (focus === 'menu') {
        if (input.pressed('up')) { if (order.length) toList(); else toTabs(); return; }
        if (!input.pressed('down')) menu.update(input);
        return;
      }
      if (focus === 'tabs') {
        const d = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0);
        if (d) { pickGenre(gi + d, 'tabs'); return; }
        if (input.pressed('down') || input.pressed('ok')) { if (order.length) toList(); else if (input.pressed('down')) toMenu(); return; }
        if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); back(); }
        return;
      }
      const move = (d) => { const n = sel + d; if (n < 0 || n >= order.length) return; sel = n; reveal(); app.audio.sfx('ui_move'); };
      if (input.pressed('left') && sel % COLS > 0) move(-1);
      if (input.pressed('right') && sel % COLS < COLS - 1) move(1);
      if (input.pressed('up')) { if (sel < COLS) { toTabs(); return; } move(-COLS); }
      if (input.pressed('down')) { if (Math.floor(sel / COLS) >= rows() - 1) toMenu(); else move(Math.min(COLS, order.length - 1 - sel)); }
      if (input.pressed('ok')) { open(sel); return; }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); back(); }
    },
    draw(g) {
      if (mov) { mov.draw(g); return; }
      if (big) { drawBig(g); return; }
      backdrop(g);
      heading(g, 'コレクション', `${ownedPrizes()} / ${PRIZES.length}`);
      drawTabs(g);
      g.save(); fit().apply(g);
      g.save(); g.beginPath(); g.rect(BOX.x - 6, BOX.y, BOX.w + 12, BOX.h); g.clip();
      views.forEach((q, i) => {
        const x = BOX.x + (i % COLS) * CW, y = BOX.y + Math.floor(i / COLS) * CH - scroll + 6, w = CW - 12, h = 108;
        if (y + CH < BOX.y || y > BOX.y + BOX.h) return;
        const own = known(order[i]), on = focus === 'list' && i === sel, b = { x, y, w, h };
        typeOf(q).thumb(g, q, b, own);
        if (own) rareFrame(g, x, y, w, h, q.r, t + i * 0.1, 3); else { g.strokeStyle = 'rgba(255,243,196,0.25)'; g.lineWidth = 1.5; g.strokeRect(x, y, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 40px ${DISP}`; g.fillStyle = 'rgba(255,243,196,0.4)'; g.fillText('？', x + w / 2, y + h / 2); g.textBaseline = 'alphabetic'; }
        if (on) { g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(x - 4, y - 4, w + 8, h + 8); }
        if (own && !q.lock && lockNews.has(order[i].id)) badge(g, '見られる！', x - 3, y - 3, 25, '#ff5a7a', '#fff');
        g.save(); if (!own) g.globalAlpha = 0.45; stars(g, x + 10, y + h, 8, q.r, t); g.restore();
        g.textAlign = 'left'; g.font = `800 16px ${DISP}`; g.fillStyle = own ? '#ffd84a' : 'rgba(255,243,196,0.5)'; g.fillText(own ? q.name : '？？？', x + 2, y + h + 27, w - 4);
        g.font = `700 13px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.7)'; if (own) g.fillText(q.who, x + 2, y + h + 45, w - 4);
      });
      g.restore();
      if (!order.length) { // 中身が無いのは、全部集めた人の未所持だけ
        const y = BOX.y + BOX.h / 2;
        g.textAlign = 'center'; g.font = `800 40px ${DISP}`; tracking(g, 3); outlined(g, 'ぜんぶ集めた！', BOX.x + BOX.w / 2, y - 6, '#ffd84a', 7); tracking(g, 0);
        g.font = `700 18px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.8)'; g.fillText('いま出る物は、もう残っていない。', BOX.x + BOX.w / 2, y + 34);
      }
      const max = Math.max(0, rows() * CH - BOX.h);
      if (max > 0) { const th = BOX.h * BOX.h / (rows() * CH), ty = BOX.y + (BOX.h - th) * (scroll / max); g.fillStyle = 'rgba(255,243,196,0.14)'; g.fillRect(BOX.x + BOX.w + 8, BOX.y, 6, BOX.h); g.fillStyle = '#d4a72c'; g.fillRect(BOX.x + BOX.w + 8, ty, 6, th); }
      g.textAlign = 'left'; g.font = `700 15px ${BODY}`; g.fillStyle = '#fff3c4';
      if (sorry > 0) g.fillStyle = '#ff9f8a';
      g.fillText(sorry > 0 ? '読みこめなかった。少したってから、もう一度えらんでほしい。' : !order.length ? '上の札で、ほかのジャンルへ。' : GENRES[gi].id === 'rest' ? 'まだ持っていない物。出るまで、中身は見られない。ホイール・なぞって送れる。' : `えらんで決定で、大きく見る${order.some((q, i) => known(q) && canPlay(views[i])) ? '（ムービーと曲は流れる）' : ''}。ホイール・なぞっても送れる。`, 56, 670);
      g.fillStyle = 'rgba(255,243,196,0.7)'; g.font = `700 14px ${BODY}`;
      // 小さい絵に付く印（錠・外部の四角）のわけを近くに。無ければ、集め方
      const marks = [], has = (f) => views.some((q, i) => known(order[i]) && f(q)); let mx = 56;
      if (has((q) => q.lock)) marks.push([(x) => { padlock(g, x + 10, 689, 10); return 20; }, 'が付いた物は、条件を満たすと見られる。']);
      if (has(only)) marks.push([(x) => extMark(g, x, 689, { word: false }), `が付いた物は、YouTube で公開されている（${EXT_NOTE}）。`]);
      for (const [draw, text] of marks) { mx += draw(mx) + 6; g.fillText(text, mx, 694); mx += g.measureText(text).width + 14; }
      if (!marks.length) g.fillText('ステージを終えるたびに引けるガチャで集まる。', 56, 694);
      menu.draw(g);
      g.restore();
      if (shut) drawShut(g);
    },
    get sel() { return sel; }, get big() { return big; }, get shut() { return shut; }, get views() { return views; }, get mov() { return mov; }, get order() { return order; }, get focus() { return focus; }, get genre() { return GENRES[gi].id; }, // 動作確認用
    show: (i) => open(i, true), get tubeRect() { return bigTube(big); }, // 動作確認用：i 番めを、流さずに大きく見せる
  };
  function drawTabs(g) {
    GENRES.forEach((q, i) => {
      const b = tabRect(i), on = i === gi, cy = b.y + b.h / 2;
      g.fillStyle = on ? '#d4a72c' : 'rgba(21,18,23,0.86)'; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 6); g.fill();
      g.strokeStyle = on ? '#ffd84a' : 'rgba(212,167,44,0.6)'; g.lineWidth = 2; g.stroke();
      if (on && focus === 'tabs') { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.roundRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8, 9); g.stroke(); }
      const num = genreCount(q.id);
      g.textAlign = 'right'; g.font = `800 15px ${NUM}`; g.fillStyle = on ? '#1a1216' : 'rgba(255,243,196,0.8)'; const nw = Math.min(90, g.measureText(num).width); g.fillText(num, b.x + b.w - 12, cy + 6, 90);
      g.textAlign = 'left'; g.font = `800 20px ${DISP}`; g.fillStyle = on ? '#1a1216' : '#fff3c4'; g.fillText(q.name, b.x + 14, cy + 7, b.w - nw - 36);
    });
    // 早道のボタンの名前を、札の両はしに
    const a = capName('ultimate'), z = capName('dash'), l = tabRect(0), r = tabRect(GENRES.length - 1);
    g.save(); g.globalAlpha *= uiIdle.alpha;
    if (a) keyCap(g, a, l.x - 12, l.y + l.h / 2);
    if (z) { g.font = `800 15px ${NUM}`; keyCap(g, z, r.x + r.w + 12 + Math.max(24, g.measureText(z).width + 14), r.y + r.h / 2); }
    g.restore();
  }
  // 錠つきの物をえらんだときの札：小さい絵と名前（伏せる物は「？」と「？？？」）、段と種類、条件。どこを押しても閉じる
  function drawShut(g) {
    const q = shut, k = easeOut(t / 0.16), w = 760, h = 268, x = (W - w) / 2, y = 226 + (1 - k) * 14, b = { x: x + 28, y: y + 28, w: 210, h: 140 }, tx = b.x + b.w + 26, tw = x + w - 28 - tx;
    g.save(); g.globalAlpha = k; g.fillStyle = 'rgba(8,5,8,0.66)'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    g.fillStyle = '#1c151d'; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 3; g.stroke();
    typeOf(q).thumb(g, q, b, true); rareFrame(g, b.x, b.y, b.w, b.h, q.r, t, 4);
    stars(g, tx + 11, y + 46, 11, q.r, t); g.textAlign = 'left'; g.font = `800 18px ${DISP}`; g.fillStyle = rareColor(q.r, t); g.fillText(RARITY[q.r].name, tx + starsW(11, q.r) + 10, y + 52);
    g.font = `800 32px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText(q.name, tx, y + 104, tw);
    g.font = `700 18px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(q.lock === 'hide' ? q.who : `${q.who}　${typeOf(q).label}`, tx, y + 138, tw);
    g.fillStyle = 'rgba(212,167,44,0.16)'; g.fillRect(x + 3, y + 190, w - 6, h - 193);
    g.textAlign = 'center'; g.font = `800 24px ${DISP}`; const mw = w - 130, hw = Math.min(mw, g.measureText(q.hint).width); g.fillStyle = '#fff'; g.fillText(q.hint, W / 2 + 20, y + 237, mw); padlock(g, W / 2 + 20 - hw / 2 - 30, y + 228, 18);
    g.font = `700 15px ${BODY}`; outlined(g, '決定・戻る・タップで閉じる', W / 2, y + h + 30, '#fff3c4', 4);
    g.restore();
  }
  function drawBig(g) {
    g.fillStyle = '#0d070b'; g.fillRect(0, 0, W, H);
    const q = big, out = only(q), b = out ? fitBox(q, W / 2, 268, 1000, 490) : fitBox(q, W / 2, 316, 1000, 600), k = easeOut(t / 0.2);
    const link = youtubeOf(q) ? bigTube(q) : null, tube = out ? null : link, two = !!(tube && app.btnZone); // two：右下のボタンをよけて札が左へ寄るので、添え字を下の段へ
    g.save(); g.globalAlpha = k; typeOf(q).draw(g, q, b, t); rareFrame(g, b.x - 3, b.y - 3, b.w + 6, b.h + 6, q.r, t, 5); g.restore();
    stars(g, 170, 668, 13, q.r, t);
    g.textAlign = 'left'; g.font = `800 30px ${DISP}`; g.fillStyle = '#ffd84a'; const x = 170 + starsW(13, q.r) + 10; const mw = Math.min(460, tube ? tube.x - 20 - x : 460); g.fillText(q.name, x, 679, mw); const nw = Math.min(mw, g.measureText(q.name).width), wx = two ? 170 : x + nw + 18;
    g.font = `700 16px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(`${q.who}　${typeOf(q).label}　出た回数 ${ownedCount(q.id)}`, wx, two ? 706 : 677, tube ? tube.x - 20 - wx : undefined);
    if (link) button(g, link, out ? WATCH_LABEL : TUBE_LABEL, '', capName(out ? 'ok' : 'special'), youtubeOf(q));
    if (out) { g.textAlign = 'center'; g.font = `700 20px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText('この作品は、YouTube で公開されています', W / 2, 550); }
    if (noteT > 0) { g.textAlign = 'right'; g.font = `700 18px ${BODY}`; outlined(g, note, W - 160, 40, '#ff9f8a', 4); }
    g.textAlign = 'center'; g.font = `800 44px ${DISP}`; g.fillStyle = 'rgba(212,167,44,0.85)'; g.fillText('◀', 76, 330); g.fillText('▶', W - 76, 330);
    if (!two) { g.font = `700 14px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.7)'; g.fillText(out ? '左右で前後へ　決定で YouTube を開く　戻るで閉じる' : canPlay(q) ? '左右で前後へ　決定・タップで流す　戻るで閉じる' : '左右で前後へ　決定・戻るで閉じる', W / 2, 708); }
  }
}

// ---- 結果の画面の、小さな札（src/scenes/result.js の createResultScene から1行で呼ぶ） ----
// 生き残り戦で、切り上げずにやられた回：同じ場所に、チケットは無いと1行だけ（ごほうびではないので、音は鳴らさず、色もひかえめ）
export function drawLostNote(g, t) {
  if (t < 0) return;
  g.save(); g.globalAlpha *= clamp01(t / 0.25); g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  g.fillStyle = 'rgba(21,18,23,0.88)'; g.beginPath(); g.roundRect(492, 64, 336, 48, 6); g.fill(); g.strokeStyle = 'rgba(255,243,196,0.45)'; g.lineWidth = 2; g.stroke();
  g.font = `700 19px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText('やられたので チケットは なし', 660, 95, 312);
  g.restore();
}
export function drawGachaNote(g, ga, t) {
  const k = clamp01(t / 0.25); if (!ga || t < 0) return;
  const x = 492, y = 34, h = 104;
  g.save(); g.globalAlpha *= k; g.translate((1 - k) * 24, 0); g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(21,18,23,0.88)'; g.beginPath(); g.roundRect(x, y, 336, h, 6); g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
  const line = (a, b, c = '#fff3c4') => { g.textAlign = 'left'; g.font = `800 22px ${DISP}`; g.fillStyle = c; g.fillText(a, x + 152, y + 58, 174); g.font = `700 15px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(b, x + 152, y + 84, 174); };
  if (ga.mode === 'stock') { ticket(g, x + 76, y + 52, 0.9); line(`ガチャチケ ＋${ga.add || 1}`, `いま ${ga.tickets} 枚${ga.results ? `（確定の ${ga.results.length}枚は 引いた）` : ''}`, '#ffd84a'); } else {
    const r = ga.results.reduce((a, x) => ((prizeById(x.id)?.r ?? -1) > (prizeById(a.id)?.r ?? -1) ? x : a)), it = prizeById(r.id), q = it && viewOf(it), more = ga.results.length - 1; // 何回も引いたとき（生き残り戦）は、いちばん上の物を出す
    if (q) {
      typeOf(q).thumb(g, q, { x: x + 10, y: y + 10, w: 126, h: 84 }, true); rareFrame(g, x + 10, y + 10, 126, 84, q.r, t, 3);
      stars(g, x + 160, y + 24, 9, q.r, t);
      line(q.name, more ? `ほか ${more}個` : r.dup ? `かぶり → 金貨 +${r.coins}` : (r.isNew ? 'はじめて！' : q.who));
    }
  }
  g.restore();
}
