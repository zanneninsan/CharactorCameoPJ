// うでだめしの画面（src/menus.js の createChallengeScene）が、対戦相手の絵を読む時機の点検。ブラウザなしで動く。中身は tools/challenge-play.mjs
// 使い方：node --test tools/challenge.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (...args) => new Promise((done, fail) => { execFile(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, out, err) => (e ? fail(new Error(`${out}\n${err}`)) : done(out))); });

test('相手の絵は、選んで始めるときに読む', async (t) => {
  await t.test('PC', async () => assert.match(await run('tools/headless-duel.mjs', '--run', 'tools/challenge-play.mjs'), /すべて通った/));
  await t.test('タッチ', async () => assert.match(await run('tools/headless-duel.mjs', '--run', 'tools/challenge-play.mjs', '--touch'), /すべて通った/));
});
