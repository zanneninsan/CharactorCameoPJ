// 操作のおけいこの的を、全キャラ・色ちがいが、求められた操作で割れるかの点検。中身は tools/tutorial-play.mjs。ブラウザなしで動く。
// 使い方：node --test tools/tutorial.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
test('おけいこの的は、どのキャラでも、求められた操作で割れる（札で的が下がる、小さな画面でも）', async () => {
  const out = await new Promise((done, fail) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--touch', '--run', 'tools/tutorial-play.mjs'], { cwd: root, encoding: 'utf8', timeout: 180000 }, (e, o, err) => (e ? fail(new Error(`${o}\n${err}`)) : done(o))); });
  assert.match(out, /すべて通った/);
});
