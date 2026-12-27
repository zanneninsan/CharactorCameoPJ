// メニューにマウスを乗せても、行が消えないこと（src/ui.js の createMenu と、カーソルがメニューの外にもある画面）の点検。中身は tools/hover-play.mjs。ブラウザなしで動く。
// 使い方：node --test tools/hover.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
for (const more of [[], ['--touch']]) test(`マウスを乗せる・いきなり押す：ランキング・プロフィール・コレクション・図鑑${more.length ? '（タッチ）' : ''}`, async () => {
  const out = await new Promise((done, fail) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/hover-play.mjs', ...more], { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, o, err) => (e ? fail(new Error(`${o}\n${err}`)) : done(o))); });
  assert.equal(out.match(/^ok /gm).length, 5);
});
