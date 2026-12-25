// 広域マップ（2026-12-25 追加、0.17.4。大きさ・置き場所・色・印の形は仮）。
// 上下に広いステージだけで、遊んでいる間は画面の上に小さく、ポーズではメニューの右に大きく出す。どちらも同じ絵。
//   載せる物：固定の地形（床・壁・坂・すり抜け床）、自分、ゴール、中間地点、いま画面に映っている範囲
//   載せない物：敵・金貨・からくりの部品と、「あるとき・ないとき」が変わる地形（崩れる床・壊せるブロック・門・色ブロック・鍵の扉・時間の床）と、トゲ。
//               謎解きの答えを先に見せない・無い床を有るように見せないため
// 重くしないため、動かない物（板・地形・ゴール・中間地点）は、出す大きさごとに1枚の絵にしておく（描き直すのは、中間地点にふれたときと、画面の大きさが変わったときだけ）。
// 毎コマ描くのは、その1枚と、範囲の四角と、自分の印だけ。
import { W, H, ZOOM, TILE } from './level.js';
import { SLOPES } from './stage-parts.js';
import { BODY } from './fonts.js';

// 数字は、ここだけで変える（どれも仮）
export const MINIMAP = {
  minH: H * 2,        // ステージの高さ（世界の画素）が、これを超えたら出す
  right: 1000, top: 14, // 小さい版の置き場所：右端と上端。左は体力の棒（〜624）、右は金貨の数（1084〜）と連撃の数字
  dopaTop: 72, dopaRight: 908, // ドパモードの「ほめられた回数」の札（x 644〜896、y 14〜62）に掛かる幅のときは、札の下へ
  maxW: 240, maxH: 190, // 小さい版の、いちばん大きいとき
  thin: 44, stretch: 1.6, // 細長くなりすぎるときは、細いほうを thin まで太らせる（stretch 倍まで）
  dim: 0.22,          // 読む物・自分・敵が下に入った間の濃さ
};
const PAD = 5; // 板のふち（地図のまわりの空き）
const VW = W / ZOOM, VH = H / ZOOM; // 一度に見える範囲（世界の画素。play.js と同じ）

const KEY = 'zanact.minimap';
let on = null; // 読んだ値を覚えておく（毎コマ読むので）
export const minimapOpt = {
  get on() {
    if (on == null) { try { on = localStorage.getItem(KEY) !== '0'; } catch { on = true; } }
    return on;
  },
  set on(v) { on = !!v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* 保存できなくても動かす */ } },
  get label() { return `マップ：${this.on ? 'あり' : 'なし'}`; },
};
// 設定とポーズの行（同じ物）
export const minimapItem = () => ({ label: minimapOpt.label, onPick: (it) => { minimapOpt.on = !minimapOpt.on; it.label = minimapOpt.label; } });

// ---- 計算だけの所（tools/minimap.test.mjs で確かめる） ----
// 出すステージか
export const hasMinimap = (level) => level.h * TILE > MINIMAP.minH;
// 小さい版の大きさ。縦横の比はステージのまま。ただし、細長いステージは、細いほうを少し太らせる
export function mapSize(level) {
  const M = MINIMAP, s = Math.min(M.maxW / level.w, M.maxH / level.h), w = level.w * s, h = level.h * s;
  const fat = (v, max) => Math.min(max, Math.max(v, Math.min(M.thin, v * M.stretch)));
  return { w: fat(w, M.maxW), h: fat(h, M.maxH) };
}
// 大きさ size の絵を、枠 box のまん中に、入るだけ大きく置く
export function fitMap(size, box) {
  const k = Math.min(box.w / size.w, box.h / size.h), w = size.w * k, h = size.h * k;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}
// 小さい版の置き場所（地図の四角。板は、これより PAD だけ広い）
export function smallRect(level, dopa = false) {
  const M = MINIMAP, { w, h } = mapSize(level), x = M.right - PAD - w;
  return { x, y: (dopa && x - PAD < M.dopaRight ? M.dopaTop : M.top) + PAD, w, h };
}
// 世界の座標 → 地図の上の点。ステージの外（上へ跳び出した・穴へ落ちた）は、ふちで止める
export function toMap(level, r, wx, wy) {
  const k = (v, n) => Math.max(0, Math.min(1, v / (n * TILE)));
  return { x: r.x + k(wx, level.w) * r.w, y: r.y + k(wy, level.h) * r.h };
}
// いま画面に映っている範囲の四角
export function viewRect(level, r, camX, camY) {
  const a = toMap(level, r, camX, camY), b = toMap(level, r, camX + VW, camY + VH);
  return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
}
// 載せる地形：'solid'（床・壁）・'plat'（すり抜け床）・'slope'（坂）。載せない物は ''
export function mapCell(ch) {
  if (ch === '#' || ch === '~') return 'solid';
  if (ch === '=') return 'plat';
  return SLOPES[ch] ? 'slope' : '';
}

// ---- 描く所 ----
const COL = { board: 'rgba(12,10,14,0.62)', edge: 'rgba(212,167,44,0.7)', land: '#7d7466', top: '#efe3c0', view: '#8fe8ff', me: '#ff5f8f', goal: '#ffd84a', bell: '#9dffb0' };

// 地形の絵（cw × ch 画素）。面を塗ってから、上が空いている所に明るい線を引く
function paintLand(level, cw, ch) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(cw)); c.height = Math.max(1, Math.round(ch));
  const g = c.getContext('2d'), sx = c.width / level.w, sy = c.height / level.h;
  const kind = (tx, ty) => (ty < 0 || ty >= level.h ? '' : mapCell(level.tiles[ty][tx]));
  const line = Math.max(1, sy * 0.3), plat = Math.max(1.5, sy * 0.4);
  for (let ty = 0; ty < level.h; ty += 1) for (let tx = 0; tx < level.w;) {
    const k = kind(tx, ty);
    let n = 1;
    if (k === 'solid') {
      while (tx + n < level.w && kind(tx + n, ty) === 'solid') n += 1; // 横につながる床は、まとめて塗る（継ぎ目を出さない）
      g.fillStyle = COL.land; g.fillRect(tx * sx, ty * sy, n * sx, sy + 0.5);
      g.fillStyle = COL.top;
      for (let i = tx; i < tx + n; i += 1) { const up = kind(i, ty - 1); if (up !== 'solid' && up !== 'slope') g.fillRect(i * sx, ty * sy, sx + 0.3, line); }
    } else if (k === 'plat') { g.fillStyle = COL.top; g.fillRect(tx * sx, ty * sy, sx + 0.3, plat); } else if (k === 'slope') {
      const [l, r] = SLOPES[level.tiles[ty][tx]], x0 = tx * sx, x1 = x0 + sx, y = (ty + 1) * sy;
      g.fillStyle = COL.land; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0, y - l * sy); g.lineTo(x1, y - r * sy); g.lineTo(x1, y); g.closePath(); g.fill();
      g.strokeStyle = COL.top; g.lineWidth = line; g.beginPath(); g.moveTo(x0, y - l * sy); g.lineTo(x1, y - r * sy); g.stroke();
    }
    tx += n;
  }
  return c;
}

// 印。色だけに頼らないよう、形も変える：自分＝白い輪の丸、ゴール＝星、中間地点＝ひし形（ふれる前は中が空、ふれたら塗り）
function mark(g, kind, x, y, r, full = true) {
  g.beginPath();
  if (kind === 'goal') for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.56 : r * 1.35; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  else if (kind === 'bell') { g.moveTo(x, y - r * 1.15); g.lineTo(x + r * 0.95, y); g.lineTo(x, y + r * 1.15); g.lineTo(x - r * 0.95, y); } else g.arc(x, y, r, 0, Math.PI * 2);
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = '#151217'; g.lineWidth = r * 0.9; g.stroke(); // 黒いふち：明るい床の上でも見えるように
  g.fillStyle = full ? COL[kind] : '#151217'; g.fill();
  g.strokeStyle = kind === 'me' ? '#fff' : COL[kind]; g.lineWidth = Math.max(1.4, r * 0.34); g.stroke();
}

// w：プレイの世界。出さないステージでは null（呼び出し口は w.map?.…）
export function createMinimap(w) {
  const level = w.level;
  if (!hasMinimap(level)) return null;
  const lands = new Map(), plates = new Map(); // 地形の絵と、動かない物をまとめた絵。キーは、描いた大きさ（小さい版と、ポーズの大きい版の2枚）
  let alpha = 0;
  function land(cw, ch) {
    const key = `${cw}x${ch}`;
    let c = lands.get(key);
    if (!c) { if (lands.size > 3) lands.clear(); c = paintLand(level, cw, ch); lands.set(key, c); }
    return c;
  }
  // 動かない物の絵。u：印の半径。まわりに、ふちの上の印がはみ出す分（m）を空けておく
  function plate(r, u) {
    const k = w.app.renderScale || 1, m = PAD + u * 2;
    const fixed = w.props.filter((p) => p.t === 'checkpoint' || p.t === 'goal'), size = `${k} ${r.w} ${r.h} ${u}`, state = fixed.map((p) => `${p.x},${p.y},${p.on ? 1 : 0}`).join(' ');
    let e = plates.get(size);
    if (e && e.state === state) return e;
    if (plates.size > 3) plates.clear();
    const c = document.createElement('canvas'); c.width = Math.ceil((r.w + m * 2) * k); c.height = Math.ceil((r.h + m * 2) * k);
    const g = c.getContext('2d'), q = { x: m, y: m, w: r.w, h: r.h };
    g.scale(k, k);
    g.fillStyle = COL.board; g.beginPath(); g.roundRect(m - PAD, m - PAD, r.w + PAD * 2, r.h + PAD * 2, 6); g.fill();
    g.strokeStyle = COL.edge; g.lineWidth = 1.5; g.stroke();
    g.drawImage(land(Math.round(r.w * k), Math.round(r.h * k)), m, m, r.w, r.h);
    for (const kind of ['bell', 'goal']) for (const p of fixed) if ((p.t === 'goal') === (kind === 'goal')) {
      const a = toMap(level, q, p.x, p.y - TILE / 2);
      mark(g, kind, a.x, a.y, kind === 'bell' ? u * 0.72 : u, kind === 'goal' || !!p.on);
    }
    e = { c, m, state, w: c.width / k, h: c.height / k };
    plates.set(size, e);
    return e;
  }
  function paint(g, r, u) {
    const e = plate(r, u), v = viewRect(level, r, w.camX, w.camY), me = toMap(level, r, w.player.x, w.player.y - TILE / 2);
    g.drawImage(e.c, r.x - e.m, r.y - e.m, e.w, e.h);
    g.strokeStyle = COL.view; g.lineWidth = u * 0.3; g.strokeRect(v.x, v.y, v.w, v.h);
    // 範囲の四角が小さいステージ（横に長い）では、自分の印も小さくする（四角が隠れない大きさ）
    mark(g, 'me', me.x, me.y, Math.min(u, Math.max(u * 0.75, (VH / (level.h * TILE)) * r.h * 0.4)));
  }
  return {
    // 小さい版の板が、画面のどこにあるか。出さないときは null
    box() {
      if (!minimapOpt.on) return null;
      const r = smallRect(level, !!w.dopa);
      return { x: r.x - PAD, y: r.y - PAD, w: r.w + PAD * 2, h: r.h + PAD * 2 };
    },
    // 小さい版。hide：いまは出さない（操作を受けない演出の間）、dim：薄くする
    draw(g, { hide = false, dim = false } = {}) {
      if (hide || !minimapOpt.on) { alpha = 0; return; }
      const to = dim ? MINIMAP.dim : 1;
      alpha += Math.max(-0.11, Math.min(0.11, to - alpha)); // ぱっと切り替えず、なじませる（配信風のコメント欄と同じ）
      g.save(); g.globalAlpha = alpha;
      paint(g, smallRect(level, !!w.dopa), 5.5);
      g.restore();
    },
    // 大きい版（ポーズ）。box の中に収める。下に、印の見分け方を1行
    drawBig(g, box) {
      if (!minimapOpt.on || box.w < 200 || box.h < 120) return;
      const note = 34, r = fitMap(mapSize(level), { x: box.x + PAD, y: box.y + PAD, w: box.w - PAD * 2, h: box.h - PAD * 2 - note });
      g.save();
      paint(g, r, 8);
      g.font = `700 16px ${BODY}`; g.textAlign = 'left'; g.textBaseline = 'middle';
      const rows = [['me', '自分'], ['goal', 'ゴール'], ['bell', '中間地点']].filter(([k]) => k === 'me' || w.props.some((p) => p.t === (k === 'bell' ? 'checkpoint' : k)));
      const wide = rows.map(([, s]) => 20 + g.measureText(s).width), total = wide.reduce((a, b) => a + b, 0) + (rows.length - 1) * 16;
      let x = Math.max(box.x + 8, Math.min(box.x + box.w - total, r.x + r.w / 2 - total / 2));
      const y = r.y + r.h + PAD + 20;
      rows.forEach(([k, s], i) => { mark(g, k, x + 6, y, 5.5); g.fillStyle = '#fff3c4'; g.fillText(s, x + 20, y + 1); x += wide[i] + 16; });
      g.restore();
    },
  };
}
