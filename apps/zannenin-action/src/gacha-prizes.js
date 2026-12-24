// ガチャの景品の表。2026-12-25 追加（ユーザー指定）。名前・レア度・確率・かぶりの金貨は、どれもゲームの中だけの仮。
// ここは「何が、どれだけ出やすいか」だけを持つ。もらったときの処理と見せ方は、種類（type）ごとに src/gacha-types.js が受け持つ。
//
// 景品の1行：{ id, type, r, w, name, who, need, data }
//   id   …… 記録に残る名前（save.data.gacha.got）。いちど出した id は変えない（変えると、持っていた人が失う）。32字まで
//   type …… 種類。'still'（一枚絵）。増やすときは、ここへ行を足し、gacha-types.js の TYPES に受け持ちを1つ書く（README「ガチャ」）
//   r    …… レア度（RARITY の番号。0〜3）
//   w    …… 同じレア度の中での出やすさ（省くと 1。2 なら2倍）
//   name / who …… 見出しと、その下の小さい字
//   need …… 話のID。その話を終えた記録がある人にだけ出る（省くと、だれにでも出る）。終えるまでは、抽選に入らず、一覧・数・「出るもの」にも出さない。
//             先に見せたくない絵に使う。画面に出す表は、PRIZES でなく openPrizes()（src/gacha.js）を使う
//   data …… 種類ごとの中身。still：{ img: assets の名前, url }
import { CHARACTERS, hiddenChar } from './characters.js';
import { THEMES } from './level.js';
import { HISTORY } from './version.js';

// レア度。rate：出る確率（％。合計 100）。coins：かぶったときに替わる金貨。
// 金貨の相場：布教所の値段は 30〜80枚。話に置いてある金貨は 3〜27枚（ほかに、宝箱と、敵が落とす分）。
export const RARITY = [
  { name: 'ほどほど', rate: 40, coins: 10, color: '#d5dcec' },
  { name: '満足', rate: 32, coins: 20, color: '#7ecbff' },
  { name: '大満足', rate: 18, coins: 40, color: '#ffd84a' },
  { name: '極満足', rate: 10, coins: 80, color: '#ff9fe0', rainbow: true },
];

const still = (id, r, name, who, img, url) => ({ id, type: 'still', r, name, who, data: { img, url } });

// キャラごとの絵（assets/ui/<key>*.jpg）。キャラを足すと、自動でここに入る（絵がそろっているかは tools/check-gacha.mjs が見る）。
// エンディングの一枚絵（ending）は、先に見せない決まりなので入れない。
const CHAR_ART = [
  ['title-kv', 3, () => '夜景を背に'],
  ['cutin-ultimate', 3, (c) => c.cutin.ultimate.title],
  ['cutin-special', 1, (c) => c.cutin.beam.title],
  ['cutin-pillar', 1, (c) => c.cutin.pillar.title],
  ['cutin-tea', 1, (c) => c.cutin.tea.title],
  ['result-clear', 1, () => 'ステージクリア'],
  ['result-over', 0, () => 'ゲームオーバー'],
  ['cutin-defeat', 0, () => '力尽きて'],
];
const chars = CHARACTERS.flatMap((c) => CHAR_ART.map(([n, r, name]) => still(`${c.id}-${n}`, r, name(c), c.name, `${c.key}${n}`, `assets/ui/${c.key}${n}.jpg`)));

const places = ['shimokita', 'neosaitama', 'cathedral', 'harbor', 'aquarium', 'livehouse', 'waterway']
  .map((t) => still(`bg-${t}`, 0, THEMES[t].name, '舞台の背景', `bg-${t}`, `assets/bg/bg-${t}.jpg`));

// 選べないキャラの絵（src/characters-hidden.js）。第一章のラスボス「うーぱ」は、第十九話を終えた人にだけ出す（段の割り当ては仮）。
// 自機にするときは、cutin- の行を消す（CHAR_ART のほうから、同じ id で入る。残すと check-gacha.mjs が、id の重なりで知らせる）。
const upa = hiddenChar('upa');
const secret = [
  ['cutin-ultimate', 3, upa.cutin.ultimate.title],
  ['talk-before', 2, '戦う前'],
  ['talk-after', 2, '戦ったあと'],
  ['cutin-special', 1, upa.cutin.beam.title],
  ['cutin-pillar', 1, upa.cutin.pillar.title],
  ['cutin-tea', 1, upa.cutin.tea.title],
  ['cutin-defeat', 0, '力尽きて'],
].map(([n, r, name]) => ({ ...still(`upa-${n}`, r, name, upa.name, `${upa.key}${n}`, `assets/ui/${upa.key}${n}.jpg`), need: 's19' }));

// 版ごとの告知の絵（共有したときに出る絵＝OGP）。HISTORY の headline つきの版が、古い順に、自動で入る。
// 絵は assets/gacha/ogp-<番号>.jpg。tools/make-ogp.py が、OGP を作るときに一緒に置く（README「バージョンとOGPの更新」）。
const FIRST_OGP = '0.2.0'; // このころの告知の絵は、題名だけ（告知の題字が入ったのは 0.4.0 から）
const news = HISTORY.filter((h) => h.headline).reverse()
  .map((h) => still(`ogp-${h.v}`, 2, h.v === FIRST_OGP ? 'はじめての告知' : h.headline, `Ver.${h.v} の告知`, `gacha/ogp-${h.v}`, `assets/gacha/ogp-${h.v}.jpg`));

export const PRIZES = [...chars, ...secret, ...places, ...news];
const BY_ID = new Map(PRIZES.map((p) => [p.id, p]));
export const prizeById = (id) => BY_ID.get(id) || null;
