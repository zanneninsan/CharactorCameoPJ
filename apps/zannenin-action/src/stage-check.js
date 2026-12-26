// ステージの検査（2026-12-25 追加）。画面に頼らない計算だけ。
// 使う所：ステージ工房の「検査」（stage-check-ui は editor.js の中）と、tools/stage-check.mjs、tools/headless-stage.mjs（見つけた道を本物のゲームで通す）。
//
// 中身は3つ：
//   lintRaw(raw)      手書き・AIが書いた文字の、形の間違い（行の長さ、知らないマス・知らない物、範囲の外の値）
//   lintLevel(level)  整えたあとのステージの、置き方の間違い（スタートが壁の中、相手のいないワープ、鍵の足りない扉、など）
//   createReach(level) 行き着けるか。自機と同じ数式（走る・跳ぶ・落ちる・坂・動く床・風・ばね）を少しずつ動かして、行ける所を広げる
//
// 言い切りの決まり：createReach で道が見つかれば「行ける」と言い切れる。見つからないだけでは「行けない」「詰み」「行き着けない」と言い切らない（見本に無い動きで行けるかもしれない）。
// 本物より必ず甘い動き（stage-bound.js）でも届かないと確かめられたときだけ言い切り、そうでなければ「見つけられなかった。確かめきれない」と言う（checkStage）。
//
// 行き着けるかの検査で「見ている物」と「見ていない物」は、REACH_NOTES に書く（結果に必ず付ける）。
// 自機の数字は player.js と同じ値を、ここにも書いてある（tools/stage-check.test.mjs が、本物のゲームの跳び方と比べて、ずれを見る）。
import { TILE_DEFS, ENT_DEFS, LEVEL_LIMITS, tileAt } from './level.js';
import { SLOPES, UNSTEADY, COLORS, COLOR_KEYS, isColorTile, moverAt, moverSec, BEAT } from './stage-parts.js';
import { createTerrain, SLIDE } from './slopes.js';
import { createBound } from './stage-bound.js';

const T = 64, DT = 1 / 60;
export const BODY = { w: 46, h: 168 };  // いちばん不利な体（幅・高さは、いま居るキャラの中で最大。走り・跳びは最小の1倍）
export const MOVE = { RUN: 380, ACC_G: 4200, ACC_A: 2600, GRAV: 2700, JUMP: 930, DJUMP: 820, MAXFALL: 1300, SPRING: 1420, WIND_UP: -430, WIND_SIDE: 260, SHOT_H: [123, 168], SHOT_LOW: [41, 62], SHORT: 0.77, TALL: 1.16, SHOT_R: 13, SHOT_RANGE: 600, SHOT_V: [10, 18.7] };
const M = MOVE;

export const REACH_NOTES = {
  seen: ['走る・跳ぶ（途中で離す、空中で向きを変える、も）・落ちる・坂・すり抜け床を降りる', '動く床・風・ばね・ワープの輪・鍵と扉・色玉・ふみ板・スイッチと門・時間の床（弾は8方向、跳びながらは真横。打撃は、立ったまま・跳びながら）', 'どのキャラでも行けるか（体は、いちばん大きいキャラに合わせる。二段跳びの無い場合が基準）', '進めなくなる所（詰み）が無いか'],
  unseen: ['敵・ボス・噴き出し口の強さ、よけられるか', '崩れる床の上で待つ間に、床が落ちるか（わざと崩して下へ降りる道は見る。急がないと渡れない所は、分からない）', '動く床どうしの間（ま）が合うか。玉で止める動く床を、ちょうどよい所で止められるか', '箱（B）をこわせるか（こわして通れるものとして見る）', '坂をしゃがんですべった勢いで、遠くへ跳ぶ道（それが無くても渡れるようにする）', 'ダッシュ・空中ダッシュ・技を使う道', '楽しいか、分かりやすいか'],
  sure: ['「ゴールまで行けない」「詰み」「行き着けない」は、走りとジャンプでは どうやっても届かないと確かめられたときだけ出す（ダッシュ・技・ふわり降下・敵に当たって飛ばされる勢いは、数えない）', '「見つけられなかった」は、道が見つからなかっただけ。行けるかもしれないので、遊んで確かめるか、間に床を足して分かりやすい道にする'],
};

// ---------------------------------------------------------------- 文字の形
const TILE_CH = new Set(TILE_DEFS.map((t) => t.ch));
export function lintRaw(raw) {
  const out = [], add = (lv, text, x, y) => out.push({ lv, text, x, y });
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tiles)) { add('error', 'tiles（行の配列）も draw（塗る指示）も無い'); return out; }
  for (const [text, x, y] of (raw.issues || []).slice(0, 12)) add('error', text, x, y);
  if (raw.issues?.length > 12) add('error', `塗る指示・並べる指示のおかしな所が、ほかに ${raw.issues.length - 12} 件`);
  const rows = raw.tiles.map((r) => (Array.isArray(r) ? r.join('') : String(r ?? '')));
  const w = Number(raw.w) || Math.max(0, ...rows.map((r) => r.length)), h = Number(raw.h) || rows.length;
  if (raw.w == null || raw.h == null) add('warn', 'w（幅）と h（高さ）を書く');
  if (rows.length !== h) add('error', `h は ${h} だが、tiles は ${rows.length} 行。足りない行は上に空きが足され、多い分は上が切られる`);
  const badLen = rows.map((r, y) => [y, r.length]).filter(([, n]) => n !== w);
  for (const [y, n] of badLen.slice(0, 5)) add('error', `${y} 行目の長さが ${n}（w は ${w}）`, 0, y);
  if (badLen.length > 5) add('error', `長さのちがう行が、ほかに ${badLen.length - 5} 行`);
  const L = LEVEL_LIMITS;
  if (w < L.minW || w > L.maxW) add('error', `幅は ${L.minW}〜${L.maxW}（いま ${w}）`);
  if (h < L.minH || h > L.maxH) add('error', `高さは ${L.minH}〜${L.maxH}（いま ${h}）`);
  if (w * h > L.maxCells) add('error', `幅×高さは ${L.maxCells} まで（いま ${w * h}）`);
  const unknown = new Map();
  rows.forEach((r, y) => { [...r].forEach((c, x) => { if (!TILE_CH.has(c) && !unknown.has(c)) unknown.set(c, [x, y]); }); });
  for (const [c, [x, y]] of [...unknown].slice(0, 8)) add('error', `知らないマスの文字「${c}」`, x, y);
  const ents = Array.isArray(raw.ents) ? raw.ents : [];
  if (!Array.isArray(raw.ents)) add('error', 'ents（置く物の配列）が無い');
  if (ents.length > L.maxEnts) add('error', `置ける物は ${L.maxEnts} まで（いま ${ents.length}）`);
  let n = 0;
  for (const e of ents) {
    if (n > 12) break;
    if (!e || typeof e !== 'object' || !Object.hasOwn(ENT_DEFS, String(e.t))) { add('error', `知らない物「${String(e && e.t).slice(0, 20)}」`, e && e.x, e && e.y); n += 1; continue; }
    const d = ENT_DEFS[e.t], name = d.name;
    if (!Number.isInteger(e.x) || !Number.isInteger(e.y) || e.x < 0 || e.y < 0 || e.x >= w || e.y >= h) { add('error', `${name}（${e.t}）の位置が範囲の外、または整数でない`, e.x, e.y); n += 1; }
    for (const [k, v] of Object.entries(e)) {
      if (k === 't' || k === 'x' || k === 'y') continue;
      const p = d.props && d.props[k];
      if (!p) { add('warn', `${name}（${e.t}）に無い値「${String(k).slice(0, 20)}」。無視される`, e.x, e.y); n += 1; } else if (p.type === 'num' && !(Number(v) >= p.min && Number(v) <= p.max)) { add('error', `${name} の ${k} は ${p.min}〜${p.max}（いま ${String(v).slice(0, 12)}）`, e.x, e.y); n += 1; } else if (p.type === 'pick' && !p.options.some(([o]) => o === v)) { add('error', `${name} の ${k} は ${p.options.map(([o]) => `"${o}"`).join(' ')} のどれか（いま "${String(v).slice(0, 12)}"）`, e.x, e.y); n += 1; }
    }
  }
  for (const t of ['start', 'goal']) if (ents.filter((e) => e && e.t === t).length > 1) add('error', `${ENT_DEFS[t].name} が2つ以上ある（はじめの1つだけ残る）`);
  return out;
}

// ---------------------------------------------------------------- 置き方
export function lintLevel(level) {
  const out = [], add = (lv, text, x, y) => out.push({ lv, text, x, y });
  const at = (x, y) => tileAt(level, x, y), has = (t) => level.ents.filter((e) => e.t === t);
  const hard = (x, y) => '#~BCG'.includes(at(x, y)) && at(x, y) !== '';
  const start = has('start')[0], goal = has('goal')[0];
  const boss = level.ents.some((e) => ENT_DEFS[e.t].group === 'boss' || e.t.startsWith('boss')), foe = level.ents.some((e) => ENT_DEFS[e.t].group === 'enemy');
  if (!start) add('error', 'スタートが無い');
  if (!goal && !boss && !foe) add('error', 'ゴールも敵も無いので、クリアできない');
  else if (!goal) add('info', boss ? 'ゴールが無いので、ボスを倒すとクリア' : 'ゴールが無いので、敵を全部たおすとクリア');
  // 坂の組
  for (let y = 0; y < level.h; y += 1) for (let x = 0; x < level.w; x += 1) {
    const c = at(x, y);
    if ((c === '1' && at(x + 1, y) !== '2') || (c === '3' && at(x + 1, y) !== '4') || (c === '2' && at(x - 1, y) !== '1') || (c === '4' && at(x - 1, y) !== '3')) add('error', 'ゆるい坂は「12」か「34」の2マス1組で置く', x, y);
  }
  // 埋まり・宙ぶらりん
  for (const e of level.ents) {
    const d = ENT_DEFS[e.t], c = at(e.x, e.y);
    if (hard(e.x, e.y) && e.t !== 'mover' && e.t !== 'lift' && e.t !== 'liftv') { add(e.t === 'start' || e.t === 'goal' ? 'error' : 'warn', `${d.name} が地形の中に埋まっている`, e.x, e.y); continue; }
    const needs = ['start', 'goal', 'checkpoint', 'spring', 'switch', 'plate', 'sign', 'chest', 'warp'].includes(e.t);
    const below = at(e.x, e.y + 1);
    if (needs && !SLOPES[c] && !(hard(e.x, e.y + 1) || below === '=' || SLOPES[below] || (isColorTile(below) || 'tTK'.includes(below)))) add('warn', `${d.name} の足もとに床が無い（宙に浮く）`, e.x, e.y);
  }
  if (start) for (let i = 1; i < 3; i += 1) if (hard(start.x, start.y - i)) { add('error', 'スタートの頭の上に、3マスの空きが要る', start.x, start.y); break; }
  // つながり
  const chars = new Set(level.tiles.flat()), uses = new Set(), makers = new Set([...has('orb'), ...has('plate')].map((e) => e.color));
  for (const c of COLOR_KEYS) if (chars.has(c) || chars.has(c.toUpperCase())) uses.add(c);
  for (const e of level.ents) if (e.link) uses.add(e.link.toLowerCase());
  for (const c of uses) if (!makers.has(c)) add('warn', `${COLORS[c].name}の物はあるが、${COLORS[c].name}の色玉・ふみ板が無い（ずっと変わらない）`);
  for (const c of makers) if (!uses.has(c)) add('warn', `${COLORS[c].name}の色玉・ふみ板はあるが、${COLORS[c].name}で変わる物が無い`);
  if (chars.has('G') && !has('switch').length && !has('inkpost').length) add('warn', '門はあるが、スイッチが無い（ずっと開かない）');
  const doors = groups(level).n;
  if (doors > has('key').length) add('warn', `鍵の扉が ${doors} か所、鍵が ${has('key').length} 本（つながった扉は1か所と数える）`);
  const ids = {}; for (const e of has('warp')) (ids[e.id] ||= []).push(e);
  for (const [id, a] of Object.entries(ids)) if (a.length !== 2) add('warn', `ワープの輪 ${id} 番が ${a.length} つ（2つで1組）`, a[0].x, a[0].y);
  for (const e of has('mover')) if (!e.dx && !e.dy) add('warn', '動く床の動くマス数が 0（止まったまま）', e.x, e.y);
  // 戻り場所の間
  const bells = [start, ...has('checkpoint'), goal].filter(Boolean);
  if (goal && start && level.w * level.h > 2400 && bells.length === 2) add('warn', '長いステージなのに、中間の鐘が無い');
  return out;
}

// つながった鍵の扉のまとまり
export function groups(level) {
  const id = new Map(); let n = 0;
  for (let y = 0; y < level.h; y += 1) for (let x = 0; x < level.w; x += 1) {
    if (tileAt(level, x, y) !== 'K' || id.has(x + y * level.w)) continue;
    const q = [[x, y]];
    while (q.length) {
      const [a, b] = q.pop(), k = a + b * level.w;
      if (a < 0 || b < 0 || a >= level.w || b >= level.h || id.has(k) || tileAt(level, a, b) !== 'K') continue;
      id.set(k, n); q.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
    }
    n += 1;
  }
  return { id, n };
}

// ---------------------------------------------------------------- 行き着けるか
// 跳び方の型。ax：[どのコマまで, 向き] の並び。rel：ジャンプを離すコマ（99＝押しっぱなし）。dj：二段跳びのコマ
const PROFILES = [], DOUBLE = [], FALL = [], DROP = [], AIRP = [], SPRUNG = [];
for (const d of [1, -1]) {
  for (const ax of [[[999, d]], [[10, d], [999, 0]], [[20, d], [999, 0]], [[8, 0], [999, d]], [[16, 0], [999, d]], [[26, 0], [999, d]], [[12, d], [999, -d]], [[24, d], [999, -d]]]) PROFILES.push({ jump: true, rel: 99, ax });
  for (const ax of [[[999, d]], [[8, d], [999, 0]], [[10, 0], [999, d]]]) PROFILES.push({ jump: true, rel: 4, ax });
  for (const [dj, ax] of [[20, [[999, d]]], [36, [[999, d]]], [20, [[20, 0], [999, d]]], [20, [[34, 0], [999, d]]], [20, [[20, d], [999, -d]]]]) DOUBLE.push({ jump: true, rel: 99, dj, ax });
  FALL.push({ walk: d, ax: [[999, d]] }, { walk: d, ax: [[999, 0]] }, { walk: d, ax: [[999, -d]] });
  DROP.push({ drop: true, ax: [[999, d]] }, { drop: true, ax: [[14, 0], [999, d]] });
  AIRP.push({ ax: [[999, d]] }, { ax: [[14, d], [999, 0]] });
  SPRUNG.push({ ax: [[999, d]] }, { ax: [[20, d], [999, 0]] }, { ax: [[30, 0], [999, d]] }, { ax: [[45, 0], [999, d]] }, { ax: [[24, d], [999, -d]] });
}
PROFILES.push({ jump: true, rel: 99, ax: [[999, 0]] }); DOUBLE.push({ jump: true, rel: 99, dj: 20, ax: [[999, 0]] });
DROP.push({ drop: true, ax: [[999, 0]] }); AIRP.push({ ax: [[999, 0]], down: true }); SPRUNG.push({ ax: [[999, 0]] });
const FALLTHRU = [{ ax: [[999, 0]] }, { ax: [[999, 1]] }, { ax: [[999, -1]] }, { ax: [[16, 0], [999, 1]] }, { ax: [[16, 0], [999, -1]] }];
const axOf = (p, f) => { for (const [n, a] of p.ax) if (f < n) return a; return 0; };
const COLS = [10, 32, 54]; // 1マスの中で、立つ所として見る点（px）
const MID_SHOT = [5, 12, 20, 28]; // 跳びながら撃つコマ
export const MAX_LOCKS = 26; // 行き着けるかを調べられる、鍵の数・扉の数（1本ずつの印を、1つの整数に入れるため）
const bit = (n) => { let c = 0; while (n) { n &= n - 1; c += 1; } return c; };

export function createReach(level, opt = {}) {
  const B = opt.body || BODY, dbl = !!opt.double, maxLabels = opt.maxLabels || 260000;
  // 1回の動きで見るコマ数。ふつうは300。いちばん上から底まで落ちる長さが要るなら、落ちている間だけ、そこまで見る
  const fallSec = level.h * T / M.MAXFALL + 1.8, LONG = Math.max(300, Math.ceil((fallSec + 160 / M.MAXFALL) * 60)), SIDE = Math.max(900, fallSec * M.RUN);
  const footY = (e) => { const s = SLOPES[tileAt(level, e.x, e.y)]; return s ? (e.y + 1) * T - T * (s[0] + s[1]) / 2 : (e.y + 1) * T; };
  const pt = (e) => ({ e, x: (e.x + 0.5) * T, y: footY(e) }), list = (t) => level.ents.filter((e) => e.t === t).map(pt);
  const start = list('start')[0], goals = list('goal');
  const isBoss = (e) => e.t.startsWith('boss');
  const goalsAt = goals.length ? goals.map((g) => ({ x: g.x, y: g.y, rx: 36, ry: 138 })) /* 本物は 46・150。ぎりぎり届くだけの物は、数えない */ : level.ents.filter(isBoss).map((e) => ({ x: (e.x + 0.5) * T, y: (e.y + 1) * T, rx: 420, ry: 260 }));
  const orbs = level.ents.filter((e) => e.t === 'orb').map((e) => ({ c: COLOR_KEYS.indexOf(e.color), by: e.by, f: Math.round(e.sec * 60), x: (e.x + 0.5) * T, y: (e.y + 0.5) * T, r: 26 }));
  for (const s of list('switch')) orbs.push({ c: 3, by: 'both', f: 0, x: s.x, y: s.y - 60, r: 26, tall: 58 });
  for (const s of list('inkpost')) orbs.push({ c: 3, by: 'both', f: 0, x: s.x + T / 2, y: s.y - 60, r: 26, tall: 58 }); // 墨柱：墨を3つ消すと開く門（消せる物として見る）
  const plates = list('plate').map((q) => ({ c: COLOR_KEYS.indexOf(q.e.color), f: Math.max(3, Math.round(q.e.sec * 60)), x: q.x, y: q.y }));
  const springs = list('spring'), bells = list('checkpoint');
  const keys = level.ents.filter((e) => e.t === 'key').slice(0, MAX_LOCKS).map((e) => ({ x: (e.x + 0.5) * T, y: (e.y + 1) * T - T / 2 }));
  const warps = list('warp').map((q) => ({ ...q, id: q.e.id }));
  for (const a of warps) a.to = warps.find((b, i) => b !== a && b.id === a.id && i > warps.indexOf(a)) || warps.find((b) => b !== a && b.id === a.id) || null;
  const winds = list('wind').map(({ e, x, y }) => {
    const len = e.len * T, wid = e.wid * T, x0 = x - T / 2;
    return { e, link: e.link, dir: e.dir, ...(e.dir === 'up' ? { x: x0, y: y - len, w: wid, h: len } : { x: e.dir === 'right' ? x0 : x0 + T - len, y: y - wid, w: len, h: wid }) };
  });
  const door = groups(level);
  const movers = [];
  for (const e of level.ents) {
    let o = null;
    if (e.t === 'mover') o = { ...e, T, sec: moverSec(e), x0: (e.x + e.wid / 2) * T, y0: e.y * T };
    else if (e.t === 'lift' || e.t === 'liftv') { const n = Math.max(-12, Math.min(12, parseInt(e.dist, 10) || 0)); o = { T, mode: 'swing', link: '', phase: 0, wid: 3, dx: e.t === 'lift' ? n : 0, dy: e.t === 'liftv' ? n : 0, sec: (1.8 + Math.abs(n) * 0.85) / 2, x0: (e.x + 1.5) * T, y0: e.y * T }; }
    if (!o) continue;
    const loop = o.mode.startsWith('circle'), len = Math.hypot(o.dx, o.dy) * T * (loop ? Math.PI * 2 : 1), n = Math.max(1, Math.min(72, Math.ceil(len / 28)));
    const at = Array.from({ length: loop ? n : n + 1 }, (_, i) => moverAt(o, i / n));
    const p0 = loop || o.mode === 'ride' ? o.phase % 1 : ((o.phase * 2) % 2 <= 1 ? (o.phase * 2) % 2 : 2 - ((o.phase * 2) % 2));
    movers.push({ o, w: T * o.wid - 10, at, n, loop, f0: Math.round(p0 * n) % at.length, frame: (o.sec * 60) / n });
  }

  // 初めの位置から t コマ動いた床が、点 k のあたりに居るか
  const nearStep = (m, k, t) => { const u = m.o.phase + t / 60 / (m.loop ? m.o.sec : m.o.sec * 2), q = (u * 2) % 2, i = (m.loop ? u % 1 : q <= 1 ? q : 2 - q) * m.n, d = Math.abs(i - k); return Math.min(d, m.loop ? m.n - d : d) <= 1; };

  // 時間の床（t・T）：入れかわるまでの長さ（コマ）。使っていないステージでは、見ない
  const beats = level.tiles.some((r) => r.some((ch) => ch === 't' || ch === 'T')), PHASE = Math.round(BEAT * 60), BIT_BEAT = 1 << 30;

  // ---- 色・門・扉の組（ctx）ごとの、固いマス ----
  const ctxs = new Map();
  // beat：時間の床の、いま有る側（0＝t、1＝T）。無いステージでは、いつも 0
  function ctxOf(on, gate, doors, beat = 0) {
    const key = on | (gate << 3) | (doors << 4) | (beat ? BIT_BEAT : 0);
    let c = ctxs.get(key);
    if (c) return c;
    const color = (ch) => { const i = COLOR_KEYS.indexOf(ch.toLowerCase()), v = !!(on & (1 << i)); return ch === ch.toLowerCase() ? !v : v; };
    const table = {}; for (const t of TILE_DEFS) table[t.ch] = '#~CB'.includes(t.ch) || (t.ch === 'G' && !gate) || t.ch === (beat ? 'T' : 't') || (isColorTile(t.ch) && color(t.ch));
    const solid = (tx, ty) => { const ch = tileAt(level, tx, ty); return ch === 'K' ? !(doors & (1 << Math.min(MAX_LOCKS - 1, door.id.get(tx + ty * level.w)))) : !!table[ch]; };
    const oneway = (tx, ty) => tileAt(level, tx, ty) === '=';
    const tr = createTerrain({ T, tile: (tx, ty) => tileAt(level, tx, ty), solid, oneway });
    const open = createTerrain({ T, tile: (tx, ty) => tileAt(level, tx, ty), solid: (tx, ty) => tileAt(level, tx, ty) !== 'B' && solid(tx, ty), oneway }); // 箱をこわしたあと
    const linked = (l) => !l || color(l);
    c = { key, on, gate, doors, beat, solid, oneway, tr, open, linked };
    ctxs.set(key, c);
    return c;
  }
  const breakable = (tx, ty) => tileAt(level, tx, ty) === 'B';
  // 体が入るか（こわせる箱は、たたいて通れるので空きと見る）
  function room(c, x, y) {
    const x0 = Math.floor((x - B.w / 2 + 1) / T), x1 = Math.floor((x + B.w / 2 - 1) / T);
    for (let ty = Math.floor((y - B.h + 1) / T); ty <= Math.floor((y - 2) / T); ty += 1) for (let tx = x0; tx <= x1; tx += 1) if (c.solid(tx, ty) && !breakable(tx, ty) && !(y - ty * T <= T && (c.tr.slope(tx - 1, ty) || c.tr.slope(tx + 1, ty)))) return false;
    return true;
  }
  // 動く床の上に、体が居られるか（壁・天井・坂や地面の中に重なっている所は、居られない）
  const free = (c, x, y) => room(c, x, y) && !c.tr.inside(x, y - 2) && !(c.solid(Math.floor(x / T), Math.floor((y - 2) / T)) && !breakable(Math.floor(x / T), Math.floor((y - 2) / T)));
  // 輪の出口：壁や箱の中へ出る輪は、出たあとが本物でも読めないので、通れることにしない
  const onSpring = (a) => springs.some((s) => Math.abs(a.x - s.x) < 32 && Math.abs(a.y - s.y) < 5); // ばねの上には、立っていられない
  const clear = (c, x, y) => { if (!free(c, x, y)) return false; for (let ty = Math.floor((y - B.h + 1) / T); ty <= Math.floor((y - 2) / T); ty += 1) for (let tx = Math.floor((x - B.w / 2 + 1) / T); tx <= Math.floor((x + B.w / 2 - 1) / T); tx += 1) if (breakable(tx, ty)) return false; return true; };
  const spike = (x, y) => tileAt(level, Math.floor(x / T), Math.floor((y - 4) / T)) === '^';
  const inWarp = (x, y) => warps.find((q) => q.to && Math.abs(x - q.x) < 34 && y > q.y - 110 && y < q.y + 12) || null;
  const warpBand = (x, y) => warps.find((q) => q.to && Math.abs(x - q.x) < 42 && y > q.y - 118 && y < q.y + 20) || null; // 輪の端の、すぐ外まで
  // 端をかすめるだけでなく、しっかりくぐるか（少し先まで見る）
  const deep = (q, b) => { let { x, y, vy } = b; for (let i = 0; i < 9; i += 1) { if (Math.abs(x - q.x) < 26 && y > q.y - 102 && y < q.y + 4) return true; x += b.vx * DT; if (!b.onGround) { vy += M.GRAV * DT; y += vy * DT; } } return false; };
  const through = (c, q, b) => (b.onGround ? [0] : [-12, 0, 12]).every((e) => clear(c, q.to.x, q.to.y + Math.min(0, b.y - q.y + e))); // 出口が、入る高さが少しちがっても空いているか
  const slips = (x, y) => steepSlip(x, y, 1) || steepSlip(x, y, -1); // すべる急な坂の上（着いた所より上へは、登れない）
  const drifts = (x, y) => { const s = [1, 2].map((d) => SLOPES[tileAt(level, Math.floor(x / T), Math.floor((y + d * 2 - 3) / T))]).find(Boolean); return !!s && Math.abs(s[1] - s[0]) >= SLIDE.STEEP; }; // きつい坂の上（何も押さずに立っていると、少しずつ流される）
  const steepSlip = (x, y, d) => { // 急なすべる坂は、歩いて登れない
    const tx = Math.floor(x / T), ty = Math.floor((y - 1) / T), s = SLOPES[tileAt(level, tx, ty)];
    return s && Math.abs(s[1] - s[0]) === 1 && Math.sign(s[1] - s[0]) === d && tileAt(level, tx, ty + 1) === '~';
  };

  // ---- 立つ所（node） ----
  const nodes = new Map();
  const mk = (key, o) => { let n = nodes.get(key); if (!n) { n = { key, id: nodes.size, ...o }; nodes.set(key, n); } return n; };
  // 体の重なっている箱は、もうこわしたことにした地形。重なっていなければ null（箱の中から跳んで、箱の上へ押し上げられることは無い）
  const smash = new Map();
  function smashed(c, x, y) {
    const cells = new Set();
    for (let ty = Math.floor((y - B.h + 1) / T); ty <= Math.floor((y - 2) / T); ty += 1) for (let tx = Math.floor((x - B.w / 2 + 1) / T); tx <= Math.floor((x + B.w / 2 - 1) / T); tx += 1) if (breakable(tx, ty)) cells.add(tx + ty * level.w);
    if (!cells.size) return null;
    const key = `${c.key}|${[...cells].join()}`; let t = smash.get(key);
    if (!t) smash.set(key, t = createTerrain({ T, tile: (tx, ty) => tileAt(level, tx, ty), solid: (tx, ty) => !cells.has(tx + ty * level.w) && c.solid(tx, ty), oneway: c.oneway }));
    return t;
  }
  function ground(c, gi, y, up, down, platOk = true, tr = null) { // gi：立つ所の番号（1マスに3つ）
    const tx = Math.floor(gi / 3), x = tx * T + COLS[gi - tx * 3];
    if (tx < 0 || tx >= level.w) return null;
    const f = tr ? tr.floorAt(x, y, up, down, { noPlat: !platOk }) : c.tr.floorAt(x, y, up, down, { noPlat: !platOk }) ?? c.open.floorAt(x, y, up, down, { noPlat: !platOk });
    if (f == null || !room(c, x, f) || spike(x, f)) return null;
    return mk(`s${gi},${Math.round(f)}`, { kind: 's', gi, x, y: f });
  }
  const near = (x) => { const tx = Math.floor(x / T), r = []; for (let gi = tx * 3 - 3; gi < tx * 3 + 6; gi += 1) { const t = Math.floor(gi / 3), gx = t * T + COLS[gi - t * 3]; if (Math.abs(gx - x) <= 36) r.push(gi); } return r; };
  // 坂を登って、すぐ横の立つ所まで行けるか（登る途中で、頭が天井の角につかえないか）
  const climbs = (c, b, a) => { let y = b.y; if (a.y > b.y - 2) return true; for (let x = b.x, d = Math.sign(a.x - b.x) * 3; (a.x - x) * d > 0; x += d) { y = c.tr.floorAt(x, y, 12, 12) ?? y; if (!room(c, x, y)) return false; } return true; };
  const moverNode = (m, k) => mk(`m${m},${k}`, { kind: 'm', m, k, x: movers[m].at[k][0], y: movers[m].at[k][1] });
  // ばね：踏んだ所からはね上がる（真ん中へは寄らない）ので、踏んだ位置（横・高さ）も分ける。歩いて入ると、手前の端で踏む
  const springNode = (s, x, y) => { const k = Math.trunc((x - s.x) / 4), j = Math.round((y - s.y) / 6); return mk(`p${s.e.x},${s.e.y},${k},${j}`, { kind: 'p', x: s.x + k * 4, y: s.y + j * 6 }); };
  const airNode = (w, x, y) => { const gx = Math.round(x / 32), gy = Math.round(y / 32); return mk(`a${w},${gx},${gy}`, { kind: 'a', w, x: gx * 32, y: gy * 32 }); };

  // 通り道で触れた物（鍵・鐘・ゴール）
  // 体に触れている鍵の扉
  function doorAt(x, y) {
    if (!door.n) return 0;
    let m = 0;
    for (let ty = Math.floor((y - B.h - 4) / T); ty <= Math.floor((y + 3) / T); ty += 1) for (const tx of [Math.floor((x - B.w / 2 - 14) / T), Math.floor(x / T), Math.floor((x + B.w / 2 + 14) / T)]) { if (tx < 0 || tx >= level.w) continue; const g = door.id.get(tx + ty * level.w); if (g != null) m |= 1 << g; }
    return m;
  }
  function touch(rec, x, y) {
    if (door.n) rec.doors |= doorAt(x, y);
    keys.forEach((k, i) => { if (Math.abs(x - k.x) < 24 + B.w / 2 - 4 && k.y > y - 130 && k.y < y + 20) rec.keys |= 1 << i; });
    for (const g of goalsAt) if (Math.abs(x - g.x) < g.rx && Math.abs(y - g.y) < g.ry) rec.goal = true;
    bells.forEach((b, i) => { if (Math.abs(x - b.x) < 44 && Math.abs(y - b.y) < 90) rec.bells |= 1 << Math.min(30, i); });
  }

  // 弾：その向きへ、最初に当たる玉。無ければ null。弾の出る高さはキャラでちがうので、いちばん低いキャラと高いキャラの両方で当たる物だけ
  function shot(c, x, y, face, dx, dy, low) {
    const a = ray(c, x, y, face, dx, dy, low ? M.SHOT_LOW[0] : M.SHOT_H[0], M.SHORT);
    if (!a) return null;
    const b = ray(c, x, y, face, dx, dy, low ? M.SHOT_LOW[1] : M.SHOT_H[1], M.TALL);
    return b && b.o === a.o ? a : null;
  }
  function ray(c, x, y, face, dx, dy, h, k) {
    const l = Math.hypot(dx, dy) || 1;
    let sx = x + face * 70 * k * (dy ? (dx ? 0.8 : 0.25) : 1), sy = y - h - (dy ? (dx ? 44 : 78) * k : 0);
    let near0 = null; // 弾の出る所のすぐ前の玉：出たとたんに通りすぎるかもしれないので、28px 先でも当たる物だけ
    for (let d = 0; d <= M.SHOT_RANGE; d += 14) {
      const tx = Math.floor(sx / T), ty = Math.floor(sy / T), ch = tileAt(level, tx, ty), o = orbs.find((q) => Math.abs(sx - q.x) < q.r + M.SHOT_R && Math.abs(sy - q.y) < (q.tall || q.r) + M.SHOT_R);
      if (d < 28) near0 ||= o; else if (near0) return near0 === o ? { o, d } : null; else if (o) return { o, d };
      if (ch !== 'G' && ch !== 'B' && (c.solid(tx, ty) || c.tr.inside(sx, sy))) return null;
      sx += (dx / l) * 14; sy += (dy / l) * 14;
    }
    return null;
  }

  // 打撃が届くか
  const punch = (o, x, y) => Math.abs(o.x - x) < 84 && o.y > y - 150 && o.y < y - 30;
  // 1回ぶんの動きを、着地・落下まで進める（init.log：通った点を書き残す。自動で通す道具用）。out(結果) を、着ける所ごとに呼ぶ
  // 体の中に、新しく固いマスが現れるか（本物では、体が離れるまで待って現れる。そこから先は、言い切らない）
  function trapped(c0, c1, b) {
    for (let ty = Math.floor((b.y - b.h + 1) / T); ty <= Math.floor((b.y - 1) / T); ty += 1) for (let tx = Math.floor((b.x - b.w / 2 + 1) / T); tx <= Math.floor((b.x + b.w / 2 - 1) / T); tx += 1) if (c1.solid(tx, ty) && !c0.solid(tx, ty)) return true;
    return false;
  }
  function stepOut(c, n) {
    const cells = (x) => { const r = []; for (let ty = Math.floor((n.y - B.h + 1) / T); ty <= Math.floor((n.y - 1) / T); ty += 1) for (let tx = Math.floor((x - B.w / 2 + 1) / T); tx <= Math.floor((x + B.w / 2 - 1) / T); tx += 1) r.push(tx + ty * level.w); return r; };
    const held = new Set(cells(n.x)), out = [];
    for (const d of [1, -1]) for (let j = 1; j <= 6; j += 1) {
      const gi = n.gi + d * j, tx = Math.floor(gi / 3), x = tx * T + COLS[gi - tx * 3];
      if (tx < 0 || tx >= level.w || cells(x).some((k) => !held.has(k) && c.solid(((k % level.w) + level.w) % level.w, Math.floor(k / level.w)))) break;
      const a = ground(c, gi, n.y, 8, 8);
      if (a) { out.push([a, d, 4 * j]); break; }
    }
    return out;
  }
  // init.when：[{ f, c }] そのコマから、色の状態が c になる（時間で戻る玉・ふみ板が、動きの途中で切れるとき）
  let flyMax = 0; // いちばん長くかかった動きのコマ数
  // 時間で変わる物があるステージでは、動きの通り道の近くに、どの色・時間の床があるかを控える（変わる物に触れない動きは、計算し直さなくてよい）
  const timedStage = beats || plates.length > 0 || orbs.some((o) => o.f > 0), nearMask = timedStage ? new Int32Array(level.w * (level.h + 6)) : null; // 足もとのマス（上へ1行ずらす）→ 体のまわりにある物
  const maskAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T) + 1; return tx < 0 || tx >= level.w || ty < 0 || ty >= level.h + 6 ? 0 : nearMask[tx + ty * level.w]; };
  function fillMask(bitOf) { for (let y = 0; y < level.h; y += 1) for (let x = 0; x < level.w; x += 1) { const m = bitOf(tileAt(level, x, y)); if (m) for (let ty = y - 1; ty <= y + 4; ty += 1) for (let tx = Math.max(0, x - 1); tx <= Math.min(level.w - 1, x + 1); tx += 1) nearMask[tx + (ty + 1) * level.w] |= m; } }
  function fly(c0, n, prof, x, out0, init = {}) {
    const b = { x, y: n.y, vx: 0, vy: init.vy || 0, w: B.w, h: B.h, onGround: !init.air, dropT: 0, ...(init.body || {}) };
    let c = c0, rec = init.rec ? { ...init.rec } : { keys: 0, doors: 0, goal: false, bells: 0 }, f = init.f || 0, was = inWarp(b.x, b.y), skip = warps.length ? warpBand(b.x, b.y) : null, graze = null, left = !!init.air;
    const hits = init.hits || [], out = hits.length ? (r) => { if (f >= hits[0].at) out0(r); } : out0, seen = init.seen || new Set();
    const box = !!smashed(c0, x, n.y);
    let won = rec.goal; // ゴールに触れたことを、もう知らせたか
    // 近くの動く床だけを見る
    const st = [];
    movers.forEach((m, i) => {
      const live = c0.linked(m.o.link), all = m.o.mode !== 'ride' && (live || (init.when || []).some((q) => q.c.linked(m.o.link))); // 途中で動きだす床も
      const stuck = !live && !ctxOf(startOn, 0, 0).linked(m.o.link);
      const go = !live && stuck ? (init.when || []).find((q) => q.c.linked(m.o.link)) : null; // まだ1度も動いていない床が、途中で動きだす：動きだしてからの時間で、居る所が決まる
      (all ? m.at.map((_, k) => k) : stuck ? [m.f0] : m.o.mode === 'ride' ? [0] : m.at.map((_, k) => k)).forEach((k) => { const [lx, ly] = m.at[k]; if (Math.abs(lx - x) < SIDE && ly > n.y - 760) st.push([i, k, lx, ly, m.w / 2, !all && (m.o.mode === 'ride' || stuck), all && stuck && go ? go.f : -1]); });
    });
    let wd = winds.filter((q) => c.linked(q.link)), turn = 0;
    const track = init.track || null;
    if (track) {
      track.mask |= maskAt(b.x, b.y);
      for (const m of movers) if (m.o.link && m.at.some(([lx]) => Math.abs(lx - x) < SIDE)) track.mask |= linkBit(m.o.link);
      for (const q of winds) if (q.link && x > q.x - SIDE && x < q.x + q.w + SIDE) track.mask |= linkBit(q.link);
    }
    if (prof.drop) b.dropT = 0.22;
    for (; f < LONG; f += 1) {
      if (f >= 300 && b.vy <= 0) return;
      if (f > flyMax) flyMax = f;
      if (init.when) while (turn < init.when.length && f >= init.when[turn].f) { const c1 = init.when[turn].c; if (trapped(c, c1, b)) return; c = c1; turn += 1; wd = winds.filter((q) => c.linked(q.link)); }
      let ax = prof.walk && !left ? prof.walk : axOf(prof, f);
      let up = false;
      for (const q of wd) {
        if (!(b.x > q.x && b.x < q.x + q.w && b.y > q.y && b.y - b.h * 0.5 < q.y + q.h)) continue;
        if (q.dir === 'up') { const want = prof.down ? 170 : M.WIND_UP; if (b.vy > want) b.vy = Math.max(want, b.vy - (M.GRAV + 2600) * DT); up = q; } else { const s = b.vx; const g = { ...b, vx: q.dir === 'right' ? M.WIND_SIDE : -M.WIND_SIDE, vy: 0 }; c.tr.move(g, DT); b.x = g.x; if (b.onGround && g.onGround) b.y = g.y; b.vx = s; }
      }
      const acc = b.onGround ? M.ACC_G : M.ACC_A, want = ax * M.RUN;
      b.vx = b.vx < want ? Math.min(want, b.vx + acc * DT) : Math.max(want, b.vx - acc * DT);
      if (f === 0 && prof.jump) { b.vy = -M.JUMP; b.onGround = false; }
      if (prof.dj === f && f) b.vy = -M.DJUMP;
      if (prof.jump && f === prof.rel && b.vy < -340) b.vy = -340;
      b.vy = Math.min(M.MAXFALL, b.vy + M.GRAV * DT);
      if (b.dropT > 0) b.dropT -= DT;
      const py = b.y;
      // 風に乗れた。下の端に、ぎりぎり（8px未満）触れただけなら、まだ数えない（人の手では、ねらって出せない）
      if (up && !prof.down && f > 6 && b.y - b.h * 0.5 < up.y + up.h - 8) { const a = airNode(winds.indexOf(up), b.x, b.y); if (!seen.has(a) && free(c, a.x, a.y)) { seen.add(a); out({ to: a, f, rec: { ...rec }, hits }); } if (f > 60 && Math.abs(b.vx) < 5) return; }
      (init.tr || (box ? smashed(c, x, n.y) : null) || c.tr).move(b, DT);
      if (init.log) init.log.push([b.x, b.y]);
      if (track) track.mask |= maskAt(b.x, b.y);
      touch(rec, b.x, b.y);
      // ゴールは、触れた時点でクリア（着地できなくてよい）。ボスだけのステージは、近くに立てる所まで見る
      if (rec.goal && !won && goals.length) { won = true; out({ end: true, f, rec: { ...rec }, hits }); }
      if (b.vy >= 0 && !(b.dropT > 0)) {
        for (const [i, k, lx, ly, hw, sits, from] of st) if ((from < 0 || nearStep(movers[i], k, Math.max(0, f - from))) && py <= ly + 6 && b.y >= ly && Math.abs(b.x - lx) < hw - Math.min(16, hw * 0.3) && !(n.kind === 'm' && n.m === i)) { const a = moverNode(i, k); if (track) track.mask |= maskAt(lx, ly); if (!seen.has(a) && free(c, lx, ly)) { seen.add(a); out({ to: a, f: f + 1, rec: { ...rec }, hits, x: b.x - lx }); } if (sits) return; } // 止まって待っている床は、素通りできない
        for (const s of springs) if (Math.abs(b.x - s.x) < 32 && b.y > s.y - 44 && b.y <= s.y + 4 && (left || b.y < s.y)) { if (!b.onGround && Math.abs(b.x - s.x) > 24) return; const a = springNode(s, b.x, b.y); out({ to: a, f: f + 1, rec, hits }); return; }
      }
      const q = inWarp(b.x, b.y);
      if (q && q !== was && track) track.mask = -1; // 輪で遠くへ飛ぶ動きは、いつも計算し直す
      if (q && q !== was) { if (!deep(q, b) || !through(c, q, b)) return; b.y = q.to.y + Math.min(0, b.y - q.y); b.x = q.to.x; was = skip = q.to; graze = null; } else if (!q) was = null;
      else skip = q;
      if (warps.length && !q) { // 輪の端を、かすめただけの動きは、くぐるともよけられるとも言えないので、数えない
        const e = warpBand(b.x, b.y);
        if (graze && e !== graze) return;
        if (e !== skip) { skip = null; graze = e; }
      }
      if (spike(b.x, b.y)) return;
      if (b.y > level.h * T + 160) { out({ pit: true, f, rec, hits }); return; }
      if (!b.onGround) left = true;
      // 跳びながら撃つ（真横）。当たる玉があれば、色の変わった先も見る
      if (init.mid && hits.length === 0 && MID_SHOT.includes(f)) for (const face of [1, -1]) {
        let h = orbs.some((o) => Math.abs(b.y - M.SHOT_H[0] - o.y) < (o.tall || o.r) + M.SHOT_R && (o.x - b.x) * face > 0 && (o.x - b.x) * face < M.SHOT_RANGE + 110) ? shot(c, b.x, b.y, face, face, 0) : null;
        if (h && h.o.by === 'hit') h = null;
        if (!h) { const o = orbs.find((q) => q.by !== 'shot' && punch(q, b.x, b.y) && (Math.sign(q.x - b.x) || 1) === face); if (o) h = { o, hit: true }; }
        if (!h) continue;
        // 弾・打撃が届くまでの間は、いまの色のまま進む
        const at = f + (h.hit ? 5 : 5 + Math.ceil(h.d / M.SHOT_V[0])), soon = f + (h.hit ? 3 : 3 + Math.floor(h.d / M.SHOT_V[1])); // いちばん遅い弾と、いちばん速い弾
        fly(c, n, prof, x, out0, { ...init, f: f + 1, body: { ...b }, air: true, rec, when: [{ f: at, c: flip(c, h.o) }], hits: [{ i: orbs.indexOf(h.o), f, at, soon, face, hit: !!h.hit }], mid: false, seen: new Set(), track: null });
      }
      if (b.onGround && (left || prof.walk)) {
        if (!left && c.tr.floorAt(b.x, b.y, 8, 8) != null) { if (f > 40) return; continue; } // まだ歩いている
        if (!left) continue;
        // 跳んだ先の角に、つま先だけが掛かる着地は、数えない（人の手では、ねらって出せない）
        if (![0, 14 - B.w / 2, B.w / 2 - 14].some((dx) => c.tr.floorAt(b.x + dx, b.y, 8, 8) != null)) return;
        if (hits.length && f < hits[0].f + 14) return;
        // 走りぬける勢いのまま着いたら、止まるまでの足場が要る
        if (Math.abs(b.vx) > 200) { const dir = Math.sign(b.vx), far = b.x + dir * (c.tr.slope(Math.floor(b.x / T), Math.floor((b.y - 1) / T)) ? 30 : 16); if (c.tr.floorAt(far, b.y, 34, 34) == null && !c.solid(Math.floor((far + dir * B.w / 2) / T), Math.floor((b.y - 20) / T))) return; }
        let any = false;
        const slide = steepSlip(b.x, b.y, 1) ? 1 : steepSlip(b.x, b.y, -1) ? -1 : 0; // すべる急な坂：着いたら、すぐ下へすべる
        for (const gi of near(b.x)) { const a = ground(c, gi, b.y, 40, 40, true, box ? smashed(c, x, n.y) : null); if (a && slide && (b.x - a.x) * slide < 10) { any = true; continue; } if (a && !climbs(c, b, a)) { any = true; continue; } if (a && ((inWarp(a.x, a.y) && inWarp(a.x, a.y) !== q) || onSpring(a))) { any = true; continue; } if (a) { any = true; if (!seen.has(a)) { seen.add(a); const r2 = { ...rec }; touch(r2, a.x, a.y); out({ to: a, f: f + 2 + Math.round(Math.abs(a.x - b.x) / 6), rec: r2, hits, x: b.x }); } } }
        if (!any) return;
        return;
      }
    }
  }
  const flip = (c, o) => (o.c === 3 ? ctxOf(c.on, c.gate ^ 1, c.doors, c.beat) : ctxOf(c.on ^ (1 << o.c), c.gate, c.doors, c.beat));

  // 歩き・動く床・風で少し動いた先が、輪の中か（飛ばされるので、そこに居られない）
  const warpIn = (n, x, y) => { const q = inWarp(x, y); return !!q && q !== inWarp(n.x, n.y); };
  // 同じ高さを x0 から x1 まで歩けるか（途中に、輪・壁が無いか）
  const across = (c, n, x1, y) => { for (let x = n.x, d = Math.sign(x1 - x) * 12; ; x += d) { const at = (x1 - x) * d <= 0 ? x1 : x; if (warpIn(n, at, y) || !free(c, at, y)) return false; if (at === x1) return true; } };
  // スタート・戻り場所：輪の上なら、すぐ相手の輪へ飛ばされる。出口が読めなければ、空
  const settle = (c, n) => { const q = inWarp(n.x, n.y); return !q ? [n] : clear(c, q.to.x, q.to.y) ? near(q.to.x).map((gi) => ground(c, gi, q.to.y, 30, 30)).filter(Boolean) : []; };
  // 何も無い平地か（歩くだけでよい）
  const busy = new Set();
  for (const e of level.ents) if (ENT_DEFS[e.t].group !== 'enemy' && !['coin', 'sign', 'start'].includes(e.t)) for (let dx = -8; dx <= 8; dx += 1) busy.add(e.x + dx);
  for (const m of movers) for (const [x] of m.at) for (let dx = -8; dx <= 8; dx += 1) busy.add(Math.floor(x / T) + dx);
  for (const q of winds) for (let x = Math.floor(q.x / T) - 8; x <= (q.x + q.w) / T + 8; x += 1) busy.add(x);
  function plain(c, n) {
    const tx = Math.floor(n.x / T), ty = Math.round(n.y / T);
    if (Math.abs(ty * T - n.y) > 1 || busy.has(tx)) return false;
    for (let x = tx - 6; x <= tx + 6; x += 1) { if (!'#~'.includes(tileAt(level, x, ty)) || tileAt(level, x, ty) === '') return false; for (let y = ty - 7; y < ty; y += 1) if (tileAt(level, x, y) !== '.') return false; }
    return true;
  }

  // 立っている崩れる床が落ちたあとの地形。崩れる床だけに乗っているのでなければ null
  function crumbled(c, n) {
    const ty = Math.round(n.y / T), a = Math.floor((n.x - B.w / 2) / T), b = Math.floor((n.x + B.w / 2 - 0.01) / T);
    let any = false;
    for (let tx = a; tx <= b; tx += 1) { if (tileAt(level, tx, ty) === 'C') any = true; else if (c.solid(tx, ty) || c.oneway(tx, ty) || SLOPES[tileAt(level, tx, ty)]) return null; }
    if (!any) return null;
    return createTerrain({ T, tile: (tx, y) => tileAt(level, tx, y), solid: (tx, y) => !(y === ty && tx >= a && tx <= b) && c.solid(tx, y), oneway: c.oneway });
  }

  // その場所からの1手に関わりうる、色・門・扉（横に D マスより遠い物は、関わらない）
  const D = Math.ceil(fallSec * (M.RUN + (winds.length ? M.WIND_SIDE : 0)) / T) + 12, colMask = new Array(level.w).fill(0), edgeStore = [];
  const markAt = (x, m) => { for (let i = Math.max(0, Math.floor(x)); i <= Math.min(level.w - 1, Math.floor(x)); i += 1) colMask[i] |= m; };
  const linkBit = (l) => (l ? 1 << COLOR_KEYS.indexOf(l.toLowerCase()) : 0);
  if (nearMask) fillMask((ch) => (isColorTile(ch) ? linkBit(ch) : ch === 't' || ch === 'T' ? BIT_BEAT : ch === 'G' ? 8 : 0));
  for (let y = 0; y < level.h; y += 1) for (let x = 0; x < level.w; x += 1) { const ch = tileAt(level, x, y); if (isColorTile(ch)) markAt(x, linkBit(ch)); else if (ch === 't' || ch === 'T') markAt(x, BIT_BEAT); else if (ch === 'G') markAt(x, 8); else if (ch === 'K') markAt(x, 1 << (4 + Math.min(MAX_LOCKS - 1, door.id.get(x + y * level.w)))); }
  for (const m of movers) if (m.o.link) for (const [x] of m.at) markAt(x / T, linkBit(m.o.link));
  for (const q of winds) if (q.link) for (let x = q.x; x < q.x + q.w; x += T) markAt(x / T, linkBit(q.link));
  const around = (n) => {
    if (n.mask != null) return n.mask;
    let m = 0; const cx = Math.floor(n.x / T);
    for (let x = Math.max(0, cx - D); x <= Math.min(level.w - 1, cx + D); x += 1) m |= colMask[x];
    if (warps.some((q) => Math.abs(q.x / T - cx) <= D)) m = -1;
    n.mask = m; return m;
  };

  // その場所から、1手で行ける所。when があれば、途中で色が変わる動き（変わったあとまで続く物）だけを返す
  function edgesOf(c, n, when = null) {
    const ck = c.key & around(n), store = edgeStore[n.id] ||= new Map();
    let list0 = when ? null : store.get(ck);
    if (list0) return list0;
    const plainRuns = when ? edgesOf(c, n).runs || [] : null, changed = when ? when.reduce((m, q) => m | (q.c.key ^ c.key), 0) : 0, runs = !when && timedStage ? [] : null; let turn0 = 0;
    flyMax = 0;
    const best = new Map();
    const put = (e) => {
      if (when) { if (e.act !== 'fly' || e.f < when[0].f) return; e.timed = true; }
      const h0 = e.hits && e.hits.length ? e.hits[0].i : '', r = e.rec;
      const k = e.end ? `end|${h0}` : e.pit ? `pit|${h0}|${r.keys}|${r.doors}|${r.bells}` : `${e.to.id}|${h0}|${r ? r.keys : 0}|${r ? r.doors : 0}|${r && r.goal}`;
      const o = best.get(k), cost = e.f + (h0 === '' ? 0 : 20);
      if (!o || cost < o.cost) best.set(k, { ...e, cost });
    };
    const launch = (profs, xs, init) => { for (const x of xs) if (n.kind !== 'm' || across(c, n, x, n.y)) for (const p of profs) {
      const add = (r) => put({ ...r, act: 'fly', prof: p, x0: x });
      if (when) { // 変わる物の近くを通らない動きは、色が変わらないときと同じ
        const run = plainRuns[turn0++];
        if (run && !(run.mask & changed)) run.outs.forEach(add); else fly(c, n, p, x, add, { ...init, mid: false, when });
      } else if (runs) { const run = { mask: 0, outs: [] }; runs.push(run); fly(c, n, p, x, (r) => { if (!r.hits || !r.hits.length) run.outs.push({ ...r }); add(r); }, { ...init, track: run }); } else fly(c, n, p, x, add, init);
    } };
    const nearOrb = orbs.some((o) => Math.abs(o.x - n.x) < 760 && Math.abs(o.y - n.y) < 420);
    const jumps = dbl ? [...PROFILES, ...DOUBLE] : PROFILES;
    // 上向きの風の中の地面には、立っていられない（すぐ吹き上げられる）
    const lift = n.kind === 's' ? winds.findIndex((q) => q.dir === 'up' && c.linked(q.link) && n.x > q.x && n.x < q.x + q.w && n.y > q.y && n.y - B.h * 0.5 < q.y + q.h) : -1;
    if (lift >= 0) { const a = airNode(lift, n.x, n.y - 20); if (free(c, a.x, a.y) && !warpIn(n, a.x, a.y)) { const rec = { keys: 0, doors: 0, goal: false, bells: 0 }; touch(rec, a.x, a.y); put({ to: a, f: 6, rec, act: 'float' }); } } else if (n.kind === 's') {
      for (const d of [1, -1]) {
        const dx = Math.abs(Math.floor((n.gi + d) / 3) * T + COLS[(n.gi + d) - Math.floor((n.gi + d) / 3) * 3] - n.x);
        const a = ground(c, n.gi + d, n.y, dx + 8, dx + 8);
        const tilt = a ? Math.abs(a.y - n.y) : 0;
        if (a && (tilt < 1 || c.tr.slope(Math.floor(n.x / T), Math.floor((n.y - 1) / T)) || c.tr.slope(Math.floor(a.x / T), Math.floor((a.y - 1) / T)) || c.tr.slope(Math.floor(a.x / T), Math.floor((a.y + 1) / T)) || c.tr.slope(Math.floor(n.x / T), Math.floor((n.y + 1) / T)))) {
          const rec = { keys: 0, doors: 0, goal: false, bells: 0 }; touch(rec, a.x, a.y);
          const wp = inWarp(a.x, a.y);
          if (spike(a.x, a.y) || steepSlip(a.x, a.y, d) || !climbs(c, n, a)) { /* 通れない */ } else if (onSpring(a)) { const s = springs.find((q) => Math.abs(a.x - q.x) < 32 && Math.abs(a.y - q.y) < 5); put({ to: springNode(s, s.x - d * 29, s.y), f: 5, rec, act: 'walk', d }); } else if (wp && wp !== inWarp(n.x, n.y)) { if (clear(c, wp.to.x, wp.to.y)) for (const gi of near(wp.to.x)) { const q = ground(c, gi, wp.to.y, 30, 30); if (q && !onSpring(q)) { put({ to: q, f: 6, rec, act: 'walk', d, warp: true }); } } } else put({ to: a, f: 4, rec, act: 'walk', d });
        } else launch(FALL.filter((p) => p.walk === d), [n.x], {});
      }
      const tx = Math.floor(n.x / T);
      if (c.tr.floorAt(n.x, n.y, 2, 2, { noPlat: true }) == null && tileAt(level, tx, Math.round(n.y / T)) === '=') launch(DROP, [n.x], { air: true });
      // 崩れる床：足もとが全部 C なら、待っていると落ちる
      const gap = crumbled(c, n);
      if (gap && !when) for (const p of FALLTHRU) fly(c, n, p, n.x, (q) => put({ ...q, f: q.f + 40, act: 'crumble', prof: p, x0: n.x }), { air: true, tr: gap });
      if (!plain(c, n)) launch(jumps, [n.x], { mid: nearOrb });
      // 足もとの高さへ来た動く床へ、歩いて乗る
      movers.forEach((m, i) => m.at.forEach(([lx, ly], k) => { if (Math.abs(ly - n.y) < 10 && Math.abs(lx - n.x) < m.w / 2 + B.w / 2 + 16 && (c.linked(m.o.link) ? m.o.mode !== 'ride' || k === 0 : k === m.f0) && free(c, lx, ly) && across(c, n, lx, Math.min(ly, n.y))) put({ to: moverNode(i, k), f: 6, rec: { keys: 0, doors: 0, goal: false, bells: 0 }, act: 'step' }); }));
    } else if (n.kind === 'm') {
      const m = movers[n.m], live = c.linked(m.o.link);
      if (live) {
        const next = [], go = (k) => { if (k >= 0 && k < m.at.length && k !== n.k) next.push(k); };
        if (m.loop) go((n.k + 1) % m.at.length); else { go(n.k + 1); if (m.o.mode !== 'ride') go(n.k - 1); }
        for (const k of next) { const [x, y] = m.at[k]; if (!free(c, x, y) || y > level.h * T + 60 || warpIn(n, x, y)) continue; const rec = { keys: 0, doors: 0, goal: false, bells: 0 }; touch(rec, x, y); put({ to: moverNode(n.m, k), f: Math.ceil(m.frame), rec, act: 'ride' }); }
      }
      const e = Math.max(0, m.w / 2 - 8), xs = e > 20 ? [n.x - e, n.x, n.x + e] : [n.x];
      launch(jumps, xs, { mid: nearOrb });
      launch(FALL, [n.x + m.w / 2 + B.w / 2 - 4].map((x) => x), { air: true }); launch(FALL, [n.x - m.w / 2 - B.w / 2 + 4], { air: true });
      launch(DROP.slice(-1), [n.x], { air: true });
      for (const x of xs) for (const gi of near(x)) { const a = ground(c, gi, n.y, 10, 10); if (a && !onSpring(a) && across(c, n, a.x, Math.min(a.y, n.y))) put({ to: a, f: 8, rec: { keys: 0, doors: 0, goal: false, bells: 0 }, act: 'step' }); }
    } else if (n.kind === 'a') {
      const q = winds[n.w];
      if (c.linked(q.link)) {
        for (const [dx, dy] of [[32, 0], [-32, 0], [0, 32], [0, -32]]) {
          const x = n.x + dx, y = n.y + dy;
          if (x > q.x && x < q.x + q.w && y > q.y - 24 && y - B.h * 0.5 < q.y + q.h && free(c, x, y) && !warpIn(n, x, y)) { const rec = { keys: 0, doors: 0, goal: false, bells: 0 }; touch(rec, x, y); put({ to: airNode(n.w, x, y), f: 6, rec, act: 'float' }); }
        }
        launch(AIRP, [n.x], { air: true, vy: M.WIND_UP, seen: new Set() });
        if (dbl) launch(AIRP.slice(0, 4), [n.x], { air: true, vy: -M.DJUMP });
      } else launch(AIRP, [n.x], { air: true });
    } else launch(dbl ? [...SPRUNG, { dj: 32, ax: [[999, 1]] }, { dj: 32, ax: [[999, -1]] }] : SPRUNG, [n.x], { air: true, vy: -M.SPRING });
    if (when) return [...best.values()];
    // その場で玉を動かす
    const shots = [];
    if (lift < 0 && n.kind !== 'a' && n.kind !== 'p') {
      const add = (o, f, act, early = 0) => { if (!shots.some((s) => s.o === o)) shots.push({ o, f, act, early: Math.ceil(early) }); }; // early：いちばん速い弾は、これだけ早く届く（時間で戻る玉は、その分早く切れる）
      for (const o of orbs) if (o.by !== 'shot' && punch(o, n.x, n.y)) add(o, 16, { hit: true, face: Math.sign(o.x - n.x) || 1 });
      if (orbs.some((o) => Math.abs(o.x - n.x) < 760 && Math.abs(o.y - n.y) < 760)) for (const [face, dx, dy, low] of [[1, 1, 0], [-1, -1, 0], [1, 1, 0, 1], [-1, -1, 0, 1], [1, 1, -1], [-1, -1, -1], [1, 0, -1], [-1, 0, -1]]) { const h = shot(c, n.x, n.y, face, dx, dy, low); if (h && h.o.by !== 'hit') add(h.o, 8 + Math.ceil(h.d / M.SHOT_V[0]), { face, dx, dy, low: !!low }, h.d / M.SHOT_V[0] - h.d / M.SHOT_V[1]); }
    }
    list0 = [...best.values()];
    list0.shots = shots; list0.longest = flyMax; list0.runs = runs;
    store.set(ck, list0);
    return list0;
  }

  // ---- 探し方：かかるコマ数の短い順 ----
  let startOn = 0;
  const heap = [], labels = [], byState = new Map();
  const hpush = (l) => { let i = heap.length; heap.push(l); while (i) { const p = (i - 1) >> 1; if (heap[p].cost <= l.cost) break; heap[i] = heap[p]; i = p; } heap[i] = l; };
  const hpop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1].cost < heap[k].cost) k += 1; if (heap[k].cost >= l.cost) break; heap[i] = heap[k]; i = k; } heap[i] = l; } return r; };
  const onOf = (s) => { let v = s.P; for (let c = 0; c < 3; c += 1) { if (s.t[c] > 0) v ^= 1 << c; if (s.t[3 + c] > 0) v ^= 1 << c; } return v; };
  const link = (from, to, edge, f) => { if (!from) return; from.next.push(to.i); if (opt.trace) (from.out ||= []).push({ to: to.i, edge, f }); };
  function push(node, s, from, edge, f) {
    // 扉・ふみ板は、そこへ着いた時に必ず効く
    let { P, gate, kg, dr, b, r } = s; const t = [...s.t];
    if (node.kind === 's' || node.kind === 'm') {
      for (const p of plates) if (Math.abs(node.x - p.x) < B.w / 2 + 24 && Math.abs(node.y - p.y) < 6) t[3 + p.c] = Math.max(t[3 + p.c], p.f);
    }
    for (let m = door.n && bit(kg) > bit(dr) ? ((edge.rec && edge.rec.doors) | doorAt(node.x, node.y)) & ~dr : 0; m && bit(kg) > bit(dr); m &= m - 1) dr |= m & -m;
    let sig = 0; t.forEach((v, i) => { if (v > 0) sig |= 1 << i; });
    // 時間の床が近くに無ければ、好きなだけ待てるので、いつ来たかは区別しない
    if (beats && node.kind === 's' && !sig && !(around(node) & BIT_BEAT) && tileAt(level, Math.floor(node.x / T), Math.floor((node.y + 2) / T)) !== 'C') { b = 0; r = PHASE; }
    const key = `${node.id}|${P}|${gate}|${kg}|${dr}|${sig}|${b}|${NEAR_FLIP.includes(r) ? r : ''}`;
    let arr = byState.get(key);
    if (!arr) byState.set(key, arr = []);
    for (const l of arr) if (l.s.r >= r - 1 && l.s.t.every((v, i) => v >= t[i] - 1)) { link(from, l, edge, f); return l; }
    if (arr.length >= 4) { link(from, arr[0], edge, f); return arr[0]; }
    const l = { i: labels.length, node, s: { P, gate, kg, dr, t, b, r }, from, edge, cost: (from ? from.cost : 0) + f, next: [], goal: false };
    labels.push(l); arr.push(l); hpush(l);
    link(from, l, edge, f);
    return l;
  }
  const spend = (t, f) => t.map((v) => (v > 0 ? Math.max(0, v - f) : 0));
  // f コマあとの状態
  const later = (s, f) => { let { b, r } = s; if (beats) for (r -= f; r <= 0; r += PHASE) b ^= 1; return { ...s, t: spend(s.t, f), b, r }; };
  const ctxAt = (s) => ctxOf(onOf(s), s.gate, s.dr, s.b);
  // 玉を動かしたあとの状態。ago：動かしてから、たったコマ数
  const toggled = (s, o, ago = 0) => {
    const n = { ...s, t: [...s.t] };
    if (o.c === 3) n.gate ^= 1; else if (o.f > 0) n.t[o.c] = Math.max(1, o.f - ago); else if (n.t[o.c] > 0) n.t[o.c] = 0; else n.P ^= 1 << o.c;
    return n;
  };
  // 時間で戻る色が、これから切れていく順。どれも n の近くの物を変えないなら null
  function whenOf(s, n) {
    const at = s.t.filter((v) => v > 0 && v < Infinity);
    if (beats) for (let f = s.r; f <= LONG; f += PHASE) at.push(f);
    if (!at.length) return null;
    const c = ctxAt(s), w = [...new Set(at)].sort((a, b) => a - b).map((f) => ({ f, c: ctxAt(later(s, f)) })), i = w.findIndex((q) => (q.c.key ^ c.key) & around(n));
    return i < 0 ? null : w.slice(i);
  }
  const NEAR_FLIP = [6, 20, 36]; // 時間の床が入れかわる、これだけ前（コマ）まで待ってから跳ぶ動きも見る
  let goal = null, bellsSeen = 0, keysSeen = 0;
  function expand(l) {
    const { node: n, s } = l;
    const c = ctxAt(s), when = whenOf(s, n);
    // 足もとが消えていたら、落ちる
    if (n.kind === 's' && ground(c, n.gi, n.y, 3, 3) !== n) {
      if (c.tr.floorAt(n.x, n.y, 3, 3) != null) { // 床は有るが、体の所に固いマスが現れた：重なっているマスは、体が離れるまで現れない。歩いて出る
        for (const [a, d, f] of stepOut(c, n)) take(l, { to: a, f, rec: { keys: 0, doors: 0, goal: false, bells: 0 }, act: 'walk', d }, null);
        if (beats) push(n, later(s, s.r), l, { act: 'wait', f: s.r, beat: 'flip' }, s.r); // 両わきにも現れて出られなければ、消えるまで待つ
        return;
      }
      // 足もとは消えたが、つま先が、となりの床に残っている：落ちずに、そちらへ歩ける
      const toe = [1, -1].filter((d) => c.tr.floorAt(n.x + d * (B.w / 2 - 6), n.y, 3, 3) != null);
      if (toe.length) { for (const [a, d, f] of stepOut(c, n)) if (toe.includes(d) && f <= 8) take(l, { to: a, f, rec: { keys: 0, doors: 0, goal: false, bells: 0 }, act: 'walk', d }, null); return; }
      for (const p of [{ ax: [[999, 0]] }, { ax: [[999, 1]] }, { ax: [[999, -1]] }]) fly(c, n, p, n.x, (r) => take(l, { ...r, act: 'fall', prof: p, x0: n.x }, null), { air: true, when });
      return;
    }
    // 時間で戻るのを待つ（ばねの上・止まった風の中・きつい坂では、待てない）
    const hang = n.kind === 'p' || (n.kind === 's' && (slips(n.x, n.y) || drifts(n.x, n.y))) || (n.kind === 'a' && !c.linked(winds[n.w].link));
    const live = s.t.filter((v) => v > 0), patience = n.kind === 's' && crumbled(c, n) ? 20 : Infinity; // 崩れる床の上では、長くは待てない（0.55秒で落ちる）
    const under = plates.filter((p) => n.kind === 's' && Math.abs(n.x - p.x) < B.w / 2 + 16 && Math.abs(n.y - p.y) < 6), onPlate = under.length > 0; // 乗り続けられる所は、端すれすれを除く
    const still = onPlate ? { ...s, t: s.t.map((v, i) => (under.some((p) => 3 + p.c === i) ? Infinity : v)) } : s; // ふみ板の上に立っている間は、その色は切れない
    if (live.length && !hang) { const m = Math.min(...still.t.filter((v) => v > 0)); if (!onPlate || s.t.some((v, i) => i < 3 && v > 0)) { const t = s.t.map((v, i) => (v > 0 ? (onPlate && i >= 3 ? v : Math.max(0, v - m)) : 0)); if (m <= patience && t.some((v, i) => (v > 0) !== (s.t[i] > 0))) push(n, { ...later(s, m), t }, l, { act: 'wait', f: m }, m); } }
    // 時間の床が入れかわるのを待つ。入れかわる少し前まで待つ、も
    if (beats && !hang && around(n) & BIT_BEAT) for (const k of [0, ...NEAR_FLIP]) if (s.r > k && s.r - k <= patience && !NEAR_FLIP.includes(k && s.r)) push(n, later(s, s.r - k), l, { act: 'wait', f: s.r - k, beat: k ? 'near' : 'flip' }, s.r - k);
    const es = edgesOf(c, n);
    for (const e of es) take(l, e, when);
    if (when && es.longest >= when[0].f) for (const e of edgesOf(c, n, when)) take(l, e, null);
    const stay = onPlate ? whenOf(still, n) : when, off = (q) => { under.forEach((p) => { q.t[3 + p.c] = p.f; }); return q; };
    for (const h of es.shots) if (h.f <= patience && !(stay && stay[0].f < h.f) && (n.kind !== 's' || room(flip(c, h.o), n.x, n.y))) push(n, off(toggled(later(still, h.f), h.o, 6 + h.early + Math.max(0, 14 - h.f))), l, { act: 'shot', shot: h.act, orb: h.o, f: h.f }, h.f + 6);
  }
  // 穴に落ちた：直前の、ゆるがない地面へ戻る（そこに、いま固いマスが現れていれば、よそへ移されるので、戻れることにしない。落ちるまでに取った鍵・開けた扉・切り替えた玉は、そのまま残る）。わざと落ちる道は遅いので、かかる時間を大きく見る
  const steady = (n) => n.kind === 's' && !`=G${UNSTEADY}`.includes(tileAt(level, Math.floor(n.x / T), Math.floor((n.y + 2) / T)));
  function fell(l, s, e) {
    let a = l;
    while (a && !steady(a.node)) a = a.from;
    const c = ctxAt(later(s, 60));
    if (a && free(c, a.node.x, a.node.y)) for (const n of settle(c, a.node)) push(n, later(s, 60), l, { act: 'pit', f: 60, via: e, rec: e.rec }, 900);
  }
  // when：時間で戻る色が切れていく順（その色が関わる物が、近くにあるとき）。色が変わらないものとして計算した動き e が、時間切れをまたぐなら使えない（またぐ動きは、edgesOf の when で計算し直す）
  const REACT = 6; // 着地してから次に動くまでの間（コマ）。時間で変わる物を、着いた瞬間に続けて動く前提で「行ける」と言わない
  function take(l, e, when) {
    const s = l.s, took = e.f + (e.act === 'fly' && !e.end && e.to?.kind !== 'p' ? REACT : 0);
    if (when && when[0].f < e.f) {
      if (!['walk', 'step', 'ride', 'float'].includes(e.act)) return;
      if (e.to.kind !== 's') { // 動く床・風：止まらず、体の入る所へ着くときだけ
        const c1 = ctxAt(later(s, e.f)), link = e.to.kind === 'm' ? movers[e.to.m].o.link : e.to.kind === 'a' ? winds[e.to.w].link : '';
        if (e.act !== 'walk' && (!c1.linked(link) || !free(c1, e.to.x, e.to.y))) return;
      }
    }
    let n = { ...later(s, took), kg: s.kg | e.rec.keys };
    if (e.hits && e.hits.length) { const o = orbs[e.hits[0].i]; const ago = took - e.hits[0].soon; if (o.f > 0 && (s.t[o.c] > 0 || ago >= o.f)) return; n = toggled(n, o, ago); }
    bellsSeen |= e.rec.bells; keysSeen |= e.rec.keys;
    if (e.end) { l.goal = true; if (opt.trace) (l.ends ||= []).push(e); if (!goal || l.cost + e.f < goal.cost) goal = { cost: l.cost + e.f, label: l, edge: e }; return; }
    if (e.pit) { fell(l, n, e); return; }
    const q = push(e.to, n, l, e, took);
    if (e.rec.goal) { q.goal = true; if (opt.trace) (l.ends ||= []).push(e); if (!goal || q.cost < goal.cost) goal = { cost: q.cost, label: l, edge: e }; }
  }

  // stage-bound.js へ渡す、いまの状態
  const stateOf = (l) => { const { P, t, gate, kg, dr } = l.s; let any = 0; t.forEach((v, i) => { if (v > 0) any |= 1 << (i % 3); }); return { on: P, any, gate, doors: dr, keys: bit(kg) > bit(dr) }; };

  let done = false, cut = false;
  if (!start) done = true;
  else {
    const c = ctxOf(0, 0, 0); let any = false;
    for (const gi of near(start.x)) { for (const a of [ground(c, gi, start.y, 20, 900)].filter(Boolean).flatMap((n) => settle(c, n))) { const rec = { keys: 0, doors: 0, goal: false, bells: 0 }; touch(rec, a.x, a.y); push(a, { P: 0, gate: 0, kg: rec.keys, dr: 0, t: [0, 0, 0, 0, 0, 0], b: 0, r: PHASE }, null, { act: 'start' }, 0); any = true; } }
    if (!any) done = true;
  }

  return {
    get done() { return done; }, get goal() { return goal; }, get cut() { return cut; }, get count() { return labels.length; },
    labels, orbs, movers, winds, springs, keys, warps, plates, doors: door, near,
    // 1つの動きを、もう一度たどって、通る点を返す（自動で通す道具用）
    trace(s, n, e) {
      const log = [], c = ctxAt(s), h = e.hits && e.hits[0], init = { log, when: h ? [{ f: h.at, c: flip(c, orbs[h.i]) }] : whenOf(s, n) };
      if (e.act === 'crumble') { init.air = true; init.tr = crumbled(c, n); } else if (n.kind === 'a') { init.air = true; init.vy = M.WIND_UP; } else if (n.kind === 'p') { init.air = true; init.vy = -M.SPRING; } else if (e.act === 'fall' || e.prof.drop || (n.kind === 'm' && !e.prof.jump)) init.air = true;
      fly(c, n, e.prof, e.x0, () => {}, init);
      return log;
    },
    // ms ミリ秒ぶん進める。終わったら true
    step(ms = 12, stopAtGoal = false) {
      const t0 = performance.now();
      while (!done) {
        if (!heap.length) { done = true; break; }
        if (stopAtGoal && goal && heap[0].cost >= goal.cost) { done = true; break; }
        if (labels.length > maxLabels) { done = true; cut = true; break; }
        expand(hpop());
        if (performance.now() - t0 > ms) break;
      }
      return done;
    },
    // ゴールまでの手順
    path() {
      if (!goal) return null;
      const r = [{ ...goal.edge, from: goal.label.node, last: true }];
      for (let l = goal.label; l.from; l = l.from) r.push({ ...l.edge, to: l.node, from: l.from.node, state: l.s });
      return r.reverse();
    },
    report() {
      const reach = labels.reduce((m, l) => Math.max(m, l.node.x), 0) / T;
      let near = null, nd = Infinity;
      if (!goal) for (const l of labels) for (const q of goalsAt) { const d = Math.hypot(l.node.x - q.x, l.node.y - q.y); if (d < nd) { nd = d; near = [Math.floor(l.node.x / T), Math.ceil(l.node.y / T - 0.01) - 1]; } }
      const res = { ok: !!goal, cut, near, sec: goal ? Math.round(goal.cost / 60) : null, states: labels.length, right: Math.round(reach), traps: [], cells: [...new Set(labels.map((l) => `${Math.floor(l.node.x / T)},${Math.ceil(l.node.y / T - 0.01) - 1}`))], missed: { bells: [], keys: [] } };
      bells.forEach((b, i) => { if (!(bellsSeen & (1 << Math.min(30, i)))) res.missed.bells.push([b.e.x, b.e.y]); });
      keys.forEach((k, i) => { if (!(keysSeen & (1 << i))) res.missed.keys.push([Math.floor(k.x / T), Math.floor(k.y / T)]); });
      if (goal && !cut) {
        // どの状態からも、ゴールへ行けるか（逆向きにたどる）
        const back = labels.map(() => []);
        for (const l of labels) for (const j of l.next) back[j].push(l.i);
        const okv = new Uint8Array(labels.length), q = [];
        for (const l of labels) if (l.goal) { okv[l.i] = 1; q.push(l.i); }
        while (q.length) for (const j of back[q.pop()]) if (!okv[j]) { okv[j] = 1; q.push(j); }
        // まとまりごとに1つだけ出す
        const seen = [];
        for (const l of labels) {
          if (okv[l.i]) continue;
          const x = Math.floor(l.node.x / T), y = Math.round(l.node.y / T) - 1;
          const g = seen.find((s) => Math.abs(s.x - x) < 14 && Math.abs(s.y - y) < 10);
          const t = g || { x, y, n: 0, on: onOf(l.s), gate: l.s.gate, keys: bit(l.s.kg) - bit(l.s.dr), from: [] };
          t.n += 1; if (!g) seen.push(t);
          // 言い切れるかを確かめる元（状態のちがう物を、4つまで）
          const st = stateOf(l), k = JSON.stringify(st);
          if (t.from.length < 4 && !t.from.some((q) => q.k === k)) { let a = l; while (a && !steady(a.node)) a = a.from; t.from.push({ k, st, seeds: [l.node, a && a.node].filter(Boolean).map((v) => [v.x, v.y, v.kind === 'p' ? -M.SPRING : undefined]) }); }
        }
        res.traps = seen.sort((a, b) => b.n - a.n).slice(0, 8);
      }
      return res;
    },
  };
}

// 言い切れないときの断り
const UNSURE = '行けないとは言い切れないので、遊んで確かめる';

// 検査ひととおり。raw：受け取ったままのデータ（形の間違いも見る。省ける）。
// yieldMs：この長さごとに、ほかの処理へゆずる（画面を止めない）。limitMs：1回の調べ物の上限（行けるかを探すのに、これだけ。行けないと確かめるのに、その4分の1ずつ）
export async function checkStage(level, { raw = null, yieldMs = 0, limitMs = 60000, double = false, reach = true, still = null, maxLabels = undefined } = {}) {
  const items = [...(raw ? lintRaw(raw) : []), ...lintLevel(level)];
  const res = { items, reach: null, notes: REACH_NOTES };
  const hasEnd = level.ents.some((e) => e.t === 'goal' || e.t.startsWith('boss'));
  if (!reach || !level.ents.some((e) => e.t === 'start') || !hasEnd) return res;
  const locks = Math.max(level.ents.filter((e) => e.t === 'key').length, groups(level).n);
  if (locks > MAX_LOCKS) { items.push({ lv: 'warn', text: `鍵か扉が ${locks} あって多すぎるので、ゴールまで行けるかは調べられない（${MAX_LOCKS} まで）` }); return res; }
  // 途中で打ち切ったら、まだ見ていない所を「行き着けない」「詰み」と言わない
  const part = (R) => (R.timeout || R.cut ? { ...R, traps: [], missed: { bells: [], keys: [] } } : R);
  let stop = false; // 途中でやめた
  const spin = async (r, limit) => { // 終わったら true、時間切れなら false
    const t0 = performance.now();
    while (!r.step(yieldMs || 1000)) {
      if (still && !still()) { stop = true; return false; }
      if (performance.now() - t0 > limit) return false;
      if (yieldMs) await new Promise((ok) => setTimeout(ok, 0));
    }
    return true;
  };
  const run = async (opt) => { const r = createReach(level, { ...opt, maxLabels }), ok = await spin(r, limitMs); return stop ? null : part(ok ? r.report() : { ...r.report(), timeout: true }); };
  // 本物より必ず甘い動きでも届かないか（stage-bound.js）。届かないと確かめられたときだけ、結果を返す。確かめきれなければ null
  const door = groups(level), at = level.ents.find((e) => e.t === 'start');
  const first = { st: { on: 0, any: 0, gate: 0, doors: 0, keys: false }, seeds: [[(at.x + 0.5) * T, SLOPES[tileAt(level, at.x, at.y)] ? at.y * T : (at.y + 1) * T]] };
  const goalOnly = level.ents.some((e) => e.t === 'goal'); // ボスは動くので、ボスだけのステージは、行けないと言い切らない
  const bound = async (from, opt) => { const b = createBound(level, { ...from, ...opt, door, maxLocks: MAX_LOCKS }); return (await spin(b, limitMs / 4)) && b.cells ? b.out : null; };
  const cannot = async (from, two) => { if (!goalOnly) return false; const o = await bound(from, { double: two }); return !!o && !o.goal && !o.lost; };

  res.reach = await run({ double });
  if (!res.reach) return res;
  const R = res.reach, says = (lv, text, x, y) => items.push({ lv, text, x, y }), cutOff = R.timeout || R.cut;
  if (R.ok) says('ok', `ゴールまで行ける（二段跳び${double ? 'あり' : 'なし'}・いちばん大きいキャラの体で。最短およそ ${R.sec} 秒）`);
  else {
    const no = await cannot(first, double); if (stop) return res;
    if (cutOff && !no) says('warn', '途中で打ち切った（広すぎるか、しかけの組み合わせが多い）。ゴールにいちばん近づけたのは、しるしの所', ...(R.near || []));
    else {
      const two = double ? null : await run({ double: true }); if (stop) return res;
      const no2 = two && !two.ok ? await cannot(first, true) : no; if (stop) return res;
      if (two && two.ok) { res.reachDouble = two; says('warn', no ? '二段跳びを覚えていないと、ゴールまで行けない' : `二段跳びなしで行く道を、見つけられなかった（二段跳びありなら行ける）。${UNSURE}`, ...(no ? [] : R.near || [])); }
      else if (no2) says('error', 'ゴールまで行けない（走りとジャンプだけでは）。ゴールにいちばん近づけたのは、しるしの所', ...((two || R).near || []));
      else if (two && (two.timeout || two.cut)) says('warn', `${no ? '二段跳びなしでは、ゴールまで行けない' : '二段跳びなしで行く道を、見つけられなかった'}。二段跳びありで行けるかは、途中で打ち切ったので分からない`, ...(two.near || []));
      else says('warn', `ゴールまでの道を、見つけられなかった${no && !double ? '（二段跳びなしでは行けない）' : ''}。${UNSURE}。ゴールにいちばん近づけたのは、しるしの所`, ...((two || R).near || []));
    }
  }
  if (R.ok && cutOff) says('warn', '途中で打ち切ったので、詰みと、行き着けない鐘・鍵があるかは調べきれていない');
  for (const t of R.traps) {
    const how = `${t.on ? `。色：${COLOR_KEYS.filter((_, i) => t.on & (1 << i)).map((c) => COLORS[c].name).join('・')}が入` : ''}${t.gate ? '。門が開いているとき' : ''}`;
    t.sure = false;
    for (const from of t.from) { if (await cannot(from, double)) { t.sure = true; break; } if (stop) return res; }
    delete t.from;
    if (t.sure) says('error', `ここまで来ると、もうゴールへ行けないことがある（詰み）${how}`, t.x, t.y);
    else says('warn', `ここから先へ進む道を、見つけられなかった（詰みかもしれない）${how}。${UNSURE}`, t.x, t.y);
  }
  if (R.ok && R.missed.bells.length + R.missed.keys.length) {
    const o = await bound(first, { double, all: true }); if (stop) return res;
    for (const [kind, ent, name] of [['bells', 'checkpoint', '中間の鐘'], ['keys', 'key', '鍵']]) for (const [x, y] of R.missed[kind]) {
      const i = level.ents.filter((e) => e.t === ent).findIndex((e) => e.x === x && e.y === y);
      if (o && !o.lost && !o[kind].has(i)) says('warn', `行き着けない${name}`, x, y); else says('warn', `行き着く道を見つけられなかった${name}。${UNSURE}`, x, y);
    }
  }
  return res;
}
