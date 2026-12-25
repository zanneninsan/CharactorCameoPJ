// ルナティック（いちばん上の難しさ）だけの、ステージの強化。数字・決め方はすべて仮（2026-12-22 追加）。
//
// 増援：置かれた敵の2体に1体へ、同じ種類の敵をもう1体、近くに足す。
//   足す場所は、もとの敵と同じ条件（足もとに床がある／天井に付いている／宙に浮いている）を満たし、
//   壁やトゲに重ならず、ほかの配置物とも重ならない所だけ。見つからなければ足さない。
//   ボスと大型（big〜）は増やさない。スタートの近くにも足さない（始まった瞬間に囲まれないように）。
// 同じステージなら、いつも同じ場所に足す（乱数を使わない）。
import { ENT_DEFS, tileAt } from './level.js';
import { hasSlopes } from './slopes.js';

const SOLID = new Set(['#', 'B', '~', 'C', 'G']);
// もとの敵から、何マスずらして探すか（近い順）
const OFFSETS = [3, -3, 4, -4, 2, -2, 5, -5];
// スタートから、この列数より近くには足さない
const START_CLEAR = 10;

// normalizeLevel を通したステージへ、増援を足す（中身を書きかえる）。足した数を返す。
export function reinforce(level) {
  const ents = level.ents;
  const start = ents.find((e) => e.t === 'start');
  const solid = (x, y) => SOLID.has(tileAt(level, x, y));
  const support = (x, y) => solid(x, y) || tileAt(level, x, y) === '=';
  const cols = (x, w, f) => { for (let i = 0; i < w; i += 1) if (!f(x + i)) return false; return true; };
  // 配置物の占めるマス（左下が x, y。上へ h マス）
  const box = (e) => { const d = ENT_DEFS[e.t] || { w: 1, h: 1 }; return { x0: e.x, x1: e.x + d.w - 1, y0: e.y - d.h + 1, y1: e.y }; };
  const hit = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;
  const added = [];
  const steps = hasSlopes(level) ? [0, -1, 1, -2, 2] : [0]; // 坂のあるステージでは、床に立つ敵は、となりの高さの違う平らな床（2段まで）にも足す
  const targets = ents.filter((e) => ENT_DEFS[e.t] && ENT_DEFS[e.t].group === 'enemy' && !e.t.startsWith('boss') && !e.t.startsWith('big'));
  targets.forEach((e, i) => {
    if (i % 2 !== 0) return;
    const d = ENT_DEFS[e.t];
    const onFloor = cols(e.x, d.w, (x) => support(x, e.y + 1));
    const onCeil = !onFloor && cols(e.x, d.w, (x) => solid(x, e.y - d.h));
    let put = false;
    for (const off of OFFSETS) for (const dy0 of onFloor ? steps : [0]) {
      const x = e.x + off, y = e.y + dy0;
      if (put || x < 1 || x + d.w > level.w - 1 || y - d.h + 1 < 0) continue;
      if (start && Math.abs(x - start.x) < START_CLEAR) continue;
      // 体の入るマスが、すべて空いている
      let free = true;
      for (let dx = 0; dx < d.w && free; dx += 1) for (let dy = 0; dy < d.h; dy += 1) if (tileAt(level, x + dx, y - dy) !== '.') { free = false; break; }
      if (!free) continue;
      if (onFloor && !cols(x, d.w, (c) => support(c, y + 1))) continue;
      if (onCeil && !cols(x, d.w, (c) => solid(c, y - d.h))) continue;
      const nb = box({ t: e.t, x, y });
      if (ents.some((o) => hit(nb, box(o))) || added.some((o) => hit(nb, box(o)))) continue;
      added.push({ t: e.t, x, y });
      put = true;
    }
  });
  ents.push(...added);
  return added.length;
}
