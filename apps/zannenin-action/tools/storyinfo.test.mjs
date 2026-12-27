// 話えらびの右の字と、話のくわしい画面（src/scenes/select.js・storyinfo.js・src/story-notes.js）の点検。ブラウザなしで動く。中身は tools/storyinfo-play.mjs
// 使い方：node --test tools/storyinfo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (...args) => new Promise((done, fail) => { execFile(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, out, err) => (e ? fail(new Error(`${out}\n${err}`)) : done(out))); });

test('話えらびの字と、話のくわしい画面', async (t) => {
  await t.test('PC', async () => assert.match(await run('tools/headless-duel.mjs', '--run', 'tools/storyinfo-play.mjs'), /すべて通った/));
  await t.test('タッチ', async () => assert.match(await run('tools/headless-duel.mjs', '--run', 'tools/storyinfo-play.mjs', '--touch'), /すべて通った/));
});
