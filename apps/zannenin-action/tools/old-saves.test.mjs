// 昔の版のゲームが書いた記録を、いまの版が読めるか：node --test tools/old-saves.test.mjs
// 見本と、はずの値は tools/old-saves/。公開先のゲームに本当に読ませるのは tools/site-smoke.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { oldSaves, saveGaps, SAVE_KEY } from './old-saves/index.mjs';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
const { save } = await import('../src/save.js');

for (const s of oldSaves()) test(`${s.v}（${s.date}）の記録：${s.about}`, () => {
  store.clear(); store.set(SAVE_KEY, s.save); save.load();
  assert.deepEqual(saveGaps(save, s.expect), []);
  // いまの版で書いて、もう一度読んでも同じ
  save.store(); save.load(); assert.deepEqual(saveGaps(save, s.expect), [], '書き直したあと');
  // まっさらな端末で受け取っても同じ（クラウドの記録と同じ道）
  const text = JSON.stringify(save.data); store.clear(); save.load(); assert.equal(save.replace(JSON.parse(text)), true); assert.deepEqual(saveGaps(save, s.expect), [], '受け取ったあと');
});

test('見分け方：違う値を、違うと言う', () => {
  const [s] = oldSaves(); store.clear(); store.set(SAVE_KEY, s.save); save.load(); save.data.exp += 1;
  assert.equal(saveGaps(save, s.expect).length, 1);
  save.data.exp -= 1; save.data.by.erise = { cleared: {}, best: {}, ending: false, seals: { s1: 3 } }; // 選んでいないキャラにも渡してしまった
  assert.equal(saveGaps(save, s.expect).length, 1);
});
