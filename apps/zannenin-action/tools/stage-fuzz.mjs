// でたらめなステージで、検査の「行けない」の計算（src/stage-bound.js）が、本物より必ず甘いかを確かめる。
// 検査の探索（stage-check.js）で行けた所は、全部、stage-bound.js でも行けたことになっていなければならない（1つでも外れたら、「行けない」と言い切ってはいけない所を言い切っている）。
// 使い方（apps/zannenin-action で）：node tools/stage-fuzz.mjs [種のはじめ] [本数] [hill（坂だらけの面で）]
import { pathToFileURL } from 'node:url';
import { normalizeLevel } from '../src/level.js';
import { createReach, MAX_LOCKS, groups } from '../src/stage-check.js';
import { createBound } from '../src/stage-bound.js';

export const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function randomStage(seed) {
  const r = rng(seed), int = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = (a) => a[int(0, a.length - 1)];
  const w = int(20, 34), h = int(14, 22), g = Array.from({ length: h }, () => Array(w).fill('.')), ents = [];
  const fill = (x0, y0, x1, y1, c) => { for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y += 1) for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x += 1) g[y][x] = c; };
  const tops = [];
  for (let x = 0, y = int(8, h - 3); x < w;) { // 床。ときどき、穴・段・坂
    const n = int(2, 6), c = r() < 0.7 ? '#' : pick('~C=rRaAyYtTBG');
    if (x < 4 || r() < 0.75) { fill(x, y, x + n - 1, '#~'.includes(c) ? h - 1 : y, x < 4 ? '#' : c); for (let i = x; i < Math.min(w, x + n); i += 1) tops.push([i, y - 1]); }
    x += n;
    if (r() < 0.25 && x < w - 3 && y > 6) { const up = r() < 0.5; if (up) { g[y - 1][x] = 'J'; fill(x, y, x, h - 1, r() < 0.3 ? '~' : '#'); y -= 1; } else if (y < h - 3) { g[y][x] = 'L'; fill(x, y + 1, x, h - 1, r() < 0.3 ? '~' : '#'); y += 1; } x += 1; } else y = Math.max(5, Math.min(h - 2, y + pick([0, 0, -1, -2, -3, 1, 2, 4])));
  }
  for (let i = int(1, 7); i > 0; i -= 1) { const x = int(4, w - 3), y = int(2, h - 4); if (r() < 0.5) fill(x, y, x + int(0, 4), y, pick('#==CrRaAtTB~')); else fill(x, y, x, y + int(0, 5), pick('#rRaAKGB#')); }
  for (let i = int(0, 2); i > 0; i -= 1) { const [x, y] = pick(tops); if (x > 3 && y >= 0) g[y][x] = '^'; }
  const spot = () => { const [x, y] = pick(tops); return { x, y: Math.max(1, y) }; };
  const add = (o) => ents.push(o);
  add({ t: 'start', x: 1, y: tops[1][1] }); { const [x, y] = tops[tops.length - 1 - int(0, 2)]; add({ t: 'goal', x, y: Math.max(1, y) }); }
  for (let i = int(1, 7); i > 0; i -= 1) {
    const color = pick('ray'), link = r() < 0.5 ? '' : pick(['r', 'a', 'y', 'R', 'A', 'Y']), s = spot();
    pick([
      () => add({ t: 'orb', x: s.x, y: Math.max(1, s.y - int(0, 4)), color, by: pick(['both', 'shot', 'hit']), sec: pick([0, 0, 1, 2, 4]) }),
      () => add({ t: 'plate', ...s, color, sec: pick([0, 0.5, 1, 3]) }),
      () => add({ t: 'spring', ...s }), () => add({ t: 'checkpoint', ...s }), () => add({ t: 'switch', ...s }), () => add({ t: 'key', x: s.x, y: Math.max(1, s.y - int(0, 3)) }),
      () => { add({ t: 'warp', ...s, id: 1 }); add({ t: 'warp', x: int(2, w - 3), y: int(2, h - 3), id: 1 }); },
      () => add({ t: 'wind', ...s, dir: pick(['up', 'up', 'left', 'right']), len: int(2, 8), wid: int(1, 3), link }),
      () => add({ t: 'mover', x: int(3, w - 6), y: int(3, h - 3), dx: int(-6, 6), dy: int(-6, 6), wid: int(1, 4), mode: pick(['swing', 'ride', 'circle', 'swing']), sec: 0, phase: pick([0, 0.25, 0.5]), link }),
      () => add({ t: pick(['lift', 'liftv']), x: int(3, w - 6), y: int(3, h - 3), dist: String(int(-6, 6)) }),
    ])();
  }
  return { version: 2, name: `でたらめ ${seed}`, theme: 'harbor', w, h, tiles: g.map((a) => a.join('')), ents };
}
// 坂だらけの面（しゃがんですべった勢いで跳ぶ動きを見る）。穴・段・すべる坂も混ぜる
export function hillStage(seed) {
  const r = rng(seed * 131 + 7), int = (a, b) => a + Math.floor(r() * (b - a + 1)), h = 24, cols = [];
  let y = 12; const col = (c, top) => cols.push(Array.from({ length: h }, (_, q) => (c === ' ' ? '.' : q === top && c !== '#' ? c : q >= top ? (c !== '#' && c !== ' ' && q === top + 1 && slick ? '~' : '#') : '.')));
  let slick = false;
  for (let i = 0; i < 4; i += 1) col('#', y);
  while (cols.length < 44) {
    const k = ['J', 'L', '12', '34', '#', ' ', 'L', '34'][int(0, 7)], n = k === ' ' ? int(1, 2) : int(1, 5); slick = r() < 0.2;
    for (let i = 0; i < n; i += 1) {
      if (k === ' ') { for (let j = 0; j < 3; j += 1) col(' '); if (r() < 0.5) y = Math.max(7, Math.min(20, y + int(-2, 3))); } else if (k === '#') col('#', y); else {
        const up = k === 'J' || k === '12'; if (up ? y < 8 : y > 19) break;
        for (const c of k) col(c, up ? y - 1 : y); y += up ? -1 : 1;
      }
    }
    if (k === ' ') for (let i = 0; i < 2; i += 1) col('#', y);
  }
  for (let i = 0; i < 5; i += 1) col('#', y);
  return { version: 2, name: `坂だらけ ${seed}`, theme: 'harbor', w: cols.length, h, tiles: Array.from({ length: h }, (_, q) => cols.map((c) => c[q]).join('')), ents: [{ t: 'start', x: 1, y: 11 }, { t: 'goal', x: cols.length - 2, y: y - 1 }] };
}
const fresh = { on: 0, any: 0, gate: 0, doors: 0, keys: false };
export function startSeed(level) { const s = level.ents.find((e) => e.t === 'start'); return [(s.x + 0.5) * 64, (s.y + 1) * 64]; }
// 外れた所の一覧を返す
export function compare(seed, double, make = randomStage) {
  const level = normalizeLevel(make(seed)), a = createReach(level, { double, maxLabels: 20000 });
  while (!a.step(1000));
  const b = createBound(level, { seeds: [startSeed(level)], st: fresh, door: groups(level), maxLocks: MAX_LOCKS, double, all: true });
  while (!b.step(1000));
  const miss = new Set();
  for (const l of a.labels) if (!b.at(l.node.x, l.node.y)) miss.add(`${l.node.key}（${Math.floor(l.node.x / 64)},${Math.ceil(l.node.y / 64) - 1}）`);
  if (b.out.lost) return { goal: !!a.goal, may: true, bad: false, miss: [], labels: a.labels.length };
  return { goal: !!a.goal, may: b.out.goal, bad: (a.goal && !b.out.goal) || miss.size > 0, miss: [...miss], labels: a.labels.length };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const from = Number(process.argv[2] || 1), n = Number(process.argv[3] || 300); let bad = 0, goal = 0, sure = 0, maybe = 0;
  for (let s = from; s < from + n; s += 1) for (const double of [false, true]) {
    const r = compare(s, double, process.argv[4] === 'hill' ? hillStage : randomStage);
    if (r.goal) goal += 1; else if (r.may) maybe += 1; else sure += 1;
    if (r.bad) { bad += 1; if (bad <= 8) console.log(`✖ 種 ${s}${double ? '・二段跳び' : ''}：探索では行けるのに、行けないことになっている所 ${r.miss.length}　${r.miss.slice(0, 4).join(' ')}${r.goal && !r.may ? '　ゴールも' : ''}`); }
  }
  console.log(`${n * 2} 回：行ける ${goal}、行けないと言い切れる ${sure}、確かめきれない ${maybe}、食い違い ${bad}`);
  process.exitCode = bad ? 1 : 0;
}
