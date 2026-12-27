// プレイヤー名の決まり。2026-12-27 追加（ユーザー指定：「プレイヤー名を設定できるようにしたい。10文字以内で、一般的な文字数制限」）。文・言葉の一覧は仮。
// 名前は save.data.profile.name に入り、ログインしている人は、ランキングでほかの人に見える（src/cloud-rank.js）。
//
// 決まりは、ここの checkName の1か所。入れるとき（src/profile-scene.js）・送るとき・ほかの人の名前を出すとき（src/rank-scene.js）の、どれも同じ物を通す。
//   ・10文字まで。見た目の1文字で数える（絵文字・濁点の組み合わせも1文字）
//   ・前後の空白は落とす。間の空白は、1つの半角にする
//   ・改行・制御文字・見えない文字は、使えない（絵文字のつなぎだけは別）
//   ・差別・性的・乱暴な言葉と、運営・公式になりすます言葉は、使えない（小さな一覧。すり抜けは残る）
export const NAME_MAX = 10;       // 見た目の文字の数
export const NAME_UNITS = 40;     // 文字の長さ（JavaScript の length）の上限。firebase/firestore.rules と合わせる。見た目が1文字でも、とても長く作れるため

// 見た目の1文字ずつに分ける
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;
const PIC = '\\p{Extended_Pictographic}', TONE = '[\\u{1F3FB}-\\u{1F3FF}\\uFE0F]';
const CHUNK = new RegExp(`\\p{RI}\\p{RI}|${PIC}${TONE}*(?:\\u200D${PIC}${TONE}*)*|\\P{M}\\p{M}*|\\p{M}+`, 'gsu'); // 分ける仕組みの無いブラウザ用
export const letters = (s, native = seg) => (native ? Array.from(native.segment(s), (x) => x.segment) : s.match(CHUNK) || []);

const JOINED = new RegExp(`(${PIC}${TONE}*)\\u200D(?=${PIC})`, 'gu'); // 絵文字どうしをつなぐ、見えない字
const HIDDEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u2800\u3164\uFFA0]/u;
const SEEN = /[\p{L}\p{N}\p{P}\p{S}]/u;

// 使えない言葉。見くらべる前に、全角・半角、大文字・小文字、かたかな・ひらがなをそろえ、空白と記号を抜く（plain）。
// ふつうの言葉に混ざりやすい短い物は、^…$（それだけの名前）か、前後の字を見る形にする。
// 後ろだけを見る書き方（(?<!…)）は、古い Safari でファイルごと読めなくなるので使わない。
const NG = [
  // なりすまし
  /運営/, /公式/, /管理(人|者)/, /開発(者|元)/, /うんえい/, /こうしき/, /admin/, /official/, /moderator/, /^(gm|mod|staff|system|すたっふ|しすてむ)$/, /^id\d+$/,
  // 性的
  /(^|[^ぱ])ちんこ/, /ちんぽ/, /まんこ/, /せっくす/, /おなにー/, /(^|[^ぷ])れいぷ/, /強姦/, /fuck/, /porn/, /penis/, /vagina/, /^(sex|cock|dick|rape)$/,
  // 差別・乱暴
  /死ね/, /氏ね/, /殺す/, /ころすぞ/, /きちがい/, /気違い/, /がいじ(?!ん)/, /土人/, /nigg(er|a)/, /faggot/, /nazi/, /^(しね|ころす|ちょん|かたわ|えた|ひにん)$/,
];
const plain = (s) => s.normalize('NFKC').toLowerCase().replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[^\p{L}\p{N}ー]/gu, '');

// 前後の空白を落とし、間の空白を1つの半角にする。長さは、そのあとの見た目の文字の数
const tidy = (v) => v.replace(/^[\s\p{Zs}]+|[\s\p{Zs}]+$/gu, '').replace(/\p{Zs}+/gu, ' ').normalize('NFC');
export const nameLength = (v) => letters(tidy(v)).length;

// 名前を確かめる。{ name, bad }：使えるなら bad は ''。使えなければ name は '' で、bad は画面に出すわけ。何も入れていなければ、どちらも ''
export function checkName(v) {
  if (typeof v !== 'string') return { name: '', bad: '' };
  const no = (bad) => ({ name: '', bad });
  const s = tidy(v);
  if (!s) return no(v ? '空白だけの名前は使えない' : '');
  if (HIDDEN.test(s.replace(JOINED, '$1'))) return no('改行や、見えない文字は使えない');
  if (!SEEN.test(s) || /\p{M}{4,}/u.test(s)) return no('その文字の組み合わせは使えない');
  const n = letters(s).length;
  if (n > NAME_MAX) return no(`${NAME_MAX}文字まで（いま ${n}文字）`);
  if (s.length > NAME_UNITS) return no('絵文字が多すぎて、入りきらない');
  if (NG.some((re) => re.test(plain(s)))) return no('その名前は使えない');
  return { name: s, bad: '' };
}
// 使える名前だけを返す（使えなければ ''）
export const cleanName = (v) => checkName(v).name;

// アカウントID を6桁にそろえる
export const idText = (no) => String(no).padStart(6, '0');
// 画面に出す名前。名前が無い・使えないなら、ID。どちらも無ければ「ななし」
export const showName = (name, no = 0) => cleanName(name) || (no > 0 ? `ID ${idText(no)}` : 'ななし');
