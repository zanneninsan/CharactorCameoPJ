// 跳べる幅・高さの表を、検査と同じ計算（src/stage-check.js）で作る。手引き（tools/make-stage-guide.mjs）とテストが使う。
// 使い方：node tools/jump-table.mjs
import { pathToFileURL } from 'node:url';
import { normalizeLevel } from '../src/level.js';
import { createReach } from '../src/stage-check.js';

// 平らな床 → 穴 → 平らな床。rise：渡った先が何マス高いか（－は低い）。gap：間のマス数。head：頭の上の空き（0＝天井なし）
export function jumpStage(rise, gap, { head = 0, run = 7, floor = '#' } = {}) {
  const w = Math.max(20, run + gap + 6), y0 = 14, y1 = y0 - rise, h = 26; // y0・y1：床の行
  const g = Array.from({ length: h }, () => Array(w).fill('.'));
  for (let x = 0; x < w; x += 1) {
    if (x < run) for (let y = y0; y < h; y += 1) g[y][x] = '#';
    else if (x >= run + gap) for (let y = y1; y < h; y += 1) g[y][x] = floor;
    if (head) g[Math.min(y0, y1) - head - 1][x] = '#';
  }
  return { version: 2, name: `跳ぶ ${gap}×${rise}`, theme: 'cathedral', w, h, tiles: g.map((r) => r.join('')), ents: [{ t: 'start', x: 1, y: y0 - 1 }, { t: 'goal', x: w - 2, y: y1 - 1 }] };
}
export function canJump(rise, gap, opt = {}) {
  const r = createReach(normalizeLevel(jumpStage(rise, gap, opt)), { double: !!opt.double });
  while (!r.step(1000));
  return !!r.goal;
}
// その高さで、渡れるいちばん広い幅（0＝となりへ上がるだけならできる。-1＝幅0でも届かない）
export function widest(rise, opt = {}) {
  let best = -1;
  for (let g = 0; g <= 14; g += 1) if (canJump(rise, g, opt)) best = g; else if (g > 0) break;
  return best;
}
export function jumpTable() {
  return [4, 3, 2, 1, 0, -1, -2, -3, -4, -6, -8].map((rise) => ({ rise, one: widest(rise), two: widest(rise, { double: true }) }));
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  console.table(jumpTable());
  console.table([3, 4, 5, 6].map((head) => ({ 頭の上の空き: head, 平らな幅: widest(0, { head }), 高さ1: widest(1, { head: head }) })));
}
