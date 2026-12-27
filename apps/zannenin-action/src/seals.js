// かくし収集物「金の印」（名前は仮）。ものがたりの話ごとに3つ。
// 置き場所は、ステージの形から決める（同じステージなら毎回同じ場所）。話を足しても、自動で付く。
import { TILE } from './level.js';
import { SLOPES } from './stage-parts.js';

const T = TILE;
const FLOOR = '#=~BC'; // 立てる床
export const SEALS_PER_STAGE = 3;
export const SEAL_UP = 3.7;

// 二段跳びなどを覚えていなくても歩いて行ける足場を、ざっくり調べる（壁やしかけの細かい所は見ない、めやす）。
// 立てるマス（床のマスの座標）から、横5マス以内・上は2マスまで・下はどこまでも、を「行ける」とする。
// 動く床は通り道のマスを足場として数え、ばねのとなりからは高く上がれるとする。
export function reachable(level) {
  const { w, h, tiles, ents } = level;
  const at = (x, y) => (tiles[y] && tiles[y][x]) || '.';
  const key = (x, y) => y * w + x;
  // 坂のマスは、体が通れて、その下の地面が足場（印は、坂の上には置かない）
  const open = (x, y) => at(x, y) === '.' || at(x, y) === 'G' || !!SLOPES[at(x, y)];
  const stand = new Set();
  for (let x = 0; x < w; x += 1) {
    for (let y = 3; y < h; y += 1) {
      // 門（G）は、開け閉めで床にも通り道にもなるので、どちらとしても数える
      if ((FLOOR + 'G').includes(at(x, y)) && open(x, y - 1) && open(x, y - 2) && open(x, y - 3)) stand.add(key(x, y));
    }
  }
  const springs = [];
  // 出張布教所（第一話）より先は、二段跳びを持っている（そこで必ず授かる）ので、上へ4マスまで届く
  let stallX = Infinity;
  let start = null;
  for (const e of ents) {
    if (e.t === 'start') start = { x: e.x, y: e.y + 1 };
    else if (e.t === 'spring') springs.push({ x: e.x, y: e.y + 1 });
    else if (e.t === 'stall') stallX = Math.min(stallX, e.x);
    else if (e.t === 'lift' || e.t === 'liftv') {
      const d = Math.max(-12, Math.min(12, parseInt(e.dist, 10) || 0));
      const dx = e.t === 'lift' ? d : 0, dy = e.t === 'liftv' ? -d : 0;
      for (let x = e.x + Math.min(0, dx); x <= e.x + 2 + Math.max(0, dx); x += 1) {
        for (let y = e.y + Math.min(0, dy); y <= e.y + Math.max(0, dy); y += 1) if (x >= 0 && x < w && y >= 0 && y < h) stand.add(key(x, y));
      }
    }
  }
  const seen = new Set();
  if (!start) return seen;
  // スタートの足もと（少しずれていても、近い立てるマスから始める）
  const q = [];
  for (let dy = 0; dy <= 3 && !q.length; dy += 1) if (stand.has(key(start.x, start.y + dy))) q.push([start.x, start.y + dy]);
  if (!q.length) return seen;
  seen.add(key(q[0][0], q[0][1]));
  while (q.length) {
    const [x, y] = q.pop();
    const up = springs.some((sp) => Math.abs(sp.x - x) <= 1 && Math.abs(sp.y - y) <= 1) ? 7 : (x >= stallX ? 4 : 2);
    for (let nx = Math.max(0, x - 5); nx <= Math.min(w - 1, x + 5); nx += 1) {
      for (let ny = Math.max(0, y - up); ny < h; ny += 1) {
        const k = key(nx, ny);
        if (seen.has(k) || !stand.has(k)) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
  }
  return seen;
}

// マスの番号 [x, y] で書いた置き場所を、世界の座標（マスのまん中）にする。第二章の話は、手で決めた所に置く（levels.js の sealPlaces）
export const cellSpot = ([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });

// 金の印の置き場所（世界の座標）を返す。ステージを前・中・後ろの3つに分け、それぞれで、行ける足場のうちいちばん高い所の上に置く。
// 置けない形のステージでは、3つより少なく返すこともある。
export function sealSpots(level) {
  const { w, h, tiles, ents } = level;
  const at = (x, y) => (tiles[y] && tiles[y][x]) || '.';
  // ボスの広間、スタートとゴールのそばは避ける。
  const ban = new Array(w).fill(false);
  for (const e of ents) {
    const r = e.t.startsWith('boss') ? 16 : (e.t === 'start' || e.t === 'goal' ? 5 : 0);
    if (r) for (let x = Math.max(0, e.x - r); x <= Math.min(w - 1, e.x + r); x += 1) ban[x] = true;
  }
  const can = reachable(level);
  // 候補：行ける床で、その上が5マス空いている所。score は「下の床からどれだけ高いか」（高い足場ほど取りにいく手間がある）。
  const cands = [];
  for (let x = 3; x < w - 3; x += 1) {
    if (ban[x]) continue;
    for (let y = 6; y < h; y += 1) {
      if (!FLOOR.includes(at(x, y)) || !can.has(y * w + x)) continue;
      let free = true;
      for (let k = 1; k <= 5; k += 1) if (at(x, y - k) !== '.') { free = false; break; }
      if (!free) continue;
      let drop = 0;
      for (let yy = y + 1; yy < h; yy += 1) { if (at(x, yy) !== '.') break; drop += 1; }
      // 足場の端より、まん中寄りを選ぶ
      const mid = FLOOR.includes(at(x - 1, y)) && FLOOR.includes(at(x + 1, y)) ? 0.5 : 0;
      cands.push({ tx: x, ty: y, score: Math.min(6, drop) + mid });
    }
  }
  const out = [];
  const x0 = 3, span = (w - 6) / SEALS_PER_STAGE;
  for (let i = 0; i < SEALS_PER_STAGE; i += 1) {
    const a = x0 + span * i, b = a + span, c = (a + b) / 2;
    let best = null;
    for (const cd of cands) {
      if (cd.tx < a || cd.tx >= b) continue;
      if (out.some((o) => Math.abs(o.tx - cd.tx) < 8)) continue;
      // 同じ高さなら、区間のまん中に近いほう
      const v = cd.score * 100 - Math.abs(cd.tx - c);
      if (!best || v > best.v) best = { ...cd, v };
    }
    if (best) out.push(best);
  }
  // 区間に置ける所が無かった分は、ほかの区間の候補から、すでに置いた所と離れたものを足す
  for (const cd of cands.slice().sort((p, q) => q.score - p.score || p.tx - q.tx)) {
    if (out.length >= SEALS_PER_STAGE) break;
    if (out.some((o) => Math.abs(o.tx - cd.tx) < 8)) continue;
    out.push(cd);
  }
  out.sort((p, q) => p.tx - q.tx);
  // 立ったままでは頭の上に見えていて届かず、跳ぶと届く高さ（床の上 3.7 マス）
  return out.map((o) => ({ x: (o.tx + 0.5) * T, y: o.ty * T - T * SEAL_UP }));
}

// 金の印を描く。ghost：もう取ってある（うすく出す）。
export function drawSeal(g, x, y, r, t = 0, ghost = false) {
  g.save();
  g.translate(x, y);
  if (ghost) g.globalAlpha *= 0.28;
  else {
    // まわりの光
    const k = 0.45 + Math.sin(t * 3) * 0.15;
    const gl = g.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.6);
    gl.addColorStop(0, `rgba(255,216,74,${k})`); gl.addColorStop(1, 'rgba(255,216,74,0)');
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = gl; g.beginPath(); g.arc(0, 0, r * 2.6, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  // ゆっくり向きを変える円盤
  g.scale(ghost ? 1 : 0.8 + Math.abs(Math.cos(t * 1.7)) * 0.2, 1);
  const gr = g.createLinearGradient(0, -r, 0, r);
  gr.addColorStop(0, '#fff3c4'); gr.addColorStop(0.5, '#ffd84a'); gr.addColorStop(1, '#b8860b');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.lineWidth = Math.max(1.5, r * 0.12); g.strokeStyle = '#6a4a08'; g.stroke();
  g.lineWidth = Math.max(1, r * 0.06); g.strokeStyle = 'rgba(106,74,8,0.7)'; g.beginPath(); g.arc(0, 0, r * 0.78, 0, Math.PI * 2); g.stroke();
  // まん中の十字
  g.fillStyle = '#6a4a08';
  g.fillRect(-r * 0.09, -r * 0.56, r * 0.18, r * 1.12);
  g.fillRect(-r * 0.36, -r * 0.3, r * 0.72, r * 0.18);
  if (!ghost) {
    // きらめき
    const tw = Math.max(0, Math.sin(t * 4.2));
    g.fillStyle = `rgba(255,255,255,${0.9 * tw})`;
    const sx = -r * 0.45, sy = -r * 0.5, s = r * 0.34 * tw;
    g.beginPath(); g.moveTo(sx, sy - s); g.lineTo(sx + s * 0.25, sy - s * 0.25); g.lineTo(sx + s, sy); g.lineTo(sx + s * 0.25, sy + s * 0.25);
    g.lineTo(sx, sy + s); g.lineTo(sx - s * 0.25, sy + s * 0.25); g.lineTo(sx - s, sy); g.lineTo(sx - s * 0.25, sy - s * 0.25); g.closePath(); g.fill();
  }
  g.restore();
}

// 小さな印（HUD・一覧用）。on：持っている。
export function drawSealPip(g, x, y, r, on) {
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
  if (on) { g.fillStyle = '#ffd84a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#6a4a08'; g.stroke(); g.fillStyle = '#6a4a08'; g.fillRect(x - 1, y - r * 0.6, 2, r * 1.2); g.fillRect(x - r * 0.42, y - r * 0.32, r * 0.84, 2); }
  else { g.fillStyle = 'rgba(21,18,23,0.7)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,243,196,0.6)'; g.stroke(); }
  g.restore();
}
