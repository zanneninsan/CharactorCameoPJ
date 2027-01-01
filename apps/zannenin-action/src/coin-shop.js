// コインショップの品と、もらう計算。2026-12-29 追加（ユーザー指定：「コインが余ってる人の救済措置で、ガチャチケ買わせてあげようかな。コインショップってやつを作ってみるか？一部アイコンは売ってもいいかなって」）。品・お代・文言は仮。
// 使えるのは、遊んで手に入る金貨（save.data.coins）だけ。現実のお金は、からめない。画面は src/coin-shop-scene.js。
//
// 品を足す・外す：GOODS の1行だけ。お代は、下の TICKET_COST と ICON_COST から決まる（その品だけ変えるなら、行に cost を書く）
//   { tickets: 枚数 }
//   { icon: アイコンのid } …… src/icons-gacha.js にある id。並べてよいのは、残念院さん・敵・ボス・小物で、段0〜1の物だけ（tools/coin-shop.test.mjs が止める）
// 先に見せない条件（need）のある物・使わせない物（OFF_ICONS）は、条件を満たすまで・使えるようになるまで、並ばない。
//
// お代の決め方：
//   チケット …… 全部持っている人が引いたときに戻る金貨は、1回およそ26枚、多くて80枚（src/gacha-prizes.js の RARITY）。お代はそれより高いので、もらう→引く→戻った金貨でまたもらう、で金貨は増えない。
//                1話で手に入る金貨はおよそ100枚なので、1枚が3話ぶん。10枚まとめると、1枚あたり250枚で、少し得になる
//                （2027-01-02 ユーザー指定：「ガチャの値段１回３００に値上げして、１０連だけ２５００にして」。0.28.8 までは、1枚250枚・10枚2,500枚だった）
//   アイコン …… 狙って手に入る分、チケット数枚ぶんより高くする。段が上がると、高くなる
// もらったアイコンは、ガチャで出た物と同じ「持っている」扱い（あとでガチャから出たら、かぶりで金貨に替わる）。
import { save } from './save.js';
import { openPrizes, ownedCount, addTickets, givePrize, TICKET_MAX } from './gacha.js';
import { comma } from './rank-score.js';

export const TICKET_COST = 300;
export const ICON_COST = [1000, 2000]; // 段（レア度）ごと
export const GOODS = [
  { tickets: 1 },
  { tickets: 10, cost: 2500 },
  { icon: 'zan-down' },
  { icon: 'zan-point' },
  { icon: 'zan-moon' },
  { icon: 'foe-slime' },
  { icon: 'foe-octo' },
  { icon: 'boss-kraken' },
  { icon: 'item-ramen' },
  { icon: 'item-gacha' },
];

// いま並ぶ品。{ id, kind: 'ticket'|'icon', name, cost, n（枚数）, prize（景品の行） }
export function openGoods(rows = GOODS) {
  const prizes = openPrizes();
  return rows.flatMap((q) => {
    if (q.tickets) return [{ id: `ticket-${q.tickets}`, kind: 'ticket', n: q.tickets, name: `ガチャチケ ${q.tickets}枚`, cost: q.cost ?? TICKET_COST * q.tickets }];
    const prize = prizes.find((p) => p.id === `icon-${q.icon}`);
    return prize ? [{ id: prize.id, kind: 'icon', prize, icon: q.icon, name: prize.name, cost: q.cost ?? ICON_COST[prize.r] }] : [];
  });
}
// もらえないわけ。'have'＝もう持っている、'full'＝チケットがいっぱい、'short'＝金貨が足りない、''＝もらえる
export function whyNot(good) {
  if (good.kind === 'icon' ? ownedCount(good.id) > 0 : save.data.gacha.tickets + good.n > TICKET_MAX) return good.kind === 'icon' ? 'have' : 'full';
  return save.data.coins < good.cost ? 'short' : '';
}
export const lacking = (good) => Math.max(0, good.cost - save.data.coins);
// もらう。金貨を減らし、品を渡し、すぐ記録する。もらえないときは、何も動かさず false
export function buy(good) {
  if (whyNot(good)) return false;
  if (!(good.kind === 'icon' ? givePrize(good.id) : addTickets(good.n))) return false;
  save.data.coins -= good.cost;
  save.store();
  return true;
}
export const askLine = (good) => `金貨 ${comma(good.cost)}枚で、${good.kind === 'icon' ? `アイコン「${good.name}」` : good.name}を もらいますか`;
