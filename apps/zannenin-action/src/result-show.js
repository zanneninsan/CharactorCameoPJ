// 結果の画面で、項目を1つずつ出す順番と、そのたびに鳴らす音。2026-12-25 追加
// （ユーザー指定：「リザルト画面の結果出すときに項目出すごとに音出たらいいな。今はちょっと寂しい。」。間隔・音の選び方は仮）。
// ここは時刻と音の表だけ（画面を描くのは src/scenes/result.js の createResultScene）。ブラウザなしで tools/result-show.test.mjs が確かめる。
//
// 順番：成績の行（上から1つずつ） → ランク → 更新の字と内訳の帯 → 称号・実績の箱 → クリアのガチャの札
// 音  ：行＝短い「カッ」。下の行ほど高い（TICK）。ランク＝判子の音。上のランクほど大きく、S と A は鈴の音を重ねる（RANK）。
//       最速・ランクなどの更新＝きらっ（result_new）。称号・実績・色の解放＝ごほうびの音（medal）。
//       ガチャの札（出た物・もらったチケット）＝札の音（gacha_flip）。引く音は、ガチャの画面で鳴っているので、小さく1つだけ。
export const ROW_FIRST = 0.12, ROW_STEP = 0.25; // はじめの行までの秒、行と行の間の秒
const AFTER_ROWS = 0.35, AFTER_RANK = 0.35, AFTER_MARKS = 0.3, AFTER_GAINS = 0.3;
// 出し切る・行を選ぶための一押しは、この秒数なにも押していない所からの物だけ受ける（連打のまま次の画面へ行かないように）
export const QUIET = 0.3;

// 行の音の高さ（半音。ド・レ・ミ・ソ・ラ・ド…）
const TICK = [0, 2, 4, 7, 9, 12, 14, 16];
// 高くするほど短く小さく聞こえるので、そのぶん大きくして、行の間でそろえる
const tick = (i, vol = 1) => { const rate = 2 ** (TICK[Math.min(i, TICK.length - 1)] / 12); return ['result_tick', { rate, vol: vol * Math.sqrt(rate) }]; };
const RANK = {
  S: [['rank', { vol: 1.4 }], ['result_shine', { vol: 1.3 }]],
  A: [['rank', { vol: 1.05 }], ['result_shine_a', { vol: 1.15 }]],
  B: [['rank', { vol: 0.75 }]],
  C: [['rank', { vol: 0.4, rate: 0.85 }]],
};

// n：成績の行の数。rec：records.js の recordClear・recordSurvival が返す物（無ければ、行だけ）。gacha：クリアのガチャの札を出すか
//   返す物：rowAt(i)・rank・marks・gains・gacha（出す秒。出ない物は Infinity）、done（全部出そろう秒）、
//           cues（音の表 [{ at, play: [[名前, opts], …] }]。at の順）、rush(t)（t 秒で残りを一度に出すときの音。1回ぶん）
export function resultPlan(n, rec, gacha = false) {
  const rowAt = (i) => ROW_FIRST + i * ROW_STEP;
  const last = rowAt(Math.max(0, n - 1));
  const cues = [];
  for (let i = 0; i < n; i += 1) cues.push({ at: rowAt(i), weight: 0, play: [tick(i)] });
  const plan = { rowAt, rank: Infinity, marks: Infinity, gains: Infinity, gacha: Infinity, done: last, cues };
  if (rec) {
    plan.rank = last + AFTER_ROWS;
    cues.push({ at: plan.rank, weight: 3, play: RANK[rec.rank] || RANK.C });
    plan.marks = plan.rank + AFTER_RANK;
    const fresh = !!(rec.newBest || rec.newRank);
    cues.push({ at: plan.marks, weight: fresh ? 1 : 0, play: [fresh ? ['result_new', { vol: 1 }] : tick(n, 0.7)] });
    plan.done = plan.marks;
    if (['medals', 'feats', 'colors'].some((k) => (rec[k] || []).length)) {
      plan.gains = plan.marks + AFTER_MARKS;
      cues.push({ at: plan.gains, weight: 2, play: [['medal', { vol: 0.7 }]] });
      plan.done = plan.gains;
    }
  }
  if (gacha) {
    plan.gacha = plan.done + AFTER_GAINS;
    cues.push({ at: plan.gacha, weight: 1, play: [['gacha_flip', { vol: 0.8 }]] });
    plan.done = plan.gacha;
  }
  // 残りのうち、いちばん大事な音だけを1回（ランク ＞ 称号 ＞ 更新・ガチャの札 ＞ 行）
  plan.rush = (t) => cues.filter((c) => c.at > t).reduce((a, c) => (!a || c.weight > a.weight ? c : a), null);
  return plan;
}
