// 登場のムービー（src/entry.js）の点検。使い方：node --test tools/entry.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { pickEntry, hasPickEntry, createEntry, canSkip } = await import('../src/entry.js');
const { CHARACTERS, charById } = await import('../src/characters.js');
const { STAGES } = await import('../src/levels.js');
const { hasTale } = await import('../src/prologue-lines.js');
const { save } = await import('../src/save.js');
const root = fileURLToPath(new URL('..', import.meta.url));
const mahou = charById('mahou'), story = (stageId, o = {}) => ({ from: 'story', stageId, ...o });

test('第一話：毎回、長い版。同じ挑戦のやり直しでは、短い版', () => {
  for (const seen of [false, true]) {
    assert.equal(pickEntry(mahou, story('s1'), seen), 'long');
    assert.equal(pickEntry(mahou, story('s1', { entryShown: true }), seen), 'short');
  }
});
test('ほかの話・うでだめし：まだ見ていないときだけ', () => {
  for (const p of [story('s2'), { from: 'challenge', stageId: 'rush' }, { from: 'survival' }]) {
    assert.equal(pickEntry(mahou, p, false), 'long');
    assert.equal(pickEntry(mahou, p, true), '');
  }
});
test('小話のある話：第一話のほかは、出さない（小話の中で、もう変身した姿のため）', () => {
  for (const s of STAGES.filter((x) => hasTale(x.id) && x.id !== 's1')) assert.equal(pickEntry(mahou, story(s.id), false), '', s.id);
  assert.equal(pickEntry(mahou, story('s18'), false), 'long');
});
test('おけいこ・修行場・自作・共有・エディタ・確認の道具では、出さない', () => {
  for (const from of ['tutorial', 'training', 'user', 'share', 'editor', undefined]) assert.equal(pickEntry(mahou, { from, stageId: 's1' }, false), '');
  assert.equal(pickEntry(mahou, story('s1', { skipEntry: true }), false), '');
  assert.equal(pickEntry(mahou, story('s1', { skipOpening: true, debug: true }), false), ''); // デバッグの行き先（話の頭の物を飛ばす）
  assert.equal(pickEntry(mahou, story('s1', { skipOpening: false, debug: true }), true), 'long');
});
test('ムービーを持たないキャラでは、何も出ない', () => {
  for (const c of CHARACTERS.filter((x) => !x.entry)) { assert.equal(pickEntry(c, story('s1'), false), ''); assert.equal(hasPickEntry(c, 'だれか'), false); }
  assert.ok(!charById('zannenin').entry);
});
test('片方の版だけを持つキャラでは、無い版の所は出さない', () => {
  const c = { id: 'x', entry: { long: 'x.mp4', stage: 's1' } }, d = { id: 'y', entry: { short: 'y.mp4', stage: 's1' } };
  assert.equal(pickEntry(c, story('s1'), true), 'long'); assert.equal(pickEntry(c, story('s1', { entryShown: true }), true), '');
  assert.equal(pickEntry(d, story('s1'), false), ''); assert.equal(pickEntry(d, story('s2'), false), '');
});
test('ファイルがあり、大きさの目安に収まり、頭から流せる形（faststart）', () => {
  for (const c of CHARACTERS.filter((x) => x.entry)) {
    if (!c.entry.stage) {
      assert.ok(c.entry.short && !c.entry.long, '選択専用は短い版のみ');
      for (const params of [story('s1'), story('s1', { entryShown: true }), { from: 'challenge' }, { from: 'survival' }]) {
        assert.equal(pickEntry(c, params, false), '');
      }
    } else assert.ok(STAGES.some((s) => s.id === c.entry.stage));
    if (c.entry.before) assert.equal(charById(c.entry.before).id, c.entry.before);
    for (const [k, mb] of [['long', 8], ['short', 2.5]]) {
      if (!c.entry.stage && k === 'long') continue;
      const f = `${root}/assets/entry/${c.entry[k]}`;
      assert.ok(existsSync(f), f);
      assert.ok(statSync(f).size <= mb * 1024 * 1024, `${f} は ${mb}MB まで`);
      const b = readFileSync(f); assert.ok(b.indexOf('moov') > 0 && b.indexOf('moov') < b.indexOf('mdat'), `${f} が faststart でない`);
    }
  }
});
test('動画を流せない所でも、止まらずに選んだキャラへ替わり、印が付く', () => {
  globalThis.document ??= { hidden: false };
  const calls = [], fx = { flash() { calls.push('flash'); }, ring() {}, gems() {} };
  const app = { audio: { sfx: (n) => calls.push(n) }, input: { confirm: false, pressed: () => false, down: () => false }, pointer: {} };
  const w = { player: { char: mahou, x: 0, y: 0, facing: 1 }, fx, danmaku: { update() {} }, say() {} }, params = story('s1');
  const e = createEntry(app, w, params);
  assert.ok(e.busy);
  assert.equal(w.player.char, mahou); // 見た目だけを替え、自機のキャラは替えない（対バンの掛け合いが、始めにこれを読む）
  let n = 0; while (e.update(1 / 60) && n < 600) n += 1;
  assert.ok(n >= 55 && n < 90, `立っている間は1秒ほど（${n}コマ）`);
  assert.equal(w.player.char, mahou); assert.equal(e.busy, false); assert.equal(params.entryShown, true); assert.equal(save.data.entry.mahou, true);
  assert.ok(calls.includes('flash'));
});
test('飛ばす操作：前の画面の決定では飛ばない。連打のままでも飛ばせる。飛ばした一押しは、ステージに届かない', () => {
  const make = () => {
    const st = { press: false, held: false };
    const app = { audio: { sfx() {} }, input: { confirm: false, pressed: (a) => a === 'attack' && st.press, down: (a) => a === 'attack' && st.held }, pointer: {} };
    const w = { player: { char: mahou, x: 0, y: 0, facing: 1 }, fx: { flash() {}, ring() {}, gems() {} }, danmaku: { update() {} }, say() {} };
    return { st, e: createEntry(app, w, story('s1')) };
  };
  { // 0.5秒しずかなら、つぎの一押しで。その回は true（ゲームを進めない）
    const { st, e } = make(); st.press = true; assert.equal(e.update(1 / 60), true); assert.ok(e.busy, '前の画面の一押しで飛んだ');
    st.press = false; for (let i = 0; i < 31; i += 1) e.update(1 / 60);
    st.press = true; assert.equal(e.update(1 / 60), true); assert.equal(e.busy, false);
  }
  // 連打・押しっぱなし（quiet がずっと 0 のまま）でも、しばらくたてば飛ばせる
  assert.equal(canSkip(0, 0.5), false); assert.equal(canSkip(0, 1.5), true); assert.equal(canSkip(0.5, 0.5), true);
});
