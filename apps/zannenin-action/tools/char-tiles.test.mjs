// キャラクターの画面の、顔のタイルの格子（src/char-tiles.js・src/scenes/chars.js）の点検。ブラウザなしで動く。
//   寸法 …… 1〜40体で、タイル・空きマス・札・下の端の物が、重ならず、画面の中に収まる。押せる範囲が、たがいに掛からない
//   動き …… 左右は同じ行で回りこむ、上下は「もどる」をはさんで回る、列を覚える、どのタイルにもキーだけで行ける、19体からは行で送る
//   通し（tools/tiles-play.mjs）…… 本物の画面を、キーボード・パッド・マウス・指で
// 使い方：node --test tools/char-tiles.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BACK, COLS, FOOT, OK, TILE, VIEW, cardLayout, colorBox, moveTile, tileLayout, topFor } from '../src/char-tiles.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (...args) => new Promise((done, fail) => { execFile(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, out, err) => (e ? fail(new Error(`${out}\n${err}`)) : done(out))); });
const BOARD_X = +/BOARD = \{ x: (\d+)/.exec(readFileSync(new URL('../src/feats-board.js', import.meta.url), 'utf8'))[1]; // 実績の板の左の端
const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const apart = (list, what) => list.forEach((a, i) => list.slice(i + 1).forEach((b) => assert.ok(!hits(a, b), `${what}：重なる ${JSON.stringify([a, b])}`)));
const inScreen = (r, what) => assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1280 && r.y + r.h <= 720, `${what}：画面の外 ${JSON.stringify(r)}`);

test('寸法：何体でも、重ならず、画面と板に収まる', () => {
  for (let n = 1; n <= 40; n += 1) for (let top = 0; top <= Math.max(0, Math.ceil(n / COLS) - VIEW); top += 1) {
    const what = `${n}体・${top}行め`, l = tileLayout(n, top), seen = Array.from({ length: n }, (_, i) => l.rect(i)).filter(Boolean), cells = [...seen, ...l.empty], a = cardLayout(l.cardTop);
    assert.equal(cells.length, l.view * COLS, `${what}：マスの数`); if (n <= COLS * VIEW) assert.equal(seen.length, n, `${what}：全員が見えていない`);
    const feet = [BACK, colorBox(false)];
    apart([...cells, a.box, ...feet], what); apart([a.box, BACK, OK, colorBox(true)], what);
    for (const r of [...cells, a.box, ...feet, OK, colorBox(true), BACK.hit, OK.hit, colorBox(true).hit]) inScreen(r, what);
    for (const r of [...cells, a.box, BACK]) assert.ok(r.x + r.w < BOARD_X, `${what}：実績の板に掛かる`);
    // 選んでいるタイルは 1.07 倍。となりの札に掛からない
    assert.ok(Math.max(...cells.map((r) => r.y + r.h)) + TILE * 0.035 < a.box.y, `${what}：札に掛かる`);
    // 札の中：上から順に、枠の中。実績の行・制作者の行・ことわり書きが、重ならない
    const rows = [a.blurb, ...a.traits, a.feats.y, a.links.y, a.note]; assert.deepEqual([...rows].sort((p, q) => p - q), rows, what); assert.ok(a.note + 4 <= a.box.y + a.box.h, `${what}：ことわり書きが枠の外`);
    apart([a.feats, a.links], what); assert.ok(a.links.y + a.links.h + 11 <= a.note, `${what}：ことわり書きが、制作者の行に掛かる`);
    // 押せる範囲（指）：88 以上で、たがいに掛からない。実績の行はタイルにも掛からない
    const link = { x: a.x + a.w - 400, w: 400, ...a.links.hit }; assert.ok(a.feats.hit.h >= 88 && a.links.hit.h >= 88 && BACK.hit.h >= 88 && OK.hit.h >= 88 && colorBox(true).hit.h >= 88);
    apart([a.feats.hit, link, BACK.hit], `${what}（押せる範囲）`); apart([BACK.hit, colorBox(true).hit, OK.hit], `${what}（押せる範囲）`); apart([a.feats.hit, ...cells], `${what}（押せる範囲）`);
  }
  assert.ok(cardLayout(tileLayout(10).cardTop).k > 1.2, '10体なら、札の字を大きくできる'); assert.equal(cardLayout(tileLayout(18).cardTop).k, 1);
});

test('動き：10体（6＋4）で、思った所へ動く', () => {
  const go = (i, dir, col = i < 10 ? i % COLS : 0) => moveTile(i, dir, 10, col).i;
  assert.deepEqual([go(0, 'right'), go(5, 'right'), go(0, 'left'), go(6, 'left'), go(9, 'right')], [1, 0, 5, 9, 6]);
  assert.deepEqual([go(1, 'down'), go(7, 'up'), go(7, 'down'), go(1, 'up')], [7, 1, 10, 10]);
  assert.deepEqual([go(10, 'up', 2), go(10, 'down', 2), go(10, 'left', 2), go(10, 'right', 2)], [8, 2, 10, 10]);
  // 下の行に無い列は、その行のいちばん右へ。列は覚えていて、上へ戻ると元の列
  const d = moveTile(5, 'down', 10, 5); assert.deepEqual(d, { i: 9, col: 5 }); assert.equal(moveTile(d.i, 'up', 10, d.col).i, 5); assert.equal(moveTile(9, 'left', 10, 5).col, 2);
});

test('動き：何体でも、どのタイルにもキーだけで行ける。行で送って、いつも見える', () => {
  for (const n of [1, 5, 6, 7, 10, 12, 13, 18, 19, 24, 31]) {
    const seen = new Set([0]), queue = [[0, 0]], key = new Set(['0,0']);
    while (queue.length) { const [i, col] = queue.pop(); for (const dir of ['left', 'right', 'up', 'down']) { const r = moveTile(i, dir, n, col); assert.ok(Number.isInteger(r.i) && r.i >= 0 && r.i <= n, `${n}体：${i} ${dir} → ${r.i}`); seen.add(r.i); const s = `${r.i},${r.col}`; if (!key.has(s)) { key.add(s); queue.push([r.i, r.col]); } } }
    assert.equal(seen.size, n + 1, `${n}体：行けない所がある`);
    let top = 0; for (const i of [0, n - 1, 0, ...Array.from({ length: n }, (_, k) => (k * 7) % n)]) { top = topFor(i, n, top); assert.ok(tileLayout(n, top).rect(i), `${n}体：${i} 番が見えない`); assert.equal(topFor(n, n, top), top, '「もどる」で、送りが動く'); }
    if (n <= COLS * VIEW) assert.equal(top, 0);
  }
});

test('本物の画面を通す', async (t) => {
  await t.test('PC', async () => assert.match(await run('tools/headless-duel.mjs', '--run', 'tools/tiles-play.mjs'), /すべて通った/));
  await t.test('タッチ', async () => assert.match(await run('tools/headless-duel.mjs', '--run', 'tools/tiles-play.mjs', '--touch'), /すべて通った/));
});
