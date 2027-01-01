// ガチャの景品の表。2026-12-25 追加（ユーザー指定）。名前・レア度・確率・かぶりの金貨は、どれもゲームの中だけの仮。
// ここは「何が、どれだけ出やすいか」だけを持つ。もらったときの処理と見せ方は、種類（type）ごとに src/gacha-types.js が受け持つ。
//
// 景品の1行：{ id, type, r, w, name, who, need, data }
//   id   …… 記録に残る名前（save.data.gacha.got）。いちど出した id は変えない（変えると、持っていた人が失う）。32字まで
//   type …… 種類。'still'（一枚絵）・'movie'（ムービー）・'song'（曲）・'icon'（プレイヤーのアイコン）。増やすときは、ここへ行を足し、gacha-types.js の TYPES に受け持ちを1つ書く（README「ガチャ」）
//   r    …… レア度（RARITY の番号。0〜3）
//   w    …… 同じレア度の中での出やすさ（省くと 1。2 なら2倍）
//   name / who …… 見出しと、その下の小さい字
//   need …… 見るための条件。下の NEEDS の名前か、話のID（その話を終えた記録がある）。省くと、引けばすぐ見られる。
//             条件つきの物も、抽選・一覧・数には、はじめから入る。引けば持ち物になるが、満たすまでは錠がつき、見る・流す・アイコンに使う、はできない（2027-01-02 ユーザー指定）。
//             錠の間に、名前と絵を見せるか伏せるかは、NEEDS の of だけで決まる。画面に出すときは、景品をそのまま使わず viewOf()（src/gacha-lock.js）を通す
//   hush …… true なら、シェアのカード・投稿の文で伏せる（need つきは、書かなくても伏せる。下の shareSecret）
//   data …… 種類ごとの中身。icon：{ icon: アイコンの id, note: 明記 }（行は src/icons-gacha.js から、自動で入る）。still：{ img: assets の名前, url }。movie・song：それに { video, audio, gain, frame }（src/gallery-movie.js）。
//             url は一覧と結果に出す絵。frame（秒）を書くと、動画のその時刻から、tools/make-gacha-art.py が作る
//             youtube（どの種類でも、書かなくてよい）…… YouTube の URL。作者からもらった物だけを書く（下の youtubeOf）。形は2つ：
//               ゲームの中でも流せる物 …… video・audio と一緒に書く。再生の帯と大きい表示に「YouTubeで応援する」が出る
//               YouTube にだけある物 …… movie・song で、video・audio を書かずに youtube だけ。選ぶと、流さずに、札と「YouTubeで見る」が出る。
//                 img・url（絵）は、作者から届いた物をリポジトリに置いたときだけ書く（YouTube の絵を読みこまない）。無ければ、題名だけの札になる
import { CHARACTERS, hiddenChar } from './characters.js';
import { THEMES } from './level.js';
import { HISTORY } from './version.js';
import { liveSong } from './erise-live.js';
import { ICONS, OFF_ICONS } from './icons.js';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// レア度。rate：出る確率（％。合計 100）。coins：かぶったときに替わる金貨。
// 金貨の相場：布教所の値段は、1回きりの技が 30〜240枚、段で上がる強化が 100枚から 1段ごとに約3倍（save.js の prices）。話に置いてある金貨は 3〜27枚（ほかに、宝箱と、敵が落とす分）。
export const RARITY = [
  { name: 'ほどほど', rate: 40, coins: 10, color: '#d5dcec' },
  { name: '満足', rate: 32, coins: 20, color: '#7ecbff' },
  { name: '大満足', rate: 18, coins: 40, color: '#ffd84a' },
  { name: '極満足', rate: 10, coins: 80, color: '#ff9fe0', rainbow: true },
];

// note：公式の決まりで要る明記（キャラの定義の fanwork）。シェアのカードと投稿の文に入る（src/share.js）。消さない
const still = (id, r, name, who, img, url, note = '') => ({ id, type: 'still', r, name, who, data: { img, url, ...(note && { note }) } });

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
const chars = CHARACTERS.flatMap((c) => CHAR_ART.map(([n, r, name]) => still(`${c.id}-${n}`, r, name(c), c.name, `${c.key}${n}`, `assets/ui/${c.key}${n}.jpg`, c.fanwork)));

const places = ['shimokita', 'neosaitama', 'cathedral', 'harbor', 'aquarium', 'livehouse', 'waterway']
  .map((t) => still(`bg-${t}`, 0, THEMES[t].name, '舞台の背景', `bg-${t}`, `assets/bg/bg-${t}.jpg`));

// 選べないキャラの絵（src/characters-hidden.js）。第一章のラスボス「うーぱ」は、第十九話を終えた人にだけ見せる（それまでは、引いても「？？？」。段の割り当ては仮）。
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
// 告知の絵に描いてある、うーぱと、明記の要るゲスト（版の番号 → キャラの id）。告知の文に名前があれば、書かなくても見分ける。絵にだけ描いたときは、ここに書く。
//   うーぱ …… ゲームの中ではだれにでも出るが、シェアのカードと文では伏せる（hush）。明記の要るゲスト …… 明記（note）が付く
const OGP_DRAWN = { '0.15.0': ['upa'], '0.16.0': ['nike'] };
const drawnIn = (h, c) => (OGP_DRAWN[h.v] || []).includes(c.id) || `${h.headline}${h.sub || ''}`.includes(c.name);
const news = HISTORY.filter((h) => h.headline).reverse()
  .map((h) => ({
    ...still(`ogp-${h.v}`, 2, h.v === FIRST_OGP ? 'はじめての告知' : h.headline, `Ver.${h.v} の告知`, `gacha/ogp-${h.v}`, `assets/gacha/ogp-${h.v}.jpg`, CHARACTERS.filter((c) => c.fanwork && drawnIn(h, c)).map((c) => c.fanwork).join('・')),
    ...(drawnIn(h, upa) && { hush: true }),
  }));

// ムービーと曲（2026-12-25 追加、ユーザー指定）。コレクションから、全画面で流せる（src/gallery-movie.js）。名前・段・出やすさ・条件は仮。
// 対バンの3曲のうち、MV があるのは3曲め（ワガママナアンコール）だけ。1・2曲めは、エリセの絵と曲。曲と MV のファイルは、対バンの物をそのまま使う（二重に置かない）。
// 変身は、もとの動画の全編（tools/make-gallery-video.sh）。ゲームの中で流れるのは、これを短く切った物（assets/entry/）
const MEDIA_W = 3; // 同じ段の、ほかの景品の何倍出やすいか
const live = (id, type, r, i, who, data) => { const { name, audio, gain } = liveSong(i); return { id, type, r, w: MEDIA_W, need: 'taiban', name, who, data: { audio, gain, ...data } }; };
// 参戦PV（2026-12-29 追加、ユーザー指定「キャラの参戦PVもガチャに入れて」）。紹介動画を縮めた物（tools/make-pv-video.sh）。そのキャラでステージを終えた人だけが見られる。gain は、ほかのムービーと同じくらいに聞こえる値
const pv = (id, gain, frame) => ({ id: `pv-${id}`, type: 'movie', r: 2, w: MEDIA_W, need: id, name: '参戦PV', who: CHARACTERS.find((c) => c.id === id).name, data: { video: `assets/gallery/pv-${id}.mp4`, gain, frame, img: `gallery/pv-${id}`, url: `assets/gallery/pv-${id}.jpg` } });
const media = [
  live('mv-encore', 'movie', 3, 2, 'エリセ・ヴーガのMV', { video: 'assets/erise-live/encore.mp4', frame: 74, img: 'gallery/mv-encore', url: 'assets/gallery/mv-encore.jpg' }),
  { id: 'mv-mahou', type: 'movie', r: 3, w: MEDIA_W, need: 'mahou', name: '変身ムービー 全編', who: '魔法少女 残念院さん', data: { video: 'assets/gallery/mahou-full.mp4', gain: 1.4, frame: 31.2, img: 'gallery/mv-mahou', url: 'assets/gallery/mv-mahou.jpg' } },
  { id: 'mv-vanilla', type: 'movie', r: 2, w: MEDIA_W, need: 'vanilla', name: '登場ムービー 全編', who: 'バニラ', data: { video: 'assets/entry/vanilla.mp4', gain: 1.0, frame: 20.5, img: 'gallery/mv-vanilla', url: 'assets/gallery/mv-vanilla.jpg' } },
  { id: 'mv-erise', type: 'movie', r: 2, w: MEDIA_W, need: 'erise', name: '登場ムービー', who: 'エリセ・ヴーガ', data: { video: 'assets/entry/erise-short.mp4', gain: 1.4, frame: 5.5, img: 'gallery/mv-erise', url: 'assets/gallery/mv-erise.jpg' } },
  pv('mahou', 0.8, 2),
  pv('vanilla', 0.7, 0.5),
  pv('oto', 0.7, 0.5),
  pv('niku', 0.7, 0.5),
  pv('non', 0.7, 0.5),
  live('song-frame', 'song', 2, 0, 'エリセ・ヴーガの曲', { img: 'erise/title-kv', url: 'assets/ui/erise/title-kv.jpg' }),
  live('song-refrain', 'song', 2, 1, 'エリセ・ヴーガの曲', { img: 'erise/cutin-special', url: 'assets/ui/erise/cutin-special.jpg' }),
];

// プレイヤーのアイコン（2026-12-27 追加、ユーザー指定）。行は src/icons-gacha.js の1か所だけに書く（段・名前・条件が、プロフィールの側と食い違わない）。
// 持っているかは、景品の印（save.data.gacha.got の icon-<id>）を src/icons.js が見る。使わせないアイコン（OFF_ICONS）は、引けもしない
const icons = ICONS.filter((i) => i.get === 'gacha' && !OFF_ICONS.includes(i.id))
  .map((i) => ({ id: `icon-${i.id}`, type: 'icon', r: i.r, name: i.name, who: i.who, need: i.need, data: { icon: i.id, img: i.img, note: i.note || '' } }));

// 見るための条件（need）。ok(d)：満たしているか、fill(d)：満たした記録にする（デバッグと点検用）。d は save.data
//   hint …… 錠のついた景品をえらんだときに出す、条件の文。伏せる物（of を書かない物）の文には、名前を出さない
//   of   …… だれの物か（キャラの id）。書くと、錠の間も、名前と止め絵を見せる。見せるのは、そのキャラが、キャラを選ぶ画面に出ているとき（CHARACTERS にいるとき）だけ。
//            書かない条件・話のID・かくしキャラの物は、錠の間、名前も絵も伏せる（先に知られたくない物は、of を書かない）
// 見せる・伏せるを決めるのは、ここだけ（needHides）。画面ごとに書かない
const played = (id) => ({ of: id, hint: `${CHARACTERS.find((c) => c.id === id).name}でステージを終えると見られる` });
export const NEEDS = {
  // 第十九話（第一章のラスボス）を終えた。うーぱの絵とアイコン。of は書かない（先に見せない）
  s19: { hint: '第十九話を終えると見られる', ok: (d) => own(d.cleared, 's19') && !!d.cleared.s19, fill: (d) => { d.cleared.s19 = true; } },
  // 「対バン！」で、エリセとの戦いを始めたことがある（勝ち負けは問わない）
  taiban: { of: 'erise', hint: '「対バン！」でエリセ・ヴーガと戦うと見られる', ok: (d) => d.met.boss5 === true || !!d.best.special1, fill: (d) => { d.met.boss5 = true; } },
  // 魔法少女の変身を見たか、魔法少女でステージを終えたことがある
  mahou: { ...played('mahou'), ok: (d) => d.entry.mahou === true || !!d.feats.mahou, fill: (d) => { d.entry.mahou = true; } },
  // 短い版だけ（キャラを選び替えたときに流れる）なので、見た印は付かない。エリセでステージを終えたら見られる
  erise: { ...played('erise'), ok: (d) => d.entry.erise === true || !!d.feats.erise, fill: (d) => { d.entry.erise = true; } },
  vanilla: { ...played('vanilla'), ok: (d) => d.entry.vanilla === true || !!d.feats.vanilla, fill: (d) => { d.entry.vanilla = true; } },
  // 登場のムービーが無いキャラ。そのキャラでステージを終えたら見られる（entry の印は、デバッグと点検で満たすときだけに使う）
  ...Object.fromEntries(['oto', 'niku', 'non'].map((id) => [id, { ...played(id), ok: (d) => d.entry[id] === true || !!d.feats[id], fill: (d) => { d.entry[id] = true; } }])),
};
export const needMet = (need, d) => !need || (own(NEEDS, need) ? NEEDS[need].ok(d) : own(d.cleared, need) && !!d.cleared[need]);
export const needHint = (need) => (own(NEEDS, need) && NEEDS[need].hint) || 'ものがたりを進めると見られる';
// 錠の間、名前も絵も伏せるか
export const needHides = (need) => !(own(NEEDS, need) && !!NEEDS[need].of && CHARACTERS.some((c) => c.id === NEEDS[need].of));
export const needFill = (need, d) => { if (own(NEEDS, need)) NEEDS[need].fill(d); else if (need) d.cleared[need] = true; };

// YouTube のボタンの行き先。https の youtube.com か youtu.be だけを受ける。ほかの物・書いていない物は ''（何も出さない）
const TUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
export function youtubeOf(p) {
  try { const u = new URL(p.data.youtube); return u.protocol === 'https:' && TUBE.has(u.host) && !u.username && !u.password ? u.href : ''; } catch { return ''; }
}

// シェアのカード・投稿の文で、絵も名前も伏せる景品か（条件つきの物と、うーぱを描いた告知の絵）。外へ出すと、まだの人に先に知れるため
export const shareSecret = (p) => !!(p.need || p.hush);

// 景品のぜんぶ。抽選・一覧・数・「出るもの」は、いつもこれを使う（条件で減らさない）。いま見られる物だけが要るときは openPrizes()（src/gacha.js）
export const PRIZES = [...chars, ...secret, ...places, ...news, ...media, ...icons];
const BY_ID = new Map(PRIZES.map((p) => [p.id, p]));
export const prizeById = (id) => BY_ID.get(id) || null;
