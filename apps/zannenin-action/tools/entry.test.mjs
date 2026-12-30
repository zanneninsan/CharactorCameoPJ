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
const { VEILS, veilAt } = await import('../src/movie-veil.js');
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
// 幕（src/movie-veil.js）。明滅の回数は、動画を開かないと数えられないので python tools/flash-scan.py --check で見る
const lengthOf = (b) => { const i = b.indexOf('mvhd') + 4, v1 = b[i] === 1; return (v1 ? Number(b.readBigUInt64BE(i + 24)) : b.readUInt32BE(i + 16)) / b.readUInt32BE(i + (v1 ? 20 : 12)); }; // 動画に書いてある長さ（秒）
test('明滅をやわらげる幕：設定の形・区間が動画の長さに収まる・入りと抜けがなだらか', () => {
  assert.ok(VEILS['assets/entry/erise-short.mp4'], 'エリセの登場のムービーの幕が無い');
  for (const [f, spans] of Object.entries(VEILS)) {
    assert.ok(existsSync(root + f), `${f} が無い（ファイルの名前が変わったら、VEILS も直す）`);
    const len = lengthOf(readFileSync(root + f)); assert.ok(len > 1 && len < 3600, `${f} の長さが読めない`);
    assert.ok(Array.isArray(spans) && spans.length, f);
    for (const [i, s] of spans.entries()) {
      const at = `${f} の ${i + 1}つめ`;
      assert.deepEqual(Object.keys(s).sort(), ['a', 'fade', 'from', 'to'], at); assert.ok(Object.values(s).every(Number.isFinite), at);
      assert.ok(s.from >= 0 && s.to <= len, `${at}：区間が動画（${len}秒）からはみ出す`); assert.ok(s.a > 0 && s.a <= 0.5, `${at}：濃さ`);
      assert.ok(s.fade >= 0.2 && s.to - s.from >= s.fade * 2, `${at}：入りと抜けが急すぎる`); assert.ok(!i || s.from >= spans[i - 1].to, `${at}：前の区間と重なる`);
      assert.equal(veilAt(spans, (s.from + s.to) / 2), s.a);
    }
    let last = 0; for (let t = 0; t <= len; t += 1 / 60) { const a = veilAt(spans, t); assert.ok(Math.abs(a - last) < 0.05, `${f} の ${t.toFixed(2)}秒で、幕が急に変わる`); last = a; }
    assert.equal(veilAt(spans, 0), 0); assert.equal(veilAt(spans, len), 0);
  }
  assert.equal(veilAt(undefined, 1), 0);
});
test('幕は、キャラを選び替えたときのムービーに重なる（幕の無い動画には、何も重ねない）', async () => {
  const keep = { document: globalThis.document, HTMLMediaElement: globalThis.HTMLMediaElement }, vids = [];
  globalThis.HTMLMediaElement = class {};
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {}, createElement: (n) => { if (n !== 'video') return { getContext: () => ({ drawImage() {} }) }; const v = { readyState: 4, videoWidth: 1280, videoHeight: 720, currentTime: 0, duration: 5.9, play: async () => {}, pause() {}, load() {}, removeAttribute() {} }; vids.push(v); return v; } };
  try {
    const { createEntryScene } = await import('../src/entry.js?real'); // 動画を扱えるふりで、読み直す
    const app = { audio: { sfx() {}, duck() {}, getVolume: () => 1 }, input: { confirm: false, pressed: () => false, down: () => false }, pointer: {}, view: {} };
    const seen = (char, t, wide = true) => {
      const s = createEntryScene(app), log = []; s.enter({ char, onExit() {} }); const v = vids.at(-1); if (!wide) Object.assign(v, { videoWidth: 720, videoHeight: 960 });
      s.update(1 / 60); s.update(1 / 60); v.currentTime = t;
      const g = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'drawImage' ? (im) => { if (im === v) log.push('動画'); } : k === 'fillRect' ? (...r) => { if (/^rgba\(0,0,0,/.test(o.fillStyle)) log.push([o.fillStyle, ...r]); } : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (o, k, x) => { o[k] = x; return true; } });
      s.draw(g); s.exit(); return log;
    };
    const [span] = VEILS['assets/entry/erise-short.mp4'], erise = charById('erise');
    assert.deepEqual(seen(erise, (span.from + span.to) / 2), ['動画', [`rgba(0,0,0,${span.a.toFixed(4)})`, 0, 0, 1280, 720]], '動画のすぐ上に、設定の濃さで重ならない');
    assert.deepEqual(seen(erise, span.from / 2), ['動画']);
    assert.deepEqual(seen(mahou, 2, false), ['動画']);
  } finally { Object.assign(globalThis, keep); }
});
test('幕は、ガチャの演出と、対バンのMV（全画面・戦いの中）にも重なる', async () => {
  const names = ['document', 'HTMLMediaElement', 'Audio', 'window'], keep = Object.fromEntries(names.map((n) => [n, globalThis[n]])), vids = [];
  const media = () => ({ readyState: 4, videoWidth: 1280, videoHeight: 720, currentTime: 0, duration: 300, paused: false, volume: 1, play: async () => {}, pause() {}, load() {}, removeAttribute() {} });
  globalThis.HTMLMediaElement = class {}; globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.Audio = function A() { return media(); };
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {}, createElement: () => { const v = media(); vids.push(v); return v; } };
  const veils = (draw, v, alpha = 1) => { // 動画のあとに重ねた幕と、そのときの濃さの倍率
    const log = [], g = new Proxy({ globalAlpha: 1 }, { get: (o, k) => (k in o ? o[k] : k === 'drawImage' ? (im) => { if (im === v) log.push('動画'); } : k === 'fillRect' ? (...r) => { if (/^rgba\(0,0,0,/.test(o.fillStyle)) { log.push([o.fillStyle, ...r]); assert.equal(o.globalAlpha, alpha); } } : k === 'measureText' ? () => ({ width: 10 }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, x) => { o[k] = x; return true; } });
    draw(g); return log;
  };
  const black = (s) => `rgba(0,0,0,${s.a.toFixed(4)})`, mid = (s) => (s.from + s.to) / 2;
  try {
    const { createGachaVideo, pickGachaVideo } = await import('../src/gacha-video.js'), { createEriseLive } = await import('../src/erise-live.js');
    const map = JSON.parse(readFileSync(`${root}/assets/gacha/videos.json`, 'utf8')), ent = pickGachaVideo(3, false, map), app = { audio: { duck() {}, getVolume: () => 1 } };
    const f = `assets/gacha/${ent.file}`, last = VEILS[f].at(-1), gv = createGachaVideo(app, ent);
    gv.el.currentTime = mid(last); assert.deepEqual(veils((g) => gv.draw(g), gv.el), ['動画', [black(last), 0, 0, 1280, 720]]);
    gv.el.currentTime = ent.at; assert.deepEqual(veils((g) => gv.draw(g), gv.el), ['動画'], '景品の画面へ替わる時刻に、幕が残っている'); gv.stop();
    const span = VEILS['assets/erise-live/encore.mp4'].find((s) => s.a > 0.4), sound = new Proxy({}, { get: (o, k) => (k === 'media' ? undefined : k === 'getVolume' ? () => 1 : () => false) });
    const live = createEriseLive(sound, () => null, mahou), mv = vids.at(-1); assert.equal(mv.src, 'assets/erise-live/encore.mp4');
    live.begin(3); live.skipTalk(); for (let i = 0; i < 400 && live.talking; i += 1) live.update(0.1); live.update(0.1);
    mv.currentTime = mid(span); assert.deepEqual(veils((g) => live.draw(g), mv).slice(0, 2), ['動画', [black(span), 0, 0, 1280, 720]], '全画面のMVに、幕が重ならない');
    for (let i = 0; i < 300 && live.busy; i += 1) live.update(0.1); assert.ok(!live.busy, 'MV が終わらない');
    mv.currentTime = mid(span); assert.deepEqual(veils((g) => live.backdrop(g), mv, 0.74), ['動画', [black(span), 307, 68, 666, 374]], '戦いの中のMVに、映像の四角だけの幕が重ならない');
    live.destroy();
  } finally { Object.assign(globalThis, keep); }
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
