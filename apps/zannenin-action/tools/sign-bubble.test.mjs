// 立て札の吹き出し（src/play/draw-props.js の signBubble）の検査：node --test tools/sign-bubble.test.mjs
// 全部の話とからくりステージの立て札で、体力・金貨・広域マップと、ドパモードの「ほめられた回数」の札に隠れない事を、ノーマルとドパモードの両方で見る。本物のゲームを動かす（中身は tools/sign-bubble-play.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
for (const [name, more] of [['PC', []], ['タッチ', ['--touch']]]) test(`立て札の吹き出しが、画面の上の表示に隠れない（${name}）`, () => {
  const r = spawnSync(process.execPath, [path.join(dir, 'headless-duel.mjs'), '--run', path.join(dir, 'sign-bubble-play.mjs'), ...more], { encoding: 'utf8', timeout: 240000 });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
});
