// ドパモード（src/dopa.js・src/dopa-lines.js）の点検。使い方：node --test tools/dopa.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = globalThis.localStorage || { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { createDopa, dopaOpt, DOPA_ITEMS } = await import('../src/dopa.js');
const L = await import('../src/dopa-lines.js');

// 褒めを積み上げるだけの、いちばん小さな舞台
function stage() {
  const lit = [];
  const fx = { flash(color, alpha, dur) { lit.push({ color, alpha, dur }); }, shake() {}, text() {}, burst() {}, ring() {}, spark() {} };
  const sounds = [];
  const player = { x: 500, y: 500, k: 1, hp: 100, maxHp: 100, state: 'idle', vx: 0, vy: 0, onGround: true, dead: false, facing: 1, crouch: false, spec: null };
  const w = { fx, player, combo: 0, comboT: 0, camX: 0, camY: 0, cleared: false, cutin: { active: false }, shots: [], enemies: [], items: [], hitstop: 0, danmaku: { say() {}, chatBox: () => null, draw() {} } };
  const app = { audio: { sfx: (n) => sounds.push(n), voice() {} }, input: {} };
  return { w, app, lit, sounds, d: createDopa(w, app) };
}

test('画面全体の光は、どれだけ頼まれても 1秒に3回まで・濃さ 0.5・長さ 0.45秒まで', () => {
  const { w, lit, d } = stage(), at = [];
  for (let f = 0; f < 600; f += 1) {
    const n = lit.length;
    w.fx.flash('#fff', 1, 2); w.fx.flash('#ffd84a', 0.9, 1);
    for (let i = n; i < lit.length; i += 1) at.push(f / 60);
    d.tick(1 / 60);
  }
  assert.ok(at.length > 0);
  for (let i = 3; i < at.length; i += 1) assert.ok(at[i] - at[i - 3] >= 1 - 1e-6, `${at[i - 3]} 〜 ${at[i]} に4回`);
  for (const x of lit) { assert.ok(x.alpha <= 0.5); assert.ok(x.dur <= 0.45); }
  d.destroy();
});

test('粒・音は、上限を超えない', () => {
  const { w, sounds, d } = stage();
  let parts = 0;
  for (let f = 0; f < 600; f += 1) {
    for (let k = 0; k < 3; k += 1) d.kill?.({ x: 500, y: 500, h: 80, w: 60, facing: 1, scale: 1, frame: 0, def: { sheet: null }, box: () => ({ x: 460, y: 420, w: 80, h: 80 }) }, {});
    w.combo += 1; w.comboT = 2.4;
    d.tick(1 / 60); parts = Math.max(parts, d.state.parts);
  }
  assert.ok(parts > 0 && parts <= 90 + 70 + 70 + 64, `粒 ${parts}`);
  const own = sounds.filter((n) => n.startsWith('dp_')).length;
  assert.ok(own > 0 && own <= 13 * 10 + 5, `10秒に ${own} 音`);
  d.destroy();
});

test('必殺・奥義は、カットインと同じコマで始まっても、入りと終わりを祝う', () => {
  for (const spec of ['wave', 'ultimate']) {
    const { w, sounds, d } = stage();
    d.tick(1 / 60);
    w.player.state = 'special'; w.player.spec = spec; w.cutin.active = true;
    for (let f = 0; f < 60; f += 1) d.tick(1 / 60);
    assert.ok(!sounds.includes('cheer'));
    w.cutin.active = false; d.tick(1 / 60); d.tick(1 / 60);
    assert.equal(sounds.filter((n) => n === 'cheer').length, 1, `${spec} の歓声`);
    w.player.state = 'idle'; w.player.spec = null;
    for (let f = 0; f < 3; f += 1) d.tick(1 / 60);
    if (spec === 'ultimate') assert.equal(d.state.banner?.kind, 'special');
    d.destroy();
  }
});

test('お茶は、飲み終えたら褒める。当たって浮いたのは、跳んだと数えない', () => {
  const { w, d } = stage(), p = w.player;
  d.tick(1 / 60);
  p.state = 'tea'; p.spec = 'tea'; w.cutin.active = true; d.tick(1 / 60);
  w.cutin.active = false; d.tick(1 / 60);
  p.state = 'idle'; p.spec = null; d.tick(1 / 60);
  assert.ok(L.ACT.tea.some(([big]) => d.state.cur?.big.startsWith(big)), d.state.cur?.big);
  p.state = 'hurt'; p.hp = 50; p.onGround = false; p.vy = -420; d.tick(1 / 60);
  assert.equal(d.state.jumps, 0);
  d.destroy();
});

test('全部切ると、褒めも粒も出ない', () => {
  dopaOpt.setAll(false);
  const { w, d } = stage();
  for (let f = 0; f < 120; f += 1) { w.player.state = f % 20 < 10 ? 'run' : 'idle'; w.combo = f; d.tick(1 / 60); }
  assert.equal(d.state.count, 0); assert.equal(d.state.parts, 0); assert.equal(d.state.banner, null);
  d.destroy(); dopaOpt.setAll(true);
});

test('一覧の名前と説明がそろい、入り切りを覚えている', () => {
  assert.equal(new Set(DOPA_ITEMS.map((x) => x.id)).size, DOPA_ITEMS.length);
  for (const it of DOPA_ITEMS) { assert.ok(it.name && it.note, it.id); }
  dopaOpt.set('kill', false); assert.equal(dopaOpt.has('kill'), false);
  assert.ok(JSON.parse(localStorage.getItem('zanact.dopa')).off.includes('kill'));
  dopaOpt.set('kill', true); assert.equal(dopaOpt.has('kill'), true);
});

test('文：空が無い、同じ文が2つ無い、使わない言葉が無い', () => {
  const all = [];
  const walk = (v) => { if (typeof v === 'string') all.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk({ ...L });
  assert.ok(all.length > 300);
  for (const s of all) { assert.ok(s.trim(), '空の文'); assert.ok(!/信者/.test(s), s); }
  for (const [k, list] of Object.entries(L.ACT)) {
    const subs = list.map((x) => x[1]);
    assert.equal(new Set(subs).size, subs.length, `${k} に同じ文`);
    assert.ok(list.length >= 2, `${k} は2つ以上（続けて同じ文にならないように）`);
    for (const [big, sub] of list) { assert.ok([...big].length <= 8, big); assert.ok([...sub].length <= 30, sub); }
  }
});
