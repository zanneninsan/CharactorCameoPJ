// 自機ごとの設定。絵の場所、背丈、当たりの大きさ、性能、技名、カットイン、文字や弾の演出を、ここ1か所で持つ。
// 技の中身（技表）のもとは全キャラ共通で、src/player.js の MOVES。キャラごとの差は、ここの stats（全体の性能）と moves（技ごとの上書き）で付ける。
// 絵のコマの並びは全キャラ共通（docs/new-character-art-guide.md）。
// stills：持っていれば読む絵の名前（例：['result-over']＝ゲームオーバーの画面の絵）。残念院さんの絵は、はじめから読む。
// 名前・数値・文言はすべて仮。
import { save } from './save.js';
// 残念院さん以外の自機（src/characters-guest.js）。公開の了承が取れているキャラだけをリポジトリへ入れる。
import GUESTS from './characters-guest.js';

// 基準の背丈（残念院さんの立ち姿の高さ）。技表の当たり判定・演出の位置は、この背丈で作ってある。
export const BASE_STAND_H = 208;

// 性能の基準。キャラの stats に書いた項目だけが、これを上書きする（書かなければ基準のまま）。数値はすべて仮。
export const BASE_STATS = {
  run: 1,      // 走る速さ（倍率）
  jump: 1,     // ジャンプの勢い（倍率）
  airAtk: 3,   // 空中で続けて出せる攻撃の回数
  melee: 1,    // 打撃の威力（倍率）
  reach: 1,    // 打撃の届く距離（倍率。当たりの箱と斬撃の演出が、横へ伸びる。背丈の比とは別に掛かる）
  tempo: 1,    // 打撃の速さ（倍率。大きいほど、技が短く、次の技へ早くつながる）
  gauge: 1,    // ゲージのたまりやすさ（倍率）
  // 弾1：dmg 威力、speed 速さ、life 飛ぶ秒数、r 当たりの半径、cd 次に撃てるまでの秒数、pierce 貫く数
  nen: { dmg: 7, speed: 980, life: 0.65, r: 16, cd: 0.3, pierce: 0 },
  // 弾2（たらこを拾っている間）：3つに広がる
  tarako: { dmg: 13, speed: 840, life: 0.8, r: 14, cd: 0.3, pierce: 2 },
  // 必殺技1（光線）：dmg 1回ぶんの威力（0.07秒ごとに当たる）、h 当たりの高さ
  beam: { dmg: 8, h: 150 },
  // 必殺技2（光の柱）：dmg 威力、reach ねらう相手までの横の距離、max 柱を立てる相手の数
  pillar: { dmg: 42, reach: 760, max: 8 },
};
// そのキャラの性能（基準に、キャラの stats を重ねたもの）
export function charStats(c) {
  const s = (c && c.stats) || {};
  const out = { ...BASE_STATS, ...s };
  for (const k of ['nen', 'tarako', 'beam', 'pillar']) out[k] = { ...BASE_STATS[k], ...(s[k] || {}) };
  return out;
}

export const CHARACTERS = [
  {
    id: 'zannenin',
    key: '',                       // 絵の接頭辞。'' は assets/sprites/p-*.png と assets/ui/*.jpg
    name: '残念院さん',
    blurb: '満足教の教祖。開いた手と蹴りで戦う。',
    standH: 208,                   // 立ち姿の高さ（世界の座標）
    body: { w: 42, h: 146 },       // 地形・敵の攻撃との当たり
    // 性能（BASE_STATS への上書き）。小柄で当たりにくく、一撃が重い型。
    stats: {
      nen: { dmg: 8, r: 18 },      // 念の弾は、重くて大きい
    },
    // 技ごとの上書き（技表 MOVES へ重ねる。hits は並びの順に重ねる）。連撃のしめ（喝）が重い。
    moves: {
      a4: { hits: [{ dmg: 30, kb: [960, -300] }] },
    },
    // キャラを選ぶ画面に出す特長
    traits: ['小柄で、当たりにくい', '一撃が重い（連撃のしめ・弾）', '光の柱が強い'],
    // シートごとの倍率（頭の大きさが p-move と合う比率）
    rel: { 'p-move': 1, 'p-attack': 0.98, 'p-attack2': 0.98, 'p-attack3': 0.96, 'p-run': 0.88, 'p-special': 0.88 },
    color: null,                   // 斬撃・輪の色。null は金（絵のエフェクトを使う）
    rgb: '255,216,74',             // 光線・光の柱の色
    core: '255,243,196',           // 光の柱の芯の色
    ghost: 'rgba(255,216,74,0.55)',
    // 布教所での技名（id は save.js の SKILLS）
    skillNames: {},
    cutin: {
      beam: { title: '満足波' },
      pillar: { title: '昇天十字' },
      tea: { title: 'お茶の時間', bandY: 0.32 },
      ultimate: { title: '大満足', sub: '― 満足教 奥義 ―' },
    },
    fx: {
      heavy: '喝',                 // 連撃4段目で出る字（null なら音符の輪）
      beam: '満足',                // 必殺技1で流れる字（'notes' なら音符）
      pillarCross: true,           // 必殺技2の光の柱に十字を出す
      ultimateWord: '大満足',      // 超必殺で画面に出る文字
      shout: '大満足！！！',       // 超必殺のときの弾幕の掛け声
      clear: '満足',               // クリアの瞬間に出る字（null なら出さない）
      bossKill: '滅',              // ボスを倒したときの弾幕の掛け声（null なら出さない）
      resultWord: '満足。',        // 結果画面の見出し
      overWord: '残念。',          // ゲームオーバーの画面の見出し（書かなければ「ゲームオーバー」）
      shot1: 'nen',                // 弾1の見た目
      shot2: 'tarako',             // 弾2の見た目
      shot1Color: '#ffd84a',
      shot2Color: '#ff8fb0',
      comboWords: [[50, '大満足'], [30, '満足'], [20, '尊い'], [10, 'すてき'], [5, 'いいね']],
    },
  },
  ...GUESTS,
];

export function charById(id) { return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0]; }
// いま選ばれているキャラ。絵がまだ読めていないときは、残念院さんで進める（落ちないように）。
export function currentChar(assets) {
  const c = charById(save.data.char);
  return assets && !assets.charReady(c.key) ? CHARACTERS[0] : c;
}
export function setChar(id) { save.data.char = charById(id).id === 'zannenin' ? '' : id; save.store(); }
// 説明の文（立て札・操作説明）に出てくる必殺技の名前を、そのキャラの呼び名へ置き換える。
export function charText(c, s) {
  const base = CHARACTERS[0];
  if (c === base || !s) return s;
  let out = s;
  for (const kind of ['beam', 'pillar', 'tea']) out = out.split(base.cutin[kind].title).join(c.cutin[kind].title);
  return out;
}
// 技の名前（キャラごとの呼び名があればそれを、無ければ共通の名前を返す）
export function skillName(c, sk) { return (c.skillNames && c.skillNames[sk.id]) || sk.name; }
