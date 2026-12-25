// 自作ステージの読み書きの検査：前の形（版1）が読める、書き出し→貼り付けで仕掛けの値まで同じに戻る、壊れた文字・大きすぎる文字で落ちない。
// 使い方: node --test tools/userlevels.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { normalizeLevel, serializeLevel, LEVEL_VERSION, LEVEL_LIMITS, ENT_DEFS, TILE_DEFS } from '../src/level.js';
import { encodeShare, decodeShare } from '../src/userlevels.js';
import { PART_ENTS } from '../src/stage-parts.js';
import { demoLevel } from './parts-demo.js';

const norm = (l) => serializeLevel(normalizeLevel(l));
const rows = (w, h, c = '.') => Array.from({ length: h }, (_, y) => (y >= h - 2 ? '#' : c).repeat(w));
const base = (ents = [], extra = {}) => ({ version: 2, name: 'x', theme: 'shimokita', w: 40, h: 16, tiles: rows(40, 16), ents: [{ t: 'start', x: 2, y: 13 }, { t: 'goal', x: 36, y: 13 }, ...ents], ...extra });
const b64 = (u8) => Buffer.from(u8).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

test('版1（坂とからくりが無かったころ）のステージが、そのまま読める', () => {
  const v1 = { version: 1, name: '前の形', theme: 'cathedral', w: 40, h: 16, tiles: rows(40, 16), ents: [{ t: 'start', x: 2, y: 13 }, { t: 'goal', x: 36, y: 13 }, { t: 'lift', x: 8, y: 10, dist: 4 }, { t: 'sign', x: 5, y: 13, text: 'やあ' }, { t: 'octo', x: 20, y: 13 }] };
  v1.tiles[10] = TILE_DEFS.filter((t) => !t.group).map((t) => t.ch + t.ch).join('').padEnd(40, '.'); // 前からあるマス全部
  const out = norm(v1);
  assert.equal(out.version, LEVEL_VERSION);
  assert.deepEqual(out.tiles, v1.tiles);
  assert.deepEqual(out.ents.map((e) => [e.t, e.x, e.y]), v1.ents.map((e) => [e.t, e.x, e.y]));
  assert.equal(String(out.ents[2].dist), '4');
  assert.equal(out.ents[3].text, 'やあ');
});

test('書き出し → 共有コード・共有URL・JSON の貼り付けで、同じステージに戻る', async () => {
  const a = norm(demoLevel('cathedral'));
  const code = await encodeShare(a);
  const pasted = [code, `https://example.com/play/#lv=${code}`, JSON.stringify(a), JSON.stringify(a, null, 2),
    `できました。\n\`\`\`json\n${JSON.stringify(a, null, 1)}\n\`\`\`\n貼り付けてください。`];
  for (const s of pasted) assert.deepEqual(norm(await decodeShare(s)), a);
});

test('名前に % や & があっても、JSON の貼り付けで変わらない', async () => {
  const a = norm(base([], { name: '100%&lv=おおさわぎ' }));
  assert.deepEqual(norm(await decodeShare(JSON.stringify(a))), a);
});

test('仕掛けの値は、範囲の外なら範囲へ、分からない値なら初めの値へ直す', () => {
  for (const [t, d] of Object.entries(PART_ENTS)) {
    for (const bad of [1e9, -1e9, NaN, null, 'へん', {}, [], '__proto__', Infinity]) {
      const e = { t, x: 10, y: 10 };
      for (const k of Object.keys(d.props || {})) e[k] = bad;
      const got = norm(base([e])).ents.find((q) => q.t === t);
      assert.ok(got, t);
      for (const [k, p] of Object.entries(d.props || {})) {
        if (p.type === 'num') assert.ok(Number.isFinite(got[k]) && got[k] >= p.min && got[k] <= p.max, `${t}.${k}=${got[k]}`);
        else assert.ok(p.options.some(([v]) => v === got[k]), `${t}.${k}=${got[k]}`);
      }
    }
  }
});

test('形のこわれたデータでも落ちない（分からないマスは空き、分からない物は捨てる）', () => {
  const junk = [null, undefined, 3, 'x', [], {}, { tiles: 'abc' }, { w: 1e9, h: 1e9, tiles: [] }, { w: -5, h: NaN, tiles: [null, 5, {}] },
    base([null, 7, { t: 'nothing' }, { t: 'constructor', x: 1, y: 1 }, { t: 'octo', x: 'a', y: {} }]), { ...base(), theme: '__proto__' }, { ...base(), name: { a: 1 } }, { ...base(), ents: 'x' }];
  const known = new Set(TILE_DEFS.map((t) => t.ch));
  for (const j of junk) {
    const l = normalizeLevel(j);
    assert.equal(l.tiles.length, l.h);
    for (const r of l.tiles) { assert.equal(r.length, l.w); for (const c of r) assert.ok(known.has(c)); }
    assert.ok(l.w * l.h <= LEVEL_LIMITS.maxCells);
    for (const e of l.ents) assert.ok(Object.hasOwn(ENT_DEFS, e.t) && e.x >= 0 && e.x < l.w && e.y >= 0 && e.y < l.h);
    serializeLevel(l);
  }
});

test('物が多すぎるときは、上限までにする', () => {
  const l = normalizeLevel(base(Array.from({ length: 5000 }, (_, i) => ({ t: 'coin', x: i % 40, y: 5 }))));
  assert.ok(l.ents.length <= LEVEL_LIMITS.maxEnts);
});

test('読めない文字は、理由のある知らせになる（落ちない）', async () => {
  const bomb = 'z1.' + b64(deflateRawSync(Buffer.alloc(30 * 1024 * 1024, 32)));
  for (const s of ['', '   ', 'こんにちは', 'z1.', 'z1.@@@', 'z1.AAAA', 'j1.e30', 'z9.abc', '{"tiles":', '{"tiles":5}', '{"tiles":[1,2', 'x'.repeat(400001), bomb, null, undefined, 5, '%E0%A4%A', 'lv=%']) {
    await assert.rejects(() => decodeShare(s), (e) => e instanceof Error && /[ぁ-ん]/.test(e.message), String(s).slice(0, 20));
  }
});
