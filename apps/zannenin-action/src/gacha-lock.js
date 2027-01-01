// 景品の錠。2027-01-02 追加（ユーザー指定：「ガチャでは先に出るけど、条件を満たさないと見れない、っていう仕組みのほうがしっくり来る」）。見た目・文は仮。
// 条件（need）つきの景品も、はじめからガチャで出て、持ち物になる。条件を満たすまでは錠がつき、見る・流す・アイコンに使う、はできない。
//   'show' …… 名前と止め絵を見せて、錠の印と条件を出す。だれの物か分かっていてよい物（キャラを選ぶ画面に出ているキャラの、PV・登場のムービー・曲など）
//   'hide' …… 名前も、絵も、だれの物かも出さない。「？？？」と、段・種類・条件だけ。先に知られたくない物（うーぱの絵など）
// どちらになるかは、条件の表（src/gacha-prizes.js の NEEDS の of）だけで決まる。
//
// 画面に出すときは、景品をそのまま使わず、viewOf(景品) を通す。錠つきなら、見せてよい物だけを入れた写しに替わるので、画面の側で伏せ忘れない
// （伏せる物の写しには、id も絵の名前も入っていない。流すファイルと YouTube の URL は、どちらの写しにも入れない）。描き方は src/gacha-types.js の typeOf が、写しの lock を見て替える。
import { save, whole } from './save.js';
import { PRIZES, needMet, needHides, needHint } from './gacha-prizes.js';
import { typeOf } from './gacha-types.js';
import { ownedCount } from './gacha.js';

// ''＝錠なし（見られる）、'show'・'hide'＝上のとおり
export const lockOf = (p, d = save.data) => (!p.need || needMet(p.need, whole(d)) ? '' : needHides(p.need) ? 'hide' : 'show');
export function viewOf(p, d = save.data) {
  const lock = lockOf(p, d);
  if (!lock) return p;
  const hint = needHint(p.need), { type, r } = p;
  if (lock === 'hide') return { id: '', type, r, lock, hint, name: '？？？', who: typeOf(p).label, data: {} };
  const { img, url, note } = p.data; // アイコンに条件を付けるときは、伏せる側だけ（プロフィールの側が、条件を満たすまで絵を出さないため。check-gacha.mjs が見る）
  return { id: p.id, type, r, lock, hint, name: p.name, who: p.who, data: { img, url, note } };
}

// 錠が外れた知らせ：持っている錠つきの物が、前に見たときから見られるようになったら、ホームの「コレクション」に NEW を、一覧のその物に印を出す。
// 覚えているのは、ゲームを閉じるまで（記録には入れない）。ホーム・引いた物を見せる画面・一覧を開くたびに check を呼び、一覧を出たら done で消す
let locked = null;
const opened = new Set();
export const lockNews = {
  check() {
    const now = new Set(PRIZES.filter((p) => p.need && ownedCount(p.id) && lockOf(p)).map((p) => p.id));
    for (const id of locked || []) if (!now.has(id)) opened.add(id);
    for (const id of opened) if (now.has(id) || !ownedCount(id)) opened.delete(id); // 記録が入れかわった・消えた
    locked = now;
    return opened.size;
  },
  has: (id) => opened.has(id),
  done() { opened.clear(); },
};
