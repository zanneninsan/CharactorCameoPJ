// ガチャの名前と、段（レア度）の印：色・枠・星。画面（src/gacha-scene.js）と、シェアのカード（src/share.js）が使う。見た目は仮。
import { RARITY } from './gacha-prizes.js';

export const GACHA_NAME = '満足教幸運ガチャ'; // ガチャの名前（ユーザー指定。機械の看板の字）
export const clamp01 = (v) => Math.max(0, Math.min(1, v));

// レア度の色（虹は、時間で色が回る）
export const rareColor = (r, t = 0) => (RARITY[r].rainbow ? `hsl(${Math.round((t * 90) % 360)} 100% 74%)` : RARITY[r].color);
export function rareFrame(g, x, y, w, h, r, t, lw) {
  if (RARITY[r].rainbow) {
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    for (let i = 0; i <= 6; i += 1) gr.addColorStop(i / 6, `hsl(${Math.round((i * 60 + t * 90) % 360)} 100% 72%)`);
    g.strokeStyle = gr;
  } else g.strokeStyle = RARITY[r].color;
  g.lineWidth = lw; g.strokeRect(x, y, w, h);
}
// 星（レア度の印）。n 個ぶんを (x, y) から右へ。面は塗り、まだの分は出さない
export function star(g, x, y, s, rot = 0) {
  g.beginPath();
  for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + rot + (i * Math.PI) / 5, q = i % 2 ? s * 0.45 : s; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath();
}
export function stars(g, x, y, s, r, t, pop = () => 1) {
  for (let i = 0; i <= r; i += 1) {
    const k = pop(i); if (k <= 0) continue;
    star(g, x + i * s * 2.25, y, s * (1 + (1 - k) * 1.6));
    g.save(); g.globalAlpha *= clamp01(k * 1.5);
    g.lineJoin = 'round'; g.lineWidth = Math.max(3, s * 0.4); g.strokeStyle = '#151217'; g.stroke();
    g.fillStyle = rareColor(r, t + i * 0.4); g.fill(); g.restore();
  }
}
export const starsW = (s, r) => r * s * 2.25 + s * 2;
