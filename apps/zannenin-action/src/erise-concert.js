// 画面座標の遠景。足場・当たり判定・舞台の範囲表示はワールド側に残す。
export function drawConcert(g, s, w, h, x, y) {
  const t = s.age, beat = 0.5 + 0.5 * Math.cos((t - 0.3) * Math.PI * 2 / 0.45);
  const cyan = '#54f8ff', pink = '#ff79ca';
  g.save();
  if (t < 0.72) {
    const r = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) * (1 - (1 - t / 0.72) ** 2);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    g.strokeStyle = cyan; g.lineWidth = 7; g.stroke(); g.clip();
  }
  g.globalAlpha *= Math.min(1, s.t / 0.85);
  g.scale(w / 1280, h / 720);
  g.translate(640, 0);
  const sky = g.createRadialGradient(0, 355, 10, 0, 320, 710);
  sky.addColorStop(0, '#613374'); sky.addColorStop(0.5, '#24194c'); sky.addColorStop(1, '#070a21');
  g.fillStyle = sky; g.fillRect(-640, 0, 1280, 720);
  for (let i = 1; i <= 175; i++) {
    const a = (i * 347.3 % 1280) - 640, b = 510 - (i * 91.7 + t * (6 + i % 15)) % 520;
    const r = 1.6 + Math.sin(t * 3 + i);
    g.fillStyle = i % 3 ? '#d9ecff9c' : '#ffabed';
    g.fillRect(a - r, b, r * 2, 1.4); g.fillRect(a, b - r, 1.4, 2 * r);
  }
  for (const side of [-1, 1]) {
    g.save(); g.scale(side, 1);
    const color = side > 0 ? pink : cyan;
    // アリーナの客席とペンライト
    for (let row = 0; row < 4; row++) {
      g.fillStyle = '#0c0b28';
      g.beginPath(); g.moveTo(0, 490 + row * 55); g.lineTo(645, 300 + row * 68);
      g.lineTo(645, 720); g.lineTo(0, 720); g.fill();
      for (let i = 0; i < 85; i++) {
        const a = i * 7.6, b = 489 + row * 55 - a * (190 - row * 13) / 645 - 6 * Math.sin(i * 17);
        g.strokeStyle = (i % 3 ? color : '#fff1ff') + 'aa'; g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(a, b); g.lineTo(a + Math.sin(t * 7 + i * 0.2) * 5, b - 9 - row); g.stroke();
      }
    }
    for (let i = 0; i < 5; i++) {
      const a = 124 + i * 118, b = 36 + i * 14;
      const end = a - 208 + Math.sin(t * 1.8 + i + side) * 215;
      const light = g.createLinearGradient(a, b, a, 530);
      light.addColorStop(0, color + '90'); light.addColorStop(1, color + '00');
      g.fillStyle = light; g.beginPath(); g.moveTo(a - 9, b); g.lineTo(a + 9, b);
      g.lineTo(end + 91, 530); g.lineTo(end - 91, 530); g.fill();
      g.fillStyle = '#fff'; g.fillRect(a - 10, b - 3, 20, 6);
    }
    g.restore();
  }
  // 中央のネオンと回転する星形の照明
  g.translate(0, 240);
  const neon = g.createLinearGradient(-125, 0, 125, 0);
  neon.addColorStop(0, cyan); neon.addColorStop(0.5, '#fff'); neon.addColorStop(1, pink);
  g.strokeStyle = neon; g.lineWidth = 2;
  for (const r of [150, 159, 188]) {
    g.beginPath(); g.arc(0, 0, r, 0, 2 * Math.PI); g.stroke();
  }
  g.save(); g.rotate(t * 0.15);
  for (let i = 0; i < 48; i++) {
    g.rotate(Math.PI / 24); g.fillStyle = i % 2 ? pink : cyan;
    g.fillRect(-2, 164, 4, 6 + (i % 4 === 0 ? 15 : beat * 9));
  }
  g.restore();
  g.shadowBlur = 16; g.shadowColor = pink; g.lineWidth = 6 + beat * 3;
  g.beginPath(); g.moveTo(0, 100);
  g.bezierCurveTo(-240, -50, -70, -158, 0, -64);
  g.bezierCurveTo(70, -158, 240, -50, 0, 100); g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 italic 45px sans-serif';
  g.fillText('ERISE', 0, 6);
  g.font = 'bold 14px sans-serif'; g.fillText('O N   S T A G E', 0, 32);
  g.restore();
}
