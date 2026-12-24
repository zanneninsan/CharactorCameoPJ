// デバッグ（src/debug.js・src/debug-menu.js）の点検。使い方：node --test tools/debug.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
store.set('zanact.debug', JSON.stringify({ shown: true, v: { hit: 7, inv: 'yes', nazo: 1, take: 2 } })); // 一覧に無い値・知らない項目が混じった設定
const { debug, DEBUG_ITEMS } = await import('../src/debug.js');
const { save } = await import('../src/save.js');
const STEP = 1 / 60;

test('こわれた設定：一覧にある値だけを使う', () => {
  assert.equal(debug.hitMul(), 1); assert.equal(debug.invincible, false); assert.equal(debug.get('take'), 2);
  assert.deepEqual(debug.marks(), ['被ダメ2倍']);
  debug.allOff();
});

test('切のとき：倍率は1、時間も傷もそのまま、乱数を使わない、保存を止めない', () => {
  const rnd = Math.random; let used = 0; Math.random = () => { used += 1; return rnd(); };
  try {
    for (const shown of [false, true]) {
      debug.show(shown);
      assert.equal(debug.on, false); assert.equal(debug.hitMul(), 1); assert.equal(debug.invincible, false); assert.equal(debug.boxes, false);
      for (const v of [1, 7.25, 1e-3]) { assert.equal(debug.take(v), v); assert.equal(debug.time(v, true, STEP), v); }
      const w = { player: { hp: 5, gauge: 3 }, lives: 1, diff: { lives: 2 } };
      debug.begin(w); debug.step(w);
      assert.deepEqual(w, { player: { hp: 5, gauge: 3 }, lives: 1, diff: { lives: 2 } });
      assert.equal(save.hold, false);
      let drawn = 0; debug.draw(new Proxy({}, { get: () => { drawn += 1; return () => {}; } }), { sceneName: 'title' });
      assert.equal(drawn, 0, '何も効いていないのに、札を描いた');
    }
  } finally { Math.random = rnd; }
  assert.equal(used, 0);
});

test('一覧：先頭が「切」で、id・名前が重ならず、効いている字がある', () => {
  assert.equal(new Set(DEBUG_ITEMS.map((i) => i.id)).size, DEBUG_ITEMS.length);
  debug.show(true);
  for (const it of DEBUG_ITEMS) {
    for (const [v] of it.opts.slice(1)) { debug.set(it.id, v); assert.equal(debug.get(it.id), v); assert.ok(debug.marks()[0].length > 0); }
    for (let i = 0; i < it.opts.length; i += 1) debug.next(it.id);
    assert.equal(debug.get(it.id), it.opts.at(-1)[0], '1周して元の値へ');
    debug.set(it.id, it.opts[0][0]); assert.equal(debug.on, false);
  }
  debug.set('hit', 999); assert.equal(debug.hitMul(), 1);
});

test('URL の ?debug=1 で出し、?debug=0 で隠す（項目も切る）。ほかの字では動かない', () => {
  debug.show(false);
  for (const s of ['', '?box', '?debug', '?debug=2', '?nodebug=1x', '?xdebug=1']) { debug.fromUrl(s); assert.equal(debug.shown, false, s); }
  debug.fromUrl('?box&debug=1'); assert.equal(debug.shown, true);
  debug.set('hit', 20); assert.equal(debug.on, true);
  debug.fromUrl('?debug=0'); assert.equal(debug.shown, false); assert.equal(debug.on, false); assert.equal(store.has('zanact.debug'), false);
});

test('速さとコマ送り：遊んでいる最中だけ', () => {
  debug.show(true); debug.set('slow', 4);
  assert.equal(debug.time(0.4, true, STEP), 0.1); assert.equal(debug.time(0.4, false, STEP), 0.4);
  debug.set('step', true); assert.equal(debug.time(0.4, true, STEP), 0); assert.equal(debug.time(0.4, false, STEP), 0.4);
  debug.allOff();
});

test('記録しない回：保存を止め、終わると元へ戻す。わざとの書きかえは届く。控えは最初の1回だけ', () => {
  const disk = () => JSON.parse(store.get('zanact.save.v1'));
  debug.show(true); save.data.coins = 10; save.data.lv = 3;
  const w = {}; debug.begin(w, true); assert.ok(w.dbg);
  save.data.coins += 5; save.store(); assert.equal(disk().coins, 10);
  debug.write(() => { save.data.lv = 30; }); debug.write(() => { save.data.lv += 1; });
  assert.equal(disk().lv, 31); assert.equal(disk().coins, 10); assert.equal(save.data.coins, 15); assert.equal(save.data.lv, 31);
  assert.equal(debug.restore(), false, '回の途中では戻さない');
  debug.end(); assert.equal(save.data.coins, 10); assert.equal(save.data.lv, 31); assert.equal(save.hold, false);
  assert.equal(debug.backup().data.lv, 3);
  assert.equal(debug.restore(), true); assert.equal(save.data.lv, 3); assert.equal(disk().lv, 3); assert.equal(debug.backup(), null);
  // 古い版で控えた記録（いまある欄が無い）でも、欄を埋めて戻す
  localStorage.setItem('zanact.debug.backup', JSON.stringify({ at: 1, data: { lv: 4, coins: 9 } }));
  assert.equal(debug.restore(), true); assert.equal(save.data.lv, 4); assert.equal(save.data.gacha.tickets, 0); assert.deepEqual(save.data.dex, {});
});

test('本物のゲームを通す（メニュー・20倍でボス・結果・ゲームオーバー・行き先・控えから戻す）', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const out = execFileSync(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/debug-play.mjs'], { cwd: root, encoding: 'utf8', timeout: 90000 });
  assert.match(out, /ぜんぶ ok/);
});
