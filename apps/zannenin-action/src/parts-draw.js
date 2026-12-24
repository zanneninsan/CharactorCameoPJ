// 坂と、からくりの絵。ゲーム本体（gimmicks.js・level.js）と、ステージ工房（editor.js）の両方が使う。
// 絵は assets/sprites/parts（指示文は tools/build-prompts-parts.mjs）。読めないときは、同じ大きさの図形で描く。
import { assets, drawFrame } from './assets.js';
import { COLORS, COLOR_KEYS, SLOPES, isColorTile, moverAt, moverSec } from './stage-parts.js';

const T = 64, RES = 3;
const F = { orb: { r: 0, a: 1, y: 2 }, plate: 3, block: { r: 4, a: 5, y: 6 }, beat: 7, key: 8, door: 9, warp: 10, fan: 11 };
const sheet = () => { const s = assets.sheet('parts'); return s && s.bbox && s.bbox.length >= 12 ? s : null; };
// コマ f を、足もと中央（x, y）に、高さ h で描く。無ければ false
function frame(g, f, x, y, h) {
  const s = sheet();
  if (!s) return false;
  drawFrame(g, 'parts', f, x, y, h / s.bbox[f].h, false);
  return true;
}

// 色の印（赤●・青▲・黄■）。r は大きさ
export function drawMark(g, c, x, y, r, fill = '#fff', line = 'rgba(20,14,24,0.75)') {
  g.beginPath();
  if (c === 'r') g.arc(x, y, r * 0.86, 0, Math.PI * 2);
  else if (c === 'a') { g.moveTo(x, y - r); g.lineTo(x + r, y + r * 0.78); g.lineTo(x - r, y + r * 0.78); g.closePath(); } else g.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
  g.fillStyle = fill; g.fill();
  if (line) { g.strokeStyle = line; g.lineWidth = Math.max(1.5, r * 0.2); g.stroke(); }
}

// ---- からくりのタイル ----
const cache = new Map();
function paintBlock(ch) {
  const S = T * RES, c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d'), col = isColorTile(ch) ? ch.toLowerCase() : null;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const s = sheet(), f = col ? F.block[col] : ch === 'K' ? F.door : F.beat;
  if (s) { const b = s.bbox[f]; g.drawImage(s.img, (f % s.cols) * s.cw + b.x, Math.floor(f / s.cols) * s.ch + b.y, b.w, b.h, 0, 0, S, S); }
  else {
    g.fillStyle = col ? COLORS[col].dark : ch === 'K' ? '#1b1920' : '#d8cfb8'; g.fillRect(0, 0, S, S);
    if (col) { g.fillStyle = COLORS[col].hex; g.globalAlpha = 0.75; g.fillRect(S * 0.08, S * 0.08, S * 0.84, S * 0.84); g.globalAlpha = 1; }
    g.strokeStyle = ch === 'K' ? '#d4a72c' : '#151217'; g.lineWidth = S * 0.07; g.strokeRect(S * 0.035, S * 0.035, S * 0.93, S * 0.93);
    if (ch === 'K') { g.fillStyle = '#d4a72c'; g.beginPath(); g.arc(S / 2, S * 0.42, S * 0.12, 0, Math.PI * 2); g.fill(); g.fillRect(S * 0.45, S * 0.42, S * 0.1, S * 0.28); }
    if (!col && ch !== 'K') { g.strokeStyle = '#d4a72c'; g.beginPath(); g.arc(S / 2, S / 2, S * 0.26, 0, Math.PI * 2); g.moveTo(S / 2, S / 2); g.lineTo(S / 2, S * 0.3); g.moveTo(S / 2, S / 2); g.lineTo(S * 0.62, S * 0.56); g.stroke(); }
  }
  if (col) drawMark(g, col, S / 2, S / 2, S * 0.17, COLORS[col].light);
  return c;
}
// ghost：いまは無い（すけて、ふちの点線だけ見える）
export function drawPartTile(g, ch, px, py, { alpha = 1, ghost = false } = {}) {
  const col = isColorTile(ch) ? ch.toLowerCase() : null;
  if (ghost) {
    g.save();
    const hex = col ? COLORS[col].hex : '#e8dcc0';
    g.globalAlpha = 0.16; g.fillStyle = hex; g.fillRect(px + 4, py + 4, T - 8, T - 8);
    g.globalAlpha = 0.75; g.strokeStyle = hex; g.lineWidth = 2.5; g.setLineDash([9, 7]); g.strokeRect(px + 4, py + 4, T - 8, T - 8);
    g.setLineDash([]); g.globalAlpha = 0.5;
    if (col) drawMark(g, col, px + T / 2, py + T / 2, T * 0.13, hex, null);
    else { g.beginPath(); g.arc(px + T / 2, py + T / 2, T * 0.15, 0, Math.PI * 2); g.moveTo(px + T / 2, py + T * 0.4); g.lineTo(px + T / 2, py + T / 2); g.lineTo(px + T * 0.58, py + T * 0.54); g.stroke(); }
    g.restore();
    return;
  }
  const key = `${ch}|${sheet() ? 1 : 0}`;
  let c = cache.get(key);
  if (!c) { c = paintBlock(ch); cache.set(key, c); }
  if (alpha < 1) { g.save(); g.globalAlpha *= alpha; g.drawImage(c, px, py, T + 0.6, T + 0.6); g.restore(); } else g.drawImage(c, px, py, T + 0.6, T + 0.6);
}

// ---- 坂 ----
// 舞台の「地面の表面」の絵を、坂の傾きに合わせてずらし、下に「地面の中身」の絵を詰める。
// 表面の帯は、坂の低い端で下のマスへ少しはみ出す（はみ出した分は、だんだん消して、下の地面になじませる）。
// tileArt(top)：その舞台の、表面（true）・中身（false）の絵（S×S）
export function paintSlope(ch, tileArt) {
  const S = T * RES, s = SLOPES[ch], BAND = 0.34;
  const mk = (h) => { const c = document.createElement('canvas'); c.width = S; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; return [c, g]; };
  const [c, g] = mk(S * 2);
  // 中身（坂の面より下、マスの下の辺まで）
  g.save();
  g.beginPath(); g.moveTo(0, S * (1 - s[0])); g.lineTo(S, S * (1 - s[1])); g.lineTo(S, S); g.lineTo(0, S); g.closePath(); g.clip();
  g.drawImage(tileArt(false), 0, 0);
  g.restore();
  // 表面の帯
  const [b, bg] = mk(S);
  bg.drawImage(tileArt(true), 0, 0);
  bg.globalCompositeOperation = 'destination-in';
  const gr = bg.createLinearGradient(0, 0, 0, S * BAND);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.72, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  bg.fillStyle = gr; bg.fillRect(0, 0, S, S);
  g.save();
  g.transform(1, s[0] - s[1], 0, 1, 0, S * (1 - s[0]));
  g.drawImage(b, 0, 0);
  // 面のふち：暗い線を1本（どの舞台でも、坂の面がはっきり見えるように）
  g.fillStyle = 'rgba(10,8,16,0.55)'; g.fillRect(0, 0, S, S * 0.022);
  g.restore();
  return c;
}

// ---- 置く物 ----
export function drawOrb(g, x, y, c, { on = false, by = 'both', left = 0, t = 0, hit = 9, timed = false } = {}) {
  const C = COLORS[c] || COLORS.r, bob = Math.sin(t * 2.4 + x) * 3, pop = hit < 0.25 ? 1 + (0.25 - hit) * 0.9 : 1;
  g.save(); g.translate(x, y + bob); g.scale(pop, pop);
  g.save(); g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(0, 0, 4, 0, 0, 58); gr.addColorStop(0, `${C.hex}${on ? 'cc' : '55'}`); gr.addColorStop(1, `${C.hex}00`);
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 58, 0, Math.PI * 2); g.fill(); g.restore();
  if (!frame(g, F.orb[c] ?? 0, 0, 31, 62)) {
    g.fillStyle = C.hex; g.beginPath(); g.arc(0, 0, 24, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 4; g.stroke();
  }
  if (!on) { g.fillStyle = 'rgba(14,10,22,0.42)'; g.beginPath(); g.arc(0, 0, 23, 0, Math.PI * 2); g.fill(); }
  drawMark(g, c, 0, 0, 10, on ? '#fff' : C.light);
  // 弾だけ・打撃だけの玉は、輪の形で見分ける（弾だけ＝照準、打撃だけ＝とげ）
  g.strokeStyle = C.light; g.lineWidth = 3;
  if (by === 'shot') for (let i = 0; i < 4; i += 1) { const a = i * Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * 34, Math.sin(a) * 34); g.lineTo(Math.cos(a) * 46, Math.sin(a) * 46); g.stroke(); }
  if (by === 'hit') { g.fillStyle = C.light; for (let i = 0; i < 6; i += 1) { const a = i * Math.PI / 3 + Math.PI / 6; g.beginPath(); g.moveTo(Math.cos(a) * 46, Math.sin(a) * 46); g.lineTo(Math.cos(a - 0.2) * 34, Math.sin(a - 0.2) * 34); g.lineTo(Math.cos(a + 0.2) * 34, Math.sin(a + 0.2) * 34); g.fill(); } }
  // 時間で戻る玉：残りを、外の輪で見せる
  if (timed) {
    g.strokeStyle = 'rgba(20,14,24,0.6)'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 41, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = left > 0 ? (left < 0.25 && Math.floor(t * 8) % 2 ? '#fff' : C.light) : `${C.hex}88`; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 41, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (left > 0 ? left : 1)); g.stroke();
  }
  g.restore();
}
export function drawPlate(g, x, y, c, k = 0) {
  const C = COLORS[c] || COLORS.r, h = 17 - k * 9;
  g.save(); g.beginPath(); g.rect(x - 60, y - 90, 120, 91); g.clip();
  if (!frame(g, F.plate, x, y + 18 - h, 19)) { g.fillStyle = '#151217'; g.fillRect(x - 29, y - h, 58, h); g.fillStyle = '#d4a72c'; g.fillRect(x - 29, y - h, 58, 4); }
  g.restore();
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `${C.hex}${k > 0.5 ? 'aa' : '44'}`; g.beginPath(); g.ellipse(x, y - h, 40, 7, 0, 0, Math.PI * 2); g.fill(); g.restore();
  drawMark(g, c, x, y - h - 15, 9, C.light);
}
export function drawKey(g, x, y, k = 1) {
  g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 3, x, y, 44); gr.addColorStop(0, 'rgba(255,226,120,0.6)'); gr.addColorStop(1, 'rgba(255,226,120,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 44, 0, Math.PI * 2); g.fill(); g.restore();
  if (!frame(g, F.key, x, y + 27 * k, 54 * k)) {
    g.strokeStyle = '#d4a72c'; g.lineWidth = 6; g.beginPath(); g.arc(x, y - 12, 10, 0, Math.PI * 2); g.moveTo(x, y - 2); g.lineTo(x, y + 22); g.lineTo(x + 9, y + 22); g.moveTo(x, y + 13); g.lineTo(x + 8, y + 13); g.stroke();
  }
}
const WARP_HUES = ['#b48cff', '#5fe0c8', '#ff9fd6', '#ffd84a', '#7ab8ff', '#ff9d5c', '#b8f07a', '#ff7a7a', '#e8e8ff'];
export function drawWarp(g, x, y, id, t = 0, live = true) {
  const hue = WARP_HUES[(id - 1) % 9];
  g.save();
  if (!live) g.globalAlpha = 0.4;
  if (!frame(g, F.warp, x, y + 2, 150)) { g.fillStyle = '#3a1f6a'; g.strokeStyle = '#d4a72c'; g.lineWidth = 8; g.beginPath(); g.ellipse(x, y - 76, 40, 68, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  if (live) {
    // 番号ごとに、渦の色を変える（どことどこがつながっているか、分かるように）
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineWidth = 4;
    for (let i = 0; i < 3; i += 1) { const a = t * 2.2 + i * 2.1; g.globalAlpha = 0.75; g.strokeStyle = hue; g.beginPath(); g.ellipse(x, y - 78, 12 + i * 8, 24 + i * 15, 0, a, a + 2.1); g.stroke(); }
    g.globalAlpha = 0.28 + Math.sin(t * 3) * 0.08; g.fillStyle = hue; g.beginPath(); g.ellipse(x, y - 78, 34, 60, 0, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}
// 風の通り道。k：強さ（0〜1。止まっているときは、うすい枠だけ）
export function drawWind(g, b, e, t = 0, k = 1, live = true) {
  g.save();
  const up = e.dir === 'up', d = e.dir === 'left' ? -1 : 1;
  g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
  if (k > 0.02) {
    g.lineCap = 'round'; g.strokeStyle = 'rgba(225,244,255,0.55)'; g.lineWidth = 3;
    const n = Math.min(80, Math.round((b.w * b.h) / (T * T) * 1.3) + 2);
    for (let i = 0; i < n; i += 1) {
      const a = (i * 0.618) % 1, sp = 0.75 + ((i * 0.37) % 1) * 0.6, len = 26 + ((i * 0.77) % 1) * 40;
      g.globalAlpha = k * (0.35 + ((i * 0.53) % 1) * 0.5);
      g.beginPath();
      if (up) { const x = b.x + a * b.w, y = b.y + b.h - ((t * 430 * sp + i * 97) % (b.h + len)); g.moveTo(x, y); g.lineTo(x + Math.sin(t * 5 + i) * 3, y + len); } else { const y = b.y + a * b.h, x0 = (t * 430 * sp + i * 97) % (b.w + len), x = d > 0 ? b.x + x0 : b.x + b.w - x0; g.moveTo(x, y); g.lineTo(x - d * len, y + Math.sin(t * 5 + i) * 3); }
      g.stroke();
    }
  }
  g.globalAlpha = live ? 0.1 : 0.05; g.fillStyle = '#cfeeff'; g.fillRect(b.x, b.y, b.w, b.h);
  g.restore();
  // 送風口
  const col = e.link ? COLORS[e.link.toLowerCase()] : null;
  const cells = up ? Math.round(b.w / T) : Math.round(b.h / T);
  for (let i = 0; i < cells; i += 1) {
    const x = up ? b.x + (i + 0.5) * T : (d > 0 ? b.x : b.x + b.w), y = up ? b.y + b.h : b.y + b.h - i * T;
    g.globalAlpha = live ? 1 : 0.6;
    g.save(); g.translate(x, y);
    // 上向き：箱の上のほうだけを、床から出す。横向き：箱をまるごと置く
    g.save(); g.beginPath(); g.rect(-34, up ? -34 : -T, 68, up ? 36 : T + 2); g.clip();
    if (!frame(g, F.fan, 0, up ? 30 : 0, T)) { g.fillStyle = '#151217'; g.fillRect(-30, up ? -30 : -62, 60, up ? 32 : 62); g.fillStyle = '#d4a72c'; g.fillRect(-30, up ? -30 : -62, 60, 4); }
    g.restore();
    if (col) drawMark(g, e.link.toLowerCase(), 0, up ? -14 : -30, 9, col.light);
    g.restore();
  }
  g.restore();
}
// 動く床。幅は 1〜6 マス（3マスの絵の、左右の端はそのまま、真ん中だけのばす）
export function drawMoverBody(g, x, y, wid, link, live = true) {
  const s = assets.sheet('gimmicks'), W = wid * T, X = x - W / 2;
  const h = 194 / 399 * T * 3;
  if (s && s.bbox[2]) {
    const b = s.bbox[2], sx = (2 % s.cols) * s.cw + b.x, sy = Math.floor(2 / s.cols) * s.ch + b.y, k = (T * 3) / b.w, cap = Math.min(b.w * 0.18, W / 2 / k), cw = cap * k;
    const hh = b.h * k, orn = Math.min(b.w * 0.2, Math.max(0, (W / k - cap * 2))), ow = orn * k; // 真ん中の飾りの幅
    g.drawImage(s.img, sx, sy, cap, b.h, X, y, cw, hh);
    g.drawImage(s.img, sx + b.w - cap, sy, cap, b.h, X + W - cw, y, cw, hh);
    const side = (W - cw * 2 - ow) / 2;
    if (side > 0.5) { g.drawImage(s.img, sx + cap, sy, b.w * 0.2, b.h, X + cw - 0.5, y, side + 1, hh); g.drawImage(s.img, sx + b.w - cap - b.w * 0.2, sy, b.w * 0.2, b.h, X + W - cw - side - 0.5, y, side + 1, hh); }
    if (ow > 0) g.drawImage(s.img, sx + b.w / 2 - orn / 2, sy, orn, b.h, x - ow / 2 - 0.5, y, ow + 1, hh);
  } else { g.fillStyle = '#151217'; g.fillRect(X, y, W, 22); g.fillStyle = '#d4a72c'; g.fillRect(X, y, W, 5); }
  if (link) { const c = link.toLowerCase(), C = COLORS[c]; drawMark(g, c, x, y + 20, 9, live ? '#fff' : C.light); if (live) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `${C.hex}55`; g.fillRect(X, y, W, 5); g.restore(); } }
  return h;
}
// 動く床の通り道（点線と、両端の印）。o は moverAt に渡す形
// bold：工房用。小さく映しても見えるように、暗いふちを付けて太く描く
export function drawMoverPath(g, o, alpha = 0.5, bold = false) {
  const loop = String(o.mode).startsWith('circle');
  if (!o.dx && !o.dy) return;
  g.save(); g.globalAlpha = alpha; g.strokeStyle = o.link ? COLORS[o.link.toLowerCase()].light : '#ffe9a0'; g.lineWidth = 3; g.setLineDash([2, 13]); g.lineCap = 'round';
  g.beginPath();
  if (loop) for (let i = 0; i <= 48; i += 1) { const [x, y] = moverAt(o, i / 48); if (i) g.lineTo(x, y + 14); else g.moveTo(x, y + 14); } else { const [ax, ay] = moverAt(o, 0), [bx, by] = moverAt(o, 1); g.moveTo(ax, ay + 14); g.lineTo(bx, by + 14); }
  if (bold) { const c = g.strokeStyle; g.setLineDash([]); g.strokeStyle = 'rgba(20,14,24,0.55)'; g.lineWidth = 12; g.stroke(); g.strokeStyle = c; g.lineWidth = 6; g.setLineDash([2, 16]); }
  g.stroke(); g.setLineDash([]);
  if (!loop) for (const k of [0, 1]) { const [x, y] = moverAt(o, k); g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(x, y + 14, bold ? 11 : 6, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
export function moverOf(e) { return { ...e, T, sec: moverSec(e), x0: (e.x + e.wid / 2) * T, y0: e.y * T }; }

// 工房の一覧・置いた印（足もと中央 px, py。size は1マスの表示の大きさ）。描いたら true
export function drawPartIcon(g, type, px, py, size, e = null) {
  const k = size / T;
  g.save(); g.translate(px, py); g.scale(k, k);
  const o = e || {};
  let ok = true;
  if (type === 'orb') drawOrb(g, 0, -T / 2, COLOR_KEYS.includes(o.color) ? o.color : 'r', { on: true, by: o.by, timed: o.sec > 0, hit: 9 });
  else if (type === 'plate') drawPlate(g, 0, 0, COLOR_KEYS.includes(o.color) ? o.color : 'r', 0);
  else if (type === 'key') drawKey(g, 0, -T / 2);
  else if (type === 'warp') { g.scale(0.84, 0.84); drawWarp(g, 0, 0, o.id || 1, 0.6); } else if (type === 'mover') { const w = o.wid || 3; if (!e) g.scale(1 / 2.6, 1 / 2.6); drawMoverBody(g, e ? 0 : 0, e ? -T : -70, w, o.link || ''); } else if (type === 'wind') drawWind(g, { x: -T / 2, y: -T, w: T, h: T }, { dir: o.dir || 'up', link: o.link || '' }, 0.4, 1);
  else ok = false;
  g.restore();
  return ok;
}
