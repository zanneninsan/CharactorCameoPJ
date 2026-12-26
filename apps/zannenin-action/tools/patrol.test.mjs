// 公開のあとの見回りの道具（run-checks.mjs・patrol-issue.mjs）の検査：node --test tools/patrol.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { listChecks, gist, SAVE_GROUP, SKIP } from './run-checks.mjs';
import { failures, plan, fence } from './patrol-issue.mjs';

const M = { v: '1.2.3', build: 'abc', sha: 'f00', run: 'https://example.com/run' };
const smoke = (...names) => ({ kind: 'smoke', results: [{ name: 'よい', ok: true }, ...names.map((name) => ({ name, ok: false, detail: '落ちた @someone', shot: 'x.jpg' }))] });

test('検査の一覧：記録を守る組の名前が、本当にある。外した物も、本当にある', () => {
  assert.deepEqual(listChecks({ group: 'save' }), [...SAVE_GROUP].sort());
  for (const n of Object.keys(SKIP)) assert.ok(fs.existsSync(new URL(n, import.meta.url)), n);
  assert.ok(listChecks().length > 30);
});

test('検査は、1本残らず docs/testing.md の表にある', () => {
  const doc = fs.readFileSync(new URL('../docs/testing.md', import.meta.url), 'utf8');
  const plays = fs.readdirSync(new URL('.', import.meta.url)).filter((n) => n.endsWith('-play.mjs') || /^check-.*\.py$|\.test\.py$/.test(n));
  assert.deepEqual([...listChecks(), ...Object.keys(SKIP), ...plays].filter((n) => !doc.includes(`\`${n}\``)), []);
});

test('失敗の一覧：成功は入れない。追いこされた回は入れない。結果の無い仕事は、見回りの動作の失敗にする', () => {
  assert.deepEqual(failures([smoke('A')], { smoke: 'failure', checks: 'success' }).map((x) => x.name), ['A']);
  assert.deepEqual(failures([{ ...smoke('A'), overtaken: true }], { smoke: 'success' }), []);
  assert.deepEqual(failures([], { checks: 'failure', smoke: 'cancelled' }).map((x) => x.name), ['見回りの動作：checks', '見回りの動作：smoke']);
});

test('はじめての失敗は、新しい Issue を1件。題に版と名前が入る', () => {
  const [a, ...more] = plan(failures([smoke('A', 'B', 'C')]), [], M);
  assert.equal(more.length, 0); assert.equal(a.title, '見回り：1.2.3 で失敗（A、B ほか1件）');
  for (const w of ['### C', 'abc', 'f00', M.run, 'patrol-smoke', '落ちた']) assert.ok(a.body.includes(w), w);
});

test('同じ失敗は、開いている Issue に書き足す。新しい分だけ、別の Issue にする', () => {
  const [first] = plan(failures([smoke('A', 'B')]), [], M), open = [{ number: 5, body: 'ほかの話' }, { number: 7, body: first.body }, { number: 8, body: null }];
  assert.deepEqual(plan(failures([smoke('A')]), open, M).map((x) => x.to), [7]);
  const two = plan(failures([smoke('B', 'Z')]), open, M);
  assert.equal(two[0].to, 7); assert.ok(!two[0].body.includes('### Z')); assert.equal(two[1].title, '見回り：1.2.3 で失敗（Z）');
});

test('たくさん落ちても、Issue の長さの上限（65536字）に収まる', () => {
  const many = { kind: 'checks', results: Array.from({ length: 60 }, (_, i) => ({ name: `x${i}.test.mjs`, ok: false, detail: 'あ'.repeat(5000) })) };
  const [a] = plan(failures([many]), [], M), [b] = plan(failures([many]), [{ number: 1, body: a.body }], M);
  assert.ok(a.body.length < 60000 && a.title.length < 200); assert.ok(b.to === 1 && b.body.length < 60000);
});

test('記録の囲みは、中の囲みの印で閉じない', () => { assert.ok(fence('a\n```\nb').startsWith('````text')); });

test('長い記録から、失敗のまとめだけを抜く', () => {
  const s = gist(['✔ ok', '✖ failing tests:', '', '✖ だめ (1ms)', '  AssertionError: 1 と 2', '    at Test.run (node:internal/test_runner/test:1)'].join('\n'));
  assert.ok(s.includes('だめ') && s.includes('1 と 2')); assert.ok(!s.includes('✔ ok') && !s.includes('node:internal'));
  // 検査のファイルが読めずに落ちたときは、本当のエラーを足す
  assert.ok(gist(["Error: リンクの先が無い", '✖ failing tests:', '✖ tools/x.test.mjs', "  'test failed'"].join('\n')).startsWith('Error: リンクの先が無い'));
});
