// 「実績の板」。キャラクターの画面（src/scenes/chars.js の createCharsScene）の右側に、場面を替えずに開く。2026-12-27 追加（0.22.8。ユーザー指定：
// 「キャラを選んだ状態で実績見れるみたいな感じが良い」「実績5/15みたいな書いてあるのにその場で実績見えないのがなー」）。並び・文言は仮。
// 開け閉め・キャラの切り替えは scenes/chars.js。ここは、札の中の「実績 n / 12」の行と、板を描くだけ。
// 実績の中身と数え方は src/feats.js、色ちがいの決まりは src/characters.js（colors）。
import { drawFrame } from './assets.js';
import { DISP, BODY, NUM, tracking } from './fonts.js';
import { storyTotal } from './records.js';
import { playerScale, idleFrame, lookReady } from './player-look.js';
import { colorsOf, colorOpen } from './characters.js';
import { save } from './save.js';
import { fmtPlay } from './playtime.js';
import { FEATS, featsOf, featData, storiesDone } from './feats.js';

const GOLD = '#d4a72c', BRIGHT = '#ffd84a', PALE = '#fff3c4', INK = '#151217', SOFT = 'rgba(255,243,196,0.88)';
export const BOARD = { x: 664, y: 110, w: 592, h: 594 };
const HEAD_H = 140, ROWS = 6, RH = 57, GAP = 8, PAD = 14, COL_W = (BOARD.w - PAD * 2 - GAP) / 2;
const LIST_Y = BOARD.y + HEAD_H;
// 「とじる」：見えている枠と、押せる範囲（88 以上。スマホの横持ち 640×360 で、実寸 44px）
export const CLOSE = { x: BOARD.x + BOARD.w - PAD - 164, y: 640, w: 164, h: 50 };
export const CLOSE_HIT = { x: CLOSE.x - 8, y: LIST_Y + ROWS * RH + 14, w: CLOSE.w + 8 + PAD, h: BOARD.y + BOARD.h - (LIST_Y + ROWS * RH + 14) };
const FS_LEFT = 1166; // 横持ちのスマホでは、板の右上に全画面のボタンが重なる。頭の字と棒は、その左まで

// 取れた印（金の十字）と、まだの印（枠だけ）。(cx, cy) がまん中、s は大きさ
function pip(g, cx, cy, s, have) {
  if (have) { const a = s * 0.2; g.fillStyle = BRIGHT; g.fillRect(cx - a / 2, cy - s / 2, a, s); g.fillRect(cx - s * 0.4, cy - s * 0.22, s * 0.8, a); }
  else { const b = s * 0.72; g.strokeStyle = 'rgba(255,243,196,0.6)'; g.lineWidth = Math.max(1.2, s * 0.08); g.strokeRect(cx - b / 2, cy - b / 2, b, b); }
}
// ボタンの名前の札（字の縦のそろえは、呼ぶ側が 'middle' にしておく）。返り値は幅（名前が無ければ、右向きの三角）
export function keyTag(g, right, cy, name) {
  if (!name) { g.fillStyle = BRIGHT; g.beginPath(); g.moveTo(right - 10, cy - 8); g.lineTo(right, cy); g.lineTo(right - 10, cy + 8); g.closePath(); g.fill(); return 10; }
  g.font = `900 14px ${BODY}`;
  const w = Math.max(28, g.measureText(name).width + 16);
  g.fillStyle = '#241d14'; g.beginPath(); g.roundRect(right - w, cy - 14, w, 28, 6); g.fill();
  g.strokeStyle = GOLD; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = BRIGHT; g.textAlign = 'center'; g.fillText(name, right - w / 2, cy + 1); g.textAlign = 'left';
  return w;
}

// 札の中の、押せる1行：「実績 5 / 12」＋12個の印＋「見る」とボタンの名前。key：ボタンの名前（'' なら出さない）
export function drawFeatsRow(g, r, c, { open = false, hot = false, key = '' } = {}) {
  const list = featsOf(c.id), n = list.filter((x) => x.have).length, cy = r.y + r.h / 2 + 1;
  g.save(); g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = open || hot ? 'rgba(92,70,22,0.95)' : 'rgba(58,44,16,0.92)';
  g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 8); g.fill();
  g.strokeStyle = open || hot ? BRIGHT : GOLD; g.lineWidth = open ? 2.5 : 2; g.stroke();
  g.font = `800 19px ${DISP}`; tracking(g, 2); g.fillStyle = PALE; g.fillText('実績', r.x + 14, cy); tracking(g, 0);
  g.font = `900 21px ${NUM}`; g.fillStyle = BRIGHT; g.fillText(`${n} / ${FEATS.length}`, r.x + 64, cy, 76);
  list.forEach((x, i) => pip(g, r.x + 160 + i * 18, cy, 15, x.have));
  const right = r.x + r.w - 14, w = keyTag(g, right, cy, key);
  g.font = `800 19px ${DISP}`; g.textAlign = 'right'; g.fillStyle = PALE; g.fillText(open ? 'とじる' : '見る', right - w - 10, cy);
  g.restore();
}

// 板。t：待機の絵の時間、k：開きぐあい（0〜1）、touch：横持ちのタッチ端末か（全画面のボタンをよける）、hot：「とじる」に乗っているか、key：ボタンの名前、look：いま見ている色の絵の名前
export function drawFeatsBoard(g, c, { t = 0, k = 1, touch = false, hot = false, key = '', look = c.key } = {}) {
  const { x, y, w, h } = BOARD, list = featsOf(c.id), n = list.filter((m) => m.have).length, f = featData(c.id), cols = colorsOf(c);
  g.save(); g.globalAlpha = k; g.translate((1 - k) * 28, 0);
  g.fillStyle = 'rgba(21,18,23,0.93)'; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
  g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';

  // 頭：小さな立ち姿（色ちがいを解放してあれば、その色も。いま選んでいる色に、小さな印）
  const shown = [c.key, ...cols.filter((col) => colorOpen(c, col) && lookReady(c, col.key)).map((col) => col.key)], feet = y + 125;
  if (lookReady(c)) {
    const fr = idleFrame(c, t);
    shown.forEach((key2, i) => {
      const fx = x + 66 + i * 86;
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.ellipse(fx, feet + 1, 34, 5, 0, 0, Math.PI * 2); g.fill();
      drawFrame(g, key2 + fr.sheet, fr.frame, fx, feet, playerScale(fr.sheet, c, fr.frame) * 0.5);
      if (shown.length > 1 && look === key2) { g.fillStyle = BRIGHT; g.beginPath(); g.moveTo(fx - 6, feet + 10); g.lineTo(fx + 6, feet + 10); g.lineTo(fx, feet + 3); g.fill(); }
    });
  }
  // 名前・数・進みの棒
  const hx = x + 132 + (shown.length - 1) * 80, hr = touch ? FS_LEFT : x + w - 20, bw = hr - hx, by = y + 86;
  g.font = `800 25px ${DISP}`; tracking(g, 2); g.fillStyle = BRIGHT; g.fillText(c.name, hx, y + 36, bw); tracking(g, 0);
  g.font = `800 20px ${DISP}`; g.fillStyle = PALE; g.fillText('実績', hx, y + 72);
  g.font = `900 30px ${NUM}`; g.fillStyle = BRIGHT; g.fillText(`${n} / ${FEATS.length}`, hx + 52, y + 74);
  g.font = `700 16px ${BODY}`; g.fillStyle = PALE; g.textAlign = 'right'; g.fillText(`このキャラで ${fmtPlay(save.data.time.by[c.id] || 0)}`, hr, y + 72, bw - 160); g.textAlign = 'left';
  g.fillStyle = 'rgba(255,243,196,0.22)'; g.beginPath(); g.roundRect(hx, by, bw, 12, 6); g.fill();
  if (n) { g.fillStyle = BRIGHT; g.beginPath(); g.roundRect(hx, by, Math.max(12, (bw * n) / FEATS.length), 12, 6); g.fill(); }
  // 色ちがいが開く数の印（色ちがいの無いキャラは、出さない）
  for (const col of cols) {
    const open = colorOpen(c, col), mx = hx + (bw * col.need) / FEATS.length, text = `${col.label}カラー ${open ? '解放ずみ' : `あと${col.need - n}つ`}`;
    g.fillStyle = open ? '#9dffb0' : PALE;
    g.fillRect(mx - 1.5, by - 4, 3, 20); g.beginPath(); g.moveTo(mx - 6, by + 24); g.lineTo(mx + 6, by + 24); g.lineTo(mx, by + 16); g.fill();
    g.font = `700 16px ${BODY}`; const tw = g.measureText(text).width;
    g.fillText(text, Math.max(hx, Math.min(hr - tw, mx - tw / 2)), by + 42);
  }

  // 一覧：2列×6行。まだの物も、薄くしない（取れた物は、金の地と十字で分ける）
  list.forEach((m, i) => {
    const rx = x + PAD + Math.floor(i / ROWS) * (COL_W + GAP), ry = LIST_Y + (i % ROWS) * RH, rh = RH - 6, tx = rx + 38, end = rx + COL_W - 8;
    g.fillStyle = m.have ? 'rgba(150,112,24,0.5)' : 'rgba(52,45,56,0.72)'; g.beginPath(); g.roundRect(rx, ry, COL_W, rh, 6); g.fill();
    g.strokeStyle = m.have ? BRIGHT : 'rgba(255,243,196,0.3)'; g.lineWidth = m.have ? 1.8 : 1; g.stroke();
    pip(g, rx + 20, ry + rh / 2, 25, m.have);
    let room = end - tx;
    if (m.prog) {
      const s = `${m.prog.name} ${m.prog.now}/${m.prog.max}`;
      g.font = `700 16px ${BODY}`; g.textAlign = 'right'; g.fillStyle = m.have ? BRIGHT : '#9dffb0'; g.fillText(s, end, ry + 21);
      room -= g.measureText(s).width + 8; g.textAlign = 'left';
    }
    g.font = `800 21px ${DISP}`; g.fillStyle = m.have ? BRIGHT : PALE; g.fillText(m.name, tx, ry + 22, room);
    g.font = `700 16px ${BODY}`; g.fillStyle = m.have ? PALE : SOFT; g.fillText(m.desc, tx, ry + 43, end - tx);
  });

  // 下：これまでの数、数え方、「とじる」
  const fy = LIST_Y + ROWS * RH;
  g.font = `700 17px ${BODY}`; g.fillStyle = PALE;
  g.fillText(`このキャラで　終えた話 ${storiesDone(c.id)}/${storyTotal()}　倒した敵 ${f.kills || 0}　連撃の最高 ${f.combo || 0}　倒したボス ${f.boss || 0}`, x + PAD + 4, fy + 22, w - PAD * 2 - 8);
  g.font = `700 15px ${BODY}`; g.fillStyle = SOFT;
  ['実績は、キャラごとに数える。数えるのは、', 'ステージを終えたとき（自作ステージは数えない）。'].forEach((s, i) => g.fillText(s, x + PAD + 4, fy + 58 + i * 23, CLOSE.x - x - PAD - 16));
  g.fillStyle = hot ? 'rgba(212,167,44,0.95)' : 'rgba(58,44,16,0.92)'; g.beginPath(); g.roundRect(CLOSE.x, CLOSE.y, CLOSE.w, CLOSE.h, 8); g.fill();
  g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
  g.textBaseline = 'middle'; g.font = `800 21px ${DISP}`; g.fillStyle = hot ? INK : PALE;
  const cy = CLOSE.y + CLOSE.h / 2 + 1;
  if (key) { g.textAlign = 'left'; g.fillText('とじる', CLOSE.x + 20, cy); keyTag(g, CLOSE.x + CLOSE.w - 14, cy, key); } else { g.textAlign = 'center'; g.fillText('とじる', CLOSE.x + CLOSE.w / 2, cy); }
  g.restore();
}
