// ものがたりの話の、坂と高低差（2026-12-25 追加、0.19.0。並び・高さはすべて仮）。
// 話の中身（敵・ボス・立て札・足場の並び）は src/levels.js の stage1〜19 のまま。ここでは、その地面を持ち上げ・掘り下げて、間に坂の列を差し込むだけ。
// 上に載っている物は、地面と一緒に上下する。足場・屋根は、1枚ずつ、下の地面のいちばん高い所に合わせて動く（途中で折れない）。
//
// 書き方：[x, 何, 数, 値]。x は、もとの（levels.js の）列。その列のすぐ手前で起きる。同じ x は、書いた順。
//   'J' 'L' '12' '34'  坂を、数だけ差し込む（J：急な上り、L：急な下り、12：ゆるい上り、34：ゆるい下り）。値：'s' すべる坂（下が ~）、'c' 坂に沿って金貨、'o' 差し込まず、もとの列を坂にする
//   'soft' 'steep'     x の手前にある段（もとの段差）を、坂に替える（数は書かない。null）。値は 's' だけ
//   '#' '~'            平らな列を、数だけ差し込む
//   '+'                高さだけを変える（段差・穴の向こう岸）。＋が上
//   'sign' 'coin' '='  物を足す：sign は [x, 'sign', 右へ何列, 文]、coin は [x, 'coin', 枚数, 上へ何マス]、= は [x, '=', 長さ, 上へ何マス]
// 決まり（守れていないと、ここで止まる）：坂の列の上に、動かない物（鐘・立て札・ばね・貝・ウツボ・うに など）・木箱・トゲを置かない。足場・屋根の途中に列を差し込まない。
// 高さは20マスまで（それより高いと、画面の見え方が変わる。play.js の w.tall）。幅は、もとの 115% まで（tools/check-levels.mjs が見る）。

export const RELIEF = {
  // 第一〜三話：ゆるい坂だけ
  s1: [
    [12, '12', 1], [20, '34', 1], [26, 'soft'], [31, 'soft'], [36, 'sign', 0, '坂でしゃがむと、下へすべる。\nいきおいのまま、跳ぶこともできる。'], [38, 'soft'],
    [86, '12', 1, 'c'], [95, '34', 1], [128, '12', 1], [143, '34', 1],
  ],
  s2: [
    [5, '12', 1], [10, '+', -1], [43, 'soft'], [46, 'soft'], [49, 'soft'], [84, '12', 1, 'c'], [91, '34', 1], [97, '12', 1], [100, 'soft'],
  ],
  s3: [[9, 'soft'], [13, 'soft'], [17, 'soft'], [42, '12', 1, 'c'], [50, '34', 1], [65, 'soft']],
  // 第四話から：きつい坂
  s4: [
    [8, 'sign', 0, 'きつい坂は、立っていても、少しずつ流れる。\nしゃがめば、いっきに すべりおりる。'], [10, 'J', 2, 'c'], [16, 'L', 2], [20, 'soft'], [24, 'soft'],
    [47, '12', 1], [56, '34', 1], [68, 'steep'], [95, 'J', 1], [103, 'L', 1], [108, 'steep'],
  ],
  s5: [
    [4, 'J', 1], [10, '+', -1], [33, 'steep'], [37, 'steep'], [55, 'J', 2, 'c'], [65, '34', 1], [73, 'L', 1], [96, 'soft'], [103, 'L', 1], [108, 'J', 1], [110, 'soft'],
  ],
  s6: [
    [9, 'J', 2, 'c'], [14, '34', 1], [20, 'L', 1], [21, 'soft'], [25, 'soft'], [45, 'J', 1], [51, 'L', 1],
    [72, 'J', 2, 'c'], [85, 'L', 2], [85, 'steep'], [85, '#', 2],
  ],
  s7: [
    [20, 'J', 1], [27, 'L', 1], [41, 'J', 1], [46, 'L', 1], [73, 'J', 2, 'c'], [79, 'L', 1], [90, 'L', 1], [108, '12', 1], [115, '34', 1], [119, 'J', 2], [126, 'steep'],
  ],
  // 第八話：ぬるぬる高架。すべる坂
  s8: [
    [12, 'L', 3, 's'], [37, '12', 2, 'c'], [46, 'J', 1], [67, '12', 1, 'o'], [71, '34', 1, 'o'], [81, '12', 1, 'o'], [85, '34', 1, 'o'], [104, '34', 1, 's'], [124, 'steep', null, 's'], [124, '~', 4], [131, 'J', 1], [140, 'soft'],
  ],
  s9: [
    [21, 'J', 2, 'c'], [25, 'L', 2], [42, 'J', 2], [47, 'L', 2], [66, 'J', 1, 'o'], [71, 'L', 1, 'o'], [113, 'steep'], [113, '#', 2], [120, 'J', 1], [127, 'J', 2, 'c'], [137, 'L', 3],
  ],
  s10: [
    [14, 'J', 3, 'c'], [21, 'L', 2], [27, '34', 1], [41, '12', 1, 'o'], [48, '34', 1], [85, 'steep'], [91, 'steep'], [122, 'steep'], [122, '#', 2], [131, 'J', 2], [136, 'steep'],
  ],
  s11: [
    [23, 'L', 1, 's'], [36, 'J', 1], [48, 'J', 2, 'c'], [53, 'L', 1], [55, 'L', 1], [71, '12', 1], [86, 'L', 2], [104, 'J', 1], [112, 'J', 1, 'o'], [116, 'L', 1, 'o'], [120, 'steep'], [120, '#', 2], [127, 'J', 2], [132, 'L', 1], [138, 'steep'],
  ],
  s12: [
    [5, 'J', 2, 'c'], [11, 'L', 1], [15, 'L', 1], [24, 'J', 1, 'o'], [41, 'L', 1], [46, 'soft'], [50, 'J', 1], [54, 'L', 1], [54, 'steep'],
  ],
  s13: [
    [7, 'J', 2, 'c'], [11, 'L', 2], [16, '12', 2], [22, 'L', 2], [36, 'J', 2, 'c'], [49, 'L', 2], [87, 'steep'], [93, 'steep'], [97, 'J', 1, 'o'], [109, 'L', 1, 'o'], [119, 'J', 1, 'o'], [124, 'L', 1, 'o'], [126, 'steep'], [133, 'J', 1, 'o'], [140, 'steep'],
  ],
  s14: [
    [24, '12', 1, 's'], [31, 'L', 1, 's'], [62, 'J', 1], [71, 'J', 2, 'c'], [86, 'L', 3], [112, 'J', 1, 'o'], [116, 'L', 1, 'o'], [120, 'steep'], [120, '#', 2], [125, '12', 1], [133, 'J', 1], [138, 'steep'],
  ],
  s15: [
    [6, 'J', 3, 'c'], [12, '34', 1], [19, 'L', 2], [27, 'J', 1], [36, 'L', 1], [46, 'steep'], [50, 'J', 2, 'c'], [54, 'L', 2], [54, 'steep'],
  ],
  s16: [
    [7, 'J', 2, 'c'], [13, 'L', 2], [21, 'L', 2, 's'], [44, 'J', 2], [71, 'J', 2, 'c'], [75, 'L', 1], [79, 'L', 1], [83, 'J', 1], [111, '+', -1],
    [121, 'J', 1, 'o'], [129, 'L', 1, 'o'], [131, 'steep'], [131, '#', 2], [138, 'J', 2], [146, 'L', 1], [151, 'steep'],
  ],
  s17: [
    [9, 'J', 2, 'c'], [13, 'L', 2], [20, 'J', 3, 'c'], [27, 'L', 1], [29, 'L', 2], [54, '12', 1, 'o'], [61, 'L', 1], [86, 'J', 2], [92, 'L', 2],
    [117, 'J', 1, 'o'], [122, 'L', 1, 'o'], [126, 'steep'], [130, 'J', 1], [137, 'J', 2], [147, 'L', 1], [149, 'L', 2],
  ],
  s18: [
    [7, 'J', 2, 'c'], [11, 'L', 1], [14, 'L', 1], [21, 'steep'], [27, 'steep'], [41, 'J', 2, 'c'], [45, 'L', 2], [58, 'steep'], [58, '#', 5], [64, 'J', 1, 'o'], [71, 'L', 1, 'o'], [103, 'J', 1, 'o'], [107, 'L', 1, 'o'],
    [133, 'J', 1, 'o'], [139, 'L', 1, 'o'], [141, 'steep'], [149, 'J', 1], [156, 'J', 2], [165, 'L', 2],
  ],
  // 第十九話：広間（ボスの動ける範囲）は平らのまま
  s19: [[10, 'L', 2, 's'], [21, '#', 2], [21, 'J', 2], [28, 'steep']],
};

const UP = { J: 1, 12: 1, L: -1, 34: -1 };
const FIXED = new Set(['start', 'goal', 'checkpoint', 'sign', 'spring', 'switch', 'chest', 'stall', 'inkpost', 'geyser', 'urchin', 'eel', 'turret', 'lift', 'liftv']);

// level（levels.js の builder が作った物）へ、坂と高低差を付けた新しいステージを返す
export function shape(level, path) {
  const { w, h } = level, stop = (x, text) => { throw new Error(`${level.name}：坂の指示 x=${x}：${text}`); };
  const at = (x, y) => (level.tiles[y] && level.tiles[y][x]) || '.';
  const top = Array.from({ length: w }, (_, x) => { let y = h; while (y > 0 && '#~'.includes(at(x, y - 1))) y -= 1; return y; }); // 地面のいちばん上の行（穴は h）
  // ---- 列を並べ直す。cols：{ x もとの列（差し込んだ列は、手本にする列）, g 地面の行（穴は null）, off 持ち上げた分, s 坂の文字, slick, add 差し込んだか } ----
  const cols = [], to = new Int32Array(w), extra = [];
  let cur = 0;
  const steps = path.map((p, i) => ({ x: p[0], k: p[1], n: p[2], v: p[3] || '', i })).sort((a, b) => a.x - b.x || a.i - b.i);
  let over = []; // 'o'：これから来る列を坂にする
  for (let x = 0, si = 0; x < w; x += 1) {
    let g = x && top[x - 1] < h ? top[x - 1] : top[x]; // 差し込む列の、もとの地面の高さ
    while (si < steps.length && steps[si].x === x) {
      const { k, n, v } = steps[si]; si += 1;
      const put = (s, slick) => { if (!(g < h)) stop(x, '穴の中には差し込めない'); cols.push({ x, g, off: cur, s, slick, add: true }); };
      const slope = (c, slick) => { if (UP[c] < 0) cur -= 1; const x0 = cols.length; for (const ch of c) put(ch, slick); if (UP[c] > 0) cur += 1; return x0; };
      if (k === '+') cur += n;
      else if (k === 'sign' || k === 'coin' || k === '=') extra.push({ k, n, v, at: cols.length });
      else if (k === '#' || k === '~') { g = Math.min(top[x], h); for (let i = 0; i < n; i += 1) put('', k === '~'); } else if (k === 'soft' || k === 'steep') {
        const d = top[x - 1] - top[x]; if (!d || !(top[x - 1] < h) || !(top[x] < h)) stop(x, '段差が無い');
        const c = k === 'soft' ? (d > 0 ? '12' : '34') : d > 0 ? 'J' : 'L';
        g = top[x - 1]; const keep = cur; for (let i = 0; i < Math.abs(d); i += 1) slope(c, v === 's'); cur = keep; g = top[x];
      } else if (UP[k]) {
        if (v.includes('o')) { for (let i = 0; i < n; i += 1) over.push(...[...k].map((ch, j) => ({ ch, up: UP[k], first: j === 0, last: j === k.length - 1 }))); continue; }
        for (let i = 0; i < n; i += 1) { const x0 = slope(k, v.includes('s')); if (v.includes('c')) for (let q = x0; q < cols.length; q += 1) extra.push({ k: 'coin', n: 1, v: 1, at: q }); }
      } else stop(x, `知らない指示「${k}」`);
    }
    to[x] = cols.length;
    const o = over.shift();
    if (o && o.first && o.up < 0) cur -= 1;
    if (o && !(top[x] < h)) stop(x, '穴の中は坂にできない');
    cols.push({ x, g: top[x] < h ? top[x] : null, off: cur, s: o ? o.ch : '', slick: false, add: false });
    if (o && o.last && o.up > 0) cur += 1;
  }
  if (over.length || steps.some((s) => s.x >= w)) stop(w, 'ステージの外まで続いている');
  // ---- 足場・屋根（横につながった1枚ずつ）と、木箱・門・トゲ ----
  const boards = [], cells = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const c = at(x, y); if (c === '.' || y >= top[x]) continue;
    if ('BG^'.includes(c) && !(c === 'G' && !(top[x] < h))) { if (cols[to[x]].s) stop(x, `坂の列に「${c}」がある`); cells.push({ x, y, c }); continue; }
    let z = x; while (z + 1 < w && at(z + 1, y) === c && y < top[z + 1]) z += 1;
    if (to[z] - to[x] !== z - x) stop(x, `足場（${x}〜${z}）の途中に、列を差し込んでいる`);
    const off = Math.max(...cols.slice(to[x], to[z] + 1).map((q) => q.off + (q.s ? 1 : 0)));
    boards.push({ x0: to[x], x1: to[z], y, c, off }); x = z;
  }
  // ---- 高さ：いちばん低い地面の下に2行、いちばん高い地面の上に8行（もとのステージと同じくらい）あける ----
  const lows = cols.filter((c) => c.g != null && c.g > 2).map((c) => c.g - c.off), padT = Math.max(0, 8 - Math.min(...lows)), H = Math.max(h, Math.max(...lows) + 2) + padT, W = cols.length;
  if (H > 20) stop(0, `高さが ${H} になる（20 まで）`);
  const rows = Array.from({ length: H }, () => new Array(W).fill('.')), set = (x, y, c) => { if (y >= 0 && y < H && x >= 0 && x < W) rows[y][x] = c; };
  cols.forEach((c, x) => {
    if (c.g == null) return;
    const y0 = c.g <= 2 ? c.g : c.g - c.off + padT; // ステージの端の、天井までの壁は、そのまま
    for (let y = y0; y < H; y += 1) set(x, y, '#');
    if (c.slick || (!c.add && at(c.x, c.g) === '~')) set(x, y0, '~');
    if (c.s) set(x, y0 - 1, c.s);
  });
  for (const b of boards) for (let x = b.x0; x <= b.x1; x += 1) set(x, b.y - b.off + padT, b.c);
  for (const { x, y, c } of cells) { const q = to[x], y1 = y - cols[q].off + padT; set(q, y1, c); if (y === 0) for (let r = 0; r < y1; r += 1) set(q, r, c); } // 天井までの門は、上へのばす
  // ---- 物 ----
  const ents = level.ents.map((e) => {
    const q = to[e.x], c = cols[q];
    if (c.s && FIXED.has(e.t)) stop(e.x, `坂の列に「${e.t}」がある`);
    if (e.t === 'lift' || e.t === 'liftv') { const d = e.t === 'lift' ? Number(e.dist) + 2 : 2; for (let x = e.x; x <= e.x + d && x < w; x += 1) if (cols[to[x]].off !== c.off || to[x] - q !== x - e.x) stop(e.x, '動く床の通り道で、高さが変わっている'); }
    // 足場の上の物は、足場と一緒に動く
    const on = boards.filter((b) => q >= b.x0 && q <= b.x1 && b.y > e.y && b.y - e.y <= 3).sort((a, b) => a.y - b.y)[0];
    return { ...e, x: q, y: e.y - (on ? on.off : c.off) + padT };
  });
  const ground = (x) => { const c = cols[x]; if (!c || c.g == null) stop(x, '足した物の下に地面が無い'); return c.g - c.off + padT; };
  for (const { k, n, v, at: x } of extra) {
    if (k === 'sign') { if (cols[x + n].s) stop(x, '立て札が坂の上'); ents.push({ t: 'sign', x: x + n, y: ground(x + n) - 1, text: v }); } else if (k === 'coin') for (let i = 0; i < n; i += 1) ents.push({ t: 'coin', x: x + i, y: ground(x + i) - 1 - v }); else { const y = Math.min(...Array.from({ length: n }, (_, i) => ground(x + i))) - v; for (let i = 0; i < n; i += 1) set(x + i, y, '='); }
  }
  return { ...level, version: 2, w: W, h: H, tiles: rows.map((r) => r.join('')), ents };
}
export const reliefOf = (id, level) => (RELIEF[id] ? shape(level, RELIEF[id]) : level);
