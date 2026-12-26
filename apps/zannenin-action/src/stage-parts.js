// 0.17.0 で足した、坂と、からくり（色玉・色ブロック・動く床・風など）の定義。名前と動きは仮。
// ここはデータだけ（画面にも、ほかのファイルにも頼らない）。動きは gimmicks.js、坂の当たりは slopes.js、絵は parts-draw.js。
// ステージ工房のパレット・設定欄、読み込みの検査、AIエージェント向けの手引き（tools/make-stage-guide.mjs）は、すべてこの表から作る。

// 坂。[左の端の高さ, 右の端の高さ]（マスの下の辺から。1 = マスの上の辺）。
// ゆるい坂は、2マスで1マス上がる（1→2 の順で右上がり、3→4 の順で右下がり）。
export const SLOPES = {
  J: [0, 1], L: [1, 0],
  1: [0, 0.5], 2: [0.5, 1],
  3: [1, 0.5], 4: [0.5, 0],
};
export const SLOPE_CHARS = Object.keys(SLOPES).join('');

// 色のからくり。小文字＝切のときに有る、大文字＝入のときに有る。印（mark）は、色が見分けにくい人のため。
export const COLORS = {
  r: { name: '赤', mark: '●', hex: '#ff5a5a', dark: '#7a1420', light: '#ffc0b8' },
  a: { name: '青', mark: '▲', hex: '#4a9dff', dark: '#12306e', light: '#c4e2ff' },
  y: { name: '黄', mark: '■', hex: '#ffcf3a', dark: '#6e4c08', light: '#fff0b8' },
};
export const COLOR_KEYS = Object.keys(COLORS);
export const isColorTile = (ch) => ch !== undefined && ch.length === 1 && !!COLORS[ch.toLowerCase()];

// 時間で出入りする床：BEAT 秒ごとに、t と T が入れかわる。BEAT_WARN：消える前に、ちらついて知らせる秒
export const BEAT = 1.8;
export const BEAT_WARN = 0.5;

// 乗ると崩れる・色や時間で消える床。やられた・落ちたときの戻る場所にはしない。
export const UNSTEADY = `C${COLOR_KEYS.join('')}${COLOR_KEYS.join('').toUpperCase()}tTK`;
// 消えていても、あとからまた現れる物（開いた門・崩れた床・色・時間）。戻る場所の体の所に、これが重なる所は、ほかに無いときだけ選ぶ（鍵の扉・壊せるブロックは、一度なくなると戻らない）。
export const COMEBACK = `GC${COLOR_KEYS.join('')}${COLOR_KEYS.join('').toUpperCase()}tT`;

// タイル。group：工房のパレットの見出し（slope：坂、trick：からくり）。note：手引きに書く、ふるまいの説明。
export const PART_TILES = [
  { ch: 'J', id: 'slopeUp', name: '急な坂（右上がり）', group: 'slope', slope: true, note: '1マス進むと1マス上がる' },
  { ch: 'L', id: 'slopeDown', name: '急な坂（右下がり）', group: 'slope', slope: true, note: '1マス進むと1マス下がる' },
  { ch: '1', id: 'gentleUp1', name: 'ゆるい坂（右上がり・前半）', group: 'slope', slope: true, note: '2マスで1マス上がる坂の、低い側。右に必ず 2 を置く' },
  { ch: '2', id: 'gentleUp2', name: 'ゆるい坂（右上がり・後半）', group: 'slope', slope: true, note: '2マスで1マス上がる坂の、高い側。左に必ず 1 を置く' },
  { ch: '3', id: 'gentleDown1', name: 'ゆるい坂（右下がり・前半）', group: 'slope', slope: true, note: '2マスで1マス下がる坂の、高い側。右に必ず 4 を置く' },
  { ch: '4', id: 'gentleDown2', name: 'ゆるい坂（右下がり・後半）', group: 'slope', slope: true, note: '2マスで1マス下がる坂の、低い側。左に必ず 3 を置く' },
  ...COLOR_KEYS.map((c) => ({ ch: c, id: `color_${c}`, name: `${COLORS[c].name}ブロック（はじめから有る）`, group: 'trick', solid: true, note: `${COLORS[c].name}が「切」の間だけ有る。${COLORS[c].name}が「入」になると消えて通れる` })),
  ...COLOR_KEYS.map((c) => ({ ch: c.toUpperCase(), id: `color_${c}2`, name: `${COLORS[c].name}ブロック（はじめは無い）`, group: 'trick', solid: true, note: `${COLORS[c].name}が「入」の間だけ有る。はじめは、すけて見えるだけで通れる` })),
  { ch: 't', id: 'beat1', name: '出たり消えたりする床（表）', group: 'trick', solid: true, note: `${BEAT}秒ごとに、有る・無いが入れかわる。始まったときは有る` },
  { ch: 'T', id: 'beat2', name: '出たり消えたりする床（裏）', group: 'trick', solid: true, note: `t と逆。t が消えている間だけ有る` },
  { ch: 'K', id: 'keydoor', name: '鍵の扉', group: 'trick', solid: true, note: '鍵を1つ使って開く。つながった K は、まとめて開く。開いたら戻らない' },
];

const COLOR_PICK = COLOR_KEYS.map((c) => [c, `${COLORS[c].name}${COLORS[c].mark}`]);
// つなぐ色：''＝いつも動く。小文字＝その色が「切」の間だけ、大文字＝「入」の間だけ動く
const LINK_PICK = [['', 'いつも'], ...COLOR_KEYS.flatMap((c) => [[c, `${COLORS[c].name}が切の間`], [c.toUpperCase(), `${COLORS[c].name}が入の間`]])];

// 配置物。props の type：num（min・max・step・default）、pick（options＝[値, 名前] の列）。
// 足もとのマス（x, y）に置く。floor: true は、下に床が要る物。
export const PART_ENTS = {
  orb: {
    name: '色玉スイッチ', group: 'gimmick', w: 1, h: 1, color: '#ff5a5a',
    note: '宙に浮く玉。当てると、その色の「入・切」が切り替わる。同じ色のブロック・動く床・風が、いっせいに変わる。玉に当たった弾は、そこで消える。必殺技・奥義では動かない',
    props: {
      color: { label: '色', type: 'pick', options: COLOR_PICK, default: 'r' },
      by: { label: '何で動くか', type: 'pick', options: [['both', '弾でも打撃でも'], ['shot', '弾だけ'], ['hit', '打撃だけ']], default: 'both' },
      sec: { label: '元に戻るまでの秒（0＝戻らない）', type: 'num', min: 0, max: 30, step: 0.5, default: 0 },
    },
  },
  plate: {
    name: 'ふみ板', group: 'gimmick', w: 1, h: 1, color: '#d4a72c', floor: true,
    note: '自機か地上の敵が乗っている間、その色の「入・切」が逆になる。降りてから sec 秒たつと戻る',
    props: {
      color: { label: '色', type: 'pick', options: COLOR_PICK, default: 'r' },
      sec: { label: '降りてから戻るまでの秒', type: 'num', min: 0, max: 30, step: 0.5, default: 0 },
    },
  },
  mover: {
    name: '動く床（ななめ・回る）', group: 'gimmick', w: 3, h: 1, color: '#d4a72c',
    note: '上からだけ乗れる床。x, y は床の左の端のマスで、床の上の面は、そのマスの上の辺。通り道の点線が画面に見える。地形はすり抜ける',
    props: {
      dx: { label: '横に動くマス数（右が＋）', type: 'num', min: -40, max: 40, step: 1, default: 4 },
      dy: { label: '縦に動くマス数（上が＋）', type: 'num', min: -40, max: 40, step: 1, default: 3 },
      sec: { label: '片道（回るときは1周）の秒', type: 'num', min: 1, max: 20, step: 0.5, default: 3 },
      wid: { label: '床の幅（マス）', type: 'num', min: 1, max: 6, step: 1, default: 3 },
      mode: { label: '動き方', type: 'pick', options: [['swing', '行ったり来たり'], ['ride', '乗ると動く'], ['circle', '回る（右回り）'], ['circleL', '回る（左回り）']], default: 'swing' },
      phase: { label: 'はじめの位置（0〜1。1で1往復・1周）', type: 'num', min: 0, max: 1, step: 0.05, default: 0 },
      link: { label: '動くとき', type: 'pick', options: LINK_PICK, default: '' },
    },
  },
  wind: {
    name: '風', group: 'gimmick', w: 1, h: 1, color: '#bfe9ff',
    note: '自機だけを運ぶ。上向きは、中にいる間ずっと持ち上げる（下を押すと、ゆっくり降りる）。横向きは、押し流す（追い風なら、跳べる幅がのびる）',
    props: {
      dir: { label: '向き', type: 'pick', options: [['up', '上'], ['right', '右'], ['left', '左']], default: 'up' },
      len: { label: '届く長さ（マス）', type: 'num', min: 1, max: 40, step: 1, default: 6 },
      wid: { label: '幅（マス。上向きは右へ、横向きは上へ広がる）', type: 'num', min: 1, max: 10, step: 1, default: 2 },
      link: { label: '吹くとき', type: 'pick', options: LINK_PICK, default: '' },
    },
  },
  key: {
    name: '鍵', group: 'gimmick', w: 1, h: 1, color: '#ffd84a',
    note: '触れると手に入る。何本でも持てる。やられても無くならない。鍵の扉（K）に触れると、1本使って開く',
  },
  warp: {
    name: 'ワープの輪', group: 'gimmick', w: 1, h: 2, color: '#b48cff',
    note: '同じ番号の輪どうしがつながる（2つで1組）。くぐると、もう片方の輪へ出る。番号の相手がいない輪は、動かない',
    props: { id: { label: '番号（同じ番号どうしがつながる）', type: 'num', min: 1, max: 9, step: 1, default: 1 } },
  },
};

// 設定の値を、決まりの範囲へ整える（壊れたデータ・手書きの文字でも落ちない）
export function cleanProp(def, v) {
  if (def.type === 'num') {
    const n = typeof v === 'number' ? v : parseFloat(v);
    if (!Number.isFinite(n)) return def.default;
    const s = Math.round(Math.max(def.min, Math.min(def.max, n)) / def.step) * def.step;
    return Number(s.toFixed(3));
  }
  if (def.type === 'pick') return def.options.some(([k]) => k === v) ? v : def.default;
  return v != null ? String(v).slice(0, 200) : def.default;
}

// 動く床が通る場所。k：0〜1（往復は片道の進み、回る床は1周の進み）。x0, y0 は、置いた所の床の中心と上の面（px）
export function moverAt(o, k) {
  const D = o.T || 64, mx = o.dx * D, my = -o.dy * D;
  if (o.mode === 'circle' || o.mode === 'circleL') {
    // 置いた所から (dx, dy) 離れた点のまわりを回る
    const a0 = Math.atan2(-my, -mx), r = Math.hypot(mx, my), a = a0 + (o.mode === 'circle' ? 1 : -1) * k * Math.PI * 2;
    return [o.x0 + mx + Math.cos(a) * r, o.y0 + my + Math.sin(a) * r];
  }
  const e = 0.5 - 0.5 * Math.cos(k * Math.PI);
  return [o.x0 + mx * e, o.y0 + my * e];
}
// 速すぎて乗れない床にならないように、片道（1周）の秒に下限を付ける。平均で毎秒 MOVER_MAX マスまで
export const MOVER_MAX = 6;
export function moverSec(o) {
  const d = Math.hypot(o.dx, o.dy) * (String(o.mode).startsWith('circle') ? Math.PI * 2 : 1);
  return Math.max(o.sec, d / MOVER_MAX);
}
