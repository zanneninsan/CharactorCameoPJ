// バニラの弾・飾りを描く（2026-12-26）。書いたキャラだけが使う（src/characters-guest.js の fx と special）。
// ミサイルも人参も、届いた絵の一部ではなく、ゲームの側の演出として線で描く（届いた絵には手を入れない）。
const TAU = Math.PI * 2;
export const RAINBOW = ['#ff6b6b', '#ff9a3c', '#ffd84a', '#6fdc7a', '#5cc8ff', '#8f8cff', '#ff8fd0'];

// 人参の形のミサイル。a：進む向き（右が 0）。t：炎のゆらぎに使う秒
export function drawMissile(g, x, y, size, a = 0, color = '#ff9a3c', t = 0, alpha = 1) {
  const L = size, r = size * 0.23, f = 0.8 + 0.2 * Math.sin(t * 60);
  g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha *= alpha; g.lineJoin = 'round';
  // 後ろへ引く光の尾と、炎
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = `${color}55`; g.beginPath(); g.moveTo(-L * 0.4, -r * 0.8); g.lineTo(-L * 1.75, 0); g.lineTo(-L * 0.4, r * 0.8); g.closePath(); g.fill();
  g.restore();
  g.fillStyle = '#ff7a2e'; g.beginPath(); g.moveTo(-L * 0.42, -r * 0.7); g.quadraticCurveTo(-L * 0.8, -r * 0.5, -L * (0.7 + 0.35 * f), 0); g.quadraticCurveTo(-L * 0.8, r * 0.5, -L * 0.42, r * 0.7); g.closePath(); g.fill();
  g.fillStyle = '#fff1b8'; g.beginPath(); g.ellipse(-L * 0.52, 0, L * 0.17 * f, r * 0.38, 0, 0, TAU); g.fill();
  // 葉（尾翼）
  g.strokeStyle = '#3a2418'; g.lineWidth = Math.max(2.5, size * 0.07);
  g.fillStyle = '#7fae3f';
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-L * 0.24, s * r * 0.6); g.quadraticCurveTo(-L * 0.36, s * r * 2.3, -L * 0.6, s * r * 1.9); g.quadraticCurveTo(-L * 0.48, s * r * 1.1, -L * 0.45, s * r * 0.4); g.closePath(); g.stroke(); g.fill(); }
  // 胴（先が細い人参）
  g.beginPath(); g.moveTo(L * 0.55, 0); g.bezierCurveTo(L * 0.36, -r * 0.95, -L * 0.1, -r * 1.25, -L * 0.45, -r * 0.8); g.lineTo(-L * 0.45, r * 0.8); g.bezierCurveTo(-L * 0.1, r * 1.25, L * 0.36, r * 0.95, L * 0.55, 0); g.closePath();
  g.stroke(); g.fillStyle = color; g.fill();
  // つやと、人参のすじ
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(L * 0.02, -r * 0.45, L * 0.25, r * 0.2, -0.06, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(90,40,20,0.45)'; g.lineWidth = Math.max(1.5, size * 0.035); g.lineCap = 'round';
  for (const [u, s] of [[0.2, 1], [-0.05, 1], [-0.25, -1]]) { g.beginPath(); g.moveTo(L * u, s * r * 0.75); g.lineTo(L * (u - 0.02), s * r * 0.3); g.stroke(); }
  g.restore();
}

// 人参（字の代わりに散らす飾り）
export function drawCarrot(g, x, y, size, rot = 0, alpha = 1) {
  const h = size, w = size * 0.42;
  g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha *= alpha; g.lineJoin = 'round';
  g.strokeStyle = '#3a2418'; g.lineWidth = Math.max(2.5, size * 0.09);
  g.fillStyle = '#7fae3f';
  for (const a of [-0.55, 0, 0.55]) { g.save(); g.translate(0, -h * 0.26); g.rotate(a); g.beginPath(); g.ellipse(0, -h * 0.17, w * 0.22, h * 0.19, 0, 0, TAU); g.stroke(); g.fill(); g.restore(); }
  g.beginPath(); g.moveTo(-w * 0.5, -h * 0.2); g.quadraticCurveTo(0, -h * 0.38, w * 0.5, -h * 0.2); g.quadraticCurveTo(w * 0.42, h * 0.2, 0, h * 0.5); g.quadraticCurveTo(-w * 0.42, h * 0.2, -w * 0.5, -h * 0.2); g.closePath();
  g.stroke(); g.fillStyle = '#ff9a3c'; g.fill();
  g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(-w * 0.16, -h * 0.05, w * 0.09, h * 0.14, 0.1, 0, TAU); g.fill();
  g.restore();
}

// ミサイルが当たって開く、小さな爆発（画面は光らせない）
export function burst(fx, x, y, r, color) {
  fx.ring(x, y, { r1: r, life: 0.24, color, width: 10 });
  for (let i = 0; i < 8; i += 1) {
    const a = i / 8 * TAU + Math.random() * 0.6, v = r * (1.4 + Math.random());
    fx.add({ kind: 'puff', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8 - r * 0.5, life: 0.34 + Math.random() * 0.22, size: r * (0.4 + Math.random() * 0.2), rgb: ['255,140,56', '255,206,110', '255,150,180'][i % 3] });
  }
  fx.add({ kind: 'puff', x, y, vx: 0, vy: 0, life: 0.2, size: r * 0.6, rgb: '255,244,206' });
}

// 奥義：空いっぱいの、虹色のミサイル（見た目だけ。当たりは player.js の全体攻撃）。毎コマ呼ぶ
export function rainbowRain(fx, world, dir, dt) {
  const n = 26 * dt + (world.rainbowRest || 0), k = Math.floor(n); world.rainbowRest = n - k;
  for (let i = 0; i < k; i += 1) {
    const c = RAINBOW[Math.floor(Math.random() * RAINBOW.length)], v = 1500 + Math.random() * 400;
    const x = world.camX + (Math.random() * 1.2 - 0.1) * world.viewW - dir * 260, y = world.camY - 60;
    fx.add({ kind: 'missile', x, y, vx: dir * v * 0.45, vy: v * 0.9, life: 0.62, size: 70 + Math.random() * 26, color: c });
  }
}
