// 確認用（ブラウザのコンソールから）：ステージ全体を1枚の絵にする。ゲーム本体からは読み込まない。
// 例：const { stageMap } = await import('/tools/stage-map.js'); document.body.append(await stageMap('t1', 16))
import { normalizeLevel, drawTile, drawSlopeAt, drawEntIcon, ENT_DEFS } from '/src/level.js';
import { drawMoverPath, drawWind } from '/src/parts-draw.js';
import { moverSec } from '/src/stage-parts.js';
import { findStage } from '/tools/stage-list.mjs';

const T = 64;
// px：1マスの大きさ。cut：この幅（マス）ごとに折り返して、縦に並べる（横に長いステージ用。0＝折り返さない）
export async function stageMap(id, px = 16, cut = 0) {
  const lv = normalizeLevel(typeof id === 'string' ? await findStage(id) : id), w = cut || lv.w, n = Math.ceil(lv.w / w), gap = n > 1 ? 1 : 0;
  const c = document.createElement('canvas'); c.width = w * px; c.height = (lv.h * n + gap * (n - 1)) * px;
  const g = c.getContext('2d');
  g.fillStyle = '#17131f'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < n; i += 1) {
    g.save(); g.scale(px / T, px / T); g.translate(0, i * (lv.h + gap) * T); g.beginPath(); g.rect(0, 0, w * T, lv.h * T); g.clip();
    g.fillStyle = '#2b2440'; g.fillRect(0, 0, w * T, lv.h * T); g.translate(-i * w * T, 0);
    for (const e of lv.ents) if (e.t === 'wind') { const len = e.len * T, wid = e.wid * T, x = e.x * T, y = (e.y + 1) * T; drawWind(g, e.dir === 'up' ? { x, y: y - len, w: wid, h: len } : { x: e.dir === 'right' ? x : x + T - len, y: y - wid, w: len, h: wid }, e, 0, 1, true); }
    for (let y = 0; y < lv.h; y += 1) for (let x = i * w; x < Math.min(lv.w, (i + 1) * w); x += 1) drawTile(g, lv, x, y, x * T, y * T);
    for (let y = 0; y < lv.h; y += 1) for (let x = i * w; x < Math.min(lv.w, (i + 1) * w); x += 1) drawSlopeAt(g, lv, x, y, x * T, y * T);
    for (const e of lv.ents) if (e.t === 'mover') drawMoverPath(g, { ...e, T, sec: moverSec(e), x0: (e.x + e.wid / 2) * T, y0: e.y * T }, 0.9, true);
    for (const e of lv.ents) if (e.t !== 'wind') { const d = ENT_DEFS[e.t]; drawEntIcon(g, e.t, e.x * T, e.y * T, T, e); if (e.t === 'start' || e.t === 'goal') { g.fillStyle = d.color; g.font = '900 60px sans-serif'; g.fillText(e.t === 'start' ? 'START' : 'GOAL', e.x * T - 40, (e.y - 2.4) * T); } }
    g.restore();
  }
  return c;
}
