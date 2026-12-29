// 遊ぶ画面の、出張布教所（第一話の屋台）の画面。開いている間、ゲームは止まる（play.js の update）。
import { W, H } from '../level.js';
import { save, SKILLS, priceOf } from '../save.js';
import { createMenu } from '../ui.js';
import { DISP, BODY, tracking, outlined } from '../fonts.js';
import { say } from '../voice.js';

// ---- 出張布教所（第一話。2026-12-23） ----
// 金貨で技を授かる、を序盤で一度やってもらう。二段跳びはこの先ずっと要るので、持っていなければ必ずここで授かる。
// 金貨が足りないときは、あるだけ納めればよい（詰まらないように）。名前・文・値段の扱いはすべて仮。
export function openStall(app, w, pr, syncMouse) {
  const p = w.player;
  const sk = SKILLS.find((s) => s.id === 'doubleJump');
  const price = priceOf(sk, 0), pay = Math.min(save.data.coins, price), short = pay < price;
  p.vx = 0;
  const buy = () => {
    save.data.coins -= pay; save.learn(sk.id, 1); save.tripPaid(); save.store();
    w.stallUI = null; syncMouse();
    app.audio.sfx('levelup'); w.fx.flash('#fff3c4', 0.35, 0.4); w.dopa?.event('learn');
    w.fx.ring(p.x, p.y - 90, { r1: 240, life: 0.5, width: 14 });
    w.fx.text(p.x, p.y - 250 * p.k, '二段跳びを 授かった！', { size: 34, color: '#ffd84a', life: 1.6 });
    say(p.char, 'buy');
  };
  const label = short ? (pay > 0 ? `あるだけ納めて 授かる（金貨${pay}枚）` : 'お気持ちだけで 授かる（金貨0枚）') : `二段跳びを 授かる（金貨${price}枚）`;
  w.stallUI = { pr, t: 0, short, coins: save.data.coins, price, menu: createMenu(app, [{ label, onPick: buy }], { x: W / 2 - 250, y: 500, w: 500 }) };
  app.audio.sfx('ui_ok');
  syncMouse();
}
export function drawStallUI(g, w) {
  const ui = w.stallUI, k = Math.min(1, ui.t / 0.25);
  g.save();
  g.fillStyle = `rgba(8,6,12,${0.66 * k})`; g.fillRect(0, 0, W, H);
  g.globalAlpha = k;
  g.fillStyle = 'rgba(21,18,23,0.94)'; g.beginPath(); g.roundRect(W / 2 - 400, 132, 800, 452, 14); g.fill();
  g.strokeStyle = '#d4a72c'; g.lineWidth = 3; g.stroke();
  g.textAlign = 'center';
  g.font = `800 46px ${DISP}`; tracking(g, 10); outlined(g, '出張布教所', W / 2 + 5, 204, '#ffd84a', 7); tracking(g, 0);
  g.font = `700 18px ${BODY}`; g.fillStyle = '#b9ac93'; g.fillText('（無人です。お代は箱へ）', W / 2, 238);
  g.font = `700 24px ${BODY}`; g.fillStyle = '#fff3c4';
  g.fillText('この先の壁は、ひと跳びでは越えられません。', W / 2, 296);
  g.fillText('「二段跳び」を授かっていきましょう。', W / 2, 334);
  g.font = `700 20px ${BODY}`; g.fillStyle = '#bfe9ff';
  g.fillText('空中で、もう一度ジャンプできるようになります。', W / 2, 380);
  g.fillStyle = ui.short ? '#ffb0a8' : '#ffd84a'; g.font = `800 22px ${BODY}`;
  g.fillText(ui.short ? `持っている金貨 ${ui.coins}枚（${ui.price}枚に足りませんが、今回はあるだけで結構です）` : `持っている金貨 ${ui.coins}枚　→　お代 ${ui.price}枚`, W / 2, 432);
  g.font = `700 16px ${BODY}`; g.fillStyle = '#b9ac93';
  g.fillText('ほかの技は、ホームの「布教所」で授かれます。', W / 2, 468);
  if (ui.t > 0.5) ui.menu.draw(g);
  g.restore();
}
