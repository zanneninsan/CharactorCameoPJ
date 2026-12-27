// 生き残り戦のゴール（src/survival.js）の点検。ブラウザなしで動く。
//   決まり …… 波の並び、区切りの波、次へ進む残り数、ゴール済の見分け（前の版の記録を含む）
//   通し（tools/survival-play.mjs）…… 本物のゲームで、時間で来る波／5波ごとの確認／切り上げ・やられ・ポーズでのチケットの枚数／延長戦／デバッグ
// 使い方：node --test apps/zannenin-action/tools/survival.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { GOAL_WAVE, STEP_WAVE, FOE_MAX, EXP_RATE, COIN_RATE, SURE_TIER, goalLeft, isStep, leftOk, stepSure, stepTickets, waveFoes, waveSec, waveSize, waveTough, waveHurt, goalDone, survivalNote } from '../src/survival.js';

const BIG = ['bigslime', 'bigocto', 'bigsnail'];
test('波の並び：ゴールの波は大型が3種。区切りの波は1体。ほかの波には居ない', () => {
  assert.ok(isStep(GOAL_WAVE), 'ゴールの波は、区切りの波でもある');
  for (let n = 1; n <= 40; n += 1) {
    const list = waveFoes(n), big = list.filter((k) => BIG.includes(k));
    assert.equal(big.length, n === GOAL_WAVE ? 3 : (n % STEP_WAVE ? 0 : 1), `第${n}波`);
    assert.ok(list.length >= 3 && list.length <= 13, `第${n}波 ${list.length}体`);
    assert.equal(list.length, waveSize(n), `第${n}波の数`);
  }
  assert.deepEqual(waveFoes(GOAL_WAVE).filter((k) => BIG.includes(k)).sort(), [...BIG].sort());
  assert.ok(waveTough(30) > waveTough(20) && waveHurt(30) > waveHurt(20), '延長戦は、強くなり続ける');
});
test('進み方：区切りの波とゴールの波は、倒し切るまで次へ行かない', () => {
  for (let n = 1; n <= 40; n += 1) { if (n % STEP_WAVE === 0) assert.equal(leftOk(n), 0); assert.ok(leftOk(n) >= 0 && leftOk(n) <= 3); }
  assert.equal(leftOk(12), 2); assert.equal(goalLeft(1), GOAL_WAVE - 1); assert.equal(goalLeft(GOAL_WAVE), 0); assert.equal(goalLeft(99), 0);
});
test('時間で来る波：第5波のあとから。区切りの波は、時間では来ない。だんだん短く、下限つき', () => {
  let last = Infinity;
  for (let n = 1; n <= 60; n += 1) {
    const s = waveSec(n);
    if (n <= 5 || isStep(n)) { assert.equal(s, 0, `第${n}波`); continue; }
    assert.ok(s >= 10 && s <= last, `第${n}波 ${s}秒`); last = s;
  }
  assert.ok(FOE_MAX > 13 * 2, '2波ぶんは重なれる（重ならないと、押しつぶされない）');
  assert.ok(EXP_RATE > 0 && EXP_RATE < 1 && COIN_RATE > 0 && COIN_RATE < 1);
});
test('チケットの枚数：区切りの波だけ。波が伸びるほど多い', () => {
  let last = 0;
  for (let n = 1; n <= 60; n += 1) { const t = stepTickets(n); assert.ok(Number.isInteger(t)); if (!isStep(n)) assert.equal(t, 0); else { assert.ok(t > last, `第${n}波`); last = t; } }
  assert.equal(stepTickets(0), 0); assert.equal(stepTickets(STEP_WAVE), 1);
  // 確定の枚数：第10波までは無く、そのあとは波が伸びるほど多い。もらう枚数は超えない
  let sure = 0;
  for (let n = 1; n <= 60; n += 1) { const s = stepSure(n); if (!isStep(n) || n <= 10) assert.equal(s, 0, `第${n}波`); else { assert.ok(s > sure && s <= stepTickets(n), `第${n}波`); sure = s; } }
  assert.ok(SURE_TIER < 3, 'いちばん上の段は、確定にしない（話を回すより、ずっと出やすくなる）');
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
