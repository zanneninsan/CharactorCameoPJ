// 物語の導入「はじまりの話」。2026-12-25 追加（ユーザー指定：「チュートリアル後にいきなり物語始まるの微妙だね。なんかストーリー入れたいね。」）。
// ものがたりの第一話を始めるとき、そのキャラでまだ見ていなければ、話の前に1回だけ出る（src/menus.js）。
// 見返すのは、題名の「おたのしみ」→「はじまりの話」。文は src/prologue-lines.js（すべてゲームの中だけの仮）。
// 決まり：
//   - 絵は、いまある物（下北沢の背景・動きの絵・一枚絵）だけ。店の看板の字、張り紙、スタンプカードは、ここで描く。
//   - 決定・攻撃・タップで1コマずつ送る。放っておいても進む。戻る（PCは Esc）・右下の「とばす」で、全部とばす。
//     受けるのは、QUIET 秒なにも押していない所からの一押しだけ（対バンの掛け合いと同じ約束。連打で読まずに飛ばさないように）。
//   - 画面が隠れている間は進めない。
//   - 見た印（save.data.prologue）は、終わりまで見たか、とばして出るときに付ける。
import { W, H } from './level.js';
import { assets, drawFrame } from './assets.js';
import { DISP, BODY, tracking, outlined } from './fonts.js';
import { btnEdge } from './ui.js';
import { save } from './save.js';
import { charById, currentChar } from './characters.js';
import { playerScale, idleFrame, runFrame } from './player.js';
import { panelsOf, panelTime, NOTICE, SHOP } from './prologue-lines.js';
import { doctorDue, warmDoctor } from './dopa-doctor.js';

const QUIET = 0.5;
const COARSE = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const HINT = COARSE ? '決定・タップで つぎへ　／　戻るで とばす' : '決定・クリックで つぎへ　／　Escで とばす';
const FADE = 0.35;            // コマの替わり目（秒）
const BOX_Y = 520;            // 字を置く所の上の端（ここから下を暗くする）
const SKIP = { y: H - 52, w: 132, h: 36 };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => 1 - (1 - clamp01(v)) ** 3;
const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
// 右下の「とばす」。スマホでは、「決定」「戻る」の左へ寄せる
const skipBox = (app) => ({ ...SKIP, x: Math.min(W - 24, Math.round(btnEdge(app, SKIP.y, SKIP.y + SKIP.h))) - SKIP.w });

// 店の前の絵：下北沢の背景（1536×1024）の右の店を、画面いっぱいに切り出す。以下の数は、背景の絵の中の位置
const SHOT = { x: 676, y: 366, w: 860 };
const K = W / SHOT.w;
const at = (x, y) => ({ x: (x - SHOT.x) * K, y: (y - SHOT.y) * K });
const SIGN = { x: 1190, y: 419, w: 224 };        // 無地の看板のまん中と幅
const PIN = { x: 1160, y: 584 };                 // 窓に張った紙のまん中
const FEET = 716;                                // 歩道の高さ
const FROM = 60, TO = 500, WALK = 2.1;           // 歩いてくる所（画面の x）と、かかる秒数

// そのキャラで、もう見たか
export const prologueSeen = (id) => save.data.prologue[id] === true;
// ものがたりの話を始める（話えらび・結果の「つぎの話へ」）。第一話で、いまのキャラの導入をまだ見ていなければ、先に導入を出す。
// ザンネーン博士（src/dopa-doctor.js）の出番なら、先に博士。導入と博士は、続けて出さない（博士は、つぎの話へ回す）。
export function startStory(app, stageId, params) {
  const go = () => app.go('play', params);
  if (!save.data.doctor) warmDoctor();
  if (stageId === 's1' && !prologueSeen(currentChar(assets).id)) app.go('prologue', { onExit: go });
  else if (doctorDue(save.data, stageId)) app.go('doctor', { onExit: go });
  else go();
}

// 張り紙。(0, 0) が紙のまん中、大きさは 380×400
function drawNotice(g) {
  const w = 380, h = 400;
  g.save();
  g.shadowColor = 'rgba(20,10,20,0.5)'; g.shadowBlur = 26; g.shadowOffsetY = 12;
  const paper = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  paper.addColorStop(0, '#fffaf0'); paper.addColorStop(0.6, '#f6ecd6'); paper.addColorStop(1, '#e8d8b8');
  g.fillStyle = paper;
  // 下の右の角だけ、少しめくれている
  g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2 + 3); g.lineTo(w / 2 - 2, h / 2 - 34); g.lineTo(w / 2 - 38, h / 2); g.lineTo(-w / 2 + 3, h / 2 - 2); g.closePath(); g.fill();
  g.restore();
  g.fillStyle = '#d3bf98'; g.beginPath(); g.moveTo(w / 2 - 2, h / 2 - 34); g.lineTo(w / 2 - 34, h / 2 - 30); g.lineTo(w / 2 - 38, h / 2); g.closePath(); g.fill();
  // 折り目
  g.strokeStyle = 'rgba(150,120,80,0.2)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-w / 2, 6); g.lineTo(w / 2, 2); g.moveTo(-2, -h / 2); g.lineTo(3, h / 2); g.stroke();
  // 四隅のうち、上の2か所をテープで留める
  g.fillStyle = 'rgba(236,214,150,0.78)';
  for (const [x, r] of [[-w / 2 + 14, -0.7], [w / 2 - 14, 0.72]]) { g.save(); g.translate(x, -h / 2 + 10); g.rotate(r); g.fillRect(-42, -13, 84, 26); g.restore(); }
  // 字（筆の書体。1行ずつ、ほんの少し傾ける）
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const row = (text, y, size, rot, color = '#2a1f24', sp = 0) => { g.save(); g.translate(0, y); g.rotate(rot); g.font = `800 ${size}px ${DISP}`; tracking(g, sp); g.fillStyle = color; g.fillText(text, sp / 2, 0); tracking(g, 0); g.restore(); };
  row(NOTICE.head, -112, 50, -0.012, '#a3222b', 8);
  g.fillStyle = '#a3222b'; g.fillRect(-122, -92, 244, 4);
  row(NOTICE.rows[0], -20, 35, 0.01);
  row(NOTICE.rows[1], 44, 40, -0.008);
  g.font = `800 28px ${DISP}`; g.textAlign = 'right'; g.fillStyle = '#2a1f24'; g.fillText(NOTICE.sign, 132, 142);
}

// スタンプカード（10個のうち9個）。(0, 0) がまん中、大きさは 340×200
function drawStampCard(g) {
  g.save();
  g.shadowColor = 'rgba(20,10,20,0.55)'; g.shadowBlur = 20; g.shadowOffsetY = 9;
  g.fillStyle = '#fff6e2'; g.beginPath(); g.roundRect(-170, -100, 340, 200, 14); g.fill();
  g.restore();
  g.fillStyle = '#b3303a'; g.beginPath(); g.roundRect(-170, -100, 340, 46, [14, 14, 0, 0]); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 23px ${DISP}`; tracking(g, 4); g.fillStyle = '#fff6e2'; g.fillText('スタンプカード', 2, -76); tracking(g, 0);
  for (let i = 0; i < 10; i += 1) {
    const x = -124 + (i % 5) * 62, y = -20 + Math.floor(i / 5) * 58;
    g.strokeStyle = 'rgba(179,48,58,0.45)'; g.lineWidth = 2; g.setLineDash(i === 9 ? [5, 5] : []);
    g.beginPath(); g.arc(x, y, 24, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    if (i === 9) { g.font = `700 13px ${BODY}`; g.fillStyle = 'rgba(120,40,50,0.8)'; g.fillText('替え玉', x, y - 7); g.fillText('無料', x, y + 9); continue; }
    g.save(); g.translate(x, y); g.rotate(((i * 37) % 11 - 5) * 0.05);
    g.fillStyle = 'rgba(200,46,58,0.88)'; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.fill();
    g.font = `800 23px ${DISP}`; g.fillStyle = '#fff6e2'; g.fillText('麺', 0, 1);
    g.restore();
  }
}

export function createPrologueScene(app) {
  let me = null, panels = [], i = 0, t = 0, all = 0, quiet = 0, onExit = null, done = false, prev = null;

  const charOf = (p) => (p.as ? charById(p.as) : me);
  const leave = () => {
    if (done) return;
    done = true;
    if (!prologueSeen(me.id)) { save.data.prologue[me.id] = true; save.store(); }
    onExit();
  };
  const next = () => {
    if (i >= panels.length - 1) { leave(); return; }
    prev = { p: panels[i], t };
    i += 1; t = 0;
    if (panels[i].flash) app.audio.sfx('special_start');
  };

  // 店の前（背景の絵に、看板の字と窓の張り紙を足す）
  function drawShop(g) {
    const img = assets.img('bg-shimokita');
    if (!img) { g.fillStyle = '#4a3550'; g.fillRect(0, 0, W, H); return; }
    g.drawImage(img, SHOT.x, SHOT.y, SHOT.w, H / K, 0, 0, W, H);
    // 看板の字
    const s = at(SIGN.x, SIGN.y);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `800 58px ${DISP}`; tracking(g, 12); g.fillStyle = '#ffe9bd';
    g.shadowColor = 'rgba(255,206,120,0.55)'; g.shadowBlur = 12;
    g.fillText(SHOP, s.x + 6, s.y + 2, SIGN.w * K - 30);
    g.shadowBlur = 0; tracking(g, 0);
    // 窓の張り紙（小さく）
    const p = at(PIN.x, PIN.y);
    g.save(); g.translate(p.x, p.y); g.rotate(-0.03); g.scale(0.3, 0.3); drawNotice(g); g.restore();
  }

  function drawStreet(g, p, pt) {
    const c = charOf(p), k = clamp01(pt / WALK), x = FROM + (TO - FROM) * k;
    // 歩いている間、少しだけ寄っていく
    const z = 1 + ease(pt / 6) * 0.05;
    g.save(); g.translate(760, 300); g.scale(z, z); g.translate(-760, -300);
    drawShop(g);
    const f = k < 1 ? runFrame(c, (TO - FROM) * k * 0.92) : idleFrame(c, pt - WALK);
    const y = at(0, FEET).y;
    g.fillStyle = 'rgba(20,10,24,0.35)'; g.beginPath(); g.ellipse(x, y + 2, 62, 9, 0, 0, Math.PI * 2); g.fill();
    drawFrame(g, c.skey + f.sheet, f.frame, x, y + 4, playerScale(f.sheet, c) * 1.22, false);
    g.restore();
    if (p.card) {
      const a = ease((pt - 0.7) / 0.5);
      g.save(); g.globalAlpha *= a; g.translate(230, 214 + (1 - a) * 26); g.rotate(-0.07); drawStampCard(g); g.restore();
    }
  }

  function drawPaper(g, p, pt) {
    g.save();
    const z = 2.3 + ease(pt / 5) * 0.12, c = at(PIN.x, PIN.y);
    g.translate(W / 2, 250); g.scale(z, z); g.translate(-c.x, -c.y); drawShop(g);
    g.restore();
    g.fillStyle = 'rgba(24,14,26,0.62)'; g.fillRect(0, 0, W, H);
    const a = ease(pt / 0.55);
    g.save(); g.translate(W / 2, 268 + (1 - a) * 18); g.rotate(-0.025); g.scale(1.12 * (0.94 + a * 0.06), 1.12 * (0.94 + a * 0.06)); drawNotice(g); g.restore();
  }

  function drawStill(g, p, pt) {
    const c = charOf(p);
    // その名前の絵を持たないキャラは、どのキャラも持っているカットインの絵で出す（ほかのキャラの絵は出さない）
    const img = assets.img(c.key + p.img) || assets.img(`${c.key}cutin-special`);
    g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
    if (img && p.side) {
      // 小さめにして右へ。左の端と下の端は、暗くとかす
      const h = 680 * (1 + ease(pt / 7) * 0.03), w = (img.width / img.height) * h, x = W - w + 20;
      g.drawImage(img, x, -64, w, h);
      const left = g.createLinearGradient(x, 0, x + 270, 0);
      left.addColorStop(0, 'rgba(21,18,23,1)'); left.addColorStop(0.35, 'rgba(21,18,23,0.72)'); left.addColorStop(1, 'rgba(21,18,23,0)');
      g.fillStyle = left; g.fillRect(x - 2, 0, 272, H);
      const low = g.createLinearGradient(0, h - 64 - 150, 0, h - 64);
      low.addColorStop(0, 'rgba(21,18,23,0)'); low.addColorStop(1, 'rgba(21,18,23,1)');
      g.fillStyle = low; g.fillRect(x - 2, h - 64 - 150, W - x + 2, 152);
    } else if (img) {
      const s = Math.max(W / img.width, H / img.height) * (1.02 + ease(pt / 7) * 0.04);
      const w = img.width * s, h = img.height * s;
      g.drawImage(img, (W - w) / 2, (H - h) * 0.28, w, h);
    }
    if (p.flash) { g.fillStyle = `rgba(255,255,255,${0.95 * (1 - clamp01(pt / 0.9))})`; g.fillRect(0, 0, W, H); }
  }

  function drawPanel(g, p, pt) {
    if (p.view === 'street') drawStreet(g, p, pt);
    else if (p.view === 'paper') drawPaper(g, p, pt);
    else drawStill(g, p, pt);
  }

  // 下の字。名前と、1〜2行
  function drawText(g, p, pt) {
    const grad = g.createLinearGradient(0, BOX_Y - 90, 0, H);
    grad.addColorStop(0, 'rgba(14,10,20,0)'); grad.addColorStop(0.42, 'rgba(14,10,20,0.84)'); grad.addColorStop(1, 'rgba(14,10,20,0.97)');
    g.fillStyle = grad; g.fillRect(0, BOX_Y - 90, W, H - BOX_Y + 90);
    const c = charOf(p), x = 92, ink = 'rgba(14,10,20,0.95)';
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#d4a72c'; g.fillRect(66, BOX_Y + 6, 4, 126);
    g.font = `800 23px ${DISP}`; tracking(g, 3); outlined(g, c.name, x, BOX_Y + 26, '#ffd84a', 5, ink); tracking(g, 0);
    g.font = `700 38px ${BODY}`;
    p.text.forEach((s, n) => {
      const a = ease((pt - 0.15 - n * 0.55) / 0.4), y = BOX_Y + 78 + n * 54;
      if (a <= 0) return;
      g.save(); g.globalAlpha *= a;
      // スマホの「戻る」「決定」に掛かる長さなら、入るまで縮める
      const k = Math.min(1, (Math.min(W - 40, btnEdge(app, y - 34, y + 8)) - x) / g.measureText(s).width);
      g.translate(x + (1 - a) * 14, y); g.scale(k, k);
      outlined(g, s, 0, 0, '#fff', 7, ink);
      g.restore();
    });
  }

  function drawFoot(g) {
    const box = skipBox(app), on = inside(app.pointer, box), cy = box.y + box.h / 2;
    // 左下：いま何コマめか
    panels.forEach((_, n) => { g.fillStyle = n === i ? '#ffd84a' : n < i ? 'rgba(212,167,44,0.8)' : 'rgba(255,243,196,0.28)'; g.save(); g.translate(100 + n * 24, cy); g.rotate(Math.PI / 4); g.fillRect(-5, -5, 10, 10); g.restore(); });
    g.save();
    g.textBaseline = 'middle';
    // 押しても受けない間は、薄く出す
    g.globalAlpha = quiet >= QUIET ? 0.92 : 0.4;
    g.font = `700 16px ${BODY}`; g.textAlign = 'right';
    outlined(g, HINT, box.x - 20, cy + 1, '#fff3c4', 4, 'rgba(14,10,20,0.9)');
    g.fillStyle = on ? 'rgba(74,58,30,0.92)' : 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(box.x, box.y, box.w, box.h, 6); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#fff3c4'; g.font = `800 17px ${DISP}`; g.textAlign = 'left'; tracking(g, 2); g.fillText('とばす', box.x + 20, cy + 1); tracking(g, 0);
    for (const dx of [0, 14]) { const x = box.x + 88 + dx; g.beginPath(); g.moveTo(x, cy - 7); g.lineTo(x + 11, cy); g.lineTo(x, cy + 7); g.closePath(); g.fill(); }
    g.restore();
  }

  return {
    // p.onExit：終わったあと（とばしたときも）に行く所。第一話か、おたのしみ
    enter(p = {}) {
      me = currentChar(assets); panels = panelsOf(me.id);
      onExit = p.onExit || (() => app.go('title'));
      i = 0; t = 0; all = 0; quiet = 0; done = false; prev = null;
      app.audio.bgm('shimokita');
    },
    exit() {},
    // スティックと動作のボタンは使わない。「決定」「戻る」は残る
    touchHide: () => 'cine',
    update(dt) {
      if (done || (typeof document !== 'undefined' && document.hidden)) return;
      const input = app.input, p = app.pointer;
      t += dt; all += dt;
      if (prev) prev.t += dt;
      // 攻撃と「戻る」が同じキー・ボタンのとき（はじめの割り当ての X など）は、1コマ送るほうにする（まちがって全部とばさないように）
      const back = input.pressed('cancel') && !input.pressed('attack');
      const tap = p.clicked, skip = back || (tap && inside(p, skipBox(app)));
      const go = tap || input.pressed('ok') || input.pressed('attack');
      const armed = quiet >= QUIET;
      if (skip || go || p.down || input.down('ok') || input.down('attack') || input.down('cancel')) quiet = 0; else quiet += dt;
      if (tap) p.clicked = false;
      if (armed && skip) { app.audio.sfx('ui_ok'); leave(); return; }
      if (armed && go) { app.audio.sfx('ui_ok'); next(); return; }
      if (t >= panelTime(panels[i])) next();
    },
    draw(g) {
      if (!me) return;
      const p = panels[i], a = clamp01(t / FADE);
      g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
      if (prev && a < 1 && !p.flash) drawPanel(g, prev.p, prev.t);
      g.save(); g.globalAlpha = p.flash || !prev ? 1 : a; drawPanel(g, p, t); g.restore();
      drawText(g, p, t);
      drawFoot(g);
      // 始まりは、暗い所から
      if (all < 0.5) { g.fillStyle = `rgba(12,9,18,${1 - all / 0.5})`; g.fillRect(0, 0, W, H); }
    },
  };
}
