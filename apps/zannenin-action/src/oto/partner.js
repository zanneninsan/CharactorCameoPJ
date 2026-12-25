// ぬいは共通のプレイヤー。飛んでいる２人に移動・被弾用の物体は作らない。
import { assets } from '../assets.js';
import { createRide } from './ride.js';
import { createWater } from './water.js';
import { drawPair } from './poses.js';

const combo = ['a1', 'a2', 'a3', 'a4'];
const clamp = t => Math.min(1, Math.max(0, t));

// 座標は発射した瞬間の足元から。向き・原点は、その後ぬいが移動しても変えない。
function moveShot(q) {
  const f = q.age * 60, u = clamp((f - 1) / 23);
  let dx, dy;
  switch (q.id) {
    case 'airThrough':
    case 'through':
    case 'dup':
    case 'adup':
      dx = 16 + u * 612;
      dy = -92 + (q.id === 'through' || q.id === 'airThrough' ? 274 : -306) * u;
      break;
    case 'rush':
    case 'air':
      dx = 18 + u * (q.id === 'rush' ? 464 : 545); dy = -94; break;
    case 'airUp':
    case 'up': {
      const v = clamp((f - 1) / 15);
      dx = 10 + Math.sin(v * Math.PI) * 94; dy = -78 - v * 274; break;
    }
    case 'csweep':
      dx = 18 + 100 * clamp(f / 7); dy = -47; break;
    case 'a4':
      dx = 24 + 266 * clamp((f - 5) / 9); dy = -110; break;
    default:
      dx = 21 + (q.id === 'a3' ? 155 : 114) * clamp((f - 1) / 8);
      dy = q.id === 'a2' ? -85 - 90 * clamp(f / 11) : -100;
  }
  return [q.ox + q.dir * dx, q.oy + dy];
}
// 壁と坂を抜けるのは、ななめの技だけ。ほかの技の二人は、壁・坂・閉じた扉の手前で止まる（弾と同じ見かた。play.js の shotBlocked）
const PIERCE = new Set(['dup', 'adup', 'through', 'airThrough']);

export function createPartner(p, world, save) {
  const duo = !!save.skill('combo4');
  const ride = createRide(p, world, save);
  const effects = createWater(p);
  const shots = [null, null];
  let carry = false, count = 0, serial = 0;
  for (const key of ['together', ...(duo ? ['ready', 'ruka'] : [])]) {
    assets.loadLazy('oto/' + key, 'assets/ui/oto/' + key + '.webp');
  }

  function clear() {
    shots.fill(null); carry = false; count = 0;
    ride.reset();
  }

  // ヒットストップ中に方向キーを離しても、予約した向きで出す。
  let x = 0, y = 0;
  function queue(input) {
    x = input.axisX();
    y = input.down('up') ? -1 : input.down('down') ? 1 : 0;
    // マウスで出す攻撃は、カーソルのある側（左右）を向くだけ。技は、カーソルの高さでは変えない（README「マウス操作」）
    if (!y && input.byMouse('attack') && input.mouseAim) x = input.mouseAim.side || x;
  }

  // 入力１回につき startMove を１回だけ呼ぶ。キャンセル可能になるまでは本体の入力予約を残す。
  function attack(limit, startMove) {
    const m = p.move;
    if (m && (m.fixed || p.moveT < m.cancel || p.moveId === 'a4')) return false;
    const air = !p.onGround;
    let id;
    if (y < 0 && x) id = air ? 'adup' : 'dup';
    else if (y < 0 && save.skill('launcher')) id = air ? 'airUp' : 'up';
    else if (y > 0 && x) {
      // 空中の初手は踏みつけ。飛行中の方向転換はぬいを落とさず追撃する。
      id = air && (carry || !shots.some(Boolean)) ? 'akick' : air ? 'airThrough' : 'through';
    } else if (y > 0 && !air) id = 'csweep';
    else if (y > 0 && save.skill('dive')) id = 'dive';
    // 直前の技が終わったら、方向を押したままでも再び踏み込めるようにする。
    if (!id && x && !air && m?.hits && shots.some(Boolean) &&
        (x !== p.facing || !combo.includes(p.moveId))) id = 'rush';
    const fixed = id === 'akick' || id === 'dive';
    if (air && !fixed) {
      if (p.airAtk >= limit) return true;
      p.airAtk++;
      id ||= 'air';
    } else if (!air) {
      if (m && !m.air && count >= (duo ? 4 : 3)) return false;
      if (!m || m.air) count = 0;
      const next = combo.indexOf(p.moveId) + 1;
      id ||= combo[next];
      count++;
    }
    if (x) p.facing = x;
    startMove(id);
    return true;
  }

  function start(id, m) {
    if (m.fixed || m.slide) { clear(); return; }
    if (!m.hits) return;
    if (carry && !duo) carry = false;
    const stage = combo.indexOf(id);
    let who = 0;
    if (duo) {
      if (carry) who = 1;
      else if (!shots.some(Boolean) && stage > 0) who = stage % 2;
      else if (shots[0] && (!shots[1] || shots[0].serial > shots[1].serial)) who = 1;
    }
    // 交換する子だけ新しい命中履歴へ。手元の打撃と同じ Set で二重ヒットを防ぐ。
    shots[who] = { id, who, serial: ++serial, ox: p.x, oy: p.y, x: p.x, y: p.y - 90,
      dir: p.facing, age: 0, stuck: false, like: m.like || id, hit: m.hits[0], seen: p.hitSets[0] };
    if (id === 'through' || id === 'csweep' || id === 'rush') p.vx = 0;
  }

  function update(dt) {
    for (const q of shots) {
      if (!q) continue;
      q.age += dt;
      if (q.age >= .44) { shots[q.who] = null; continue; }
      if (!q.stuck) {
        const [nx, ny] = moveShot(q);
        if (!PIERCE.has(q.id) && world.shotBlocked?.(nx, ny)) q.stuck = true;
        else { q.x = nx; q.y = ny; }
      }
      const close = combo.includes(q.id) || q.id === 'csweep';
      if (q.age < q.hit.t0 || q.age > (close ? .26 : .4)) continue;
      const rising = q.id === 'airUp' || q.id === 'up';
      const w = rising ? 134 : 94, h = rising ? 145 : 94;
      const rect = { x: q.x - w / 2, y: q.y - h / 2, w, h };
      p.atkRects.push(rect);
      const first = !q.seen.size;
      if (world.hitEnemies(rect, { ...q.hit, dir: q.dir, shot: true, partner: q.like, enemiesOnly: true }, q.seen) && p.hitSets[0] === q.seen) {
        p.hitConfirm = true;
        if (first && q.hit.hop && !p.onGround) p.vy = Math.min(-260, p.vy);
      }
    }
  }

  function fall(input) {
    if (p.onGround || p.move?.fixed || p.dropT > 0) return;
    if (carry) p.vy = Math.min(p.vy, 190);
    else if (duo && p.move?.air && input.down('jump')) p.vy = Math.min(p.vy, 260);
  }

  return {
    shots, ride, effects, bonusAir: Number(duo), clear, queue, attack, start, fall, update,
    get carrying() { return carry; },
    land() { carry = false; count = 0; },
    bounce() { carry = true; p.inv = Math.max(.4, p.inv); },
    special(kind) { clear(); effects.begin(kind); if (kind === 'ultimate') ride.begin(); },
    draw(g, blink, glow) { return effects.draw(g) || drawPair(g, p, shots, carry, blink, glow); },
  };
}
