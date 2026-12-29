// 遊ぶ画面の、しかけ・立て札・旗など（props）の絵と、立て札の吹き出し。
import { W, ZOOM } from '../level.js';
import { assets, drawFrame } from '../assets.js';
import { save, SKILLS, priceOf } from '../save.js';
import { DISP, BODY, outlined } from '../fonts.js';
import { mouseOpt } from '../input.js';
import { Z, VW, GEYSER_H, SWITCH_H } from './const.js';
import { hudBoxes } from './draw-hud.js';

const STALL_PRICE = priceOf(SKILLS.find((s) => s.id === 'doubleJump'), 0);

export function drawProp(g, pr, w) {
  const t = w.time;
  if (pr.t === 'goal') {
    const locked = w.boss && !w.boss.dead;
    g.save();
    g.translate(pr.x, pr.y);
    const glow = 0.5 + Math.sin(t * 3) * 0.2;
    if (!locked) { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(0, -110, 10, 0, -110, 150); gr.addColorStop(0, `rgba(255,216,74,${glow})`); gr.addColorStop(1, 'rgba(255,216,74,0)'); g.fillStyle = gr; g.fillRect(-150, -260, 300, 300); g.globalCompositeOperation = 'source-over'; }
    g.fillStyle = '#151217'; g.fillRect(-46, -190, 14, 190); g.fillRect(32, -190, 14, 190); g.fillRect(-54, -204, 108, 18);
    g.fillStyle = locked ? '#756b5e' : '#d4a72c'; g.fillRect(-46, -190, 4, 190); g.fillRect(42, -190, 4, 190); g.fillRect(-54, -204, 108, 4);
    g.fillRect(-4, -250, 8, 50); g.fillRect(-16, -238, 32, 8);
    g.fillStyle = locked ? 'rgba(60,50,70,0.8)' : `rgba(255,243,196,${0.25 + glow * 0.4})`; g.fillRect(-32, -186, 64, 186);
    g.restore();
  } else if (pr.t === 'checkpoint') {
    const s = assets.sheet('items');
    if (s) drawFrame(g, 'items', 7, pr.x, pr.y, 70 / s.bbox[7].h, false, pr.on ? 1 : 0.6);
    else { g.fillStyle = pr.on ? '#ffd84a' : '#8a7a4a'; g.beginPath(); g.arc(pr.x, pr.y - 30, 22, Math.PI, 0); g.fill(); g.fillRect(pr.x - 26, pr.y - 30, 52, 8); }
    if (pr.on) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,216,74,${0.15 + Math.sin(t * 4) * 0.08})`; g.beginPath(); g.arc(pr.x, pr.y - 36, 60, 0, Math.PI * 2); g.fill(); g.restore(); }
  } else if (pr.t === 'chest') {
    const s = assets.sheet('items');
    if (pr.open) { g.globalAlpha = 0.35; }
    if (s) drawFrame(g, 'items', 6, pr.x, pr.y, 60 / s.bbox[6].h);
    else { g.fillStyle = '#d4a72c'; g.fillRect(pr.x - 28, pr.y - 44, 56, 44); g.fillStyle = '#151217'; g.fillRect(pr.x - 24, pr.y - 40, 48, 36); }
    g.globalAlpha = 1;
  } else if (pr.t === 'spring') {
    const s = assets.sheet('gimmicks');
    const f = pr.ext > 0 ? 1 : 0;
    if (s) drawFrame(g, 'gimmicks', f, pr.x, pr.y + 1, 60 / s.bbox[0].w);
    else { g.fillStyle = '#d4a72c'; g.fillRect(pr.x - 26, pr.y - (f ? 60 : 34), 52, 8); g.fillStyle = '#151217'; g.fillRect(pr.x - 24, pr.y - 10, 48, 10); }
  } else if (pr.t === 'switch') {
    const s = assets.sheet('gimmicks');
    const f = w.gateWant ? 4 : 3;
    if (s) drawFrame(g, 'gimmicks', f, pr.x, pr.y + 1, (SWITCH_H - 8) / s.bbox[3].h);
    else { g.fillStyle = '#151217'; g.fillRect(pr.x - 14, pr.y - 70, 28, 70); g.fillStyle = w.gateWant ? '#3d8bff' : '#ff3b3b'; g.beginPath(); g.arc(pr.x, pr.y - 84, 24, 0, Math.PI * 2); g.fill(); }
    // たたける間は、玉がゆっくり光る
    if (pr.cd <= 0) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = w.gateWant ? `rgba(111,183,255,${0.12 + Math.sin(t * 4) * 0.06})` : `rgba(255,107,107,${0.12 + Math.sin(t * 4) * 0.06})`; g.beginPath(); g.arc(pr.x, pr.y - SWITCH_H * 0.7, 44, 0, Math.PI * 2); g.fill(); g.restore(); }
  } else if (pr.t === 'inkpost') {
    // 墨の関所：ふじつぼ砲の絵を借りる（こちらは、たたけない・当たらない）。済んだら、口を閉じて色がうすくなる。
    const s = assets.sheet('e-turret');
    g.save();
    g.translate(pr.x, pr.y); g.scale(1 / pr.sq, pr.sq); g.translate(-pr.x, -pr.y);
    if (pr.done) g.globalAlpha = 0.4;
    if (s) drawFrame(g, 'e-turret', pr.done ? 0 : 2, pr.x, pr.y + 2, 90 / s.bbox[0].h, false);
    else { g.fillStyle = '#b0486a'; g.beginPath(); g.roundRect(pr.x - 52, pr.y - 82, 104, 82, 14); g.fill(); }
    g.restore();
    if (!pr.done) {
      // 残りの数（ひし形）と、やること
      g.save();
      g.font = `800 20px ${DISP}`; g.textAlign = 'center'; outlined(g, '墨を消すと 門が開く', pr.x - 150, pr.y - 236, '#fff3c4', 5);
      for (let i = 0; i < pr.need; i += 1) {
        const x = pr.x - 150 + (i - (pr.need - 1) / 2) * 34, y = pr.y - 204, r = 12;
        g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath();
        g.fillStyle = i < pr.count ? '#ffd84a' : 'rgba(21,18,23,0.8)'; g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 3; g.stroke();
      }
      g.restore();
    }
  } else if (pr.t === 'stall') {
    // 出張布教所：無人の屋台（柱・しま模様の屋根・のれん・お代の箱）
    const x = pr.x, y = pr.y, own = save.skill('doubleJump');
    g.save();
    g.fillStyle = '#3a2a22'; g.fillRect(x - 58, y - 150, 8, 150); g.fillRect(x + 50, y - 150, 8, 150);
    g.fillStyle = '#5a3f2c'; g.fillRect(x - 62, y - 62, 124, 14); g.fillStyle = '#4a3324'; g.fillRect(x - 56, y - 48, 112, 48);
    for (let i = 0; i < 6; i += 1) { g.fillStyle = i % 2 ? '#fff3c4' : '#7a3bd0'; g.beginPath(); g.moveTo(x - 72 + i * 24, y - 150); g.lineTo(x - 48 + i * 24, y - 150); g.lineTo(x - 52 + i * 24, y - 182); g.lineTo(x - 68 + i * 24, y - 182); g.closePath(); g.fill(); }
    g.fillStyle = '#151217'; g.fillRect(x - 74, y - 152, 148, 6);
    g.fillStyle = '#fff3c4'; g.fillRect(x - 46, y - 144, 92, 34); g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(x - 46, y - 144, 92, 34);
    g.font = `800 17px ${DISP}`; g.textAlign = 'center'; g.fillStyle = '#151217'; g.fillText('出張布教所', x, y - 121);
    // お代の箱と、二段跳びのしるし
    g.fillStyle = '#d4a72c'; g.fillRect(x - 20, y - 84, 40, 22); g.fillStyle = '#151217'; g.fillRect(x - 10, y - 80, 20, 4);
    if (!own) { g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,216,74,${0.14 + Math.sin(t * 4) * 0.07})`; g.beginPath(); g.arc(x, y - 90, 90, 0, Math.PI * 2); g.fill(); }
    g.restore();
    g.font = `700 16px ${BODY}`; g.textAlign = 'center'; outlined(g, own ? '二段跳び：授かり済み' : `二段跳び 金貨${STALL_PRICE}枚`, x, y - 196, own ? '#bfe9ff' : '#ffd84a', 4);
  } else if (pr.t === 'geyser') {
    // 噴く墨（口の上から GEYSER_H の高さ）
    if (pr.on && pr.k > 0) {
      const hh = GEYSER_H * pr.k, top = pr.y - 50 - hh;
      g.save();
      const wob = (yy) => Math.sin(t * 22 + yy * 0.05) * 3;
      g.fillStyle = '#12163a';
      g.beginPath(); g.moveTo(pr.x - 15, pr.y - 46);
      for (let yy = 0; yy <= hh; yy += 16) g.lineTo(pr.x - 21 + wob(yy), pr.y - 50 - yy);
      g.quadraticCurveTo(pr.x, top - 26, pr.x + 21 + wob(hh), top);
      for (let yy = hh; yy >= 0; yy -= 16) g.lineTo(pr.x + 21 + wob(yy + 40), pr.y - 50 - yy);
      g.lineTo(pr.x + 15, pr.y - 46); g.fill();
      g.fillStyle = '#3848b8';
      g.beginPath(); g.moveTo(pr.x - 5, pr.y - 46);
      for (let yy = 0; yy <= hh; yy += 16) g.lineTo(pr.x - 8 + wob(yy + 20), pr.y - 50 - yy);
      g.lineTo(pr.x + 2 + wob(hh), top + 4);
      for (let yy = hh; yy >= 0; yy -= 16) g.lineTo(pr.x + 1 + wob(yy + 70), pr.y - 50 - yy);
      g.fill();
      g.fillStyle = '#12163a';
      for (let i = 0; i < 4; i += 1) { const a = t * 9 + i * 1.7; g.beginPath(); g.arc(pr.x + Math.cos(a) * 30, top + 8 + Math.sin(a * 1.3) * 12, 6, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
    const s = assets.sheet('gimmicks');
    const jx = pr.warn ? Math.sin(t * 60) * 1.8 : 0;
    if (s) drawFrame(g, 'gimmicks', 7, pr.x + jx, pr.y + 2, 58 / s.bbox[7].h);
    else { g.fillStyle = '#151217'; g.beginPath(); g.arc(pr.x + jx, pr.y - 24, 26, 0, Math.PI * 2); g.fill(); g.fillStyle = '#2c3f9a'; g.beginPath(); g.ellipse(pr.x + jx, pr.y - 44, 20, 8, 0, 0, Math.PI * 2); g.fill(); }
  } else if (pr.t === 'sign') {
    g.fillStyle = '#6b4a2a'; g.fillRect(pr.x - 4, pr.y - 50, 8, 50);
    g.fillStyle = '#c9a36a'; g.fillRect(pr.x - 30, pr.y - 76, 60, 34);
    g.fillStyle = '#6b4a2a'; g.fillRect(pr.x - 22, pr.y - 66, 44, 4); g.fillRect(pr.x - 22, pr.y - 56, 30, 4);
  }
}

// 立て札の吹き出し（近づくと出る）。弾幕コメントの後に描くので、drawProp とは別にしてある。
// 立て札の吹き出しの置き場所（世界の座標）。自機が近くにいないとき・文のない札は null
export function signBubble(g, pr, w) {
  const p = w.player;
  if (!(Math.abs(p.x - pr.x) < 130 && Math.abs(p.y - pr.y) < 160 && pr.text)) return null;
  g.font = `700 20px ${BODY}`;
  const lines = wrap(g, (mouseOpt.on && pr.textMouse) || pr.text, 420);
  const bw = Math.min(500, Math.max(...lines.map((l) => g.measureText(l).width)) + 36), bh = lines.length * 28 + 24;
  let bx = Math.max(w.camX + 10, Math.min(w.camX + VW - bw - 10, pr.x - bw / 2)), by = pr.y - 262 - bh;
  // 縦に長いステージでは、吹き出しが画面の上まで行くことがある。画面からはみ出さず、左上の体力・色の表示とも重ならない所へ寄せる
  if (w.tall) { by = Math.max(by, w.camY + 8); bx = Math.max(bx, w.camX + (by < w.camY + 118 / ZOOM ? 440 : 104) / ZOOM); }
  return dodge({ lines, bx, by, bw, bh }, pr, w, [w.dopa?.cardBox(), w.map?.box(), ...hudBoxes(w)].filter(Boolean));
}

// 画面の上の表示に掛かるときの置き場所（2026-12-29、0.27.5。間の広さと速さは仮）。掛からない札は、もとの場所のまま。
// 体力・金貨と、ドパモードの「ほめられた回数」の札は、吹き出しより手前に描くので、重なると字が読めない。吹き出しのほうを、重なる表示の下へ下げる。
// 下げると自機に掛かるとき（縦に長いステージは、広域マップもある）は、自機の横の、画面の広く空いているほうへ寄せる。
// gap：表示との間、side：自機の中心から横へ空ける幅（長い文で入らないときは、near まで詰める）、right：横へ寄せるときの右端（スマホの全画面ボタンの手前）、left：左端（からくりのステージは、色と鍵の表示の右）、speed：動く速さ
const DODGE = { gap: 6, side: 78, near: 58, right: 1078, left: 104, speed: 14 };
function dodge(b, pr, w, boxes) {
  const G = DODGE.gap, bw = b.bw * Z, bh = b.bh * Z, x0 = (b.bx - w.camX) * Z, y0 = (b.by - w.camY) * Z, hx = (w.player.x - w.camX) * Z;
  // 自機の頭の高さは、札の立つ床に立ったときで見る（跳ぶたびに、吹き出しが横へ動かないように）
  const head = (pr.y - Math.max(w.player.h, w.player.char.standH || 0) - w.camY) * Z;
  const lo = w.gim ? DODGE.left : 13, hi = W - 13 - bw;
  const at = (x) => {
    let y = Math.max(y0, 10);
    for (let i = 0; i < boxes.length; i += 1) for (const o of boxes) if (x < o.x + o.w + G && x + bw > o.x - G && y < o.y + o.h + G && y + bh > o.y - G) y = o.y + o.h + G;
    return { x, y, ok: y === y0 || y + bh <= head || x >= hx + DODGE.near || x + bw <= hx - DODGE.near };
  };
  const free = y0 >= 0 && !boxes.some((o) => x0 < o.x + o.w && x0 + bw > o.x && y0 < o.y + o.h && y0 + bh > o.y);
  const here = free ? { x: x0, y: y0, ok: true } : at(x0), right = () => at(Math.min(hi, Math.max(hx + DODGE.side, Math.min(x0, DODGE.right - bw)))), left = () => at(Math.max(lo, Math.min(x0, hx - DODGE.side - bw)));
  const to = here.ok ? here : (hx < W / 2 ? [right, left] : [left, right]).map((f) => f()).find((q) => q.ok) || here;
  // 出ている間に置き場所が替わるとき（向きを変えたときなど）は、ぱっと飛ばず、すべらせる。出たばかりのときは、はじめからその場所
  const dx = (to.x - x0) / Z, dy = (to.y - y0) / Z, s = pr.slide, dt = s ? w.time - s.t : -1;
  const k = dt < 0 || dt > 0.3 ? 1 : 1 - Math.exp(-dt * DODGE.speed);
  pr.slide = { t: w.time, dx: s ? s.dx + (dx - s.dx) * k : dx, dy: s ? s.dy + (dy - s.dy) * k : dy };
  return { ...b, bx: b.bx + pr.slide.dx, by: b.by + pr.slide.dy };
}

export function drawSignBubble(g, b) {
  g.font = `700 20px ${BODY}`;
  g.fillStyle = 'rgba(21,18,23,0.92)'; g.beginPath(); g.roundRect(b.bx, b.by, b.bw, b.bh, 8); g.fill();
  g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#fff3c4'; g.textAlign = 'left'; g.textBaseline = 'top';
  b.lines.forEach((l, i) => g.fillText(l, b.bx + 18, b.by + 12 + i * 28));
  g.textBaseline = 'alphabetic';
}

const NO_LINE_HEAD = '。、．，）」』！？…';
function wrap(g, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    // 行の頭に句読点や閉じかっこが来ないようにする（はみ出す1〜2字は、前の行に付ける）
    for (const ch of para) { if (g.measureText(line + ch).width > maxW && line && !NO_LINE_HEAD.includes(ch)) { out.push(line); line = ch; } else line += ch; }
    out.push(line);
  }
  return out.slice(0, 6);
}
