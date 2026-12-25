// 操作の形（マウス・タッチの移動とボタン）の切り替えの検査：node --test tools/controls.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const play = (...more) => new Promise((done, fail) => {
  execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/controls-play.mjs', ...more], { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, out, err) => (e ? fail(new Error(`${out}\n${err}`)) : done(out)));
});
test('本物のゲームを通す', { concurrency: true }, async (t) => {
  await Promise.all([
    t.test('PC', async () => assert.match(await play(), /ぜんぶ ok/)),
    t.test('タッチ', async () => assert.match(await play('--touch'), /ぜんぶ ok/)),
  ]);
});

// 画面のボタンを、イベントから動かす（指が乗ったまま配置が替わるとき）
test('指が乗ったまま配置を替えても、ボタンもスティックも、別の動作に化けない', async () => {
  const node = (data = {}) => { const h = {}, cls = new Set(); return {
    dataset: data, style: {}, hidden: true, offsetWidth: 200,
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => { if (on) cls.add(c); else cls.delete(c); } },
    addEventListener: (k, f) => { h[k] = f; }, fire: (k, e = {}) => h[k]({ preventDefault() {}, pointerId: 1, ...e }),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }), querySelector: () => null, setPointerCapture() {}, hasPointerCapture: () => false,
  }; };
  const btn = Object.fromEntries(['jump', 'attack', 'shot', 'dash', 'special', 'ultimate', 'pause', 'ok', 'cancel'].map((a) => [a, node({ act: a })]));
  const stick = node(), touch = node(), list = Object.values(btn);
  touch.querySelectorAll = (q) => (q.includes('.on') ? list.filter((b) => b.classList.contains('on')) : list);
  touch.querySelector = (q) => (q === '.stick' ? stick : q === '.b-sp' ? btn.special : null);
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  globalThis.window = { matchMedia: () => ({ matches: true }), addEventListener() {} };
  globalThis.document = { getElementById: (id) => (id === 'touch' ? touch : null) };
  const { input, touchOpt } = await import('../src/input.js');
  input.init(); input.setContext('play');
  const held = () => Object.keys(input.now).filter((a) => input.now[a]).join();
  for (const from of ['full', 'lite', 'compact']) for (const to of ['full', 'lite', 'compact']) for (const a of ['attack', 'special', 'dash', 'shot']) {
    touchOpt.btns = from; input.step();
    btn[a].fire('pointerdown'); stick.fire('pointerdown', { clientX: 180, clientY: 100 }); input.step();
    assert.ok(input.down('right'));
    touchOpt.btns = to; // 遊んでいる最中に替える（チュートリアルの札）。指は乗ったまま
    for (let i = 0; i < 40; i += 1) { stick.fire('pointermove', { clientX: 20, clientY: 100 }); input.step(); assert.equal(held(), '', `${from}→${to} ${a}`); }
    btn[a].fire('pointerup'); stick.fire('pointerup'); input.step(); assert.equal(held(), '', `離したとき ${from}→${to} ${a}`);
    btn.jump.fire('pointerdown'); input.step(); assert.equal(held(), 'jump'); btn.jump.fire('pointerup'); input.step();
  }
  // 替える前に入れた向きは、「同じ向きへ2回」の1回目に数えない
  touchOpt.btns = 'full';
  const flick = () => { stick.fire('pointerdown', { clientX: 180, clientY: 100 }); input.step(); const d = input.down('dash'); stick.fire('pointerup'); input.step(); return d; };
  flick(); touchOpt.btns = 'compact'; assert.equal(flick(), false); assert.equal(flick(), true);
  assert.equal(JSON.parse(store.get('zannenin-action-touch')).btns, 'compact');
});
