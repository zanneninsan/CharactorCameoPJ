// 途中でやめたら、その話で手に入れた金貨・金の印・経験値を持ち帰れない決まり（README「途中でやめたとき」）の点検。ブラウザなしで動く。
//   記録（src/save.js の trip…）…… 話の途中に書く文字（端末・写し・クラウドへ知らせる文字）に、手に入れた分が入らない／開き直すと元のまま／やめる・持ち帰る・確かにする・お代
//   通し（tools/quit-play.mjs）…… 本物のゲームで、クリア／ポーズからやめる／最初からやり直す／ゲームオーバー／修行場など、道すじごと
//   生き残り戦の5波ごとの確認と延長戦は tools/survival-play.mjs、デバッグの「記録しない回」は tools/debug-play.mjs
// 使い方：node --test tools/quit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
const { save, needExp } = await import('../src/save.js');
const see = (d) => ({ coins: d.coins, lv: d.lv, exp: d.exp, seals: { ...d.seals } });
// ページを開き直したのと同じ：記録の部品を、まっさらから読む
let n = 0;
const reopen = async () => { n += 1; const m = await import(`../src/save.js?again=${n}`); m.save.load(); return m.save; };
// 話に入る前の記録：金貨 100・レベル 3・経験値 20・s1 の印を1つ
const start = () => {
  store.clear(); save.tripKeep(); save.data = {};
  Object.assign(save.data, { coins: 100, lv: 3, exp: 20 }); save.data.seals = { s1: 1 }; save.store();
  return see(save.data);
};
// 話の中で手に入れる：金貨 7・印2つ（ほかの話の印は動かさない）・レベルが2つ上がる経験値
const EXP = needExp(3) + needExp(4) + 5;
const earn = () => { save.data.coins += 7; save.data.seals.s1 |= 2; save.data.seals.s2 = 4; assert.equal(save.addExp(EXP), 2); };

test('話の途中に書く文字には、手に入れた分が入らない。閉じて開き直すと、入る前のまま', async () => {
  const was = start(), sent = []; save.onStore = (t) => sent.push(t);
  save.tripStart(); assert.equal(save.tripGain(), null, '何も手に入れていない');
  earn(); save.data.dex.slime = 4; save.data.met.hanabi = true;
  const now = see(save.data); assert.equal(save.store(), true); save.onStore = null;
  assert.deepEqual(see(save.data), now, '遊んでいる間の数字が、書いたときに変わった');
  assert.deepEqual(see(JSON.parse(store.get('zanact.save.v1'))), was);
  assert.equal(sent.length, 1); assert.deepEqual(see(JSON.parse(sent[0])), was, 'クラウドへ知らせる文字に、手に入れた分が入った');
  // 写し（古い版のための控え）にも入らない
  assert.equal(JSON.parse(store.get('zanact.save.by')).coins, was.coins); assert.deepEqual(JSON.parse(store.get('zanact.save.seals')).by.zannenin, was.seals);
  const again = await reopen(); assert.deepEqual(see(again.data), was); assert.equal(again.tripGain(), null);
  assert.equal(again.data.dex.slime, 4); assert.equal(again.data.met.hanabi, true); // 図鑑と、会った印は残る
});

test('やめると元へ戻り、クリアなら残る。失う分の数', async () => {
  const was = start(); save.tripStart(); earn();
  assert.deepEqual(save.tripGain(), { coins: 7, seals: 2, exp: EXP, from: 3, to: 5 });
  save.tripDrop(); save.store(); assert.deepEqual(see(save.data), was); assert.deepEqual(see((await reopen()).data), was); assert.equal(save.tripGain(), null);
  save.tripStart(); earn(); const now = see(save.data); save.tripKeep(); save.store();
  assert.equal(save.tripGain(), null); save.tripDrop(); assert.deepEqual(see(save.data), now, '持ち帰ったあとに、減った'); assert.deepEqual(see((await reopen()).data), now);
});

test('途中で確かにすると、そこまでの分は残り、そのあとの分だけを失う', async () => {
  start(); save.tripStart(); earn(); save.tripStart(); save.store(); const sure = see(save.data); assert.deepEqual(see((await reopen()).data), sure);
  save.data.coins += 50; save.addExp(9); assert.deepEqual(save.tripGain(), { coins: 50, seals: 0, exp: 9, from: 5, to: 5 });
  save.tripDrop(); save.store(); assert.deepEqual(see(save.data), sure); assert.deepEqual(see((await reopen()).data), sure);
});

test('話の中で納めた金貨：手に入れた分から先に使う。足りない分は、入る前の分から。授かった技は残る', () => {
  start(); save.tripStart(); save.data.coins += 40; save.data.coins -= 30; save.learn('doubleJump'); save.tripPaid(); assert.equal(save.tripGain().coins, 10); save.tripDrop(); assert.equal(save.data.coins, 100); assert.equal(save.skill('doubleJump'), 1);
  start(); save.tripStart(); save.data.coins += 10; save.data.coins -= 30; save.tripPaid(); assert.equal(save.tripGain(), null); save.data.coins += 5; assert.equal(save.tripGain().coins, 5); save.tripDrop(); assert.equal(save.data.coins, 80);
});

test('記録を丸ごと替える・消すと、控えは無くなる（替えたあとの記録を、前の数字へ戻さない）', () => {
  for (const change of [() => save.replace({ coins: 5, lv: 9 }), () => save.swap(save.data), () => save.reset()]) {
    start(); save.tripStart(); earn(); change(); const now = see(save.data); save.tripDrop(); assert.deepEqual(see(save.data), now);
  }
});

const root = fileURLToPath(new URL('..', import.meta.url));
test('通し（tools/quit-play.mjs）', async () => {
  const out = await new Promise((done, fail) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/quit-play.mjs'], { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, o, err) => (e ? fail(new Error(`${o}\n${err}`)) : done(o))); });
  assert.match(out, /途中でやめたとき：すべて通った/);
});
