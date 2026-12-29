// ホーム（src/home.js）の点検。ブラウザなしで動く。
//   配置（src/home-layout.js）…… 行き先がそろっている、押せる大きさ、重なり、キーだけで全部に届く
//   ひとこと（src/home-lines.js）…… 全キャラにある、字数、同じ文が無い、進み具合での出し分け
//   通し（tools/home-play.mjs）…… 本物のゲームで、全部の行き先へ行って戻る
// 使い方：node --test apps/zannenin-action/tools/home.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { homeLayout, moveFrom, itemAt, TAP } = await import('../src/home-layout.js');
const { HOME_LINES, homeLines, homeVoices, voiceOfLine } = await import('../src/home-lines.js');
const { CHARACTERS } = await import('../src/characters.js');

const KEYS = ['back', 'credits', 'news', 'settings', 'char', 'story', 'challenge', 'shop', 'coinshop', 'chars', 'gacha', 'list', 'dex', 'medals', 'prologue', 'editor', 'user', 'profile', 'rank'];
const CHIP = { key: 'quick', x: 440, y: 8, w: 400, h: 88 }; // サブメニューの札（押せる範囲）

for (const allDone of [false, true]) {
  const items = homeLayout({ allDone, ranks: true }), name = allDone ? '全部終えた人' : '途中の人';
  test(`配置（${name}）：行き先がそろい、押せる大きさで、重ならない`, () => {
    assert.deepEqual(items.map((i) => i.key).sort(), [...KEYS, ...(allDone ? [] : ['pick'])].sort());
    for (const i of items) {
      assert.ok(i.w >= TAP && i.h >= TAP, `${i.key} が小さい（${i.w}×${i.h}）`);
      assert.ok(i.x >= 0 && i.y >= 0 && i.x + i.w <= 1280 && i.y + i.h <= 720, `${i.key} が画面の外`);
      assert.equal(itemAt(items, { x: i.x + i.w / 2, y: i.y + i.h / 2 }), i);
    }
    const all = [...items, CHIP];
    for (const a of all) for (const b of all) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.key} と ${b.key} が重なる`);
    // 左下の権利の一言（y 692〜712）に、押す物を重ねない
    for (const i of items) assert.ok(i.y + i.h <= 692, `${i.key} が、権利の一言に掛かる`);
  });
  test(`キー（${name}）：どこからでも、上下左右だけで全部に届く`, () => {
    for (const from of items) {
      const seen = new Set([from.key]), todo = [from.key];
      while (todo.length) { const k = todo.pop(); for (const d of ['left', 'right', 'up', 'down']) { const n = moveFrom(items, k, d); if (!seen.has(n)) { seen.add(n); todo.push(n); } } }
      assert.equal(seen.size, items.length, `${from.key} から届かない：${items.filter((i) => !seen.has(i.key)).map((i) => i.key)}`);
    }
    assert.equal(moveFrom(items, 'story', 'left'), 'char');
    assert.equal(moveFrom(items, 'char', 'right'), 'story');
    assert.equal(moveFrom(items, 'story', 'down'), 'challenge');
    assert.equal(moveFrom(items, 'char', 'down'), 'gacha');
  });
}

test('クラウド保存の設定が空なら、プロフィールとランキングの入口を出さない', () => {
  assert.ok(!homeLayout().some((i) => ['profile', 'rank'].includes(i.key)));
});
test('ひとこと：全キャラに5つ以上、2行・1行22字まで、同じ文が無い', () => {
  const seen = new Set();
  for (const c of CHARACTERS) {
    const v = HOME_LINES[c.id];
    assert.ok(v && v.lines.length >= 5, `${c.id} のひとことが足りない`);
    for (const l of [v.start, v.ticket, v.done, ...v.lines]) {
      assert.ok(Array.isArray(l) && l.length >= 1 && l.length <= 2, `${c.id}：${l}`);
      for (const s of l) assert.ok(s && [...s].length <= 22, `${c.id}：「${s}」が ${[...s].length}字`);
      assert.ok(!seen.has(l.join()), `${c.id}：「${l.join('')}」が、ほかと同じ`); seen.add(l.join());
    }
  }
  assert.deepEqual(Object.keys(HOME_LINES).sort(), CHARACTERS.map((c) => c.id).sort());
});
test('ひとこと：進み具合で、先頭の文が替わる', () => {
  const v = HOME_LINES.zannenin, first = (o) => homeLines('zannenin', o)[0];
  assert.equal(first({ done: 0, total: 19, tickets: 3 }), v.start);
  assert.equal(first({ done: 0, all: 4, total: 19 }), v.lines[0], 'ほかのキャラで遊んだ人には、はじめての文を言わない');
  assert.equal(first({ done: 4, total: 19, tickets: 3 }), v.ticket);
  assert.equal(first({ done: 4, total: 19 }), v.lines[0]);
  assert.equal(first({ done: 19, total: 19 }), v.done);
  assert.ok(homeLines('zannenin', { done: 19, total: 19, tickets: 1 }).includes(v.done));
  assert.deepEqual(homeLines('居ないキャラ'), []);
});
test('ひとことの声の名前：全部の文にちがう名前が付き、頭は そのキャラのID', () => {
  const seen = new Set();
  for (const c of CHARACTERS) {
    const v = HOME_LINES[c.id], list = homeVoices(c.id);
    assert.equal(list.length, v.lines.length + 3);
    for (const [name, l] of list) { assert.match(name, new RegExp(`^${c.id}_home_(\\d+|start|ticket|done)$`)); assert.equal(voiceOfLine(c.id, l), name); assert.ok(!seen.has(name)); seen.add(name); }
  }
  assert.equal(voiceOfLine('zannenin', HOME_LINES.zannenin.lines[1]), 'zannenin_home_2');
  assert.equal(voiceOfLine('zannenin', ['無い文']), ''); assert.deepEqual(homeVoices('居ないキャラ'), []);
});
test('通し：全部の行き先へ行って戻る（tools/home-play.mjs）', async () => {
  const here = (f) => fileURLToPath(new URL(f, import.meta.url));
  const { stdout } = await promisify(execFile)(process.execPath, [here('./headless-duel.mjs'), '--run', here('./home-play.mjs')], { maxBuffer: 1 << 24 });
  assert.match(stdout, /ホームの通し：すべて通った/);
});
