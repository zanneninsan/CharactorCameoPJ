// メニューに大きく立たせたキャラの絵が、札・ボタン・字・印に掛からないこと（src/player-look.js の menuStand）。中身は tools/stand-play.mjs。ブラウザなしで動く。
// 使い方：node --test tools/stand.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
for (const more of [[], ['--touch']]) test(`立ち絵が、札・印・字を隠さない：全キャラ・色ちがい・全部のコマ${more.length ? '（横持ちのスマホ）' : ''}`, async () => {
  const out = await new Promise((done, fail) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/stand-play.mjs', ...more], { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, o, err) => (e ? fail(new Error(`${o}\n${err}`)) : done(o))); });
  assert.match(out, /^ok 立ち絵/m);
});
