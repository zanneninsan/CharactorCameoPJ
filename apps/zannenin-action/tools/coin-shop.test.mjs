// コインショップの計算（src/coin-shop.js）と、記録（src/save.js の gacha.bought）・ガチャ（src/gacha.js）の点検。ブラウザなしで動く。終わりに、画面の通し（tools/coin-shop-play.mjs）も回す。
//   品の表 …… 並べてよい物だけ（残念院さん・敵・ボス・小物の、段0〜1）。お代は決まりどおり
//   もらう …… お代だけ減って、手に入る。足りない・もう持っている・チケットがいっぱいなら、何も動かない
//   回り道 …… もらう→引く→かぶりの金貨でまたもらう、をどれだけ続けても、金貨は増えない
//   引き直し …… アイコンをもらっても、ガチャでつぎに出る物の順は変わらない
//   記録 …… 読み直し・古い記録・クラウドの控えの行き来で、もらった物が残る
// 使い方：node --test tools/coin-shop.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { oldSaves } from './old-saves/index.mjs';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
globalThis.window ??= {};
const { save, cleanRecord } = await import('../src/save.js');
const { GOODS, openGoods, whyNot, buy, lacking, askLine, TICKET_COST, ICON_COST } = await import('../src/coin-shop.js');
const { useTickets, openPrizes, ownedCount, drawnTimes, addTickets, givePrize, setGachaRng, TICKET_MAX } = await import('../src/gacha.js');
const { PRIZES, RARITY, needMet } = await import('../src/gacha-prizes.js');
const { TYPES } = await import('../src/gacha-types.js');
const { GACHA_ICONS } = await import('../src/icons-gacha.js');
const { ownedIcons, iconOf, setIconNeed } = await import('../src/icons.js');
const { outline } = await import('../src/cloud.js');
setIconNeed(needMet);

const start = (coins = 0, seed = 12345) => { store.clear(); save.data = cleanRecord(null); save.data.coins = coins; save.data.gacha.seed = seed; };
const good = (id) => openGoods().find((q) => q.id === id);
const icons = () => openGoods().filter((q) => q.kind === 'icon');
const snap = () => JSON.stringify(save.data);
const EXPECT = RARITY.reduce((a, q) => a + q.rate * q.coins, 0) / RARITY.reduce((a, q) => a + q.rate, 0); // 全部持っている人が、1回引いて戻る金貨の見こみ

test('品の表：チケットは1枚と10枚。アイコンは6〜8個で、残念院さん・敵・ボス・小物の、段0〜1だけ', () => {
  start();
  assert.deepEqual(GOODS.filter((q) => q.tickets).map((q) => q.tickets), [1, 10]);
  const list = GOODS.filter((q) => q.icon);
  assert.ok(list.length >= 6 && list.length <= 8, `${list.length}個`);
  for (const q of list) {
    const row = GACHA_ICONS.find((i) => i.id === q.icon);
    assert.ok(row, `${q.icon}：アイコンの表に無い`);
    assert.ok(['zannenin', 'foe', 'boss', 'item'].includes(row.of), `${q.icon}：ほかの人のキャラは並べない`);
    assert.ok(row.r <= 1, `${q.icon}：段2〜3は、ガチャだけ`);
  }
  assert.equal(new Set(openGoods().map((q) => q.id)).size, GOODS.length, '同じ品が2つある・はじめから全部は並ばない');
});

test('お代：チケットは、戻る金貨の見こみの3倍以上で、1話ぶんの金貨の2〜3話ぶん。10枚まとめると得。アイコンは、チケット数枚ぶんより高く、段ごとに上がる', () => {
  start();
  const STAGE = 100; // 1話で手に入る金貨の平均（README「コインショップ」）
  assert.ok(TICKET_COST >= EXPECT * 3, `${TICKET_COST} / ${EXPECT}`);
  assert.ok(TICKET_COST > Math.max(...RARITY.map((q) => q.coins)), 'いちばん運がよくても、1回で元が取れない');
  assert.ok(TICKET_COST >= STAGE * 2 && TICKET_COST <= STAGE * 3);
  for (const q of openGoods()) {
    assert.ok(Number.isInteger(q.cost) && q.cost > 0, q.id);
    if (q.kind === 'ticket') { // まとめ買いで安くなっても、1枚あたりは、上と同じ決まりを守る
      const one = q.cost / q.n;
      assert.ok(one <= TICKET_COST, `${q.id}：まとめると損をする`);
      assert.ok(one >= EXPECT * 3 && one > Math.max(...RARITY.map((v) => v.coins)) && one >= STAGE * 2, `${q.id}：1枚あたり ${one} は安すぎる`);
    }
    else assert.ok(q.cost > TICKET_COST * 3 && q.cost === ICON_COST[q.prize.r], q.id);
  }
  assert.ok(ICON_COST[1] > ICON_COST[0]);
  assert.deepEqual([good('ticket-1').cost, good('ticket-10').cost], [300, 2500]); // 2027-01-02 ユーザー指定
});

test('チケットをもらう：お代だけ減って、枚数だけ増える。すぐ記録される。ぴったりでも足りる', () => {
  for (const id of ['ticket-1', 'ticket-10']) {
    start(); const q = good(id); save.data.coins = q.cost + 7; save.data.gacha.tickets = 3;
    assert.equal(whyNot(q), ''); assert.equal(buy(q), true);
    assert.deepEqual([save.data.coins, save.data.gacha.tickets], [7, 3 + q.n], id);
    save.load(); assert.deepEqual([save.data.coins, save.data.gacha.tickets], [7, 3 + q.n], `${id}：読み直したら違う`);
    start(q.cost); assert.equal(buy(q), true); assert.equal(save.data.coins, 0);
  }
});

test('もらえないとき：1枚でも足りない・もう持っている・チケットがいっぱい。どれも、何も動かない', () => {
  for (const q of (start(), openGoods())) {
    start(q.cost - 1); const was = snap();
    assert.equal(whyNot(q), 'short'); assert.equal(lacking(q), 1); assert.equal(buy(q), false); assert.equal(snap(), was, q.id);
  }
  for (const q of icons()) {
    start(q.cost * 5); assert.equal(buy(q), true); const was = snap();
    assert.equal(whyNot(q), 'have'); assert.equal(buy(q), false); assert.equal(snap(), was, `${q.id}：2回もらえた`);
  }
  start(99999); save.data.gacha.tickets = TICKET_MAX - 9;
  const was = snap(); assert.equal(whyNot(good('ticket-10')), 'full'); assert.equal(buy(good('ticket-10')), false); assert.equal(snap(), was);
  assert.equal(buy(good('ticket-1')), true); assert.equal(save.data.gacha.tickets, TICKET_MAX - 8);
  for (const n of [0, -1, NaN]) assert.equal(addTickets(n), false);
});

test('もらったアイコン：ガチャで出た物と同じ「持っている」。プロフィールで選べる。あとでガチャから出たら、かぶり', () => {
  for (const q of icons()) {
    start(q.cost); assert.ok(!ownedIcons().some((i) => i.id === q.icon));
    buy(q);
    assert.equal(ownedCount(q.id), 1); assert.ok(ownedIcons().some((i) => i.id === q.icon), q.id);
    save.data.profile.icon = q.icon; assert.equal(iconOf(), q.icon);
    // その品が出るまで引く：1回目から、かぶり（金貨が戻る）
    save.data.gacha.tickets = 1; const list = openPrizes().filter((p) => p.r === q.prize.r), i = list.indexOf(q.prize);
    const w = (p) => p.w ?? 1, all = list.reduce((a, p) => a + w(p), 0), before = list.slice(0, i).reduce((a, p) => a + w(p), 0);
    const total = RARITY.reduce((a, v) => a + v.rate, 0), low = RARITY.slice(0, q.prize.r).reduce((a, v) => a + v.rate, 0);
    const seq = [(low + 1) / total, (before + w(q.prize) / 2) / all]; setGachaRng(() => seq.shift());
    const [r] = useTickets(1); setGachaRng();
    assert.deepEqual(r, { id: q.id, isNew: false, dup: true, coins: RARITY[q.prize.r].coins });
    assert.equal(save.data.coins, RARITY[q.prize.r].coins); assert.equal(ownedCount(q.id), 2);
  }
});

test('ガチャで先に出たアイコンは、店では「入手ずみ」', () => {
  start(99999); const q = icons()[0]; save.data.gacha.got[q.id] = 1;
  assert.equal(whyNot(q), 'have'); assert.equal(buy(q), false); assert.equal(save.data.coins, 99999); assert.deepEqual(save.data.gacha.bought, {});
});

test('回り道：全部持っている人が、もらう→引く→戻った金貨でまたもらう、を続けても、金貨は増えない', () => {
  assert.ok(!Object.entries(TYPES).some(([, t]) => t.repeat), '何度でももらえる種類（金貨など）ができたら、下の見こみに入れて、お代を見なおす');
  for (const seed of [1, 777, 0xfffffff]) for (const id of ['ticket-1', 'ticket-10']) {
    start(100000, seed); for (const p of openPrizes()) save.data.gacha.got[p.id] = 1;
    const q = good(id); let last = save.data.coins, times = 0, back = 0;
    while (buy(q)) {
      const spent = save.data.coins; useTickets(q.n); back += save.data.coins - spent; times += q.n;
      assert.ok(save.data.coins < last, `${id} 種${seed}：${last} → ${save.data.coins}`); last = save.data.coins;
    }
    assert.ok(back / times < q.cost / q.n / 3, `戻りの平均 ${back / times}`);
    assert.ok(times > 350, `${times}回`);
  }
});

test('引き直しに使えない：アイコンをもらっても、もらわなくても、ガチャでつぎに出る物の順は同じ', () => {
  const run = (shop) => {
    start(99999, 4242); save.data.gacha.tickets = 30; const out = [];
    for (let i = 0; i < 30; i += 1) {
      if (shop && i % 4 === 1) { const q = icons().find((x) => !whyNot(x)); if (q) buy(q); }
      if (i === 15) { store.set('keep', snap()); save.data = cleanRecord(JSON.parse(store.get('keep'))); }
      out.push(useTickets(1)[0].id);
    }
    assert.equal(drawnTimes(), 30); return out;
  };
  assert.deepEqual(run(true), run(false));
});

test('先に見せない物（うーぱの絵）は、条件を満たすまで、店にも並ばない・渡せない', () => {
  const rows = [...GOODS, { icon: 'upa-nap', cost: 2000 }, { icon: 'no-such-icon' }];
  start(99999); assert.equal(openGoods(rows).length, GOODS.length); assert.equal(givePrize('icon-upa-nap'), false);
  save.data.cleared.s19 = true; const q = openGoods(rows).find((x) => x.id === 'icon-upa-nap');
  assert.ok(q, '条件を満たしても並ばない'); assert.equal(buy(q), true); assert.ok(ownedIcons().some((i) => i.id === 'upa-nap'));
});

test('記録：読み直しても、もらった印が残る。持っていない物の印・おかしな値は捨てる', () => {
  start(99999); for (const q of icons()) buy(q);
  const a = JSON.parse(snap()); save.load(); assert.deepEqual(JSON.parse(snap()), a);
  assert.equal(drawnTimes(), 0); assert.equal(Object.keys(save.data.gacha.bought).length, icons().length);
  const bad = cleanRecord({ gacha: { got: { 'icon-foe-slime': 2 }, bought: { 'icon-foe-slime': true, 'icon-foe-octo': true, __proto__: true, x: 5 } } });
  assert.deepEqual(bad.gacha.bought, { 'icon-foe-slime': true }); assert.equal(drawnTimes(bad.gacha), 1);
  for (const v of [null, 3, 'x', [], undefined]) assert.deepEqual(cleanRecord({ gacha: { got: {}, bought: v } }).gacha.bought, {});
  save.reset(); assert.deepEqual(save.data.gacha.bought, {}); assert.equal(ownedIcons().filter((i) => i.get === 'gacha').length, 0);
});

test('昔の版の記録：どれを読んでも落ちず、引いた回数が変わらず、店が使える', () => {
  let n = 0;
  for (const { v: name, save: o } of oldSaves()) {
    const src = JSON.parse(o), bought = src.gacha?.bought || {}; save.data = cleanRecord(src); n += 1;
    assert.deepEqual(save.data.gacha.bought, bought, name);
    assert.equal(drawnTimes(), Object.values(save.data.gacha.got).reduce((a, v) => a + v, 0) - Object.keys(bought).length, name);
    save.data.coins = 5000; const had = save.data.gacha.tickets; assert.equal(buy(good('ticket-1')), true, name); assert.equal(save.data.gacha.tickets, had + 1);
  }
  assert.ok(n > 0, '昔の記録が1つも無い');
});

test('話のあとの買い物：クリアしたあとでも、途中でやめたあとでも、買った分と減った金貨が、すぐ記録に残る', () => {
  const stored = () => { const d = JSON.parse(store.get('zanact.save.v1')); return cleanRecord(d); };
  for (const [quit, left] of [[false, 1000], [true, 900]]) { // 話の中で100枚拾う。やめたら戻り、クリアなら残る（src/save.js の trip）
    start(900); save.store(); save.tripStart(); save.data.coins += 100; save.store();
    if (quit) save.tripDrop(); else save.tripKeep();
    save.store(); assert.equal(save.data.coins, left);
    assert.ok(buy(good('ticket-1')));
    assert.equal(stored().coins, left - TICKET_COST); assert.equal(stored().gacha.tickets, 1);
    save.data.coins += 1000; assert.ok(buy(good('icon-zan-down')));
    assert.equal(stored().coins, left - TICKET_COST); assert.equal(stored().gacha.got['icon-zan-down'], 1); assert.equal(stored().gacha.bought['icon-zan-down'], true);
  }
});

test('クラウドの引き継ぎ：控えにした文字を別の端末で読んでも、もらった物とチケットが残る。はじめて使った人にも、種が決まる', () => {
  start(9999, 0); const q = icons()[1]; buy(q); buy(good('ticket-10'));
  assert.ok(save.data.gacha.seed > 0, '種が決まっていない');
  const text = snap(), prizes = outline(save.data).prizes; store.clear(); save.data = cleanRecord(null); assert.equal(ownedCount(q.id), 0);
  save.data = cleanRecord(JSON.parse(text));
  assert.deepEqual([ownedCount(q.id), save.data.gacha.bought[q.id], save.data.gacha.tickets, save.data.coins], [1, true, 10, 9999 - q.cost - good('ticket-10').cost]);
  assert.equal(prizes, 1); assert.equal(JSON.stringify(save.data), text);
});

test('文：現実のお金を思わせる印・字を出さない', () => {
  start(99999); for (const q of openGoods()) assert.doesNotMatch(q.name + askLine(q), /[¥￥$＄]|円|購入|課金/, q.id);
  assert.equal(askLine(good('ticket-1')), '金貨 300枚で、ガチャチケ 1枚を もらいますか');
  assert.equal(askLine(good('ticket-10')), '金貨 2,500枚で、ガチャチケ 10枚を もらいますか');
  assert.ok(PRIZES.length > 0);
});

test('本物のゲームを通す（tools/coin-shop-play.mjs）', async (t) => {
  const play = (...more) => promisify(execFile)(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/coin-shop-play.mjs', ...more], { cwd: fileURLToPath(new URL('..', import.meta.url)), windowsHide: true });
  await Promise.all([t.test('PC', async () => assert.match((await play()).stdout, /ぜんぶ ok/)), t.test('タッチ', async () => assert.match((await play('--touch')).stdout, /ぜんぶ ok/))]);
});
