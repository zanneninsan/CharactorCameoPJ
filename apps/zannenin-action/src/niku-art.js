// 大鹿ニクの弾・飾り・会見の舞台を描く（2026-12-26）。書いたキャラだけが使う（src/characters-guest.js の fx と special）。
// 写真（photo）は、本人の顔アイコン（assets/ui/niku/hud-face.jpg）を、白いふちの紙に入れて描く。絵が無ければ、紺の無地。
import { assets } from './assets.js';

const TAU = Math.PI * 2;

// 丸めた紙（弾1「丸投げ」）
export function drawPaperBall(g, x, y, size, rot = 0, alpha = 1) {
  const r = size / 2;
  g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha *= alpha; g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < 11; i += 1) { const a = i / 11 * TAU, q = r * (0.86 + 0.16 * Math.sin(i * 4.7)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  g.closePath();
  g.lineWidth = Math.max(3, size * 0.12); g.strokeStyle = '#1b1c2e'; g.stroke();
  g.fillStyle = '#f6f4ec'; g.fill();
  g.strokeStyle = '#a9a798'; g.lineWidth = Math.max(1.2, size * 0.045);
  for (const [x0, y0, x1, y1, x2, y2] of [[-0.6, -0.2, -0.1, -0.35, 0.15, -0.75], [-0.1, -0.35, 0.2, 0.1, 0.75, 0], [0.2, 0.1, -0.05, 0.45, 0.1, 0.8], [-0.05, 0.45, -0.4, 0.3, -0.7, 0.35]]) {
    g.beginPath(); g.moveTo(x0 * r, y0 * r); g.lineTo(x1 * r, y1 * r); g.lineTo(x2 * r, y2 * r); g.stroke();
  }
  g.restore();
}

// 企画書（弾2「3案出し」）。右肩の丸は、案の印
export function drawPlan(g, x, y, size, rot = 0, alpha = 1) {
  const h = size, w = size * 0.74;
  g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha *= alpha;
  g.lineWidth = Math.max(3, size * 0.1); g.lineJoin = 'round'; g.strokeStyle = '#1b1c2e'; g.strokeRect(-w / 2, -h / 2, w, h);
  g.fillStyle = '#ffffff'; g.fillRect(-w / 2, -h / 2, w, h);
  g.fillStyle = '#2d3f8f'; g.fillRect(-w * 0.36, -h * 0.36, w * 0.46, h * 0.12);
  g.fillStyle = '#b9bccb'; for (let i = 0; i < 3; i += 1) g.fillRect(-w * 0.36, -h * 0.1 + i * h * 0.15, w * (i === 2 ? 0.45 : 0.72), h * 0.06);
  g.fillStyle = '#f2c500'; g.beginPath(); g.arc(w * 0.28, -h * 0.3, w * 0.11, 0, TAU); g.fill();
  g.restore();
}

// 本人の写真（必殺技「フリー素材です」）。frame：顔アイコンのコマ
export function drawPhoto(g, x, y, size, rot = 0, alpha = 1, frame = 0) {
  const h = size, w = size * 0.8, im = assets.img('niku/hud-face');
  g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha *= alpha;
  g.lineWidth = Math.max(2.5, size * 0.07); g.lineJoin = 'round'; g.strokeStyle = '#1b1c2e'; g.strokeRect(-w / 2, -h / 2, w, h);
  g.fillStyle = '#ffffff'; g.fillRect(-w / 2, -h / 2, w, h);
  const p = w * 0.09, iw = w - p * 2;
  g.fillStyle = '#23264a'; g.fillRect(-iw / 2, -h / 2 + p, iw, iw);
  if (im) { const c = im.width / 2, m = c * 0.1; g.drawImage(im, frame % 2 * c + m, (frame >> 1) * c + m, c - m * 2, c - m * 2, -iw / 2, -h / 2 + p, iw, iw); }
  g.restore();
}

// 緊急会見の場。s：specials.js の stage（x・y＝床、w＝左右の幅、age・t＝秒）
export function drawPress(g, s) {
  const a = Math.min(1, s.age / 0.25) * Math.min(1, s.t / 0.6), up = Math.min(1, s.age / 0.35);
  g.save(); g.globalAlpha *= a;
  // 青い幕（後ろが少し透ける）
  const top = s.y - 330 * up, x0 = s.x - s.w, x1 = s.x + s.w, n = 18, pw = (x1 - x0) / n;
  for (let i = 0; i < n; i += 1) {
    const sway = Math.sin(s.age * 1.6 + i * 0.7) * 3, gr = g.createLinearGradient(x0 + i * pw, 0, x0 + (i + 1) * pw, 0);
    gr.addColorStop(0, 'rgba(10,18,74,0.62)'); gr.addColorStop(0.45, 'rgba(38,70,190,0.62)'); gr.addColorStop(1, 'rgba(10,18,74,0.62)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x0 + i * pw, top); g.lineTo(x0 + (i + 1) * pw, top); g.lineTo(x0 + (i + 1) * pw + sway, s.y); g.lineTo(x0 + i * pw + sway, s.y); g.closePath(); g.fill();
  }
  g.fillStyle = '#d8b04a'; g.fillRect(x0 - 8, top - 8, s.w * 2 + 16, 8);
  // 演台と、マイク2本
  const dw = 150, dh = 96 * up;
  const wood = g.createLinearGradient(0, s.y - dh, 0, s.y); wood.addColorStop(0, '#9a5a2c'); wood.addColorStop(1, '#5e3216');
  g.fillStyle = wood; g.fillRect(s.x - dw / 2, s.y - dh, dw, dh);
  g.fillStyle = '#b8743c'; g.fillRect(s.x - dw / 2 - 8, s.y - dh - 9, dw + 16, 11);
  g.strokeStyle = '#15161f'; g.lineWidth = 4; g.lineCap = 'round';
  for (const d of [-1, 1]) {
    g.beginPath(); g.moveTo(s.x + d * 46, s.y - dh - 8); g.quadraticCurveTo(s.x + d * 44, s.y - dh - 46, s.x + d * 24, s.y - dh - 54); g.stroke();
    g.fillStyle = '#23242e'; g.beginPath(); g.ellipse(s.x + d * 19, s.y - dh - 57, 12, 8, d * 0.4, 0, TAU); g.fill();
  }
  // フラッシュ：場所を替えながら、1つずつふわっと光る（画面全体は光らせない。同じ場所の点滅は1秒に1回まで）
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i += 1) {
    const ph = (s.age * 0.9 + i * 0.2) % 1, k = Math.max(0, 1 - ph / 0.3);
    if (!k) continue;
    const c = Math.floor(s.age * 0.9 + i * 0.2), fx = s.x + Math.sin(c * 7.3 + i * 2.1) * s.w * 0.92, fy = s.y - 40 - Math.abs(Math.sin(c * 3.1 + i)) * 150, r = 74;
    const gr = g.createRadialGradient(fx, fy, 2, fx, fy, r);
    gr.addColorStop(0, `rgba(255,255,255,${0.75 * k})`); gr.addColorStop(0.3, `rgba(255,250,215,${0.35 * k})`); gr.addColorStop(1, 'rgba(255,250,215,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, r, 0, TAU); g.fill();
  }
  // 床の線。残りが少なくなったら点滅する
  const blink = s.t < 2 && Math.floor(s.t * 6) % 2 ? 0.35 : 0.9;
  g.strokeStyle = `rgba(255,214,60,${blink})`; g.lineWidth = 4; g.beginPath(); g.ellipse(s.x, s.y - 3, s.w, 18, 0, 0, TAU); g.stroke();
  g.restore();
}
