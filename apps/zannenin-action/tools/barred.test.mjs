// ランキングに載らない記録の人への知らせと、記録の初期化の点検。使い方：node --test tools/barred.test.mjs。中身は tools/barred-play.mjs（本物のゲームを、画面なしで通す）
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

for (const more of [[], ['--touch']]) test(`画面：知らせる → 初期化 → 連携 → 載る${more.length ? '（タッチ）' : ''}`, async () => {
  const out = await new Promise((done) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/barred-play.mjs', ...more], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }, (e, a, b) => done(e ? `${a}\n${b}` : a)); });
  assert.equal((out.match(/^ok /gm) || []).length, 15, out);
});
