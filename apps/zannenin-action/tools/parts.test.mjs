// 坂とからくりの検査（本物のゲームを、画面なしで動かす）：node --test tools/parts.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
test('坂とからくりが、本物のゲームで動く', () => {
  const r = spawnSync(process.execPath, [path.join(dir, 'headless-duel.mjs'), '--run', path.join(dir, 'parts-play.mjs')], { encoding: 'utf8', timeout: 240000 });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
});
