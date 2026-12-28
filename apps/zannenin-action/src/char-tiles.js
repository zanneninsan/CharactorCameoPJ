// キャラクターの画面（src/scenes/chars.js）の、顔のタイルの格子と、画面の並びの寸法。2026-12-29 追加（0.27.3）。
// ユーザー指定：「キャラクター増えて来たから、キャラの選び方を変えたい。タイル状にして格ゲーみたいにするとか」。数・寸法・回りこみ方は仮。
// ここは計算だけ（絵・入力・記録を読まない）。並びは人数だけで決まるので、キャラを足しても、ここは直さなくてよい。点検：tools/char-tiles.test.mjs
export const COLS = 6, VIEW = 3; // 1行の数と、いちどに見せる行の数（18体まで。それより多いときは、カーソルの行が見えるように、行で送る）
export const TILE = 94, GAP = 8, LEFT = 52, TOP = 114; // 右の端は 656。実績の板（feats-board.js の BOARD.x = 664）に掛けない
const PITCH = TILE + GAP;

// 下の端に置く物。hit は押せる範囲（88 以上。スマホの横持ち 640×360 で、実寸 44px）
export const FOOT = 632; // これより下が、「もどる」・カラーの行・「決定」と、操作の1行
export const BACK = { x: LEFT, y: 652, w: 140, h: 46, hit: { x: LEFT - 8, y: FOOT, w: 156, h: 88 } };
export const OK = { x: 1092, y: 650, w: 148, h: 50, hit: { x: 1076, y: FOOT, w: 180, h: 88 } }; // 横持ちのスマホだけ（右下の丸い「決定」「戻る」を出さないので）
export const colorBox = (touch) => { const x = touch ? 694 : 776, w = touch ? 366 : 398; return { x, y: 654, w, h: 38, hit: { x, y: FOOT, w, h: 88 } }; };

// n 体を並べる。top：いちばん上に見せる行（送ったとき）。rect(i)：i 番のタイル（見えていなければ null）、empty：空きマス、cardTop：説明の札の上端
export function tileLayout(n, top = 0) {
  const rows = Math.max(1, Math.ceil(n / COLS)), view = Math.min(VIEW, rows);
  const cell = (i) => ({ x: LEFT + (i % COLS) * PITCH, y: TOP + (Math.floor(i / COLS) - top) * PITCH, w: TILE, h: TILE });
  const seen = (i) => { const r = Math.floor(i / COLS) - top; return r >= 0 && r < view; };
  return {
    rows, view, cardTop: TOP + view * PITCH - GAP + 12,
    rect: (i) => (i >= 0 && i < n && seen(i) ? cell(i) : null),
    empty: Array.from({ length: rows * COLS - n }, (_, k) => n + k).filter(seen).map(cell),
  };
}
// いちばん上に見せる行を、i 番のタイルが見えるように動かす（「もどる」にいる間は、そのまま）
export function topFor(i, n, top) {
  const { rows, view } = tileLayout(n), r = Math.floor(i / COLS);
  return Math.max(0, Math.min(rows - view, i >= n ? top : Math.max(r - view + 1, Math.min(top, r))));
}
// カーソルを1つ動かす。番号 n は「もどる」。col：上下で行き来する間も覚えておく列
//   左右……同じ行の中で回りこむ　上下……行のつぎは「もどる」、そのつぎは反対の端の行。下の行に その列のタイルが無ければ、その行のいちばん右
export function moveTile(i, dir, n, col) {
  const rows = Math.ceil(n / COLS), r = i >= n ? rows : Math.floor(i / COLS);
  if (dir === 'left' || dir === 'right') {
    if (i >= n) return { i, col };
    const len = Math.min(COLS, n - r * COLS), c = ((i % COLS) + (dir === 'right' ? 1 : -1) + len) % len;
    return { i: r * COLS + c, col: c };
  }
  const to = (r + (dir === 'down' ? 1 : -1) + rows + 1) % (rows + 1);
  return { i: to === rows ? n : Math.min(to * COLS + col, n - 1), col };
}

// 説明の札の中の並び（画面の座標）。行が2つまでで下が空くときは、字と行を少し大きくする（k 倍）。
//   blurb：紹介、traits：特長4つ（右に、話・達成率・金の印の3行）、feats：実績の行、links：制作者の行（ことわり書きだけのときは、そこに出す）、note：いちばん下の小さい行
const CARD_H = 214, ROOMY = 1.25; // 3行の格子でも、FOOT のあたりに収まる高さ
export function cardLayout(top) {
  const k = Math.max(1, Math.min(ROOMY, (FOOT - top) / CARD_H)), at = (v) => Math.round(top + v * k), px = (v) => Math.round(v * k), x = LEFT + 16, w = COLS * PITCH - GAP - 32;
  const feats = { x, y: at(122), w, h: px(38) }, links = { x, y: at(165), w, h: px(28) }, under = feats.y + feats.h;
  return {
    k, px, x, w, box: { x: LEFT, y: top, w: w + 32, h: px(CARD_H) },
    blurb: at(27), traits: [50, 71, 92, 113].map(at),
    feats: { ...feats, hit: { x: LEFT, y: under + 2 - 88, w: w + 32, h: 88 } }, // 押せる範囲は、上の特長の行まで（すぐ下は、制作者の行）
    links: { ...links, hit: { y: under + 3, h: 88 } },
    note: at(207),
  };
}
