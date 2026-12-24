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

// ---- ザンネーン博士（src/dopa-doctor.js・src/doctor-lines.js） ----
globalThis.Image = globalThis.Image || class {}; // 絵は読まない（読み終わらないだけ）
const { createDoctorScene, doctorDue } = await import('../src/dopa-doctor.js');
const { startStory } = await import('../src/prologue.js');
const D = await import('../src/doctor-lines.js');
const { save } = await import('../src/save.js');

test('博士：出るのは、第三話の前か、第三話を終えた人のつぎの話の前。1度だけ', () => {
  // 場面は、出たらすぐ終わる（onExit を呼ぶ）ことにして、出た順を見る
  const gone = [], app = { go: (name, p) => { gone.push(name); if (name !== 'play') p.onExit(); } };
  const at = (stage, data, from = 'story') => { save.reset(); Object.assign(save.data, data); gone.length = 0; startStory(app, stage, { from }); return gone.join('>'); };
  assert.equal(at('s1', {}), 'prologue>play'); assert.equal(at('s2', { cleared: { s1: true } }), 'play');
  assert.equal(at('s3', { cleared: { s1: true, s2: true } }), 'doctor>play');
  for (const s of ['s2', 's3', 's5', 's18']) assert.equal(at(s, { cleared: { s3: true } }), 'doctor>play', s);
  for (const s of ['s2', 's3', 's5']) assert.equal(at(s, { cleared: { s3: true }, doctor: true }), 'play', `見たあとの ${s}`);
  // 小話のある話では、小話が先。続けて博士
  for (const s of ['s1', 's4']) assert.equal(at(s, { cleared: { s3: true } }), 'prologue>doctor>play', s);
  assert.equal(doctorDue(save.data, 's2'), true);
  // ものがたりでない遊びでは出ない
  assert.equal(at('s3', { cleared: { s3: true } }, 'editor'), 'play');
  save.reset();
});

// 場面を、画面なしで進める。press：いま押すキー（1コマだけ）
function visit(dopaOn, off = []) {
  save.reset(); dopaOpt.setAll(true); for (const id of off) dopaOpt.set(id, false); dopaOpt.on = dopaOn;
  let now = '', left = 0;
  const app = { audio: { sfx() {}, voice() {}, bgm() {} }, input: { pressed: (k) => k === now, down: (k) => k === now }, pointer: { x: 0, y: 0, down: false, clicked: false }, go() {} };
  const sc = createDoctorScene(app);
  sc.enter({ onExit: () => { left += 1; } });
  const step = (n, key = '') => { for (let f = 0; f < n; f += 1) { now = f === 0 ? key : ''; sc.update(1 / 60); } };
  step(60 * 3 + 2); assert.ok(sc.state.t < 0.1); // 絵が届かなくても、3秒待ったら字だけで始まる
  return { sc, step, get left() { return left; }, until: (m) => { for (let f = 0; f < 60 * 90 && sc.state.mode !== m && !left; f += 1) step(1); assert.equal(sc.state.mode, m); } };
}

test('博士：放っておくと えらぶ所まで進み、そこで待つ。見本では褒めと式が出る', () => {
  const v = visit(false);
  v.until('demo'); let praised = false, banner = false;
  for (let f = 0; f < 300; f += 1) { v.step(1); praised ||= !!v.sc.state.dopa.cur; banner ||= v.sc.state.dopa.banner?.kind === 'ceremony'; }
  assert.ok(praised && banner);
  v.until('ask'); v.step(60 * 60);
  assert.equal(v.sc.state.mode, 'ask'); assert.equal(save.data.doctor, false); assert.equal(v.left, 0);
  v.sc.exit();
});

test('博士：入れる・やめる・飛ばす・もう入っている。どれも印が付き、行き先は1度だけ呼ぶ', () => {
  // 入れる（内わけを ぜんぶ切ってあったら、はじめの状態へ戻す）
  let v = visit(false, DOPA_ITEMS.map((i) => i.id));
  v.until('ask'); v.step(40); v.step(1, 'ok');
  assert.equal(dopaOpt.on, true); assert.ok(dopaOpt.has('praise')); assert.equal(save.data.doctor, true);
  v.step(60 * 60); assert.equal(v.left, 1); v.sc.exit();
  // やめる：「戻る」は、まず「やめておく」へ移るだけ。もう1度で決まる
  v = visit(false); v.until('ask'); v.step(40); v.step(5, 'cancel');
  assert.equal(v.sc.state.mode, 'ask'); v.step(1, 'cancel');
  assert.equal(v.sc.state.mode, 'end'); assert.equal(dopaOpt.on, false); assert.equal(save.data.doctor, true);
  v.step(60 * 60); assert.equal(v.left, 1); v.sc.exit();
  // 飛ばす：すぐの一押しは受けない。受けたら、最後の1行を出してから出る
  v = visit(false); v.step(10, 'cancel'); assert.equal(v.sc.state.mode, 'talk');
  v.step(40); v.step(2, 'cancel'); assert.equal(v.sc.state.mode, 'end'); assert.equal(v.left, 0);
  v.step(40); v.step(1, 'cancel'); assert.equal(v.left, 1); assert.equal(save.data.doctor, true); assert.equal(dopaOpt.on, false); v.sc.exit();
  // もうドパの人：すすめない
  v = visit(true); assert.equal(v.sc.state.mode, 'end'); v.step(60 * 60); assert.equal(v.left, 1); assert.equal(dopaOpt.on, true); v.sc.exit();
  dopaOpt.on = false; save.reset();
});

test('博士の文：長さ・行き先の案内・言わない事', () => {
  const all = [...D.TALK, D.ASK, ...Object.values(D.ENDS).flat()];
  for (const p of all) {
    assert.ok(p.text.length >= 1 && p.text.length <= 2);
    for (const s of p.text) assert.ok([...s].length <= 22, `長い：${s}`);
    assert.ok(p.note.startsWith('※ ') && [...p.note].length <= 34, `長い：${p.note}`);
    assert.ok(Array.isArray(p.say) && p.say.length > 0);
  }
  for (const [k, seq] of Object.entries(D.ENDS)) { const s = seq.at(-1).text.join(''); assert.ok(s.includes('「設定」') && s.includes('「演出」'), k); }
  const words = JSON.stringify(D);
  for (const ng of ['信者', '残念院', '教団', '教義', '変装']) assert.ok(!words.includes(ng), ng);
});
