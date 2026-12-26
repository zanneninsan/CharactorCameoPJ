// ランキングの6種と、点数の計算。2026-12-27 追加（ユーザー指定の6種）。点数を数えるのは、ここの1か所だけ（画面と Firestore のルールでは、数え直さない）。
//   lvAll 全キャラのレベルの合計　lv キャラごとのレベル　coins 全キャラが、いま持っている金貨の合計　clears 話などを終えた回数
//   feats 取った実績の数（全キャラの合計）　coll 持っている景品の種類の数
// 実績とコレクションは、率でなく「数」を送り、率は見るときに、いまの版の全部の数で割って出す。率で送ると、景品やキャラを足したあと、
// しばらく遊んでいない人の率だけが、古い分母のまま上に残るため。並び順は、数でも率でも同じ。
import { whole, LV_MAX } from './save.js';
import { CHARACTERS } from './characters.js';
import { FEATS, featCount } from './feats.js';
import { PRIZES } from './gacha-prizes.js';

// 送ってよい値の上限。firebase/firestore.rules と合わせる（tools/rank.test.mjs が見る）。
// chars・feats・coll は、いまの数より広く取ってある（キャラ・実績・景品を足しても、しばらくルールを反映し直さなくてよいように）
export const RANK_CAP = { lv: LV_MAX, chars: 16, lvAll: LV_MAX * 16, coins: 1000000000, clears: 9999999, feats: 1000, coll: 5000 };
const cut = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));

// 記録（save.js の形）→ 点数
export function scoreOf(rec) {
  const lvOf = (id) => Math.max(1, cut((rec.grow[id] || rec.carry || { lv: 1 }).lv, RANK_CAP.lv)), lv = {};
  // キャラ別は、レベル2から（触っていないキャラの、レベル1の行で板が埋まらないように）
  for (const c of CHARACTERS) if (lvOf(c.id) > 1) lv[c.id] = lvOf(c.id);
  return {
    lvAll: CHARACTERS.reduce((n, c) => n + lvOf(c.id), 0),
    lv,
    coins: cut(whole(rec).coins, RANK_CAP.coins),
    clears: cut(rec.total.clears, RANK_CAP.clears),
    feats: cut(CHARACTERS.reduce((n, c) => n + featCount(c.id, rec), 0), RANK_CAP.feats),
    coll: cut(PRIZES.filter((p) => rec.gacha.got[p.id] > 0).length, RANK_CAP.coll),
  };
}

export const FEATS_ALL = FEATS.length * CHARACTERS.length;
export const COLL_ALL = PRIZES.length;
// 率：小数1桁まで、切り捨て（全部そろうまで 100% にならない）
export const pct = (n, all) => `${(Math.floor((Math.min(n, all) / all) * 1000) / 10).toFixed(1)}%`;
const comma = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

// 板。name：見出し、text(点数)：[大きく出す字, そえる字]。chars：キャラごとに分かれている
export const BOARDS = [
  { id: 'lvAll', name: '全体レベル', note: '全キャラのレベルの合計', text: (n) => [comma(n), 'レベル'] },
  { id: 'lv', name: 'キャラ別レベル', note: 'レベル2から載る', chars: true, text: (n) => [comma(n), 'レベル'] },
  { id: 'coins', name: 'コイン所持数', note: 'いま持っている金貨。全キャラの合計', text: (n) => [comma(n), '枚'] },
  { id: 'clears', name: 'クリア回数', note: 'ステージを終えた回数。くり返しも数える', text: (n) => [comma(n), '回'] },
  { id: 'feats', name: '実績達成率', note: '全キャラの合計', text: (n) => [pct(n, FEATS_ALL), `${Math.min(n, FEATS_ALL)} / ${FEATS_ALL}`] },
  { id: 'coll', name: 'コレクション達成率', note: '持っているガチャの景品の種類', text: (n) => [pct(n, COLL_ALL), `${Math.min(n, COLL_ALL)} / ${COLL_ALL}`] },
];
// 板とキャラ → Firestore の欄の名前と、点数の取り出し
export const fieldOf = (board, charId) => (board.chars ? `lv.${charId}` : board.id);
export const scoreIn = (body, field) => { const [a, b] = field.split('.'), v = b ? (body[a] || {})[b] : body[a]; return Number.isInteger(v) ? v : 0; };

// 並べて、順位を付ける。同じ点数は、同じ順位（1・2・2・4）。同じ順位の中は、アカウントID の若い順
export function placed(rows, field) {
  const list = rows.map((r) => ({ ...r, score: scoreIn(r, field) })).filter((r) => r.score > 0).sort((a, b) => b.score - a.score || a.no - b.no);
  list.forEach((r, i) => { r.rank = i && list[i - 1].score === r.score ? list[i - 1].rank : i + 1; });
  return list;
}
