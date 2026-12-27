// 前後の比べ（tools/frame-same.mjs）が、本当に気づくか：node --test tools/frame-same.test.mjs
// src/ の写しを作り、わざと1か所ずつ変えて、台本（tools/frame-trace.mjs・frame-menus.mjs）の1場面を動かす。写しは一時フォルダに作って消す
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compare, firstDiff, trace } from './frame-same.mjs';
import { KINDS } from './frame-trace.mjs';
import { playFiles } from './play-src.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SCENE = 'しかけの面（坂なし）', SHOP = '画面の中：布教所', RESULT = '画面の中：結果（出る順・早送り・行）';

// [変える所, 変えたあと, 気づくはずの組, 場面（書かなければ SCENE）]。1行の中で終わる書き方にする（ファイルを分けて字下げが変わっても、当たるように）。SCENE の物は play.js と src/play/ から、ほかは src/ の全部から探す
const BREAK = {
  音の順: ["app.audio.sfx('break_block'); app.audio.sfx('coin');", "app.audio.sfx('coin'); app.audio.sfx('break_block');", '音'],
  乱数を1回多く引く: ["w.spawnItem(['ramen', 'drink', 'tarako', 'kiku']", "Math.random(); w.spawnItem(['ramen', 'drink', 'tarako', 'kiku']", '乱数'],
  描く順: ['g.fillRect(-46, -190, 14, 190); g.fillRect(32, -190, 14, 190);', 'g.fillRect(32, -190, 14, 190); g.fillRect(-46, -190, 14, 190);', '描く'],
  とげの跳ね返り: ['p.vy = -620;', 'p.vy = -621;', '世界'],
  保存の順: ['save.learn(sk.id, have + 1); save.store();', 'save.store(); save.learn(sk.id, have + 1);', '保存', SHOP],
  保存を1回多く: ["save.store(); app.audio.sfx('levelup'); note = 'すべて授かった。';", "save.store(); save.store(); app.audio.sfx('levelup'); note = 'すべて授かった。';", '保存', SHOP],
  結果の内訳の帯: ['const y0 = 678, hh = 40,', 'const y0 = 679, hh = 40,', '描く', RESULT],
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
    const src = path.join(tmp, 'src'), files = fs.readdirSync(src, { recursive: true }).filter((n) => n.endsWith('.js')).map((n) => path.join(src, n));
    const run = (only) => trace(src, { only }), bases = {}, kinds = new Set();
    for (const [only, least] of [[SCENE, 1000], [SHOP, 400], [RESULT, 1000]]) {
      const base = bases[only] = await trace(path.join(ROOT, 'src'), { only });
      assert.ok(base[only].frames.length > least, `${only}：台本が短すぎる`); for (const k of KINDS) if (base[only].count[k] > 0) kinds.add(k);
      assert.deepEqual(compare(base, await run(only)), []);
    }
    assert.deepEqual(KINDS.filter((k) => !kinds.has(k)), [], '書きとめていない組がある');
    for (const [name, [from, to, kind, only = SCENE]] of Object.entries(BREAK)) {
      const hit = (only === SCENE ? playFiles(tmp) : files).filter((f) => fs.readFileSync(f, 'utf8').includes(from));
      assert.equal(hit.length, 1, `${name}：変える所が見つからない（書き方が変わったら、この検査の BREAK を直す）`);
      const code = fs.readFileSync(hit[0], 'utf8');
      fs.writeFileSync(hit[0], code.replace(from, () => to));
      const d = compare(bases[only], await run(only));
      assert.ok(d.length === 1 && d[0].kinds.includes(kind), `${name}：気づかない（${JSON.stringify(d)}）`);
      fs.writeFileSync(hit[0], code);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
