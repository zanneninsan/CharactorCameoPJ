// プレイ時間（src/playtime.js）の点検：node --test tools/playtime.test.mjs
// 記録に残るか・古い版のタブに消されないかは tools/check-save.mjs、クラウドは tools/cloud.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map(); let writes = 0;
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { writes += 1; store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
const { save } = await import('../src/save.js');
const { playtime, fmtPlay, AWAY_SEC, KEEP_SEC, HOUR } = await import('../src/playtime.js');
const { checkMedals } = await import('../src/records.js');
const { uiIdle } = await import('../src/idle.js');
const near = (a, b) => assert.ok(Math.abs(a - b) <= 1, `${a} は ${b} と1秒以上ちがう`);
const run = (sec, { fps = 60, away = 0, char = '' } = {}) => { for (let i = 0; i < Math.round(sec * fps); i += 1) playtime.step(1 / fps, away, char); };

test('描く回の速さによらず、本当の時間だけ増える', () => {
  for (const fps of [144, 60, 7]) { save.reset(); run(125, { fps }); near(save.data.time.all, 125); }
});
test('キャラごとの時間は、ステージを遊んでいる間だけ', () => {
  save.reset(); run(30); run(50, { char: 'erise' }); run(20, { char: 'hanabi' });
  near(save.data.time.all, 100); near(save.data.time.by.erise, 50); near(save.data.time.by.hanabi, 20); assert.equal(Object.keys(save.data.time.by).length, 2);
});
test('触らないまま置いてあると止まり、触ると、また数える', () => {
  save.reset(); run(10, { away: AWAY_SEC - 1 }); near(save.data.time.all, 10);
  run(500, { away: AWAY_SEC }); near(save.data.time.all, 10); run(10); near(save.data.time.all, 20);
});
test('裏から戻った回の、長い間は数えない', () => { save.reset(); playtime.step(9000, 0); near(save.data.time.all, 1); playtime.step(-5, 0); playtime.step(NaN, 0); near(save.data.time.all, 1); });
test('書くのは1分に1回、時間だけ。止まっている間は書かない', () => {
  save.reset(); playtime.keep(); writes = 0; const main = store.get('zanact.save.v1');
  run(KEEP_SEC * 5 + 2); assert.equal(writes, 5); assert.equal(store.get('zanact.save.v1'), main);
  playtime.keep(); assert.equal(JSON.parse(store.get('zanact.save.time')).all, save.data.time.all); writes = 0; playtime.keep(); run(300, { away: AWAY_SEC }); assert.equal(writes, 0);
});
test('称号：1・5・20時間で、1つずつ', () => {
  save.reset(); const got = (h) => { save.data.time.all = h * HOUR; return checkMedals().map((m) => m.id); };
  assert.deepEqual([got(0.99), got(1), got(4.99), got(5), got(20), got(30)], [[], ['time1'], [], ['time5'], ['time20'], []]);
});
test('画面に出す形', () => { assert.deepEqual([0, 59, 60, 3599, 3600, 45296, 360000].map(fmtPlay), ['0分', '0分', '1分', '59分', '1時間0分', '12時間34分', '100時間0分']); });
test('最後に触ってからの秒数は、遊んでいる最中でも数える（ボタンを隠す秒数とは別）', () => {
  uiIdle._poked = false; uiIdle.away = 0; for (let i = 0; i < 100; i += 1) { uiIdle.pass(0.1); uiIdle.update(0.1, false, false); }
  assert.ok(Math.abs(uiIdle.away - 10) < 0.01); assert.equal(uiIdle.t, 0); uiIdle.poke(); uiIdle.update(0.1, false, false); assert.equal(uiIdle.away, 0);
  uiIdle.pass(0.1); uiIdle.update(0.1, false, true); assert.equal(uiIdle.away, 0);
  uiIdle.pass(9000); assert.equal(uiIdle.away, 1);
});
test('重くてコマが落ちる端末でも、3分で止まる（ゲームの中の時間は、本当の時間より遅れる）', () => {
  for (const fps of [60, 7, 3]) {
    save.reset(); uiIdle.away = 0;
    for (let i = 0; i < 400 * fps; i += 1) { uiIdle.pass(1 / fps); playtime.step(1 / fps, uiIdle.away); for (let n = 0; n < Math.min(4, 60 / fps); n += 1) uiIdle.update(1 / 60, false, false); }
    near(save.data.time.all, AWAY_SEC);
  }
});
