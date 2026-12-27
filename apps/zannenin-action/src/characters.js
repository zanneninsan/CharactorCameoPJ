// 自機ごとの設定。絵の場所、背丈、当たりの大きさ、性能、技名、カットイン、文字や弾の演出を、ここ1か所で持つ。
// 技の中身（技表）のもとは全キャラ共通で、src/player.js の MOVES。キャラごとの差は、ここの stats（全体の性能）と moves（技ごとの上書き）で付ける。
// 絵のコマの並びは全キャラ共通（docs/new-character-art-guide.md）。
// 動きのコマ数を増やしたいキャラは、追加の絵を持てる（2026-12-22 追加。どれも書かなければ、共通の6枚だけで動く）。
//   sheets：追加の絵の名前（例：['p-idle', 'p-glide']）。置き場所は共通の6枚と同じ。コマ数と並びは絵ごとに自由（切り出しの JSON の n・cols から読む）。
//           書いた絵が1枚でも読めないと、そのキャラは選べない（技や待機で使うので）。
//   anim：追加の絵を使う動き。idle（待機）と glide（ふわり降下）。{ sheet, fps, loopFrom, from, n }（src/player-look.js の animFrame）。
//         trans（動きのつなぎ。2026-12-24 追加）：{ sheet }。立ち・走り・跳び・しゃがみの間に、1コマずつはさむ8コマの絵（src/player-look.js の transFrame）。
//   optSheets：あれば使う絵の名前（'p-trans'）。読めなくても選べる。色ちがいは、この絵が無ければ、つなぎなしで動く。
//         fps は1秒に送るコマ数、loopFrom はくり返しの頭（それより前のコマは、入りの動きとして1回だけ出る）。
//   技の絵は moves の seq（[開始秒, コマ番号, シート名] の並び）で差し替える。コマはいくつ並べても良い。
//   追加の絵にも、rel（頭の大きさが p-move と合う比率）を書く。
// voice：声（2026-12-22 追加。書かなければ、声は鳴らない）。場面 → 音声の名前（並びにすると、その中から選ぶ）。
//        場面の名前と鳴らし方は src/voice.js、台詞は tools/voice-lines.mjs、音声は assets/audio/voice/。
// special：必殺技の中身と、しばらく続く効果（2026-12-23 追加。src/specials.js）。枠は3つで全キャラ共通（beam＝そのまま必殺、pillar＝↑＋必殺、tea＝↓＋必殺）。
//          枠ごとに、技の種類（type）と数値を書く。書かなければ、もとの技（光線・光の柱・回復だけ）。
// skillDescs：布教所に出す、技の説明（キャラごとに中身が違う技だけ。\n で2行にできる）。
// entry：登場のムービー（2026-12-25 追加。src/entry.js。書かなければ、何も出ない）。
// stills：持っていれば読む絵の名前（例：['result-over']＝ゲームオーバーの画面の絵、'title-kv'＝題名の画面の後ろの絵）。残念院さんの絵は、はじめから読む。
// 名前・数値・文言はすべて仮。
import { save, setGrowChars } from './save.js';
// 残念院さん以外の自機（src/characters-guest.js）。公開の了承が取れているキャラだけをリポジトリへ入れる。
import GUESTS from './characters-guest.js';
import HIDDEN from './characters-hidden.js';
import { featCount } from './feats.js';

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
  glide: 0,    // ふわり降下：落下中にジャンプを押しっぱなしにしたときの、落ちる速さの上限（0 は、できない）
  // 弾1：dmg 威力、speed 速さ、life 飛ぶ秒数、r 当たりの半径、cd 次に撃てるまでの秒数、pierce 貫く数
  nen: { dmg: 7, speed: 980, life: 0.65, r: 16, cd: 0.3, pierce: 0 },
  // 弾2（たらこを拾っている間）：3つに広がる
  tarako: { dmg: 13, speed: 840, life: 0.8, r: 14, cd: 0.3, pierce: 2 },
  // 必殺技1が光線のキャラ：dmg 1回ぶんの威力（0.07秒ごとに当たる）、h 当たりの高さ
  beam: { dmg: 8, h: 150 },
  // 必殺技2が光の柱のキャラ：dmg 威力、reach ねらう相手までの横の距離、max 柱を立てる相手の数
  pillar: { dmg: 42, reach: 760, max: 8 },
};
// そのキャラの性能（基準に、キャラの stats を重ねたもの）
export function charStats(c) {
  const s = (c && c.stats) || {};
  const out = { ...BASE_STATS, ...s };
  for (const k of ['nen', 'tarako', 'beam', 'pillar']) out[k] = { ...BASE_STATS[k], ...(s[k] || {}) };
  return out;
}

// 残念院さんの声（魔法少女の衣装でも、技名のほかは同じ台詞）
const ZAN_VOICE = {
  atk: ['atk1', 'atk2', 'atk3'], heavy: 'heavy',
  beam: 'beam', pillar: 'pillar', tea: 'tea', ultimate: 'ultimate',
  combo5: 'combo5', combo10: 'combo10', combo20: 'combo20', combo30: 'combo30', combo50: 'combo50',
  hurt: ['hurt1', 'hurt2', 'hurt3'], pinch: 'pinch', down: 'down', over: 'over', retry: 'retry',
  start: ['start1', 'start2'], boss: 'boss', bossKill: 'bosskill', clear: 'clear', result: 'result',
  ramen: 'ramen', icetea: 'icetea', tarako: 'tarako', levelup: 'levelup', select: 'select', buy: 'buy',
};

export const CHARACTERS = [
  {
    id: 'zannenin',
    key: '',                       // 絵の接頭辞。'' は assets/sprites/p-*.png と assets/ui/*.jpg
    name: '残念院さん',
    blurb: '満足教の教祖。開いた手と蹴りで戦う。',
    standH: 208,                   // 立ち姿の高さ（世界の座標）
    body: { w: 42, h: 146, crouchH: 97 }, // 地形・敵の攻撃との当たり。crouchH：しゃがんだとき攻撃を受ける高さ。絵を描き直しても変わらないように、前の絵での値に固定
    // 性能（BASE_STATS への上書き）。小柄で当たりにくく、一撃が重い型。
    stats: {
      nen: { dmg: 8, r: 18 },      // 念の弾は、重くて大きい
    },
    // 追加の絵（2026-12-23。ユーザー指定：魔法少女と同じくらい、コマ数を増やす）。待機 8コマ、ほかは1つの動きが4コマ。
    //   p-shot：0〜3 念の弾、4〜7 たらこの弾。p-palm：0〜3 横払い、4〜7 振り上げ。
    //   p-palm2：0〜3 両手の掌底（喝）、4〜7 打ち上げ。p-kick：0〜3 回し蹴り、4〜7 空中の振り下ろし。
    sheets: ['p-idle', 'p-shot', 'p-palm', 'p-palm2', 'p-kick'],
    optSheets: ['p-trans'],
    anim: {
      idle: { sheet: 'p-idle', fps: 6 },
      trans: { sheet: 'p-trans' },
    },
    // 技ごとの上書き（技表 MOVES へ重ねる。hits は並びの順に重ねる）。連撃のしめ（喝）が重い。
    // 技の絵は、追加の絵へ差し替える（当たり・長さは変えない。絵の切り替わる時刻だけ）。構え → 動きはじめ → 当たり → 振り抜いた後。
    // ななめ攻撃・飛び蹴り・急降下・足払い・すべりこみ蹴り・しゃがみ撃ちは、共通の絵のまま。
    moves: {
      shot: { sheet: 'p-shot', seq: [[0, 0], [0.05, 1], [0.12, 2], [0.19, 3]] },
      tshot: { sheet: 'p-shot', seq: [[0, 4], [0.05, 5], [0.12, 6], [0.19, 7]] },
      a1: { sheet: 'p-palm', seq: [[0, 0], [0.03, 1], [0.05, 2], [0.16, 3]] },
      a2: { sheet: 'p-palm', seq: [[0, 4], [0.03, 5], [0.05, 6], [0.17, 7]] },
      a3: { sheet: 'p-kick', seq: [[0, 0], [0.03, 1], [0.05, 2], [0.2, 3]] },
      a4: { sheet: 'p-palm2', seq: [[0, 0], [0.06, 1], [0.09, 2], [0.24, 3]], hits: [{ dmg: 30, kb: [960, -300] }] },
      up: { sheet: 'p-palm2', seq: [[0, 4], [0.025, 5], [0.04, 6], [0.18, 7]] },
      air: { sheet: 'p-kick', seq: [[0, 4], [0.025, 5], [0.04, 6], [0.16, 7]] },
    },
    // キャラを選ぶ画面に出す特長
    // 必殺技：その場で決める大技と、どっしり構える守り。
    //   満足波：正面の光線。浴びた敵は slow 秒のあいだ満足して、動きが鈍る。
    //   昇天十字：まわりの敵の足もとから光の柱。
    //   お茶の時間：大きく回復して、sec 秒のあいだ「満足の境地」（傷が半分、ひるまない、連撃が切れない）。
    special: {
      beam: { type: 'beam', slow: 6 },
      pillar: { type: 'pillar' },
      tea: { heal: 0.45, buff: 'calm', sec: 15 },
    },
    skillDescs: { tea: '↓＋必殺。ゲージ1本で体力を回復。\nそのあと15秒、傷が半分で ひるまない' },
    traits: ['小柄で、当たりにくい', '一撃が重い（連撃のしめ・弾）', '満足波を浴びた敵は、しばらく鈍る', 'お茶のあとは、傷が半分で ひるまない'],
    voice: ZAN_VOICE,
    // シートごとの倍率（頭とのばした背丈が、立ち姿と合う比率。tools/check-proportion.py zannenin --check で測る）
    rel: {
      'p-move': 1, 'p-attack': 1.127, 'p-attack2': 0.98, 'p-attack3': 0.985, 'p-run': 0.773, 'p-special': 0.845,
      'p-idle': 1, 'p-shot': 0.853, 'p-palm': 0.91, 'p-palm2': 0.953, 'p-kick': 0.97, 'p-trans': 1.025,
    },
    // コマごとの補正（コマの番号は0から）。頭と体が同じだけ大きく（小さく）描かれているコマを、立ち姿にそろえる
    frameRel: {
      'p-move': { 4: 0.86, 5: 0.95, 7: 0.86 },              // しゃがみ・ダッシュ・ダウン
      'p-attack3': { 1: 1.06, 2: 1.06, 5: 1.06 },           // ななめ上への突き上げ（地上・空中）
      'p-trans': { 4: 1.04, 6: 0.9, 7: 0.92 },              // 踏み切り・二段跳び・立ち上がり
    },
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
  // 魔法少女の衣装の残念院さん（2026-12-22 追加）。衣装はユーザーのキービジュアルから起こした。
  // 名前・技名・性能・文はすべてゲームの中だけの仮（公式設定には足していない）。
  // 弾と必殺技が主役で、空中に強い型。打撃は軽い。専用の動き：ふわり降下（stats.glide）。
  // 切り出しは python tools/slice-sheet.py <原画> <名前> --cols 4 --rows 2 --out assets/sprites/mahou（走りは --cols 3 --rows 2 --keep-air --anchor-face）。
  {
    id: 'mahou',
    key: 'mahou/',
    name: '魔法少女 残念院さん',
    blurb: '魔法少女のすがた。宝石の杖と、結晶の弾で戦う。',
    standH: 208,
    body: { w: 42, h: 146 },
    stats: {
      jump: 1.06,                  // 少し高く跳ぶ
      airAtk: 4,                   // 空中で4回まで攻撃できる
      melee: 0.82,                 // 打撃は軽い
      reach: 1.06,                 // 杖のぶん、少し遠くまで届く
      gauge: 1.25,                 // ゲージがたまりやすい
      glide: 190,                  // ふわり降下（落下中にジャンプを押しっぱなし）
      nen: { dmg: 7, speed: 1060, life: 0.8, r: 15, cd: 0.28, pierce: 1 }, // 結晶の弾は、1体を貫いて遠くまで飛ぶ
      tarako: { dmg: 12, pierce: 3 },
    },
    // 必殺技：魔法を重ねがけして、自分を強くしていく。
    //   まじかる満足波：追いかける結晶を n 発まとめて撃つ（1発 dmg）。そのあと orbit 秒、おともの結晶が3つ回って、近い敵を自動で撃つ（1発 orbitDmg）。敵の弾も消す。
    //   きらめき昇天：まわり（半径 r）の敵を打ち上げて舞い上がる。そのあと fly 秒、空を飛べる。飛んでいる間、足もとへ結晶が降る（1発 rain）。
    //   まじかるティータイム：少し回復して、sec 秒のあいだ弾が強い（3方向・大きい・貫く・速く撃てる）。
    special: {
      beam: { type: 'volley', n: 12, dmg: 16, orbit: 15, orbitDmg: 7 },
      pillar: { type: 'ascend', r: 320, dmg: 30, fly: 10, rain: 9 },
      tea: { heal: 0.25, buff: 'charge', sec: 18 },
    },
    skillDescs: {
      tea: '↓＋必殺。ゲージ1本で体力を少し回復。\nそのあと18秒、弾が3方向で強い',
      pillar: '↑＋必殺。まわりの敵を打ち上げて舞い上がる。\nそのあと10秒、空を飛べる',
    },
    // 追加の絵（2026-12-22）。待機 8コマ、ふわり降下 8コマ（はじめの2コマは開く動き）、杖の動き 8コマ×3枚（1つの動きが4コマ）。
    //   p-wand：0〜3 結晶の弾、4〜7 強い弾。p-wand2：0〜3 横払い、4〜7 振り上げ。p-wand3：0〜3 突き、4〜7 打ち上げ。
    sheets: ['p-idle', 'p-glide', 'p-wand', 'p-wand2', 'p-wand3'],
    optSheets: ['p-trans'],
    anim: {
      idle: { sheet: 'p-idle', fps: 7 },
      glide: { sheet: 'p-glide', fps: 9, loopFrom: 2 },
      trans: { sheet: 'p-trans' },
    },
    // 技の絵を、杖の動きの絵へ差し替える（当たり・威力・長さは変えない。絵の切り替わる時刻だけ）。
    // 構え → 振りはじめ → 当たり → 振り抜いた後。蹴り（連撃の3段目、空中の技）は、共通の絵のまま。
    moves: {
      shot: { sheet: 'p-wand', seq: [[0, 0], [0.05, 1], [0.12, 2], [0.19, 3]] },
      tshot: { sheet: 'p-wand', seq: [[0, 4], [0.05, 5], [0.12, 6], [0.19, 7]] },
      a1: { sheet: 'p-wand2', seq: [[0, 0], [0.03, 1], [0.05, 2], [0.16, 3]] },
      a2: { sheet: 'p-wand2', seq: [[0, 4], [0.03, 5], [0.05, 6], [0.17, 7]] },
      a4: { sheet: 'p-wand3', seq: [[0, 0], [0.06, 1], [0.1, 2], [0.24, 3]] },
      up: { sheet: 'p-wand3', seq: [[0, 4], [0.025, 5], [0.05, 6], [0.18, 7]] },
    },
    traits: ['弾が敵を貫く（打撃は軽い）。ふわりと降りる', 'ゲージがたまりやすい', '必殺技で、結晶のおともが付く／空を飛ぶ', 'お茶のあとは、弾が3方向で強い'],
    // 声は残念院さんと同じ。技名と、連撃 20 の字が違う所だけ差し替える。連撃のしめの「喝」と、ボスを倒したときの「滅」は、字を出さないので声も無い
    voice: { ...ZAN_VOICE, heavy: null, bossKill: null, beam: 'm_beam', pillar: 'm_pillar', tea: 'm_tea', ultimate: 'm_ultimate', combo20: 'm_combo20' },
    // 残念院さんのシートを見本に描いたので、シートどうしの大きさの比も同じ
    // 追加の絵は、立ち姿の高さ（待機・弾）と、頭の大きさ（てっぺんからあごまで。降下・杖）を p-move と比べて決めた
    rel: {
      'p-move': 1, 'p-attack': 0.98, 'p-attack2': 0.98, 'p-attack3': 0.96, 'p-run': 0.88, 'p-special': 0.88,
      'p-idle': 1, 'p-glide': 0.96, 'p-wand': 0.87, 'p-wand2': 0.95, 'p-wand3': 0.92, 'p-trans': 1.01,
    },
    // 弾の出る高さ（立ち撃ち。足もとから、背丈 208 のときの値）。杖の先の高さに合わせる。書かなければ弾1 124・弾2 104
    shotH: { nen: 152, tarako: 130 },
    color: '#bfe4ff',
    rgb: '190,228,255',
    core: '255,255,255',
    ghost: 'rgba(190,228,255,0.55)',
    skillNames: { combo4: '杖のひと突き', tea: 'まじかるティータイム', pillar: 'きらめき昇天' },
    cutin: {
      beam: { title: 'まじかる満足波', bandY: 0.36 },
      pillar: { title: 'きらめき昇天', bandY: 0.27 },
      tea: { title: 'まじかるティータイム', bandY: 0.42 },
      ultimate: { title: 'まじかる大満足', sub: '― 魔法少女の奥義 ―', fullY: 0.36 }, // 上へ寄せて、杖の宝石を画面に入れる
    },
    fx: {
      heavy: null,
      motif: 'gem',                // 字の代わりに散らす飾り（'gem' は結晶。書かなければ音符）
      beam: 'gems',
      pillarCross: false,
      ultimateWord: 'まじかる大満足',
      shout: 'まじかる大満足！！！',
      clear: '満足',
      bossKill: null,
      resultWord: '満足。',
      overWord: '残念。',
      shot1: 'gem',
      shot2: 'shard',
      shot1Color: '#bfe4ff',
      shot2Color: '#e2d4ff',
      comboWords: [[50, '大満足'], [30, '満足'], [20, 'きらきら'], [10, 'すてき'], [5, 'いいね']],
    },
    // 弾幕コメントの差し替え（すべて仮）。ここに無い種類は、共通の文言（danmaku.js）が流れる。
    danmaku: {
      start: ['わこつ', 'きたああ', '待ってた', '魔法少女！？', '衣装ちがう', '初見です', 'はじまった', 'こんばんは', '今日もかわいい', 'ｗｋｔｋ'],
      idle: ['かわいい', 'ツインテ揺れてる', '尊い', 'ｗ', 'フリルすき', 'BGMいいな', 'のんびりいこう', 'ここ好き', '今北', 'ぬるぬるしてきた', '背景きれい', '杖きらきら', '白い', 'ふわふわしてる'],
      combobig: ['88888888888', '神', '止まらねえ', 'やばすぎ', '魔法（物理）', '杖でなぐってて草', 'ｗｗｗｗｗｗｗｗ', 'まだ続くの！？'],
      special: ['きたあああ', 'まじかる満足波！', '出た', 'かわいい', 'ｷﾀ━━━━', 'まぶしい', 'きらきら', '結晶とんでる', '追いかけてくる', 'おとも付いた'],
      pillar: ['きらめき！', '打ち上げたｗ', 'きれい', 'まぶしい', '飛んだ！？', '浮いてる', '羽はえた', '昇天（本人が）'],
      tea: ['ティータイム', '茶を飲むな', '優雅', 'ずずー', '余裕で草', 'いま飲むの？ｗ', '変身しても飲む'],
      ultimate: ['まじかる大満足！！！', 'うおおおおおおお', '画面まっしろ', '全部消えたｗ', '888888888888', 'これが奥義', '満足した', 'ありがとうございます', 'きらっきら'],
      low: ['回復して', 'お茶のんで', 'やばい', 'にげて', 'がんばれ', 'ラーメンさがして'],
      clear: ['8888888888', 'おつ', '乙', 'クリアおめ', '満足', 'いいステージだった', 'つぎも見る', '88888', 'かわいかった'],
      kill: ['ないす', 'ぬるっ', 'たおした', 'きらっ', 'ばいばい', '成仏'],
    },
    stills: ['result-over', 'title-kv', 'cutin-defeat'],
    // あとから読む絵（最初の読み込みに入れない。使う場面が assets.loadLazy で読む）。ending＝エンディングの一枚絵（assets/ui/<ID>/ending.jpg）
    lateStills: ['ending'],
    // 変身のムービー。第一話は、通常の残念院さんの姿で始まり、変身する
    entry: { long: 'mahou.mp4', short: 'mahou-short.mp4', before: 'zannenin', stage: 's1', vol: 1.7 },
  },
  ...GUESTS,
];

// skey：動きの絵（スプライト）の接頭辞。ふつうは key と同じで、色ちがいのときだけ替わる。
// 顔・カットイン・クリア絵（assets/ui/）は、色ちがいでも key（元のキャラ）のものを使う。
for (const c of [...CHARACTERS, ...HIDDEN]) c.skey = c.key;

// 成長（レベル・経験値・授かった技と強化）は、キャラごとに持つ。記録（save.js）へ、キャラの一覧を知らせる。
// 色ちがいは元のキャラと同じ成長を使う（成長の入れ物の名前は、キャラのID）。
setGrowChars(CHARACTERS.map((c) => c.id));

export function charById(id) { return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0]; }
// かくしキャラ（characters-hidden.js）：ボスとして姿は出るが、まだ選べない。選ぶ画面・実績・成長・エンディングの出演には出ない。
// 記録に名前が入っていても選ばれないように、charById では見つけない（ボスの組み立てだけが hiddenChar を使う）。
export const HIDDEN_CHARS = HIDDEN;
// 声の名前（assets/audio/manifest.json の voice）が、そのキャラ専用の物なら、そのキャラ。専用の声は「<キャラのID>_」で始まる。
// はじめに全員の分を読まないための見分け（main.js）。残念院さんと魔法少女の声は、おけいこなどでも使うので、頭にIDが無く、はじめに読む。
export function voiceOwner(name) { return [...CHARACTERS, ...HIDDEN_CHARS].find((c) => name.startsWith(`${c.id}_`)) || null; }
export function hiddenChar(id) { return HIDDEN_CHARS.find((c) => c.id === id) || CHARACTERS.find((c) => c.id === id); }

// 色ちがい（2026-12-23 追加）。キャラの colors：[{ id, label（'2P' など）, name（色の名前）, key（絵の接頭辞）, need（解放に要る実績の数） }]。
// 色のほかは、元のキャラとまったく同じ。選んでいる色は save.data.colors[キャラのID]。
export const colorsOf = (c) => c.colors || [];
// その色を選べるか（そのキャラの実績が need 個たまっているか）
export const colorOpen = (c, col) => featCount(c.id) >= col.need;
// いま選んでいる色ちがい（元の色・まだ解放していない色なら null）
export function colorOf(c) {
  const id = save.data.colors && save.data.colors[c.id];
  const col = id ? colorsOf(c).find((x) => x.id === id) : null;
  return col && colorOpen(c, col) ? col : null;
}
export function setColor(c, colorId) {
  if (!save.data.colors) save.data.colors = {};
  if (colorId && colorsOf(c).some((x) => x.id === colorId)) save.data.colors[c.id] = colorId;
  else delete save.data.colors[c.id];
  save.store();
}
// 色ちがいのキャラ（元のキャラの写しで、skey だけが違う）。同じ色には、いつも同じ写しを返す。
const skins = new Map();
function skinned(c, col) {
  const k = `${c.id}:${col.id}`;
  if (!skins.has(k)) skins.set(k, { ...c, skey: col.key, colorId: col.id });
  return skins.get(k);
}
// いま選ばれているキャラ。絵がまだ読めていないときは、残念院さんを返す（落ちないための、さいごの守り。遊ぶ前に、待ちの画面が絵を確かめる＝main.js の heavyReady。
// 遊びの中でここへ来ると、動かす人と記録の付く人がちがってしまう。src/player.js の createPlayer が、コンソールにエラーを出す）。
// 色ちがいを選んでいて、その絵が読めていれば、色ちがいのキャラを返す（読めていなければ、元の色）。
export function currentChar(assets) {
  const c = charById(save.data.char);
  if (assets && !assets.charReady(c.key)) return CHARACTERS[0];
  const col = colorOf(c);
  return col && (!assets || assets.charReady(col.key)) ? skinned(c, col) : c;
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
// 技の説明（キャラごとに中身が違う技は、そのキャラの説明を返す）
export function skillDesc(c, sk) { return (c.skillDescs && c.skillDescs[sk.id]) || sk.desc; }
// 技の名前（キャラごとの呼び名があればそれを、無ければ共通の名前を返す）
export function skillName(c, sk) { return (c.skillNames && c.skillNames[sk.id]) || sk.name; }
