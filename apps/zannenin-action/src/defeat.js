import { W, H } from './level.js';

export const RESPAWN_DELAY = 1.7;

// 必殺技のカットインとは違い、進行を止めずに既存の復帰待ち時間を使う。
export function drawDefeatCutin(g, img, elapsed) {
  if (!img?.width || !img.height || elapsed <= 0.18 || elapsed >= RESPAWN_DELAY) return;
  const opacity = Math.min(1, (elapsed - 0.18) / 0.18, (RESPAWN_DELAY - elapsed) / 0.24);
  const scale = Math.max(W / img.width, H / img.height);
  const w = img.width * scale, h = img.height * scale;
  g.save();
  g.globalAlpha *= opacity;
  g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  g.restore();
}
