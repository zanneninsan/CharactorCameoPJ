// キャラクターの画面と、実績の板（src/scenes/chars.js の createCharsScene・src/feats-board.js・src/feats.js）の点検。ブラウザなしで動く。
//   進み（feats.js の prog）…… 数で進む物だけに出る、取れたときに満ちる、条件と同じ数で止まる
//   外のページの印（ui.js の extMark）…… 幅に合わせて、行き先を出す・出さない
//   通し（tools/chars-play.mjs）…… 見るための絵と、遊ぶための絵の読み分け（すぐ閉じる・決める・とりやめる・読めない）、開く・閉じる、キャラの切り替え、戻るの2段、押せる範囲、替えた色が「戻る」でも残る
// 使い方：node --test tools/chars.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { FEATS, featsOf } = await import('../src/feats.js');
const { extMark } = await import('../src/ui.js');
await import('../src/records.js'); // 話の一覧を、feats.js へ渡す
const root = fileURLToPath(new URL('..', import.meta.url));
const run = (...args) => new Promise((done, fail) => { execFile(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, out, err) => (e ? fail(new Error(`${out}\n${err}`)) : done(out))); });
const of = (f) => Object.fromEntries(featsOf('x', { feats: { x: { st: {}, kills: 0, combo: 0, boss: 0, ...f } } }).map((m) => [m.id, m]));

test('進み：数で進む物にだけ出て、満ちるのは取れたときだけ', () => {
  const zero = of({}), counted = FEATS.filter((x) => x.prog).map((x) => x.id);
  assert.ok(counted.length >= 7);
  for (const x of FEATS) assert.equal(!!zero[x.id].prog, counted.includes(x.id), x.id);
  for (const f of [{}, { kills: 99, combo: 29 }, { kills: 100, combo: 30, boss: 1 }, { kills: 5000, combo: 999, boss: 7, st: { s1: true, s2: true, s3: true } }, { all: true }]) {
    for (const m of Object.values(of(f))) if (m.prog) { assert.equal(m.prog.now === m.prog.max, m.have, `${m.id} ${JSON.stringify(f)}`); assert.ok(m.prog.now <= m.prog.max && m.prog.max > 0); }
  }
  assert.deepEqual(of({ st: { s1: true, s2: true, user: true } }).clear3.prog, { name: '話', now: 2, max: 3 }); // 自作は数えない
  assert.deepEqual(of({ kills: 63 }).kills100.prog, { name: '敵', now: 63, max: 100 });
});

test('外のページの印：幅があれば行き先も。測る幅と描く幅が同じ', () => {
  const out = []; let paths = 0;
  const g = new Proxy({}, { get: (o, k) => (k === 'fillText' ? (s, x) => out.push([s, x]) : k === 'stroke' ? () => { paths += 1; } : k === 'measureText' ? (s) => ({ width: s.length * 10 }) : k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const url = 'https://zanneninsan.github.io/CharactorCameoPJ/erise-vooga/', wide = extMark(g, 0, 0, { url, draw: false });
  assert.deepEqual([out.length, paths], [0, 0]); assert.equal(extMark(g, 0, 0, { url }), wide);
  assert.deepEqual(out.map((x) => x[0]), ['外部サイト', 'zanneninsan.github.io']); assert.ok(paths >= 2, '四角と矢印が、線で描かれていない');
  out.length = 0; assert.ok(extMark(g, 0, 0, { url, room: wide - 1 }) < wide); assert.deepEqual(out.map((x) => x[0]), ['外部サイト']);
  out.length = 0; extMark(g, 0, 0, { word: false }); assert.deepEqual(out, []);
  out.length = 0; extMark(g, 500, 0, { url, align: 'right' }); assert.ok(out.every(([s, x]) => x >= 500 - wide && x + s.length * 10 <= 500));
});

test('本物のゲームを通す', async (t) => {
  await t.test('PC', async () => assert.match(await run('tools/headless-duel.mjs', '--run', 'tools/chars-play.mjs'), /すべて通った/));
  await t.test('タッチ', async () => assert.match(await run('tools/headless-duel.mjs', '--run', 'tools/chars-play.mjs', '--touch'), /すべて通った/));
});
