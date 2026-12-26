// 図鑑の「相手役」：1対1で戦う、人の姿の相手。2026-12-25 追加（ユーザー指定「図鑑には敵として登場するうーぱとかエリセとかも足したいね」）。
// 段階・説明の文は、どれもゲームの中だけの仮（キャラの設定や、満足教の教義にしない）。
//
// 載り方は3段階（記録は save.data.met と save.data.dex）：
//   0 まだ会っていない …… だれの物でもない人影と「？？？」。名前・絵・説明・輪郭を出さない（先に見せない）。探す手がかり（hint）だけ出す
//   1 会った（戦いが始まった） …… 名前・絵・どこで会えるか・どんな相手か
//   2 勝った …… 勝った数・対処・ひとこと
// 海のいきもの（records.js の DEX）とは分けて数える：称号「海のいきもの通」・達成率・エンディングの帰り道には入れない。
//
// 相手役を足すとき：ここへ1件足し、tools/make-dex-art.py に絵の切り出しを1行足して走らせ、python tools/build-fonts.py と node tools/check-dex.mjs。
//   id …… ENT_DEFS・ENEMY_DEFS の名前（boss5 など）。name …… ENEMY_DEFS の title と同じ
//   won …… 図鑑に載る前の古い記録で「もう勝った」とみなす印（best か cleared の、話・ステージのID）
//   where・act・tip・word・hint …… 文。1行は全角17字。where・word は1行、act・tip・hint は2行まで
//   face …… 絵の中の、顔のまん中の横の位置（0〜1。小さい札は、ここを中心に切り取る）
//   キャラクターページへのリンクは、ここに書かず src/credits.js（出してよい場所が dex の物。会ったあとに、絵の上の札から開ける）
import { creditOf } from './credits.js';

export const RIVALS = [
  {
    id: 'boss5', name: 'エリセ・ヴーガ', color: '#6ff0ea', art: 'erise', face: 0.5, won: { best: 'special1' },
    where: 'うでだめし「対バン！」', hint: 'うでだめしの「スペシャル」で待っている。',
    act: '音符の弾と連撃で攻め、守りもうまい。体力が半分になると、覚醒する。',
    tip: '重い一撃で、守りをくずす。奥義は、ためている間にたたいて止める。',
    word: 'アンコールは、何度でも。',
  },
  {
    id: 'boss6', name: '夜桜はなび', color: '#ffb7d5', art: 'hanabi', face: 0.47, won: { best: 'special2' },
    where: 'うでだめし「対戦！」', hint: 'うでだめしの「スペシャル」で待っている。',
    act: '離れて、カードと花火をまく。扇のカードは戻り、火の粉はその場に残る。',
    tip: '高い札はしゃがみ、低い札は跳ぶ。花火は、床の輪から離れる。',
    word: '次の一枚は、まだ秘密。',
  },
  {
    id: 'boss7', name: 'うーぱ', color: '#ff9fc6', art: 'upa', face: 0.42, won: { cleared: 's19' },
    where: 'ものがたりの、最後の話', hint: 'ものがたりを、いちばん奥まで。',
    act: '泡と水の弾、しっぽを使い、床にもぐる。体力が減るたび、技が増える。',
    tip: '床が赤く光ったら跳ぶ。再生と大技は、ためている間にたたいて止める。',
    word: 'ぬるぬるは、みんな連れの子。',
  },
];
const IDS = new Set(RIVALS.map((r) => r.id));
export const isRival = (id) => IDS.has(id);
// いまの段階（0 まだ・1 会った・2 勝った）
export const rivalStage = (id, d) => (d.dex[id] > 0 ? 2 : d.met[id] === true ? 1 : 0);
export const metCount = (d) => RIVALS.filter((r) => rivalStage(r.id, d) > 0).length;
// 戦いが始まったときに呼ぶ。はじめて会ったのなら、印を付けて true を返す
export function meetRival(id, d) {
  if (!isRival(id) || d.met[id] === true) return false;
  d.met[id] = true;
  return true;
}
// 全員を、その段階にそろえる（デバッグの「記録と解放」）
export function setRivals(stage, d) {
  for (const { id } of RIVALS) {
    if (stage > 0) d.met[id] = true; else delete d.met[id];
    if (stage > 1) d.dex[id] = d.dex[id] || 1; else delete d.dex[id];
  }
}
// 印の欄（met）が無い古い記録：もう勝っている相手は、はじめから載せる。会っただけ（負けた・やめた）は、記録に残っていないのでわからない
export function rivalsFromOld(d) {
  for (const { id, won } of RIVALS) if ((won.best && d.best[won.best]) || (won.cleared && d.cleared[won.cleared] === true)) { d.met[id] = true; d.dex[id] = d.dex[id] || 1; }
}
// 図鑑の札から開くページ（{ label, url }。出してよい物が無ければ null）。art は、キャラの id と同じ
export const rivalLink = (r) => creditOf('character', r.art, 'dex').links[0] || null;
export const rivalArt = (r) => ({ name: `dex/${r.art}`, url: `assets/ui/dex/${r.art}.jpg` });
