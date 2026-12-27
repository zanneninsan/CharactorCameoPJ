// 生き残り戦のゴール（src/survival.js）の点検。ブラウザなしで動く。
//   決まり …… 波の並び、区切りの波、次へ進む残り数、ゴール済の見分け（前の版の記録を含む）
//   通し（tools/survival-play.mjs）…… 本物のゲームで、ゴール→終える／延長戦／ゴール前にやられる／デバッグ
// 使い方：node --test apps/zannenin-action/tools/survival.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { GOAL_WAVE, STEP_WAVE, goalLeft, isStep, leftOk, waveFoes, waveTough, waveHurt, goalDone, survivalNote } from '../src/survival.js';

const BIG = ['bigslime', 'bigocto', 'bigsnail'];
test('波の並び：ゴールの波は大型が3種。区切りの波は1体。ほかの波には居ない', () => {
  assert.ok(isStep(GOAL_WAVE), 'ゴールの波は、区切りの波でもある');
  for (let n = 1; n <= 40; n += 1) {
    const list = waveFoes(n), big = list.filter((k) => BIG.includes(k));
    assert.equal(big.length, n === GOAL_WAVE ? 3 : (n % STEP_WAVE ? 0 : 1), `第${n}波`);
    assert.ok(list.length >= 3 && list.length <= 13, `第${n}波 ${list.length}体`);
  }
  assert.deepEqual(waveFoes(GOAL_WAVE).filter((k) => BIG.includes(k)).sort(), [...BIG].sort());
  assert.ok(waveTough(30) > waveTough(20) && waveHurt(30) > waveHurt(20), '延長戦は、強くなり続ける');
});
test('進み方：区切りの波とゴールの波は、倒し切るまで次へ行かない', () => {
  for (let n = 1; n <= 40; n += 1) { if (n % STEP_WAVE === 0) assert.equal(leftOk(n), 0); assert.ok(leftOk(n) >= 0 && leftOk(n) <= 3); }
  assert.equal(leftOk(12), 2); assert.equal(goalLeft(1), GOAL_WAVE - 1); assert.equal(goalLeft(GOAL_WAVE), 0); assert.equal(goalLeft(99), 0);
});
test('ゴール済：印がある人と、前の版でゴールの波より先まで進んだ人。ちょうどの波は、倒し切ったか分からないので数えない', () => {
  const d = (wave, cleared = {}) => ({ cleared, best: wave ? { survival: { wave } } : {} });
  assert.equal(goalDone(d(0)), false); assert.equal(goalDone(d(GOAL_WAVE)), false); assert.equal(goalDone(d(GOAL_WAVE + 1)), true); assert.equal(goalDone(d(GOAL_WAVE, { survival: true })), true);
  assert.equal(survivalNote(d(0)), ''); assert.equal(survivalNote(d(9)), '最高 第9波'); assert.equal(survivalNote(d(18)), 'ゴール済　最高 第18波');
});
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
test('通し（tools/survival-play.mjs）', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [here('./headless-duel.mjs'), '--run', here('./survival-play.mjs')], { maxBuffer: 1 << 24, timeout: 90000 });
  assert.match(stdout, /生き残り戦の通し：すべて通った/);
});
