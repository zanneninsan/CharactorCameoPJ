// 遊ぶ画面の、自機の弾・敵の弾の絵と、当たりの表示（調整用）。
import { assets, drawFrame } from '../assets.js';
import { drawNote, drawGem, drawCard, drawWindow } from '../fx.js';
import { drawPaperBall, drawPlan } from '../niku-art.js';
import { drawMissile } from '../vanilla/art.js';
import { DISP, drawGlow } from '../fonts.js';
import { SONIC_H } from './const.js';

export function drawBoxes(g, w) {
  const p = w.player;
  g.save(); g.lineWidth = 2;
  g.strokeStyle = '#4aa8ff'; g.strokeRect(p.x - p.w / 2, p.y - p.h, p.w, p.h);
  const ph = p.crouch ? p.crouchH : p.h;
  g.strokeStyle = '#5dff8a'; g.strokeRect(p.x - p.hurtW / 2 + 3, p.y - ph + 3, p.hurtW - 6, ph - 6);
  g.strokeStyle = '#ff4a4a'; g.fillStyle = 'rgba(255,74,74,0.18)';
  for (const r of p.atkRects) { g.fillRect(r.x, r.y, r.w, r.h); g.strokeRect(r.x, r.y, r.w, r.h); }
  for (const s of w.shots) g.strokeRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
  g.strokeStyle = '#ffe24a';
  for (const e of w.enemies) { if (e.dead) continue; const b = e.box(); g.strokeRect(b.x, b.y, b.w, b.h); }
  g.strokeStyle = '#ff9f4a';
  for (const e of w.enemies) if (e.rv && !e.dead) for (const r of e.rv.rects) g.strokeRect(r.x, r.y, r.w, r.h);
  g.restore();
}

export function drawShots(g, w, p) {
  // 弾
  for (const s of w.shots) {
    g.save(); g.translate(s.x, s.y);
    if (s.big) g.scale(1.3, 1.3); // 強化された弾は、大きい
    // 弾の見た目はキャラごと
    const skin = s.kind === 'tarako' ? p.char.fx.shot2 : p.char.fx.shot1;
    if (skin === 'note' || skin === 'chord') {
      const col = s.kind === 'tarako' ? p.char.fx.shot2Color : p.char.fx.shot1Color;
      g.globalCompositeOperation = 'lighter';
      const grad = g.createRadialGradient(0, 0, 2, 0, 0, 30);
      grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.45, `${col}aa`); grad.addColorStop(1, `${col}00`);
      g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
      g.save(); g.rotate(Math.atan2(s.vy, s.vx)); g.fillStyle = `${col}66`; g.fillRect(-56, -3, 46, 6); g.restore();
      g.globalCompositeOperation = 'source-over';
      drawNote(g, 0, 0, skin === 'chord' ? 40 : 46, col, skin === 'chord' ? 1 : 0, Math.sin(s.rot) * 0.25);
    } else if (skin === 'gem' || skin === 'shard') {
      // 結晶の弾（魔法少女）。進む向きへ先をとがらせ、後ろへ光の尾を引く。
      const col = s.kind === 'tarako' ? p.char.fx.shot2Color : p.char.fx.shot1Color;
      g.rotate(Math.atan2(s.vy, s.vx));
      g.globalCompositeOperation = 'lighter';
      const grad = g.createRadialGradient(0, 0, 2, 0, 0, 30);
      grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.45, `${col}99`); grad.addColorStop(1, `${col}00`);
      g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
      g.fillStyle = `${col}77`; g.beginPath(); g.moveTo(-8, -6); g.lineTo(-66, 0); g.lineTo(-8, 6); g.closePath(); g.fill();
      g.globalCompositeOperation = 'source-over';
      drawGem(g, 0, 0, skin === 'shard' ? 36 : 46, col, Math.PI / 2);
    } else if (skin === 'card') {
      // カードの弾（夜桜はなび）。回りながら飛び、後ろへ光の尾を引く。弾2は白い面。
      const col = s.kind === 'tarako' ? p.char.fx.shot2Color : p.char.fx.shot1Color;
      g.save(); g.rotate(Math.atan2(s.vy, s.vx));
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `${col}66`; g.beginPath(); g.moveTo(-6, -8); g.lineTo(-62, 0); g.lineTo(-6, 8); g.closePath(); g.fill();
      g.restore();
      drawCard(g, 0, 0, s.kind === 'tarako' ? 34 : 40, s.kind === 'tarako' ? '#fffaf0' : (p.char.fx.cardColor || col), s.rot * 1.7 * Math.sign(s.vx || 1));
    } else if (skin === 'ball') {
      drawPaperBall(g, 0, 0, 44, s.rot); // 丸めた紙（大鹿ニク）
    } else if (skin === 'plan') {
      drawPlan(g, 0, 0, 44, Math.sin(s.rot * 0.7) * 0.3 + Math.atan2(s.vy, Math.abs(s.vx)) * Math.sign(s.vx || 1)); // 企画書（大鹿ニク）
    } else if (skin === 'missile') {
      // 人参のミサイル（バニラ）。手もとから出て、すっと持ち上がってから、まっすぐ飛ぶ（当たりは、はじめから s.y の高さ）
      const up = p.crouch || Math.abs(s.vy) > Math.abs(s.vx) * 0.5 ? 0 : 24 * Math.max(0, 1 - s.rot / 1.4), two = s.kind === 'tarako';
      drawMissile(g, 0, up, two ? 38 : 50, Math.atan2(s.vy, s.vx) - Math.sign(s.vx || 1) * up * 0.012, two ? p.char.fx.shot2Color : p.char.fx.shot1Color, s.rot / 10);
    } else if (skin === 'window') {
      // お知らせの小窓の弾（AIニケちゃん）。少し揺れながら、ゆっくり飛ぶ。弾2は、ばつ印の窓。
      const two = s.kind === 'tarako', col = two ? p.char.fx.shot2Color : p.char.fx.shot1Color;
      g.save(); g.rotate(Math.atan2(s.vy, s.vx)); g.globalCompositeOperation = 'lighter';
      g.fillStyle = `${col}55`; for (let i = 1; i < 4; i += 1) g.fillRect(-22 - i * 17, -11 + i * 2, 9, 22 - i * 4);
      g.restore();
      drawWindow(g, 0, 0, two ? 46 : 58, col, Math.sin(s.rot * 0.7) * 0.16, 1, two ? 1 : 0);
    } else if (skin === 'uni') {
      // うに。キャラクター固有の1枚絵は、選んだときにだけ読む。回線不調では丸い代役で続ける。
      const uni = assets.img(`${p.char.key}uni`), size = s.kind === 'tarako' ? 66 : 78;
      if (uni) {
        const h = size * uni.height / uni.width;
        g.save();
        if (s.vx < 0) g.scale(-1, 1);
        g.rotate(Math.atan2(s.vy, Math.abs(s.vx)));
        g.drawImage(uni, -size / 2, -h / 2, size, h);
        g.restore();
      } else {
        g.fillStyle = '#28232a'; g.beginPath(); g.arc(0, 0, size * 0.33, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#6f5a59'; g.lineWidth = 5;
        for (let i = 0; i < 8; i += 1) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * size * 0.18, Math.sin(a) * size * 0.18); g.lineTo(Math.cos(a) * size * 0.48, Math.sin(a) * size * 0.48); g.stroke(); }
      }
    } else if (s.kind === 'tarako') {
      g.rotate(Math.atan2(s.vy, s.vx));
      g.fillStyle = '#ff8fb0'; g.beginPath(); g.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffc2d4'; g.beginPath(); g.ellipse(4, -3, 9, 4, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,143,176,0.4)'; g.beginPath(); g.ellipse(-22, 0, 16, 7, 0, 0, Math.PI * 2); g.fill();
    } else {
      g.globalCompositeOperation = 'lighter';
      const grad = g.createRadialGradient(0, 0, 2, 0, 0, 30);
      grad.addColorStop(0, '#fff'); grad.addColorStop(0.4, 'rgba(255,216,74,0.9)'); grad.addColorStop(1, 'rgba(255,216,74,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
      // 尾は進む向きの後ろへ引く
      g.save(); g.rotate(Math.atan2(s.vy, s.vx)); g.fillStyle = 'rgba(255,216,74,0.5)'; g.fillRect(-60, -4, 50, 8); g.restore();
      g.globalCompositeOperation = 'source-over';
      if (!drawGlow(g, '念', 0, 0, 34)) { g.fillStyle = '#5a3d00'; g.font = `800 22px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('念', 0, 1); }
    }
    g.restore();
  }
  for (const s of w.eshots) {
    // draw：弾ごとの描き方（カード・火の粉。rival-hanabi.js）
    if (s.draw) { s.draw(g, s); continue; }
    if (s.kind === 'note') {
      // 音符の弾（ライバル）。自機の音符と同じ描き方に、赤い輪を足してある（同じキャラどうしでも、相手の弾と分かるように）。
      g.save(); g.translate(s.x, s.y);
      g.globalCompositeOperation = 'lighter';
      const grad = g.createRadialGradient(0, 0, 2, 0, 0, 30);
      grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.45, `${s.col}aa`); grad.addColorStop(1, `${s.col}00`);
      g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
      g.save(); g.rotate(Math.atan2(s.vy, s.vx)); g.fillStyle = `${s.col}66`; g.fillRect(-56, -3, 46, 6); g.restore();
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = 'rgba(255,70,110,0.9)'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 24, 0, Math.PI * 2); g.stroke();
      drawNote(g, 0, 0, s.variant ? 40 : 46, s.col, s.variant || 0, Math.sin(s.t * 10) * 0.25);
      g.restore();
    } else if (s.kind === 'sonic') {
      // 声の波：進む向きへふくらむ弧を3枚重ねる
      g.save(); g.translate(s.x, s.y); g.scale(Math.sign(s.vx) || 1, 1); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) {
        const k = 1 - i * 0.24, x = -i * 30 + Math.sin(s.t * 30 + i) * 3;
        g.strokeStyle = i === 1 ? s.col2 : s.col; g.globalAlpha = 0.95 - i * 0.25; g.lineWidth = 12 - i * 3;
        g.beginPath(); g.ellipse(x - 30, -SONIC_H * 0.5 * k - 2, 34, SONIC_H * 0.5 * k, 0, -1.25, 1.25); g.stroke();
      }
      g.globalAlpha = 0.35; g.fillStyle = s.col;
      g.beginPath(); g.ellipse(-20, -3, 70, 7, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (s.kind === 'needle') {
      g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx));
      g.fillStyle = '#3a2f20'; g.beginPath(); g.moveTo(22, 0); g.lineTo(-16, -6); g.lineTo(-16, 6); g.fill();
      g.fillStyle = '#fbf6e6'; g.beginPath(); g.moveTo(18, 0); g.lineTo(-14, -3.6); g.lineTo(-14, 3.6); g.fill();
      g.restore();
    } else if (s.kind === 'bubble') {
      g.save(); g.translate(s.x, s.y);
      g.fillStyle = 'rgba(170,225,255,0.3)'; g.strokeStyle = 'rgba(240,252,255,0.92)'; g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, s.r, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.88)'; g.beginPath(); g.ellipse(-s.r * 0.36, -s.r * 0.4, s.r * 0.27, s.r * 0.15, -0.6, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (s.kind === 'jet') {
      // 水でっぽう：横に長い水のすじ
      g.save(); g.translate(s.x, s.y); g.scale(Math.sign(s.vx) || 1, 1);
      g.fillStyle = 'rgba(150,215,255,0.5)'; g.beginPath(); g.ellipse(-30, 0, 50, s.r * 0.8, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(240,252,255,0.95)'; g.beginPath(); g.ellipse(0, 0, 22, s.r * 0.55, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (s.kind === 'orb') {
      // 提灯の光の玉
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(s.x, s.y, 2, s.x, s.y, s.r * 2.4);
      gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.4, 'rgba(255,226,120,0.75)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, s.r * 2.4, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (s.kind === 'ink') {
      const sh = assets.sheet('e-squid');
      if (sh && sh.n >= 7) { g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx) + Math.PI); drawFrame(g, 'e-squid', 6, 0, s.r, (s.r * 2.6) / sh.bbox[6].h); g.restore(); }
      else { g.fillStyle = '#1a1f4a'; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill(); g.fillStyle = '#4a55b0'; g.beginPath(); g.arc(s.x - 5, s.y - 5, s.r * 0.35, 0, Math.PI * 2); g.fill(); }
    } else {
      g.save(); g.globalCompositeOperation = 'lighter'; g.translate(s.x, s.y); g.scale(Math.sign(s.vx) || 1, 1);
      g.fillStyle = 'rgba(190,140,255,0.85)'; g.beginPath(); g.moveTo(-40, 0); g.quadraticCurveTo(10, -30, 34, -76); g.quadraticCurveTo(30, -30, 44, 0); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(16, -20, 30, -52); g.quadraticCurveTo(26, -20, 34, 0); g.fill();
      g.restore();
    }
  }
}
