// 変わっていない絵を落とし直さない仕組み（src/asset-sums.js・src/assets.js の kept・tools/make-site.mjs）の検査： node --test tools/asset-sums.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASSET_SUMS } from '../src/asset-sums.js';
import { assets } from '../src/assets.js';
import { isSummed } from './make-site.mjs';

const P = 'assets/ui/x.jpg';
// ブラウザの代わり。log に、読み方と URL を残す。broken の URL は読めない
// box は localStorage の中身
function browser(broken = () => false) {
  const log = [], old = {}, box = {};
  const set = { localStorage: { getItem: (k) => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = v; } }, Image: class { set src(u) { log.push(['img', u]); queueMicrotask(() => (broken(u) ? this.onerror() : this.onload())); } },
    fetch: async (u, o) => { log.push([(o && o.cache) || 'fetch', u]); return { ok: !broken(u), blob: async () => new Blob(['x']), json: async () => ({}) }; } };
  for (const k of Object.keys(set)) { old[k] = globalThis[k]; globalThis[k] = set[k]; }
  return { log, box, end: () => { Object.assign(globalThis, old); for (const k of Object.keys(ASSET_SUMS)) delete ASSET_SUMS[k]; assets.images = {}; assets.lazy = {}; } };
}

test('リポジトリの中の一覧は空（公開用に組むときだけ、中身が入る）', () => assert.deepEqual(ASSET_SUMS, {}));

test('一覧が空なら、今までどおり ASSET_VER を付けて、ふつうに読む', async () => {
  const b = browser();
  assert.equal(await assets.loadLazy('x', P), true);
  assert.equal(b.log.length, 1);
  assert.match(b.log[0].join(' '), /^img assets\/ui\/x\.jpg\?v=\d{8}-/);
  b.end();
});

test('一覧にある絵は、はじめては <img> で読んで覚え、2度目からは手元の控えを先に使う', async () => {
  const b = browser();
  ASSET_SUMS[P] = 'abc123';
  assert.equal(await assets.loadLazy('x', P), true);
  assert.deepEqual(b.log, [['img', `${P}?v=abc123`]]);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(b.box['zanact.art'], 'abc123');
  assets.images = {}; assets.lazy = {}; b.log.length = 0;
  assert.equal(await assets.loadLazy('x', P), true);
  assert.deepEqual(b.log[0], ['force-cache', `${P}?v=abc123`]);
  assert.match(b.log[1].join(' '), /^img blob:/);
  assert.equal(b.log.length, 2);
  b.end();
});

test('控えから読めなければ、ふつうの読み方で1回だけ試す。それもだめなら、次に呼ばれたときに読み直せる', async () => {
  let b = browser((u) => u.endsWith('v=abc123')); // 'abc123' は、上の検査で読んだことになっている
  ASSET_SUMS[P] = 'abc123';
  assert.equal(await assets.loadLazy('x', P), true);
  assert.deepEqual(b.log.at(-1), ['img', `${P}?v=abc123&r=1`]);
  assert.equal(b.log.length, 2);
  b.end();
  b = browser(() => true);
  ASSET_SUMS[P] = 'abc123';
  assert.equal(await assets.loadLazy('x', P), false);
  assert.equal(assets.lazy.x, undefined);
  b.end();
});

test('要約を付ける物：絵と切り出し。音・動画・設定の JSON には付けない', () => {
  for (const f of ['assets/sprites/p-run.webp', 'assets/sprites/niku/p-run.json', 'assets/ui/fx-kanji.json', 'assets/bg/bg-harbor.jpg', 'assets/gacha/th/a.jpg']) assert.ok(isSummed(f), f);
  for (const f of ['assets/audio/manifest.json', 'assets/video/cutins.json', 'assets/gacha/videos.json', 'assets/entry/vanilla.mp4', 'src/main.js', 'version.json']) assert.ok(!isSummed(f), f);
});
