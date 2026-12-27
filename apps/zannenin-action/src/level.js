// ステージのデータ形式、タイルと配置物の定義、タイルと背景の描画。
// ゲーム本体とステージエディタの両方がここを使う。
import { assets, drawFrame } from './assets.js';
import { currentChar } from './characters.js';
import { PART_TILES, PART_ENTS, SLOPES, SLOPE_CHARS, isColorTile, cleanProp } from './stage-parts.js';
import { paintSlope, drawPartTile, drawPartIcon } from './parts-draw.js';

export const W = 1280;
export const H = 720;
export const TILE = 64;
// データの形の版。2（0.17.0）：坂とからくり（stage-parts.js）、縦の上限 160。1 のデータも、そのまま読める（知らない文字・配置物は、読み飛ばす）。
export const LEVEL_VERSION = 2;
// maxCells：幅×高さの上限（横も縦も上限いっぱいの、重すぎるステージを作らせない）。maxEnts：配置物の数
export const LEVEL_LIMITS = { minW: 20, maxW: 400, minH: 12, maxH: 160, maxCells: 40000, maxEnts: 600 };

// タイル。ch はステージデータ内の1文字。
export const TILE_DEFS = [
  { ch: '.', id: 'empty', name: '消す' },
  { ch: '#', id: 'solid', name: '地面', solid: true },
  { ch: '=', id: 'oneway', name: 'すり抜け床', oneway: true },
  { ch: '^', id: 'spike', name: 'トゲ', hazard: true },
  { ch: 'B', id: 'breakable', name: '壊せるブロック', solid: true, breakable: true },
  // しかけの床（名前と動きは仮）。固さの判定は play/ground.js（崩れる床と門は、状態で変わる）。
  { ch: '~', id: 'slip', name: 'ぬるぬる床（すべる）', solid: true },
  { ch: 'C', id: 'crumble', name: '崩れる床', solid: true },
  { ch: 'G', id: 'gate', name: '門（スイッチで開く）', solid: true },
  // 坂と、色・時間・鍵のからくり（2026-12-25。stage-parts.js）
  ...PART_TILES,
];
// 地面として続いて見えるタイル（下の地面に「表面」の絵を出さない）
const GROUNDISH = `#~C${SLOPE_CHARS}`;
const TILE_BY_CH = Object.assign(Object.create(null), Object.fromEntries(TILE_DEFS.map((t) => [t.ch, t])));
export function tileDef(ch) { return TILE_BY_CH[ch] || TILE_BY_CH['.']; }

// 舞台（見た目と曲）。
export const THEMES = {
  shimokita: { name: '下北沢の夕方', bg: 'bg-shimokita', bgm: 'shimokita', sky: ['#f6a15b', '#b0527a', '#3b2a5c'] },
  neosaitama: { name: 'ネオサイタマの夜', bg: 'bg-neosaitama', bgm: 'neosaitama', sky: ['#0b1030', '#3a1650', '#7a1f6a'] },
  cathedral: { name: '大聖堂', bg: 'bg-cathedral', bgm: 'cathedral', sky: ['#0a0810', '#1c1420', '#3a2a12'] },
  // 2026-12-21 追加（名前は仮）
  harbor: { name: '朝の港', bg: 'bg-harbor', bgm: 'harbor', sky: ['#ffd9b8', '#f3b7c4', '#7fb6e6'] },
  aquarium: { name: '夜の水族館', bg: 'bg-aquarium', bgm: 'aquarium', sky: ['#050a1e', '#0a2a4a', '#0e4a6a'] },
  // 2026-12-22 追加（スペシャルステージの舞台。名前は仮）
  livehouse: { name: 'ライブハウス', bg: 'bg-livehouse', bgm: 'livehouse', sky: ['#3a1650', '#1a1040', '#0a0616'] },
  // 2026-12-25 追加（第一章のラスボスの舞台。名前は仮。曲は、あるものを使う）
  waterway: { name: 'ぬるぬるの地下水路', bg: 'bg-waterway', bgm: 'aquarium', sky: ['#120a24', '#2a1a4a', '#3c3a72'] },
};

// 配置物。x, y はタイル座標（左下のタイル）。w, h はタイル数（エディタでの大きさの目安）。
// group: 'system' | 'gimmick' | 'enemy' | 'item'。unique は1ステージに1つまで。props は追加の設定項目。
export const ENT_DEFS = {
  start: { name: 'スタート', group: 'system', w: 1, h: 2, unique: true, color: '#4fd1ff' },
  goal: { name: 'ゴール', group: 'system', w: 1, h: 3, unique: true, color: '#ffd84a' },
  checkpoint: { name: '中間の鐘', group: 'system', w: 1, h: 1, color: '#ffe9a0', sheet: 'items', frame: 7 },
  sign: { name: '立て札', group: 'system', w: 1, h: 1, color: '#c9a36a', props: { text: { label: '文章', type: 'text', default: 'ここに文章' } } },
  // しかけ（名前と動きは仮）。絵は assets/sprites/gimmicks。
  spring: { name: 'ばね', group: 'gimmick', w: 1, h: 1, color: '#d4a72c', sheet: 'gimmicks', frame: 0 },
  lift: { name: '動く床（左右）', group: 'gimmick', w: 3, h: 1, color: '#d4a72c', sheet: 'gimmicks', frame: 2, props: { dist: { label: '動くマス数（右が＋、−12〜12）', type: 'line', default: '4' } } },
  liftv: { name: '動く床（上下）', group: 'gimmick', w: 3, h: 1, color: '#d4a72c', sheet: 'gimmicks', frame: 2, props: { dist: { label: '動くマス数（上が＋、−12〜12）', type: 'line', default: '4' } } },
  switch: { name: 'スイッチ（門を開け閉め）', group: 'gimmick', w: 1, h: 1, color: '#ff5a5a', sheet: 'gimmicks', frame: 3 },
  geyser: { name: '墨の噴き出し口', group: 'gimmick', w: 1, h: 1, color: '#2c3f9a', sheet: 'gimmicks', frame: 7 },
  // からくり（2026-12-25。色玉・ふみ板・ななめに動く床・風・鍵・ワープ。stage-parts.js）
  ...PART_ENTS,
  slime: { name: 'ぬるぬるスライム', group: 'enemy', w: 1, h: 1, color: '#a05be0', sheet: 'e-slime', frame: 0 },
  octo: { name: 'タコ歩兵', group: 'enemy', w: 1, h: 2, color: '#e0503a', sheet: 'e-octo', frame: 0 },
  squid: { name: 'イカ砲兵', group: 'enemy', w: 1, h: 2, color: '#9fd6f0', sheet: 'e-squid', frame: 0 },
  snail: { name: 'よろい貝', group: 'enemy', w: 2, h: 1, color: '#3c5fb0', sheet: 'e-snail', frame: 0 },
  jelly: { name: 'しびれクラゲ', group: 'enemy', w: 1, h: 2, color: '#f2a6c8', sheet: 'e-jelly', frame: 0 },
  crab: { name: 'はさみガニ', group: 'enemy', w: 2, h: 1, color: '#d9552b', sheet: 'e-crab', frame: 0 },
  puffer: { name: 'はりふぐ', group: 'enemy', w: 1, h: 2, color: '#f2c84a', sheet: 'e-puffer', frame: 0 },
  eel: { name: 'つぼウツボ', group: 'enemy', w: 2, h: 1, color: '#9a5a3c', sheet: 'e-eel', frame: 1 },
  flyfish: { name: 'やりトビウオ', group: 'enemy', w: 2, h: 2, color: '#a9c8ee', sheet: 'e-flyfish', frame: 3 },
  turret: { name: 'ふじつぼ砲', group: 'enemy', w: 2, h: 1, color: '#b0486a', sheet: 'e-turret', frame: 1 },
  star: { name: 'はりつきヒトデ（天井の下に）', group: 'enemy', w: 1, h: 1, color: '#d9546e', sheet: 'e-star', frame: 0 },
  urchin: { name: 'とげウニ', group: 'enemy', w: 1, h: 1, color: '#5a4a8c', sheet: 'e-urchin', frame: 0 },
  seahorse: { name: 'たつのこ（水でっぽう）', group: 'enemy', w: 1, h: 2, color: '#f0a040', sheet: 'e-seahorse', frame: 0 },
  clione: { name: 'ふりむきクリオネ', group: 'enemy', w: 1, h: 2, color: '#dff4ff', sheet: 'e-clione', frame: 0 },
  bigslime: { name: '大スライム', group: 'enemy', w: 2, h: 2, color: '#a05be0', sheet: 'e-slime', frame: 0 },
  bigocto: { name: '大タコ', group: 'enemy', w: 2, h: 3, color: '#e0503a', sheet: 'e-octo', frame: 0 },
  bigsnail: { name: '大よろい貝', group: 'enemy', w: 3, h: 2, color: '#3c5fb0', sheet: 'e-snail', frame: 0 },
  boss: { name: 'ボス：大ぬるぬる', group: 'enemy', w: 4, h: 4, unique: true, color: '#7a3bd0', sheet: 'boss-kraken', frame: 0 },
  boss2: { name: 'ボス：大ぬめぬめ', group: 'enemy', w: 4, h: 4, unique: true, color: '#2c3f9a', sheet: 'boss-squid', frame: 0 },
  boss3: { name: 'ボス：大はさみ', group: 'enemy', w: 5, h: 3, unique: true, color: '#b02a2a', sheet: 'boss-crab', frame: 0 },
  boss4: { name: 'ボス：大あんこう', group: 'enemy', w: 5, h: 4, unique: true, color: '#3a2f6a', sheet: 'boss-angler', frame: 0 },
  // スペシャルステージのライバル（ゲスト）。hidden：エディタの一覧と、図鑑の海のいきものには出さない（絵を、その場面に入るときにだけ読み込むため）。図鑑では「相手役」の段に載る（src/dex-rivals.js）。
  boss5: { name: 'ゲスト：エリセ・ヴーガ', group: 'enemy', w: 1, h: 3, unique: true, hidden: true, color: '#6ff0ea', sheet: 'erise/p-move', frame: 0 },
  boss6: { name: 'ゲスト：夜桜はなび', group: 'enemy', w: 1, h: 3, unique: true, hidden: true, color: '#ffb7d5', sheet: 'hanabi/p-move', frame: 0 },
  // 第一章のラスボス（第十九話）。hidden のわけは、ゲストと同じ
  boss7: { name: 'うーぱ', group: 'enemy', w: 1, h: 3, unique: true, hidden: true, color: '#ff9fc6', sheet: 'upa/p-move', frame: 0 },
  // 第一話のおけいこ用のしかけ（hidden：エディタの一覧には出さない。play/items.js の「出張布教所」「墨の関所」）
  stall: { name: '出張布教所（二段跳びを授かる）', group: 'gimmick', w: 1, h: 2, hidden: true, color: '#d4a72c' },
  inkpost: { name: '墨の関所（墨を3つ消すと門が開く）', group: 'gimmick', w: 2, h: 1, hidden: true, color: '#b0486a', sheet: 'e-turret', frame: 2 },
  coin: { name: '金貨', group: 'item', w: 1, h: 1, color: '#ffd84a', sheet: 'items', frame: 4 },
  ramen: { name: 'ラーメン（回復）', group: 'item', w: 1, h: 1, color: '#ff9d5c', sheet: 'items', frame: 0 },
  drink: { name: 'エナドリ（ゲージ）', group: 'item', w: 1, h: 1, color: '#6fb7ff', sheet: 'items', frame: 1 },
  tea: { name: 'アイスティー（全回復）', group: 'item', w: 1, h: 1, color: '#c98a4a', sheet: 'items', frame: 2 },
  tarako: { name: 'たらこ（弾）', group: 'item', w: 1, h: 1, color: '#ff8fb0', sheet: 'items', frame: 3 },
  kiku: { name: '菊（経験値）', group: 'item', w: 1, h: 1, color: '#ffe24a', sheet: 'items', frame: 5 },
  chest: { name: '宝箱', group: 'item', w: 1, h: 1, color: '#d4a72c', sheet: 'items', frame: 6 },
};

export function blankLevel(w = 60, h = 12) {
  const tiles = [];
  for (let y = 0; y < h; y += 1) {
    const row = new Array(w).fill('.');
    if (y >= h - 2) row.fill('#');
    tiles.push(row);
  }
  return {
    version: LEVEL_VERSION,
    name: 'あたらしいステージ',
    theme: 'shimokita',
    w, h, tiles,
    ents: [{ t: 'start', x: 2, y: h - 3 }, { t: 'goal', x: w - 4, y: h - 3 }],
  };
}

// 受け取ったデータ（保存データ・共有コード・手書き）を、ゲームで使える形へ整える。
// tiles は「文字の配列の配列」（書き換えできる形）にする。壊れたデータでも落ちない。
export function normalizeLevel(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const L = LEVEL_LIMITS;
  const rowsIn = Array.isArray(src.tiles) ? src.tiles : [];
  let h = Math.max(L.minH, Math.min(L.maxH, Math.floor(Number(src.h)) || rowsIn.length || L.minH));
  let w = Math.floor(Number(src.w)) || 0;
  if (!w) for (const r of rowsIn) w = Math.max(w, (r && Number(r.length)) || 0);
  w = Math.max(L.minW, Math.min(L.maxW, w || 60));
  if (w * h > L.maxCells) h = Math.floor(L.maxCells / w); // 大きすぎるときは、上を切り落とす（地面は下にあるため）
  const tiles = [];
  // 行が足りないときは上に空行を足す（地面は下にあるため）。
  const offset = h - rowsIn.length;
  for (let y = 0; y < h; y += 1) {
    const r = rowsIn[y - offset];
    const row = new Array(w).fill('.');
    if (r) {
      for (let x = 0; x < w && x < r.length; x += 1) {
        const ch = r[x];
        row[x] = TILE_BY_CH[ch] ? ch : '.';
      }
    }
    tiles.push(row);
  }
  const ents = [];
  const seenUnique = new Set();
  for (const e of Array.isArray(src.ents) ? src.ents : []) {
    if (!e || typeof e.t !== 'string' || !Object.hasOwn(ENT_DEFS, e.t)) continue;
    const def = ENT_DEFS[e.t];
    if (def.unique) { if (seenUnique.has(e.t)) continue; seenUnique.add(e.t); }
    const o = {
      t: e.t,
      x: Math.max(0, Math.min(w - 1, Math.round(Number(e.x) || 0))),
      y: Math.max(0, Math.min(h - 1, Math.round(Number(e.y) || 0) + (rowsIn.length ? offset : 0))),
    };
    if (def.props) for (const k of Object.keys(def.props)) o[k] = cleanProp(def.props[k], e[k]);
    ents.push(o);
    if (ents.length >= L.maxEnts) break;
  }
  return {
    version: LEVEL_VERSION,
    name: String(src.name || '名前のないステージ').slice(0, 40),
    theme: Object.hasOwn(THEMES, String(src.theme)) ? src.theme : 'shimokita',
    w, h, tiles, ents,
    author: src.author ? String(src.author).slice(0, 24) : undefined,
  };
}

// 保存・共有用の形（tiles を文字列の配列にする）。
export function serializeLevel(level) {
  return {
    version: LEVEL_VERSION,
    name: level.name,
    theme: level.theme,
    w: level.w, h: level.h,
    tiles: level.tiles.map((r) => r.join('')),
    ents: level.ents.map((e) => ({ ...e })),
    ...(level.author ? { author: level.author } : {}),
  };
}

export function tileAt(level, tx, ty) {
  if (tx < 0 || tx >= level.w) return '#'; // 左右の外は壁
  if (ty < 0 || ty >= level.h) return '.'; // 上と下の外は空（下は落下）
  return level.tiles[ty][tx];
}
export function setTile(level, tx, ty, ch) {
  if (tx < 0 || tx >= level.w || ty < 0 || ty >= level.h) return;
  level.tiles[ty][tx] = TILE_BY_CH[ch] ? ch : '.';
}

// ---- タイルの描画（舞台ごとの仮の絵。あとで画像に差し替えられるよう1か所にまとめる） ----
const tileCache = new Map();
function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// 絵は拡大して映すので、1マスを TILE_RES 倍の細かさで作っておく
const TILE_RES = 3;
// 画像の地形ブロック（assets/sprites/tiles-<舞台>）。コマ: 0 地面の表面, 1 地面の中身, 2 すり抜け床, 3 壊せるブロック, 4 トゲ, 5 地面の表面の別柄
function paintTileFromSheet(theme, ch, top, variant) {
  const s = assets.sheet(`tiles-${theme}`);
  if (!s) return null;
  const idx = ch === '#' ? (top ? (variant ? 5 : 0) : 1) : ch === '=' ? 2 : ch === 'B' ? 3 : ch === '^' ? 4 : -1;
  if (idx < 0 || idx >= s.n || !s.bbox[idx]) return null;
  const bb = s.bbox[idx];
  const c = document.createElement('canvas');
  const S = TILE * TILE_RES;
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const sx = (idx % s.cols) * s.cw + bb.x, sy = Math.floor(idx / s.cols) * s.ch + bb.y;
  if (ch === '=') { const h = S * (bb.h / bb.w); g.drawImage(s.img, sx, sy, bb.w, bb.h, 0, 0, S, h); }
  else if (ch === '^') { const h = S * (bb.h / bb.w); g.drawImage(s.img, sx, sy, bb.w, bb.h, 0, S - h, S, h); }
  else {
    // 外周の黒い線は落とす（並べたときに格子の線が太く出ないように）。壊せるブロックは枠を残す。
    const inset = ch === 'B' ? 0 : Math.max(1, bb.w * 0.014);
    g.drawImage(s.img, sx + inset, sy + inset, bb.w - inset * 2, bb.h - inset * 2, 0, 0, S, S);
  }
  return c;
}

// しかけの床の絵。ぬるぬる床と崩れる床は、舞台の地面の上に重ねて作る（どの舞台にもなじむように）。
function paintGimmickTile(theme, ch, top) {
  const S = TILE * TILE_RES;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const s = assets.sheet('gimmicks');
  const cut = (idx, inset = 0) => {
    if (!s || idx >= s.n || !s.bbox[idx]) return null;
    const bb = s.bbox[idx];
    const k = document.createElement('canvas'); k.width = S; k.height = S;
    const kg = k.getContext('2d'); kg.imageSmoothingEnabled = true; kg.imageSmoothingQuality = 'high';
    const ix = bb.w * inset;
    kg.drawImage(s.img, (idx % s.cols) * s.cw + bb.x + ix, Math.floor(idx / s.cols) * s.ch + bb.y, bb.w - ix * 2, bb.h, 0, 0, S, S);
    return k;
  };
  if (ch === 'G') {
    const k = cut(5);
    if (k) g.drawImage(k, 0, 0);
    else {
      g.fillStyle = '#1b1920'; for (let i = 0; i < 4; i += 1) g.fillRect(S * (0.1 + i * 0.23), 0, S * 0.11, S);
      g.fillRect(0, 0, S, S * 0.14); g.fillRect(0, S * 0.86, S, S * 0.14);
      g.fillStyle = '#d4a72c'; for (let i = 0; i < 4; i += 1) { g.fillRect(S * (0.13 + i * 0.23), S * 0.04, S * 0.05, S * 0.05); g.fillRect(S * (0.13 + i * 0.23), S * 0.9, S * 0.05, S * 0.05); }
    }
    return c;
  }
  g.drawImage(paintTile(theme, '#', top, false), 0, 0);
  if (ch === '~') {
    if (!top) { g.fillStyle = 'rgba(150,70,220,0.16)'; g.fillRect(0, 0, S, S); return c; }
    // 絵の「紫のぬるぬる」の所だけを色で抜き出して、地面に重ねる（石の部分と外周の線は使わない）
    const k = cut(6, 0.045);
    let ok = false;
    if (k) {
      try {
        const kg = k.getContext('2d');
        const id = kg.getImageData(0, 0, S, S), d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], gg = d[i + 1], b = d[i + 2];
          const purple = b > 105 && b > gg * 1.3 && r > gg * 1.05;
          if (!purple) d[i + 3] = 0;
        }
        kg.putImageData(id, 0, 0);
        g.drawImage(k, 0, 0);
        ok = true;
      } catch { ok = false; }
    }
    if (!ok) {
      g.fillStyle = '#8f3fd6'; g.beginPath(); g.roundRect(0, 0, S, S * 0.3, S * 0.08); g.fill();
      for (const [x, h] of [[0.16, 0.58], [0.5, 0.44], [0.8, 0.66]]) { g.beginPath(); g.roundRect(S * (x - 0.06), S * 0.2, S * 0.12, S * h, S * 0.06); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(S * 0.08, S * 0.05, S * 0.3, S * 0.035); g.fillRect(S * 0.6, S * 0.05, S * 0.2, S * 0.035);
    }
    return c;
  }
  // 崩れる床：ひびと、欠けた角
  g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = S * 0.028; g.lineJoin = 'round'; g.lineCap = 'round';
  const line = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(S * x, S * y) : g.moveTo(S * x, S * y))); g.stroke(); };
  line([[0.5, 0], [0.42, 0.2], [0.56, 0.38], [0.44, 0.62], [0.54, 0.82], [0.48, 1]]);
  line([[0.42, 0.2], [0.2, 0.3], [0.12, 0.52]]);
  line([[0.56, 0.38], [0.8, 0.46], [0.9, 0.7]]);
  line([[0.44, 0.62], [0.26, 0.78]]);
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = S * 0.012;
  line([[0.52, 0.01], [0.44, 0.2], [0.58, 0.38], [0.46, 0.62]]);
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.moveTo(0, S); g.lineTo(0, S * 0.8); g.lineTo(S * 0.14, S); g.fill();
  g.beginPath(); g.moveTo(S, S); g.lineTo(S, S * 0.72); g.lineTo(S * 0.8, S); g.fill();
  g.beginPath(); g.moveTo(S * 0.4, S); g.lineTo(S * 0.5, S * 0.86); g.lineTo(S * 0.6, S); g.fill();
  g.globalCompositeOperation = 'source-over';
  return c;
}

function paintTile(theme, ch, top, variant = false) {
  if (ch === '~' || ch === 'C' || ch === 'G') return paintGimmickTile(theme, ch, top);
  const fromSheet = paintTileFromSheet(theme, ch, top, variant);
  if (fromSheet) return fromSheet;
  const c = document.createElement('canvas');
  c.width = TILE * TILE_RES; c.height = TILE * TILE_RES;
  const g = c.getContext('2d');
  g.scale(TILE_RES, TILE_RES);
  const T = TILE;
  const r = rnd(ch.charCodeAt(0) * 7 + (top ? 3 : 1) + theme.length * 31);
  if (ch === '#') {
    if (theme === 'shimokita') {
      g.fillStyle = '#6f4436'; g.fillRect(0, 0, T, T);
      g.fillStyle = '#8a5644';
      for (let y = 0; y < 4; y += 1) for (let x = -1; x < 2; x += 1) g.fillRect(x * 32 + (y % 2 ? 16 : 0) + 2, y * 16 + 2, 28, 12);
      g.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < 14; i += 1) g.fillRect(r() * T, r() * T, 3, 2);
      if (top) { g.fillStyle = '#c9c1b2'; g.fillRect(0, 0, T, 14); g.fillStyle = '#eee7d8'; g.fillRect(0, 0, T, 4); g.fillStyle = '#8f8778'; g.fillRect(0, 12, T, 3); }
    } else if (theme === 'neosaitama') {
      g.fillStyle = '#171c2b'; g.fillRect(0, 0, T, T);
      g.strokeStyle = '#262e47'; g.lineWidth = 2; g.strokeRect(3, 3, T - 6, T - 6);
      g.fillStyle = '#303a59'; for (const [x, y] of [[8, 8], [T - 10, 8], [8, T - 10], [T - 10, T - 10]]) g.fillRect(x, y, 3, 3);
      g.fillStyle = 'rgba(80,120,255,0.08)'; g.fillRect(8, 20, T - 16, 6);
      if (top) { g.fillStyle = '#2b3554'; g.fillRect(0, 0, T, 12); g.fillStyle = '#39f3ff'; g.fillRect(0, 0, T, 3); g.fillStyle = 'rgba(57,243,255,0.25)'; g.fillRect(0, 3, T, 5); }
    } else {
      g.fillStyle = '#15121a'; g.fillRect(0, 0, T, T);
      g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1;
      for (let i = 0; i < 4; i += 1) { g.beginPath(); g.moveTo(r() * T, 0); g.bezierCurveTo(r() * T, 20, r() * T, 40, r() * T, T); g.stroke(); }
      g.strokeStyle = '#2a2430'; g.lineWidth = 2; g.strokeRect(1, 1, T - 2, T - 2);
      if (top) { g.fillStyle = '#231d28'; g.fillRect(0, 0, T, 14); g.fillStyle = '#d4a72c'; g.fillRect(0, 0, T, 5); g.fillStyle = '#fff3c4'; g.fillRect(0, 0, T, 1); g.fillStyle = '#8a6a14'; g.fillRect(0, 5, T, 2); }
    }
  } else if (ch === '=') {
    const col = theme === 'shimokita' ? ['#b98a58', '#8d6338', '#e0b98a'] : theme === 'neosaitama' ? ['#2b3554', '#161b2c', '#ff4fd8'] : ['#231d28', '#0f0c12', '#d4a72c'];
    g.fillStyle = col[1]; g.fillRect(0, 6, T, 14);
    g.fillStyle = col[0]; g.fillRect(0, 2, T, 12);
    g.fillStyle = col[2]; g.fillRect(0, 0, T, 4);
    g.fillStyle = col[1]; g.fillRect(6, 20, 6, 10); g.fillRect(T - 12, 20, 6, 10);
  } else if (ch === '^') {
    const col = theme === 'cathedral' ? ['#d4a72c', '#8a6a14'] : theme === 'neosaitama' ? ['#ff4fd8', '#7a1f6a'] : ['#cfd6dd', '#77808a'];
    for (let i = 0; i < 4; i += 1) {
      g.fillStyle = col[1]; g.beginPath(); g.moveTo(i * 16, T); g.lineTo(i * 16 + 8, 22); g.lineTo(i * 16 + 16, T); g.fill();
      g.fillStyle = col[0]; g.beginPath(); g.moveTo(i * 16 + 2, T); g.lineTo(i * 16 + 8, 22); g.lineTo(i * 16 + 9, T); g.fill();
    }
  } else if (ch === 'B') {
    if (theme === 'shimokita') {
      g.fillStyle = '#a9773f'; g.fillRect(0, 0, T, T);
      g.strokeStyle = '#6b4520'; g.lineWidth = 5; g.strokeRect(3, 3, T - 6, T - 6);
      g.beginPath(); g.moveTo(5, 5); g.lineTo(T - 5, T - 5); g.moveTo(T - 5, 5); g.lineTo(5, T - 5); g.stroke();
    } else if (theme === 'neosaitama') {
      g.fillStyle = '#231a3a'; g.fillRect(0, 0, T, T);
      g.strokeStyle = '#ff4fd8'; g.lineWidth = 3; g.strokeRect(5, 5, T - 10, T - 10);
      g.strokeStyle = '#39f3ff'; g.lineWidth = 2; g.strokeRect(14, 14, T - 28, T - 28);
    } else {
      g.fillStyle = '#2a2230'; g.fillRect(0, 0, T, T);
      g.strokeStyle = '#d4a72c'; g.lineWidth = 3; g.strokeRect(4, 4, T - 8, T - 8);
      g.fillStyle = '#d4a72c'; g.fillRect(T / 2 - 3, 14, 6, 36); g.fillRect(T / 2 - 12, 24, 24, 6);
    }
  }
  return c;
}

export function drawTile(g, level, tx, ty, px, py) {
  const ch = level.tiles[ty] ? level.tiles[ty][tx] : '.';
  if (!ch || ch === '.' || SLOPES[ch]) return; // 坂は、ほかのタイルのあとで描く（drawSlopeAt）
  const top = GROUNDISH.includes(ch) ? !GROUNDISH.includes(tileAt(level, tx, ty - 1)) : false;
  drawTileChar(g, level.theme, ch, px, py, top, ch === '#' && top && (tx * 7 + ty * 13) % 5 === 0);
}
// 坂。となりのタイルを描き終えてから描く（面の帯が、坂の低い端で、下のマスへ少しはみ出すため）
export function drawSlopeAt(g, level, tx, ty, px, py) {
  const ch = level.tiles[ty] ? level.tiles[ty][tx] : '.';
  if (SLOPES[ch]) drawSlopeChar(g, level.theme, ch, px, py, tileAt(level, tx, ty + 1) === '~');
}
export function drawSlopeChar(g, theme, ch, px, py, slip = false) {
  const key = `${theme}|slope${ch}|${slip ? 1 : 0}|${assets.ready ? 1 : 0}`;
  let c = tileCache.get(key);
  if (!c) { c = paintSlope(ch, (top) => paintTile(theme, slip ? '~' : '#', top)); tileCache.set(key, c); }
  g.drawImage(c, Math.round(px), Math.round(py), TILE + 0.6, TILE * 2 + 1.2);
}
export function drawTileChar(g, theme, ch, px, py, top = true, variant = false) {
  if (!ch || ch === '.') return;
  if (SLOPES[ch]) { drawSlopeChar(g, theme, ch, px, py); return; }
  if (isColorTile(ch) || ch === 't' || ch === 'T' || ch === 'K') { drawPartTile(g, ch, px, py, { ghost: ch !== 'K' && ch !== 't' && ch !== ch.toLowerCase() }); return; }
  const key = `${theme}|${ch}|${top ? 1 : 0}|${variant ? 1 : 0}|${assets.ready ? 1 : 0}`;
  let c = tileCache.get(key);
  if (!c) { c = paintTile(theme, ch, top, variant); tileCache.set(key, c); }
  // 少しだけ重ねて描く（拡大したときに、マスの境目へすき間の線が出ないように）
  g.drawImage(c, Math.round(px), Math.round(py), TILE + 0.6, TILE + 0.6);
}

// ---- 配置物のアイコン（エディタ用。ゲーム本体の仮表示にも使う） ----
// (px, py) は配置物の「足もと中央」。size は1タイルの表示サイズ。
export function drawEntIcon(g, type, px, py, size = TILE, ent = null) {
  const def = ENT_DEFS[type];
  if (!def) return;
  if (PART_ENTS[type] && drawPartIcon(g, type, px, py, size, ent)) return;
  const w = def.w * size, h = def.h * size;
  if (def.sheet) {
    const s = assets.sheet(def.sheet);
    if (s) {
      const bb = s.bbox && s.bbox[def.frame] ? s.bbox[def.frame] : { h: s.ch };
      const scale = Math.min(h / bb.h, (w * 1.3) / (bb.w || s.cw));
      drawFrame(g, def.sheet, def.frame, px, py, scale, false);
      return;
    }
  }
  if (type === 'start') {
    const key = currentChar(assets).skey; // 開始位置の印は、いま選んでいるキャラの立ち姿（色ちがいなら、その色）
    const s = assets.sheet(`${key}p-move`);
    if (s) { const bb = s.bbox[0]; drawFrame(g, `${key}p-move`, 0, px, py, (size * 2.6) / bb.h, false); return; }
  }
  g.save();
  g.fillStyle = def.color; g.globalAlpha = 0.85;
  if (type === 'goal') {
    g.fillRect(px - 3, py - h, 6, h);
    g.beginPath(); g.moveTo(px + 3, py - h); g.lineTo(px + size * 0.8, py - h + size * 0.3); g.lineTo(px + 3, py - h + size * 0.6); g.fill();
  } else {
    const r = Math.min(w, h) * 0.18;
    g.beginPath();
    g.roundRect(px - w / 2 + 4, py - h + 4, w - 8, h - 8, r);
    g.fill();
  }
  g.globalAlpha = 1;
  g.fillStyle = '#000'; g.font = `bold ${Math.max(10, Math.round(size * 0.2))}px sans-serif`; g.textAlign = 'center';
  g.fillText(def.name.slice(0, 5), px, py - h / 2 + 4);
  g.restore();
}

// ---- 背景 ----
// camX, camY は画面左上のワールド座標。画像が無ければ空のグラデーションだけ描く。
// プレイ画面で世界を映す拡大率（大きいほどキャラクターが大きく映る）。見える範囲は W/ZOOM × H/ZOOM。
export const ZOOM = 1.3;

export function drawBackground(g, theme, camX, camY, levelPixH = H) {
  const th = THEMES[theme] || THEMES.shimokita;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, th.sky[2]); grad.addColorStop(0.6, th.sky[1]); grad.addColorStop(1, th.sky[0]);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const img = assets.img(th.bg);
  if (!img) return;
  // 高さを画面より少し大きくして、縦の動きにも少しついてくる。左右は鏡像を交互に並べてつなぎ目を消す。
  const scale = (H * 1.12) / img.height;
  const dw = Math.ceil(img.width * scale), dh = Math.ceil(img.height * scale);
  const maxCamY = Math.max(1, levelPixH - H);
  const oy = -((camY / maxCamY) || 0) * (dh - H);
  const scroll = camX * 0.35;
  const first = Math.floor(scroll / dw);
  for (let i = first; i <= first + Math.ceil(W / dw) + 1; i += 1) {
    const x = Math.round(i * dw - scroll);
    if (i % 2 === 0) g.drawImage(img, x, oy, dw, dh);
    else { g.save(); g.translate(x + dw, oy); g.scale(-1, 1); g.drawImage(img, 0, 0, dw, dh); g.restore(); }
  }
  g.fillStyle = 'rgba(8,6,14,0.18)'; g.fillRect(0, 0, W, H);
}
