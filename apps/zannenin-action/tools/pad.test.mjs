// ゲームパッドの案内と知らせの検査：node --test tools/pad.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const play = (...more) => new Promise((done, fail) => {
  execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/pad-play.mjs', ...more], { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, out, err) => (e ? fail(new Error(`${out}\n${err}`)) : done(out)));
});
test('PC', async () => assert.match(await play(), /ぜんぶ ok/));
test('タッチ', async () => assert.match(await play('--touch'), /ぜんぶ ok/));
