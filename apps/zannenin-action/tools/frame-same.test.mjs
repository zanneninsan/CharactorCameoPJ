// 前後の比べ（tools/frame-same.mjs）が、本当に気づくか：node --test tools/frame-same.test.mjs
// src/ の写しを作り、わざと1か所ずつ変えて、台本（tools/frame-trace.mjs）の1場面を動かす。写しは一時フォルダに作って消す
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compare, firstDiff, trace } from './frame-same.mjs';
import { playFiles } from './play-src.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SCENE = 'しかけの面（坂なし）';

// [変える所, 変えたあと, 気づくはずの組]。1行の中で終わる書き方にする（ファイルを分けて字下げが変わっても、当たるように）
const BREAK = {
  音の順: ["app.audio.sfx('break_block'); app.audio.sfx('coin');", "app.audio.sfx('coin'); app.audio.sfx('break_block');", '音'],
  乱数を1回多く引く: ["w.spawnItem(['ramen', 'drink', 'tarako', 'kiku']", "Math.random(); w.spawnItem(['ramen', 'drink', 'tarako', 'kiku']", '乱数'],
  描く順: ['g.fillRect(-46, -190, 14, 190); g.fillRect(32, -190, 14, 190);', 'g.fillRect(32, -190, 14, 190); g.fillRect(-46, -190, 14, 190);', '描く'],
  とげの跳ね返り: ['p.vy = -620;', 'p.vy = -621;', '世界'],
};

test('比べ方：同じ・ちがう・コマの数・場面の抜けを見分ける', () => {
  const r = (...frames) => ({ 甲: { frames } });
  assert.deepEqual(compare(r('a b c d e', 'a b c d f'), r('a b c d e', 'a b c d f')), []);
  assert.deepEqual(compare(r('a b c d e', 'a b c d f'), r('a b c d e', 'a x c d g')), [{ name: '甲', frame: 1, kinds: ['描く間の乱数', '世界'] }]);
  assert.deepEqual(compare(r('a b c d e'), r('a b c d e', 'a b c d f')), [{ name: '甲', frame: 1, kinds: ['コマの数'] }]);
  assert.deepEqual(compare(r('a b c d e'), {}).map((d) => d.kinds[0]), ['場面が片方に無い']);
  assert.match(firstDiff([['音', 'x'], ['描く', 'p']], [['音', 'x'], ['描く', 'q']]), /^描くの1件目　前：p　後：q$/);
});

test('同じ写しなら1コマもちがわず、1か所変えた写しには気づく', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'za-break-'));
  try {
    fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
    fs.cpSync(path.join(ROOT, 'src'), path.join(tmp, 'src'), { recursive: true });
    const run = () => trace(path.join(tmp, 'src'), { only: SCENE });
    const base = await trace(path.join(ROOT, 'src'), { only: SCENE });
    assert.ok(base[SCENE].frames.length > 1000 && Object.values(base[SCENE].count).every((n) => n > 0), '台本が短すぎるか、書きとめていない組がある');
    assert.deepEqual(compare(base, await run()), []);
    for (const [name, [from, to, kind]] of Object.entries(BREAK)) {
      const hit = playFiles(tmp).filter((f) => fs.readFileSync(f, 'utf8').includes(from));
      assert.equal(hit.length, 1, `${name}：変える所が見つからない（書き方が変わったら、この検査の BREAK を直す）`);
      const code = fs.readFileSync(hit[0], 'utf8');
      fs.writeFileSync(hit[0], code.replace(from, () => to));
      const d = compare(base, await run());
      assert.ok(d.length === 1 && d[0].kinds.includes(kind), `${name}：気づかない（${JSON.stringify(d)}）`);
      fs.writeFileSync(hit[0], code);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
