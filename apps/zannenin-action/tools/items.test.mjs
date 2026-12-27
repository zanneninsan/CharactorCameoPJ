// 画面の外のアイテムを描かない所（src/play.js の ITEM_PAD）の点検。中身は tools/items-play.mjs。ブラウザなしで動く。
// 使い方：node --test tools/items.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
test('画面に掛かるアイテムは描き、遠い物は描かない。動き・取得は変わらない', async () => {
  const out = await new Promise((done, fail) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/items-play.mjs'], { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, o, err) => (e ? fail(new Error(`${o}\n${err}`)) : done(o))); });
  assert.match(out, /すべて通った/);
});
