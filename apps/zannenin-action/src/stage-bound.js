// ステージの検査：「行けない」と言い切れるかを確かめる計算（2026-12-25 追加）。画面に頼らない計算だけ。
//
// 検査（stage-check.js の createReach）は、見本の動きで行ける所を広げる。だから「行ける」は言い切れるが、道が見つからないだけでは「行けない」とは言えない
// （見本に無い動き・間合いで、行けるかもしれない）。ここでは逆に、本物の自機より必ず甘い動きで行ける所を広げる。それでも届かなければ、「行けない」と言い切れる。
//
// 甘くしてある所（どれも、本物でできる事を必ず含む。ここを直すときは、この向きを守る）：
// - 位置は、横およそ9px・縦8px の点。本物の自機が居られる所は、横はいちばん近い点、縦はすぐ上の点（8px きざみに切り上げ）が、必ず「行けた」に入る
// - 横は、いつでも、どちらへも、いちばん速い速さで動ける（加速を待たない。横向きの風・坂〔しゃがんですべる速さの上限。slopes.js の SLIDE〕があるステージは、その分も足す）
// - 縦は、いちばん上向きの勢いだけを覚える（それより下向きの勢い・早く落ちる動きは、全部できることにする）
// - 体は、足もとの真ん中の1列と、いちばん低いキャラの背の高さだけで、壁に当たるかを見る
// - 坂・崩れる床・壊せるブロック・時間の床は、通り抜けられるし、乗れる。動く床は、通り道のどこにでも居る。トゲは、踏んで跳べる
// - 色・門・鍵の扉は、いまの状態から始める。その色の玉に弾が届きうる（壁は無いものとする）・ふみ板を踏みうる・鍵に触れうるなら、有るとも無いとも見る
// 数えない物（言い切る文に、その断りを付ける）：ダッシュ・空中ダッシュ・技・必殺技・ふわり降下・敵に当たって飛ばされる勢い
import { tileAt, ENT_DEFS } from './level.js';
import { SLOPES, UNSTEADY, COMEBACK, COLOR_KEYS, isColorTile, moverAt, moverSec } from './stage-parts.js';
import { slideKind } from './slopes.js';

const T = 64, SY = 8, FR = 5;           // 縦の点の間（px）、1回に進めるコマ数
const G5 = 2700 * FR / 60, VMAX = 1300; // 1回で増える落ちる速さ、落ちる速さの上限
// 1回（5コマ）で、上がる・落ちる長さ（点の数。いつも上向きに丸める。1回の途中で少しだけ高い所を通る分〔2pxまで〕は、丸めた余りに収まる）。はじめの速さ v のとき、コマごとに 45 ずつ足しながら動く
const rowsOf = (v) => Math.floor(Math.min(v / 12 + 11.25, VMAX / 12) / SY);
const DOWN = Math.ceil(VMAX / 12 / SY);
// いちばん速い・高いキャラの数字（stage-check.test.mjs が、いまのキャラを超えていないかを見る）
export const LOOSE = { run: 1.08, jump: 1.06, bodyW: 42, bodyH: 113, shot: 1100, footW: 46 };
const VX = 380 * LOOSE.run, JUMP = 930 * LOOSE.jump, DJUMP = 820 * LOOSE.jump, SPRING = 1420;
const NONE = 32767;

// seeds：[x, y, はじめの勢い]。st：{ on, any, gate, doors, kg }（on：入の色、any：どちらとも見る色、gate：門が開いているか、doors：開いた扉、keys：使える鍵があるか）
// door：つながった扉の番号（stage-check.js の groups）。double：二段跳びあり。all：ゴールに届いても、鐘・鍵を全部見るまで続ける
export function createBound(level, { seeds, st, door, maxLocks, double = false, all = false }) {
  const W = level.w, ents = level.ents, list = (t) => ents.filter((e) => e.t === t);
  const has = (f) => level.tiles.some((r) => r.some(f)), side = list('wind').some((e) => e.dir !== 'up');
  // 坂があれば、すべっていちばん速くなれる速さまで（跳んでも、その速さが乗る）
  const slick = has((c) => c === '~'), slideTop = Math.max(0, ...[...new Set(level.tiles.flat())].filter((c) => SLOPES[c]).map((c) => slideKind(SLOPES[c][0] - SLOPES[c][1], slick).max));
  const vx = Math.max(VX, slideTop) + (side ? 260 : 0);
  const D = vx * FR / 60, K = Math.ceil(D / 9), S = D / K, HALF = S / 2;     // S：横の点の間。1回で K 個ぶん動ける
  const footY = (e) => { const s = SLOPES[tileAt(level, e.x, e.y)]; return s ? (e.y + 1) * T - T * (s[0] + s[1]) / 2 : (e.y + 1) * T; };
  const winds = list('wind').map((e) => {
    const y = footY(e), len = e.len * T, wid = e.wid * T, x0 = e.x * T;
    return { e, ...(e.dir === 'up' ? { x: x0, y: y - len, w: wid, h: len } : { x: e.dir === 'right' ? x0 : x0 + T - len, y: y - wid, w: len, h: wid }) };
  });
  const TOP = 12 * T + Math.ceil(Math.max(0, ...winds.map((q) => -q.y)) / T) * T; // ステージの上の、何も無い所
  const nx = Math.floor(W * T / S) + 1, ny = (TOP + level.h * T) / SY + 30, N = nx * ny;
  const colX = (i) => i * S, rowY = (j) => j * SY - TOP, tx = new Int16Array(nx);
  for (let i = 0; i < nx; i += 1) tx[i] = Math.min(W - 1, Math.floor(colX(i) / T));

  // ---- いまの、マスの見かた：1＝必ず有る（通れない）、2＝有ることも無いこともある（通れるし、乗れる）、0＝無い ----
  let on = st.on, any = st.any, gate = st.gate ? 2 : 1, keyed = !!st.keys;
  if (ents.some((e) => ENT_DEFS[e.t].group === 'enemy' || e.t.startsWith('boss'))) for (const e of list('plate')) any |= 1 << COLOR_KEYS.indexOf(e.color); // 敵も、ふみ板を踏む
  function kind(x, y) {
    if (x < 0 || x >= W) return 1;
    const ch = tileAt(level, x, y);
    if (ch === '.' || ch === '^') return 0;
    if (ch === '#' || ch === '~') return 1;
    if (ch === 'G') return gate;
    if (ch === 'K') return keyed ? 2 : st.doors & (1 << Math.min(maxLocks - 1, door.id.get(x + y * W))) ? 0 : 1;
    if (isColorTile(ch)) { const b = 1 << COLOR_KEYS.indexOf(ch.toLowerCase()); return any & b ? 2 : (ch === ch.toLowerCase()) !== !!(on & b) ? 1 : 0; }
    return 2; // 坂・崩れる床・壊せるブロック・すり抜け床・時間の床
  }
  const slope = (x, y) => !!SLOPES[tileAt(level, x, y)];
  // 縦の点ごとに、体が重なるマスの行。坂のとなりの固いマスは、足もとの分（28px）だけ重なってよい（坂から続く平地へ上がる途中）
  let open = null, stand = null, shut = null; // shut：左上からその点までの、通れない点の数（四角の中に壁が無いかを、すぐ見るため）
  function build() {
    const wall = [], soft = []; // 行 -1 〜 h+1
    const k = Array.from({ length: level.h }, (_, y) => Array.from({ length: W }, (_, x) => kind(x, y)));
    for (let y = 0; y < level.h; y += 1) for (let x = 0; x < W; x += 1) {
      wall[x + y * W] = k[y][x] === 1;
      soft[x + y * W] = k[y][x] === 1 && [-1, 0, 1].some((a) => slope(x + a, y) || slope(x + a, y - 1) || slope(x + a, y + 1));
    }
    open = new Uint8Array(N); stand = new Uint8Array(N);
    for (let j = 0; j < ny; j += 1) {
      const y = rowY(j), y0 = Math.floor((y - LOOSE.bodyH + 10) / T), y1 = Math.floor((y - 0.01) / T), ys = Math.floor((y - 28.01) / T);
      for (let i = 0; i < nx; i += 1) {
        let ok = 1;
        for (let r = Math.max(0, y0); ok && r <= Math.min(level.h - 1, y1); r += 1) if (wall[tx[i] + r * W] && !(r > ys && soft[tx[i] + r * W])) ok = 0;
        open[i + j * nx] = ok;
      }
    }
    shut = new Int32Array((nx + 1) * (ny + 1));
    for (let j = 0; j < ny; j += 1) for (let i = 0, sum = 0; i < nx; i += 1) { sum += open[i + j * nx] ? 0 : 1; shut[i + 1 + (j + 1) * (nx + 1)] = shut[i + 1 + j * (nx + 1)] + sum; }
    // 立てる所（1：床の上の面、2：坂の近く・トゲ）。上が固いマスの面には、体が入らないので立てない
    const mark = (x0, x1, y0, y1, v) => { for (let j = Math.max(0, Math.ceil((y0 + TOP) / SY)); j <= Math.min(ny - 1, Math.floor((y1 + TOP) / SY)); j += 1) for (let i = Math.max(0, Math.ceil((x0 - HALF) / S)); i <= Math.min(nx - 1, Math.floor((x1 + HALF) / S)); i += 1) stand[i + j * nx] |= v; };
    const F = LOOSE.footW / 2;
    for (let y = 0; y < level.h; y += 1) for (let x = 0; x < W; x += 1) {
      if (slope(x, y)) mark(x * T - F, (x + 1) * T + F, y * T - 20, (y + 1) * T + 20, 2);
      else if (tileAt(level, x, y) === '^') mark(x * T, (x + 1) * T, y * T - 4, (y + 1) * T + 4, 2);
      else if (k[y][x] && !(y && k[y - 1][x] === 1)) mark(x * T - F, (x + 1) * T + F, y * T, y * T, 1);
    }
  }

  // ---- 触れると何かが起きる所 ----
  const near = new Map(), out = { goal: false, lost: false, bells: new Set(), keys: new Set() };
  const zone = (x0, x1, y0, y1, f) => { for (let j = Math.max(0, Math.floor((y0 + TOP) / SY)); j <= Math.min(ny - 1, Math.ceil((y1 + TOP) / SY)); j += 1) for (let i = Math.max(0, Math.floor((x0 - HALF) / S)); i <= Math.min(nx - 1, Math.ceil((x1 + HALF) / S)); i += 1) { const c = i + j * nx; let a = near.get(c); if (!a) near.set(c, a = []); a.push(f); } };
  const loosen = (bit) => { if (!(any & bit)) { any |= bit; dirty = true; } };
  let dirty = false;
  const pt = (e) => [(e.x + 0.5) * T, footY(e)];
  for (const e of list('goal')) { const [x, y] = pt(e); zone(x - 46, x + 46, y - 150, y + 150, () => { out.goal = true; }); }
  list('checkpoint').forEach((e, i) => { const [x, y] = pt(e); zone(x - 60, x + 60, y - 170, y + 100, () => { out.bells.add(i); }); });
  list('key').forEach((e, i) => { const x = (e.x + 0.5) * T, y = (e.y + 0.5) * T; zone(x - 47, x + 47, y - 20, y + 190, () => { out.keys.add(i); if (!keyed) { keyed = true; dirty = true; } }); });
  for (const e of list('plate')) { const [x, y] = pt(e), b = 1 << COLOR_KEYS.indexOf(e.color); zone(x - 48, x + 48, y - 30, y + 30, () => loosen(b)); }
  for (const e of list('spring')) { const [x, y] = pt(e); zone(x - 32, x + 32, y - 44, y + 4, (c) => put(c, 1, -SPRING)); }
  for (const e of list('geyser')) { const [x, y] = pt(e); zone(x - 44, x + 44, y - 50 - 3 * T, y + 180, (c, l) => put(c, l, -450)); }
  for (const q of winds) if (q.e.dir === 'up') zone(q.x, q.x + q.w, q.y, q.y + q.h + 84, (c, l) => put(c, l, -519)); // 風の中では、5コマで32pxずつ上がる
  const warps = list('warp').map((e) => ({ e, p: pt(e) }));
  for (const a of warps) for (const b of warps) if (a !== b && a.e.id === b.e.id) zone(a.p[0] - 34, a.p[0] + 34, a.p[1] - 110, a.p[1] + 12, (c, l, v) => { if (!seed(b.p[0], b.p[1] + Math.min(0, rowY(Math.floor(c / nx)) - a.p[1]), v, l)) out.lost = true; }); // 出口が壁の中：どこへ押し出されるか分からない
  // 弾・打撃が届きうる玉（壁は無いものとして、まっすぐの距離だけで見る）
  const orbs = list('orb').map((e) => ({ x: (e.x + 0.5) * T, y: (e.y + 0.5) * T, r: e.by === 'hit' ? 420 : LOOSE.shot + 200, b: 1 << COLOR_KEYS.indexOf(e.color) }));
  for (const e of [...list('switch'), ...list('inkpost')]) orbs.push({ x: (e.x + 0.5) * T, y: footY(e) - 60, r: LOOSE.shot + 200, b: 8 });
  const tiles = new Uint8Array(W * (level.h + 40));
  function seeTile(i, j) {
    const y = Math.floor(rowY(j) / T), k = tx[i] + (y + 30) * W;
    if (y + 30 < 0 || tiles[k]) return;
    tiles[k] = 1;
    for (const o of orbs) if (Math.hypot((tx[i] + 0.5) * T - o.x, (y - 0.5) * T - o.y) < o.r) { if (o.b < 8) loosen(o.b); else if (gate !== 2) { gate = 2; dirty = true; } }
  }
  // 動く床：1か所にでも乗れたら、通り道のどこにでも乗れる
  const rides = [];
  for (const e of ents) {
    let o = null;
    if (e.t === 'mover') o = { ...e, T, sec: moverSec(e), x0: (e.x + e.wid / 2) * T, y0: e.y * T };
    else if (e.t === 'lift' || e.t === 'liftv') { const n = Math.max(-12, Math.min(12, parseInt(e.dist, 10) || 0)); o = { T, mode: 'swing', wid: 3, dx: e.t === 'lift' ? n : 0, dy: e.t === 'liftv' ? n : 0, x0: (e.x + 1.5) * T, y0: e.y * T }; }
    if (!o) continue;
    const len = Math.hypot(o.dx, o.dy) * T * (o.mode.startsWith('circle') ? Math.PI * 2 : 1), n = Math.max(1, Math.ceil(len / 24)), r = { on: false, at: Array.from({ length: n + 1 }, (_, i) => moverAt(o, i / n)), hw: (T * o.wid - 10) / 2 + LOOSE.footW / 2 };
    rides.push(r);
    for (const [x, y] of r.at) zone(x - r.hw, x + r.hw, y - 24, y + 24, () => { if (r.on) return; r.on = true; for (const [ax, ay] of r.at) { for (let a = -r.hw; a <= r.hw + S; a += S) for (let b = -16; b <= 16; b += SY) seed(ax + a, ay + b, -JUMP, 1); if ([-24, 0, 24].some((b) => shaky(ax, ay + b) || lid(ax, ay + b))) safe(ax); } });
  }
  // 穴に落ちると、最後に立っていた所へ戻される。ただし、そこの足もとの真ん中が固くないとき（床の端に立っていた・その床が消えた）と、体の所に固いマスが現れているときは、近い列から順に、上から探した地面へ移される（play/ground.js の safeSpot）。
  // 選ばれるのは、体の所に何も無く、あとから現れる物も無い地面。それがどこにも無いときだけ、ほかの地面。だから、まちがいなく選ばれる地面（sure）に当たるまでの、全部の地面を数える
  // 体の所：足もとの上3マスぶん（どのキャラの背も、これより低い。stage-check.test.mjs が見る）
  const safeDone = new Set(), chAt = (x, y) => tileAt(level, x, y);
  function safe(x) {
    const c = Math.max(0, Math.min(W - 1, Math.floor(x / T)));
    if (safeDone.has(c)) return;
    safeDone.add(c);
    let stuck = false;
    for (let d = 0; d < W; d += 1) {
      let sure = false;
      for (const q of d ? [c - d, c + d] : [c]) if (q >= 0 && q < W) for (let y = 1; y < level.h; y += 1) {
        const ch = chAt(q, y), up = chAt(q, y - 1);
        if (!'#~GB'.includes(ch) || '#~'.includes(up)) continue;
        const top = SLOPES[up], ok = seed((q + 0.5) * T, y * T - (top ? T * (top[0] + top[1]) / 2 : 0), -JUMP, 1);
        if (!ok) stuck = true;
        if ('#~'.includes(ch) && bodyRows((q + 0.5) * T, y * T - (top ? T * (top[0] + top[1]) / 2 : 0), (a, b) => !'.=^'.includes(chAt(a, b)) && !slope(a, b))) { sure = true; break; }
      }
      if (sure) return;
    }
    if (stuck) out.lost = true; // 頭が天井に埋まる所しか無いかもしれない：どこへ押し出されるか分からない
  }
  // (x, y) に立つ体の所（真ん中の1列）に、bad なマスが1つも無いか
  function bodyRows(x, y, bad) { const q = Math.floor(x / T); for (let r = Math.floor((y - 3 * T + 1) / T); r < Math.floor((y + 2) / T); r += 1) if (bad(q, r)) return false; return true; }
  // (x, y) に立ったあとで、体の所に、固いマスが現れうるか
  const lid = (x, y) => [-HALF, HALF].some((a) => !bodyRows(Math.max(0, Math.min(W * T - 1, x + a)), y, (q, r) => COMEBACK.includes(chAt(q, r)) && kind(q, r) === 2));
  // (x, y) に立ったあとで穴に落ちると、よそへ移されうるか
  function shaky(x, y) {
    const r = Math.floor((y + 2) / T), cols = [-HALF, HALF].map((a) => Math.floor((x + a) / T));
    return cols.some((q) => q >= 0 && q < W && '.^GB'.includes(chAt(q, r))) && [-1, 0, 1].some((a) => !'.=^'.includes(chAt(Math.floor(x / T) + a, r)));
  }

  // ---- 広げる ----
  const V = [new Int16Array(N).fill(NONE), new Int16Array(N).fill(NONE)]; // [二段跳びを使ったあと, まだ使える]。その点での、いちばん上向きの勢い
  const wait = [new Uint8Array(N), new Uint8Array(N)], B0 = -1500, BW = 60, heap = Array.from({ length: Math.ceil((VMAX - B0) / BW) + 1 }, () => []); // 勢いの順に進める
  let low = heap.length, left = 0;
  function put(c, l, v) {
    if (!double) l = 0;
    v = Math.min(VMAX, Math.floor(v));
    if (!open[c] || V[l][c] <= v) return;
    V[l][c] = v;
    const h = Math.floor((v - B0) / BW);
    heap[h].push(c * 2 + l); left += 1; wait[l][c] = 1; if (h < low) low = h;
    touch(c, l, v);
  }
  // (x, y) に居ることにする。y が8pxきざみからずれているときは、上下2つの点
  function seed(x, y, v, l = 1) {
    const i = Math.max(0, Math.min(nx - 1, Math.round(x / S))), j = Math.floor((y + TOP + 0.02) / SY);
    let ok = false;
    for (const b of Math.abs(rowY(j) - y) < 0.05 ? [0] : [0, 1]) if (j + b >= 0 && j + b < ny) { ok ||= !!open[i + (j + b) * nx]; put(i + (j + b) * nx, l, v); }
    return ok; // 体が入る所なら true
  }
  // その点に来たときに起きる事
  const COY = Math.ceil(6 * vx / 60 / S);
  function touch(c, l, v) {
    const i = c % nx, j = (c - i) / nx;
    if (stand[c] && !(V[1][c] <= -JUMP || (!double && V[0][c] <= -JUMP))) put(c, 1, -JUMP);
    if (orbs.length) seeTile(i, j);
    const z = near.get(c); if (z) for (const f of z) f(c, l, v);
    if (double && l === 1) put(c, 0, -DJUMP); // 空中で、もう1回
  }
  // 床の上の点：端から出て少しの間（0.09秒）は、まだ跳べる
  function edge(c) {
    const i = c % nx, j = (c - i) / nx;
    for (let a = Math.max(0, i - COY); a <= Math.min(nx - 1, i + COY); a += 1) for (let b = j; b <= Math.min(ny - 1, j + 2); b += 1) put(a + b * nx, 1, -JUMP);
    const x = colX(i), y = rowY(j), q = tx[i], r = Math.floor(y / T);
    if ((stand[c] & 1 && (shaky(x, y) || lid(x, y))) || (stand[c] & 2 && (lid(x, y - 20) || lid(x, y + 20))) || (stand[c] & 2 && (slope(q, r) || slope(q, r - 1)) && !'#~'.includes(chAt(q, slope(q, r) ? r + 1 : r)))) safe(x);
  }
  const R = 2 * K + 1, box = new Uint8Array(R * 64), stack = new Int32Array(R * 64);
  function grow(c, l) {
    const v = V[l][c], i = c % nx, j = (c - i) / nx, d = rowsOf(v), up = Math.min(d, 0), v2 = Math.min(VMAX, v + G5), n = DOWN - up + 1;
    if (stand[c]) edge(c);
    // 通れる点をたどって、1回で動ける四角の中へ広げる。落ちる長さ（d）より上の点は、通り道としてだけ見る（着地・触れるのはよい。そのまま浮いてはいられない）
    const x0 = Math.max(0, i - K), x1 = Math.min(nx - 1, i + K), y0 = Math.max(0, j + up), y1 = Math.min(ny - 1, j + DOWN), q0 = nx + 1;
    if (shut[x1 + 1 + (y1 + 1) * q0] - shut[x0 + (y1 + 1) * q0] - shut[x1 + 1 + y0 * q0] + shut[x0 + y0 * q0] === 0) { // 壁が無い
      const A = V[l], B = seen[l];
      for (let y = y0; y <= y1; y += 1) for (let e = x0 + y * nx, z = x1 + y * nx; e <= z; e += 1) if (y - j >= d) { if (A[e] > v2) put(e, l, v2); } else if (A[e] > v2 && B[e] > v2) touchPart(e, l, v2);
      return;
    }
    box.fill(0, 0, R * n); let k = 1; stack[0] = K + (0 - up) * R; box[stack[0]] = 1;
    while (k) {
      const q = stack[k -= 1], a = q % R, b = (q - a) / R, x = i + a - K, y = j + b + up, e = x + y * nx;
      if (b + up >= d) put(e, l, v2); else if (V[l][e] > v2) touchPart(e, l, v2);
      for (let db = -1; db <= 1; db += 1) for (let da = -1; da <= 1; da += 1) {
        const a2 = a + da, b2 = b + db, x2 = x + da, y2 = y + db;
        if (a2 < 0 || a2 >= R || b2 < 0 || b2 >= n || x2 < 0 || x2 >= nx || y2 < 0 || y2 >= ny) continue;
        const q2 = a2 + b2 * R;
        if (box[q2] || !open[x2 + y2 * nx]) continue;
        box[q2] = 1; stack[k] = q2; k += 1;
      }
    }
  }
  // 1回の途中で通る点：着地・触れることだけを見る（勢いは覚えない）
  const seen = [new Int16Array(N).fill(NONE), new Int16Array(N).fill(NONE)];
  function touchPart(e, l, v) { if (seen[l][e] <= v) return; seen[l][e] = v; touch(e, l, v); }

  build();
  for (const [x, y, v] of seeds) seed(x, y, v ?? -JUMP, 1);
  let done = false;
  return {
    get done() { return done; }, out,
    get cells() { let n = 0; for (let c = 0; c < N; c += 1) if (V[0][c] < NONE || V[1][c] < NONE) n += 1; return n; },
    // その場所（px）へ、行けたことになっているか（確かめ用）
    at(x, y) { const i = Math.round(x / S), j = Math.floor((y + TOP + 0.02) / SY); if (i < 0 || i >= nx || j < 0 || j >= ny) return true; const c = i + j * nx; return [...V, ...seen].some((a) => a[c] < NONE); },
    step(ms = 12) {
      const t0 = performance.now();
      for (let n = 1; !done; n += 1) {
        if (out.goal && !all) { done = true; break; }
        if (!left) {
          if (!dirty) { done = true; break; }
          // 色・門・扉の見かたがゆるんだ：これまでに行けた点から、もう一度広げる
          dirty = false; build(); safeDone.clear(); for (const r of rides) r.on = false; seen[0].fill(NONE); seen[1].fill(NONE);
          for (const l of [0, 1]) for (let c = 0; c < N; c += 1) if (V[l][c] < NONE) { const h = Math.floor((V[l][c] - B0) / BW); heap[h].push(c * 2 + l); left += 1; wait[l][c] = 1; if (h < low) low = h; touch(c, l, V[l][c]); }
          continue;
        }
        while (!heap[low].length) low += 1;
        const q = heap[low].pop(), l = q & 1, c = q >> 1; left -= 1;
        if (!wait[l][c]) continue;
        wait[l][c] = 0;
        grow(c, l);
        if (!(n & 255) && performance.now() - t0 > ms) break;
      }
      return done;
    },
  };
}
