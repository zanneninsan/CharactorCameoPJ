// エンディングで立ち止まった自機が、一枚絵へ溶けかわる間に走りの絵へ戻らないこと（src/ending.js の update）の点検。中身は tools/ending-play.mjs。ブラウザなしで動く。
// 使い方：node --test tools/ending.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
test('エンディングで立ち止まった自機は、一枚絵へ替わりきるまで立ち姿のまま', async () => {
  const out = await new Promise((done, fail) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/ending-play.mjs'], { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, o, err) => (e ? fail(new Error(`${o}\n${err}`)) : done(o))); });
  assert.match(out, /すべて通った/);
});
