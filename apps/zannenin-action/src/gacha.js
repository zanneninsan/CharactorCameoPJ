// ガチャの中身（引く・もらう・記録する）。2026-12-25 追加（ユーザー指定）。数字と名前はすべて仮。
// 決まり：
//   - 話（ものがたり）と、うでだめしの「クリアのある」ステージを1つ終えると、1回。くり返しクリアでも1回。
//     自作ステージ・共有されたステージ・エディタの試し遊び・修行場・おけいこは、引けない。生き残り戦は、5波ごとの確認で切り上げたときだけ、波に応じた枚数（src/survival.js の stepTickets）。
//   - 出し方（save.data.gacha.mode）：show＝その場で引く（演出あり）、stock＝チケットを貯める、quick＝演出無しでその場で引く。
//   - 何が出るかは、記録の中の種（save.data.gacha.seed）と、何回目か（引いた回数。コインショップでもらった分は数えない）で決まる。引いたあとで記録を前へ戻しても（控え・クラウド）、
//     同じ物が出る（2026-12-27 ユーザー指定）。種は、はじめて引くとき・はじめてチケットをもらうときに1度だけ決める。「記録をすべて消す」で、新しくなる。
//   - 引いた結果は、演出を見せる前に決めて、記録まで済ませる（演出の途中で閉じても、失わない・二重にもらえない）。
//   - 持っている景品がもう一度出たら、金貨に替わる（RARITY の coins）。くり返しもらう種類（受け持ちの repeat）は、毎回もらえる。
// 演出と画面は src/gacha-scene.js、種類ごとの受け持ちは src/gacha-types.js、景品の表は src/gacha-prizes.js。
import { save, whole } from './save.js';
import { PRIZES, RARITY, prizeById, needMet } from './gacha-prizes.js';
import { typeOf } from './gacha-types.js';
import { warmGachaVideo } from './gacha-video.js';

// 出し方の名前（ユーザー指定の言い方）
export const MODES = [
  { id: 'show', name: 'ガチャをその場で引く' },
  { id: 'stock', name: 'ガチャチケを貯める' },
  { id: 'quick', name: '演出無しでその場で引く' },
];
export const gachaMode = () => MODES.find((m) => m.id === save.data.gacha.mode) || MODES[0];
export function nextGachaMode() {
  save.data.gacha.mode = MODES[(MODES.indexOf(gachaMode()) + 1) % MODES.length].id;
  save.store();
  return gachaMode();
}

// 乱数。確認のとき、結果を固定できるように差し替えられる（setGachaRng(() => 0.5)。引数なしで元へ戻す）。
// 記録して引くとき（drawOne）は、種から作った列（seeded）を使う。それ以外（デバッグの「記録しない」）は、ただの乱数。
let rng = null, turn = null;
export function setGachaRng(fn) { rng = fn || null; }
const rand = () => Math.max(0, Math.min(0.999999999, Number((rng || turn || Math.random)()) || 0));
function seeded(seed, n) { // mulberry32。n 回目ごとに、別の所から始める
  let a = (seed + Math.imul(n + 1, 0x9e3779b1)) | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function ensureSeed() { const g = save.data.gacha; g.seed ||= Math.floor(Math.random() * 0xffffffff) + 1; return g.seed; }

// 重みつきで1つ選ぶ
function pick(list, weight) {
  let x = rand() * list.reduce((a, v) => a + weight(v), 0);
  for (const v of list) { x -= weight(v); if (x < 0) return v; }
  return list[list.length - 1];
}
// 景品の表には、2つの意味がある。取りちがえない：
//   PRIZES（src/gacha-prizes.js）…… 出る物のぜんぶ。抽選・一覧・数・「出るもの」。条件（need）を満たしていない物も入る
//   openPrizes() …… いま見られる物。条件を満たした記録がある物だけ。コインショップに並べるか、先に言ってよい文か、を決めるのに使う
// 話を終えたかは、全キャラを合わせて見る（だれか1人でも終えていれば、見られる）。1つの景品の錠は、src/gacha-lock.js の lockOf
export const openPrizes = () => { const d = whole(save.data); return PRIZES.filter((p) => needMet(p.need, d)); };
// 景品を1つ選ぶ：先にレア度、つぎに、その中から。景品の無いレア度は飛ばす。
// min：この段いじょうが確定（生き残り戦のごほうび）。下の段が出るはずの分は、すべて min の段になる。それより上の段の出やすさは、変わらない
export function rollPrize(prizes = PRIZES, min = 0) {
  const tiers = RARITY.map((q, r) => ({ rate: r === min ? RARITY.slice(0, min + 1).reduce((a, v) => a + v.rate, 0) : q.rate, list: r < min ? [] : prizes.filter((p) => p.r === r) })).filter((x) => x.list.length);
  return pick(pick(tiers, (x) => x.rate).list, (p) => p.w ?? 1);
}

// いままでに引いた回数。コインショップでもらった物は、got に入っていても数えない（数えると、もらうたびに番号がずれて、つぎに出る物を選びなおせる）
export const drawnTimes = (g = save.data.gacha) => Object.keys(g.got).reduce((a, id) => a + g.got[id] - (g.bought[id] ? 1 : 0), 0);
export const ownedCount = (id) => save.data.gacha.got[id] || 0;
export const ownedPrizes = (list = PRIZES) => list.filter((p) => ownedCount(p.id) > 0).length;
// コレクションのジャンル（src/gacha-types.js の GENRES）ごとの景品。錠つきの物も入る
export const genrePrizes = (id) => PRIZES.filter((p) => id === 'all' || (id === 'rest' ? !ownedCount(p.id) : typeOf(p).genre === id));
// 札に出す数：持っている数 / 出る数。未所持は、残りの数
export const genreCount = (id) => { const l = genrePrizes(id); return id === 'rest' ? `残り ${l.length}` : `${ownedPrizes(l)} / ${l.length}`; };

// 1回ぶんを引いて、記録の中身へ入れる（保存は呼ぶ側）。返すのは、演出と結果の画面へ渡す物。
function drawOne(min = 0) {
  const g = save.data.gacha;
  turn = seeded(ensureSeed(), drawnTimes(g));
  let prize; try { prize = rollPrize(PRIZES, min); } finally { turn = null; }
  const type = typeOf(prize);
  const isNew = !ownedCount(prize.id), dup = !isNew && !type.repeat;
  const coins = dup ? RARITY[prize.r].coins : 0;
  g.got[prize.id] = Math.min(9999999, ownedCount(prize.id) + 1);
  if (dup) save.data.coins += coins;
  else if (type.grant) type.grant(prize, save);
  return { id: prize.id, isNew, dup, coins };
}

// クリアのごほうび。引けないステージなら null。params は play.js が受け取ったもの。count：生き残り戦でもらえる枚数（ほかのステージは、いつも1回）。sure：そのうち、tier の段いじょうが確定の枚数
// 返す物：貯める設定なら { mode, add：貯めた枚数, tickets：いまの枚数 }、その場で引く設定なら { mode, results }
// 確定の分は、貯める設定でも、その場で引く（記録のチケットは枚数だけなので、「確定」を貯めておけない）。そのときは、results も付く
const CLEAR_FROM = new Set(['story', 'challenge']);
export function gachaForClear(params, count = 0, sure = 0, tier = 0) {
  const n = CLEAR_FROM.has(params.from) ? 1 : (params.from === 'survival' ? count : 0);
  if (!(n > 0)) return null;
  const mode = gachaMode().id;
  const out = { mode };
  ensureSeed();
  const hot = CLEAR_FROM.has(params.from) ? 0 : Math.min(n, sure), plain = n - hot, res = [];
  if (mode === 'stock') { save.data.gacha.tickets += plain; out.add = plain; out.tickets = save.data.gacha.tickets; } else for (let i = 0; i < plain; i += 1) res.push(drawOne());
  for (let i = 0; i < hot; i += 1) res.push(drawOne(tier));
  if (res.length) out.results = res;
  if (mode === 'show') warmGachaVideo(Math.max(...out.results.slice(0, PAGE).map((r) => prizeById(r.id).r)), n > 1);
  save.store();
  return out;
}
// 結果の画面へ進む（ガチャを引いたときは、演出か、引いた物を見せる画面を先にはさむ。1画面に入るのは PAGE 個なので、多いときは続けて見せる）。
const PAGE = 10;
export function goResult(app, result) {
  const ga = result.gacha, all = (ga && ga.results) || [];
  const page = (at) => {
    if (at >= all.length) { app.go('result', result); return; }
    app.go('gacha', { results: all.slice(at, at + PAGE), fast: ga.mode !== 'show', next: () => page(at + PAGE), clear: true, dbg: !!(result.rec && result.rec.debug) });
  };
  page(0);
}

// チケットで n 回引く。足りなければ、何もせず null。
export function useTickets(n) {
  const g = save.data.gacha;
  if (!(n > 0) || g.tickets < n) return null;
  g.tickets -= n;
  const results = Array.from({ length: n }, () => drawOne());
  save.store();
  return results;
}
// コインショップ（src/coin-shop.js）から。引かずに、チケットを足す・景品を持たせる。保存は呼ぶ側。だめなら、何もせず false
export const TICKET_MAX = 9999999; // 記録に入る枚数の上限（src/save.js の clean と同じ）
export function addTickets(n) {
  const g = save.data.gacha;
  if (!(n > 0) || g.tickets + n > TICKET_MAX) return false;
  ensureSeed(); g.tickets += n;
  return true;
}
export function givePrize(id) {
  const g = save.data.gacha, prize = openPrizes().find((p) => p.id === id);
  if (!prize || ownedCount(id)) return false;
  ensureSeed(); g.got[id] = 1; g.bought[id] = true;
  const type = typeOf(prize); if (type.grant) type.grant(prize, save);
  return true;
}
export { prizeById };
