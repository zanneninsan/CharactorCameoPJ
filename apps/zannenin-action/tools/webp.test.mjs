// 軽い写し（WebP）と、絵を読む順番の検査： node --test tools/webp.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { WEBP_SHEETS } from '../src/webp-sheets.js';
import { createCharQueue, createAhead } from '../src/char-queue.js';

const file = (p) => new URL(`../${p}`, import.meta.url);
const png = (p) => { const b = fs.readFileSync(file(p)); return { b, w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
// WebP の大きさ（VP8X・VP8L・VP8 の3つの形）
function webp(p) {
  const b = fs.readFileSync(file(p)), kind = b.toString('latin1', 12, 16);
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWEBP', p);
  if (kind === 'VP8X') return { b, w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return { b, w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 }; }
  return { b, w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
}

test('一覧の絵は、もとの PNG と写しの両方があり、大きさが同じで、写しが古くない', () => {
  for (const [key, list] of Object.entries(WEBP_SHEETS)) for (const [n, [how, sum]] of Object.entries(list)) {
    const a = png(`assets/sprites/${key}${n}.png`), c = webp(`assets/sprites/${key}${n}.webp`);
    assert.deepEqual([c.w, c.h], [a.w, a.h], `${key}${n} の大きさ`);
    assert.equal(crypto.createHash('sha1').update(a.b).digest('hex').slice(0, 10), sum, `${key}${n}：PNG が変わっている。python tools/make-webp.py で作り直す`);
    const q = Number(String(how).replace(/^sharp/, ''));
    assert.ok(how === 'lossless' || (q >= 90 && q <= 100), `${key}${n} の品質 ${how}`);
    assert.ok(c.b.length < a.b.length, `${key}${n}：写しのほうが重い`);
  }
});

// ゲームが画素の色を読んで形を決めている絵は、色が少し動くだけで形が変わる。読む所（getImageData）を足したら、ここと make-webp.py の COLOR_READ も見直す
test('画素の色を読む絵は、劣化なしの写しにする', () => {
  const at = fs.readdirSync(file('src/'), { recursive: true }).map(String).filter((f) => f.endsWith('.js')).flatMap((f) => (fs.readFileSync(file(`src/${f.replaceAll('\\', '/')}`), 'utf8').match(/getImageData|readPixels/g) || []).map(() => f));
  assert.deepEqual(at, ['level.js'], '色を読む所が変わった。読んでいる絵を確かめ、劣化なしにする');
  assert.equal(WEBP_SHEETS['']?.gimmicks?.[0], 'lossless', 'gimmicks は、紫のぬるぬるを色で抜き出す（src/level.js の paintGimmickTile）');
});

test('assets/sprites の WebP は、全部が一覧に載っている', () => {
  const root = file('assets/sprites/');
  for (const f of fs.readdirSync(root, { recursive: true })) {
    const p = String(f).replaceAll('\\', '/');
    if (!p.endsWith('.webp')) continue;
    const cut = p.lastIndexOf('/') + 1;
    assert.ok(WEBP_SHEETS[p.slice(0, cut)]?.[p.slice(cut, -5)], p);
  }
});

const tick = () => new Promise((r) => { setImmediate(r); });
function fake() {
  const log = [], open = {};
  return { log, open, load: (c) => { log.push(c); return new Promise((ok, no) => { open[c] = { ok, no }; }); } };
}

test('カーソルのキャラを先に読み、残りは並び順に1体ずつ読む', async () => {
  const f = fake(), q = createCharQueue(f.load);
  q.start(['a', 'b', 'c', 'd'], 'c');
  assert.deepEqual(f.log, ['c']);
  f.open.c.ok(); await tick();
  assert.deepEqual(f.log, ['c', 'a']);
  f.open.a.no(new Error('回線')); await tick(); // 読めなくても、次へ進む
  assert.deepEqual(f.log, ['c', 'a', 'b']);
  f.open.b.ok(); await tick(); f.open.d.ok(); await tick();
  assert.deepEqual(f.log, ['c', 'a', 'b', 'd']);
  assert.equal(q.left, 0);
});

test('とどまったキャラは順番を待たない。通りすぎたキャラは割りこまない。2度は読まない', async () => {
  const f = fake(), q = createCharQueue(f.load);
  q.start(['a', 'b', 'c', 'd'], 'a');
  for (const c of ['a', 'b', 'c']) { q.look(c, 1 / 60); q.look(c, 1 / 60); }
  assert.deepEqual(f.log, ['a']);
  for (let i = 0; i < 30; i += 1) q.look('d', 1 / 60);
  assert.deepEqual(f.log, ['a', 'd']);
  for (let i = 0; i < 30; i += 1) q.look(null, 1 / 60);
  f.open.d.ok(); f.open.a.ok(); await tick(); f.open.b.ok(); await tick(); f.open.c.ok(); await tick();
  assert.deepEqual(f.log, ['a', 'd', 'b', 'c']);
});

test('画面を離れたら（stop）、まだ読みはじめていない分は読まない。開き直すと、また全員を読む', async () => {
  const f = fake(), q = createCharQueue(f.load);
  q.start(['a', 'b', 'c'], 'a'); q.stop();
  f.open.a.ok(); await tick(); await tick();
  assert.deepEqual([f.log, q.left], [['a'], 0]);
  for (let i = 0; i < 30; i += 1) q.look('b', 1 / 60);
  assert.deepEqual(f.log, ['a']);
  q.start(['a', 'b', 'c'], 'b'); f.open.b.ok(); await tick(); assert.deepEqual(f.log, ['a', 'b', 'a']);
});

test('決める前の先読み：とどまったキャラだけ、2つずつ。移ったら、始めていない分は捨てる', async () => {
  const f = fake(), h = createAhead(), jobs = (c) => () => [1, 2, 3, 4].map((n) => () => f.load(c + n));
  const stay = (c, sec) => { for (let i = 0; i < sec * 60; i += 1) h.look(c, 1 / 60, jobs(c)); };
  stay('a', 0.5); stay('b', 0.5); await tick(); assert.deepEqual(f.log, [], '通りすぎただけで、読みはじめる');
  stay('b', 1); await tick(); assert.deepEqual(f.log, ['b1', 'b2']);
  f.open.b1.ok(); await tick(); await tick(); assert.deepEqual(f.log, ['b1', 'b2', 'b3']);
  h.look('c', 1 / 60, jobs('c')); f.open.b2.no(new Error('回線')); f.open.b3.ok(); await tick(); await tick();
  assert.deepEqual([f.log, h.left], [['b1', 'b2', 'b3'], 0], '移ったのに、前のキャラを読みつづける');
  stay('c', 1); await tick(); assert.deepEqual(f.log.slice(3), ['c1', 'c2']); h.stop(); f.open.c1.ok(); await tick(); await tick(); assert.equal(f.log.length, 5);
});

test('画面を開き直したら、前の順番は止まり、新しい順番で全員を読む', async () => {
  const f = fake(), q = createCharQueue(f.load);
  q.start(['a', 'b', 'c'], 'a');
  const old = f.open.a;
  q.start(['a', 'b', 'c'], 'c');
  assert.deepEqual(f.log, ['a', 'c']);
  old.ok(); await tick();
  assert.deepEqual(f.log, ['a', 'c']); // 前の順番は、次へ進まない
  f.open.c.ok(); await tick(); f.open.a.ok(); await tick();
  assert.deepEqual(f.log, ['a', 'c', 'a', 'b']);
});
