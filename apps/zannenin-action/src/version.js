// バージョン番号と、その版の告知。番号の付け方・告知の文は仮（2026-12-21 に付けはじめた）。
//
// 番号は「大.中.小」。
//   大 …… 仮題が取れて、正式に公開するまでは 0
//   中 …… 大きな更新（新しい舞台・キャラ・遊び方など）。上げたら、OGPの絵（共有したときに出る絵）を作り直す
//   小 …… 直し・調整。OGPの告知は、前の大きな更新のものを引きつぐ
//
// 更新の手順（README「バージョンとOGPの更新」に同じことを書いてある）：
//   1. HISTORY の先頭に1件足す（大きな更新なら headline と sub も書く）
//   2. python tools/make-ogp.py    …… 絵（assets/ui/ogp.jpg）と、index.html の絵のURL（?v=番号）を作り直す
//   3. node tools/check-version.mjs …… 番号・絵・index.html がそろっているかを見る
//
// HISTORY は新しい順。v：番号、date：日付、headline：OGPに大きく入れる告知（「新ステージ追加！」など。全角10字くらいまで）、
// sub：その下に小さく入れる1行（無くてもよい）、notes：その版で足したもの。
// headline の無い版（小さな直し）は、いちばん近い前の headline つきの版の告知をOGPに使う。
export const HISTORY = [
  {
    v: '0.4.0', date: '2026-12-21',
    headline: '新ステージ追加！', sub: '朝の港・夜の水族館・帰り道　全18話',
    notes: [
      '舞台「朝の港」「夜の水族館」と、第十話〜第十八話。ボス「大はさみ」「大あんこう」',
      'うでだめし（ボス連戦・生き残り戦・日替わりの道・気まぐれの道）',
      'ランク・称号・難しさ、金の印、図鑑、達成率、記録の引っこし',
      '第十六話〜第十八話は、敵を手ごわくした',
    ],
  },
  {
    v: '0.3.0', date: '2026-12-21',
    notes: ['敵5種・しかけ6種・第七話〜第九話', 'マウス操作（PC）', 'キャラごとの性能と当たりの差'],
  },
  {
    v: '0.2.0', date: '2026-12-18',
    headline: '新キャラ参戦！', sub: 'エリセ・ヴーガ',
    notes: ['追加キャラ「エリセ・ヴーガ」', 'しゃがみ'],
  },
  {
    v: '0.1.0', date: '2026-12-17',
    notes: ['公開'],
  },
];

export const VERSION = HISTORY[0].v;
export const VERSION_DATE = HISTORY[0].date;

// OGPに入れる告知：いちばん新しい headline つきの版のもの。1つも無ければ null（告知なしの絵になる）。
export function currentNews() {
  const h = HISTORY.find((x) => x.headline);
  return h ? { v: h.v, headline: h.headline, sub: h.sub || '' } : null;
}
