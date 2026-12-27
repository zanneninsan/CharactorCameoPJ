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

const again = () => { assets.images = {}; assets.lazy = {}; };
const soon = () => new Promise((r) => setTimeout(r, 600)); // 覚えた物を localStorage へ書くまで
test('控えから読めなければ、控えを使わずにやり直し、覚えた印を消す（失敗の控えを、次も使わない）', async () => {
  const b = browser((u) => u.endsWith('v=abc123')); // 'abc123' は、上の検査で読んだことになっている
  ASSET_SUMS[P] = 'abc123';
  assert.equal(await assets.loadLazy('x', P), true);
  assert.equal(b.log[0][0], 'force-cache');
  assert.match(b.log[1].join(' '), /^img assets\/ui\/x\.jpg\?v=abc123&r=\d+$/);
  await soon(); assert.equal(b.box['zanact.art'], '');
  again(); b.log.length = 0; // やり直しで読めた物は、まだ覚えていない：次も <img> から
  assert.equal(await assets.loadLazy('x', P), true);
  assert.deepEqual(b.log.map((l) => l[0]), ['img', 'img']);
  b.end();
});

test('全部だめなら、次に呼ばれたときに読み直せる', async () => {
  const b = browser(() => true);
  ASSET_SUMS[P] = 'abc123';
  assert.equal(await assets.loadLazy('x', P), false);
  assert.equal(assets.lazy.x, undefined);
  assert.equal(b.log.length, 4); assert.equal(new Set(b.log.map((l) => l[1])).size, 4);
  b.end();
});

test('切り出しの JSON：はじめてはふつうに、2度目は控えから、やり直しは控えを使わずに読む', async () => {
  const J = 'assets/sprites/p-zz.json', I = 'assets/sprites/p-zz.png'; let bad = false;
  const b = browser((u) => bad && u === `${J}?v=j1`);
  const go = async () => { b.log.length = 0; delete assets.sheets['p-zz']; assets.cuts = {}; assets.lazy = {}; assert.equal(await assets.loadSheet('p-zz'), true); return b.log.filter((l) => l[1].startsWith(J)); };
  ASSET_SUMS[J] = 'j1'; ASSET_SUMS[I] = 'i1';
  assert.deepEqual(await go(), [['fetch', `${J}?v=j1`]]);
  assert.deepEqual(await go(), [['force-cache', `${J}?v=j1`]]);
  bad = true; const l = await go();
  assert.deepEqual(l.map((x) => x[0]), ['force-cache', 'reload']); assert.match(l[1][1], /&r=\d+$/);
  bad = false; assert.deepEqual(await go(), [['fetch', `${J}?v=j1`]]); // 印が消えたので、ふつうに確かめ直す
  delete assets.sheets['p-zz']; b.end();
});

test('要約を付ける物：絵と切り出し。音・動画・設定の JSON には付けない', () => {
  for (const f of ['assets/sprites/p-run.webp', 'assets/sprites/niku/p-run.json', 'assets/ui/fx-kanji.json', 'assets/bg/bg-harbor.jpg', 'assets/gacha/th/a.jpg']) assert.ok(isSummed(f), f);
  for (const f of ['assets/audio/manifest.json', 'assets/video/cutins.json', 'assets/gacha/videos.json', 'assets/entry/vanilla.mp4', 'src/main.js', 'version.json']) assert.ok(!isSummed(f), f);
});
