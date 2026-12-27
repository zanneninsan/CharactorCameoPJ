// クリアの姿勢の間、自機が点滅で消えないこと（src/player.js の blink）の点検。中身は tools/win-play.mjs。ブラウザなしで動く。
// 使い方：node --test tools/win.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
test('クリアの姿勢の間は点滅で消えない。ふつうの無敵の間は、今までどおり点滅する', async () => {
  const out = await new Promise((done, fail) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/win-play.mjs'], { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, o, err) => (e ? fail(new Error(`${o}\n${err}`)) : done(o))); });
  assert.match(out, /すべて通った/);
});
