// 結果の画面で項目を出す順と音の表（src/result-show.js）の点検。使い方：node --test tools/result-show.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { resultPlan } from '../src/result-show.js';
import { audio } from '../src/audio.js';
import { readFileSync } from 'node:fs';

const rec = (o = {}) => ({ rank: 'B', newBest: false, newRank: false, medals: [], feats: [], colors: [], ...o });
const names = (c) => c.play.map((x) => x[0]);

test('行ごとに1つ鳴り、下の行ほど高い', () => {
  const p = resultPlan(6, null);
  assert.equal(p.cues.length, 6);
  for (let i = 1; i < 6; i += 1) { assert.ok(p.cues[i].at > p.cues[i - 1].at); assert.ok(p.cues[i].play[0][1].rate > p.cues[i - 1].play[0][1].rate); }
  assert.equal(p.done, p.rowAt(5));
  assert.equal(p.rank, Infinity);
});
test('行 → ランク → 更新 → 称号 の順で、2.6秒までに出そろう', () => {
  const p = resultPlan(6, rec({ newBest: true, medals: [{}] }));
  assert.ok(p.rowAt(5) < p.rank && p.rank < p.marks && p.marks < p.gains && p.gains === p.done);
  assert.ok(p.done <= 2.6, String(p.done));
  assert.deepEqual(p.cues.slice(6).map(names), [['rank'], ['result_new'], ['medal']]);
  for (let i = 1; i < p.cues.length; i += 1) assert.ok(p.cues[i].at > p.cues[i - 1].at);
});
test('称号が無ければ箱の音は無い。実績だけ・色だけでも鳴る', () => {
  assert.equal(resultPlan(5, rec()).gains, Infinity);
  assert.ok(Number.isFinite(resultPlan(5, rec({ feats: [{}] })).gains));
  assert.ok(Number.isFinite(resultPlan(5, rec({ colors: [{}] })).gains));
});
test('クリアのガチャの札は、いちばんあとに1つ鳴る。無ければ出ない', () => {
  const p = resultPlan(6, rec({ medals: [{}] }), true), last = p.cues[p.cues.length - 1];
  assert.ok(p.gacha > p.gains && p.gacha === p.done && last.at === p.gacha && p.done <= 2.9, String(p.done));
  assert.deepEqual(names(last), ['gacha_flip']);
  const q = resultPlan(5, rec(), true);
  assert.ok(q.gacha > q.marks && q.gacha === q.done);
  assert.equal(resultPlan(6, rec()).gacha, Infinity);
  assert.equal(names(p.rush(0.2))[0], 'rank'); // 一度に出すときは、ランクの音が先
});
test('上のランクほど大きい。S と A は鈴が重なる。知らないランクでも落ちない', () => {
  const cue = (rank) => { const p = resultPlan(5, rec({ rank })); return p.cues.find((c) => c.at === p.rank); };
  const vol = ['S', 'A', 'B', 'C'].map((r) => cue(r).play[0][1].vol);
  for (let i = 1; i < 4; i += 1) assert.ok(vol[i] < vol[i - 1]);
  assert.deepEqual(['S', 'A', 'B', 'C'].map((r) => cue(r).play.length), [2, 2, 1, 1]);
  assert.equal(names(cue('？'))[0], 'rank');
});
test('残りを一度に出すときは、いちばん大事な音を1回だけ', () => {
  const p = resultPlan(6, rec({ rank: 'S', newBest: true, medals: [{}] }));
  assert.equal(names(p.rush(0.2))[0], 'rank');
  assert.equal(names(p.rush(p.rank + 0.01))[0], 'medal');
  assert.equal(p.rush(p.done), null);
  const q = resultPlan(5, rec({ newRank: true }));
  assert.equal(names(q.rush(q.rank + 0.01))[0], 'result_new');
});
test('鳴らす音が、合成の音か音声ファイルにある', () => {
  const files = JSON.parse(readFileSync(new URL('../assets/audio/manifest.json', import.meta.url), 'utf8')).sfx;
  for (const rank of ['S', 'A', 'B', 'C']) for (const c of resultPlan(6, rec({ rank, newBest: true, medals: [{}] }), true).cues) {
    for (const n of names(c)) assert.ok(files[n] || audio.sfxNames.includes(n), n);
  }
});
