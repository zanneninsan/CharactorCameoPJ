// 操作の形（設定とポーズの、同じ行）の、本物のゲームを通した点検。画面は出さない。tools/controls.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/controls-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { mouseOpt, touchOpt, TOUCH_CAPABLE } = await import('/src/input.js');
  const { STAGES } = await import('/src/levels.js');
  const { debug } = await import('/src/debug.js');
  const { dopaOpt } = await import('/src/dopa.js');
  const app = window.__app, W = window.W, tick = window.__tick, input = app.input;
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  const ok = (name) => console.log(`ok ${name}`);
  const labels = () => window.__menu.items.map((r) => r.label);
  const pick = (head) => { const i = labels().findIndex((l) => l.startsWith(head)); assert.ok(i >= 0, `行が無い：${head}（${labels().join(' / ')}）`); window.__menu.index = i; window.tapk('Enter'); };
  const HEADS = TOUCH_CAPABLE ? ['移動：', 'ボタン：'] : ['操作：'];
  const rows = () => labels().filter((l) => HEADS.some((h) => l.startsWith(h)));
  const values = () => (TOUCH_CAPABLE ? `${touchOpt.move},${touchOpt.btns}` : mouseOpt.mode);
  const KEY = TOUCH_CAPABLE ? 'zannenin-action-touch' : 'zannenin-action-mouse';
  const settings = () => { app.go('title', { open: 'controls' }); return rows(); };
  const pause = () => { window.tapk('Escape'); assert.ok(W().paused, 'ポーズに入れない'); if (TOUCH_CAPABLE) pick('操作の設定'); };
  const resume = () => { for (let i = 0; i < 3 && W().paused; i += 1) window.tapk('Escape'); assert.ok(!W().paused, 'ポーズから戻れない'); };

  // 1. ポーズで替えた値が、設定の行・保存と同じ。逆も同じ。1周で元に戻る
  const seen = new Set();
  for (const h of HEADS) for (let n = 0; n < 3; n += 1) {
    window.startS('s1', 5); pause(); pick(h);
    const now = rows(), v = values(), kept = localStorage.getItem(KEY);
    assert.ok(kept); seen.add(v); resume();
    assert.deepEqual(settings(), now); assert.equal(values(), v); assert.equal(localStorage.getItem(KEY), kept);
  }
  assert.equal(seen.size, HEADS.length * 3 - (HEADS.length - 1), '3つずつ回らない');
  for (const h of HEADS) { settings(); pick(h); const now = rows(); window.startS('s1', 5); pause(); assert.deepEqual(rows(), now); pick(h); pick(h); resume(); }
  ok('設定とポーズで同じ値');

  // 2. 立て札は、替えたあとの押し方になる（舞台に入り直さなくてよい）
  if (TOUCH_CAPABLE) {
    const text = () => W().props.filter((p) => p.t === 'sign').map((p) => p.text).join('\n');
    touchOpt.btns = 'full'; window.startS('s1', 5); assert.match(text(), /「避」/);
    pause(); pick('ボタン：'); pick('ボタン：'); resume();
    assert.equal(touchOpt.btns, 'compact'); assert.doesNotMatch(text(), /「避」|「弾」|「必」/); assert.match(text(), /同じ向きへ2回/);
    touchOpt.btns = 'full';
    ok('立て札の文が、替えた形に合う');
  }

  // 3. 押しっぱなし：決定（跳・攻も兼ねるキー）を押したまま替えて「つづける」まで進んでも、技が出ない・行が勝手に回らない
  const gp = { buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] };
  navigator.getGamepads = () => [gp];
  const ACTS = ['jump', 'attack', 'shot', 'dash', 'special', 'ultimate'];
  const rep = (code) => { const e = new KeyboardEvent('keydown', { code }); e.repeat = true; window.dispatchEvent(e); };
  window.startS('s1', 90);
  window.kd('KeyX'); window.kd('ShiftLeft'); gp.buttons[7].pressed = true; tick(2); assert.ok(input.down('attack') && input.down('dash'));
  window.tapk('Escape'); if (TOUCH_CAPABLE) pick('操作の設定');
  if (TOUCH_CAPABLE) input._touch.add('special');
  pick(HEADS.at(-1)); const v0 = values();
  for (let i = 0; i < 30; i += 1) { rep('KeyX'); rep('ShiftLeft'); tick(1); for (const a of [...ACTS, 'cancel', 'ok']) assert.ok(!input.down(a), `ポーズ中に残った：${a}`); }
  assert.equal(values(), v0); assert.ok(W().paused);
  resume();
  for (let i = 0; i < 30; i += 1) { rep('KeyX'); rep('ShiftLeft'); tick(1); for (const a of ACTS) assert.ok(!input.down(a), `遊びに持ち越した：${a}`); }
  // 離して押し直せば、効く
  window.ku('KeyX'); tick(1); window.kd('KeyX'); tick(1); assert.ok(input.pressed('attack')); window.ku('KeyX'); window.ku('ShiftLeft');
  gp.buttons[7].pressed = false; tick(2); gp.buttons[7].pressed = true; tick(1); assert.ok(input.pressed('dash')); gp.buttons[7].pressed = false; tick(1);
  if (TOUCH_CAPABLE) { input._touch.clear(); touchOpt.btns = 'full'; }
  ok('押しっぱなしを持ち越さない');

  // 4. ほかのポーズ：スペシャル3つ・試し遊び・チュートリアル・ドパとデバッグで行が増えたとき
  const once = (name) => {
    for (let i = 0; i < 600 && !W().paused; i += 1) window.tapk('Escape');
    if (TOUCH_CAPABLE) pick('操作の設定');
    const v = values(); pick(HEADS.at(-1)); assert.notEqual(values(), v, name); resume(); tick(30); assert.equal(app.sceneName, 'play', name);
  };
  for (const n of [1, 2, 3]) { await window.startSpecial(true, 30, n); once(`スペシャル${n}`); }
  let left = 0;
  app.go('play', { level: (await import('/src/levels.js')).stageLevel(STAGES[0].id), from: 'editor', onExit: () => { left += 1; app.go('title'); } }); once('試し遊び');
  window.tapk('Escape'); pick('エディタへ戻る'); assert.equal(left, 1);
  // チュートリアル：札は画面の部品なので、書いた文を覚える代用品を渡す。ポーズを抜けたら、押す物の名前が替わっていること
  const card = () => { const el = make(), kids = {}; el.querySelector = (q) => (kids[q] ||= Object.assign(make(), { querySelector: () => make() })); el.contains = () => false; cards.push(el); return el; };
  const make = document.createElement, cards = [];
  document.createElement = (t) => (t === 'div' ? card() : make(t));
  settings(); pick('操作のおけいこ'); document.createElement = make;
  const say = () => cards.find((c) => c.id === 'tut').querySelector('.tut-body').innerHTML;
  if (TOUCH_CAPABLE) touchOpt.btns = 'full'; else mouseOpt.mode = 'off';
  W().tutorial.goto('shot'); tick(5); const say0 = say(); assert.match(say0, TOUCH_CAPABLE ? />弾</ : />C</);
  once('チュートリアル'); assert.equal(W().tutorial.lesson, 'shot');
  assert.match(say(), TOUCH_CAPABLE ? />攻<.*長押し/ : />右クリック</); assert.notEqual(say(), say0);
  dopaOpt.on = true; debug.show(true); window.startS('s1', 5); window.tapk('Escape');
  assert.equal(labels().length, 9); for (let i = 0; i < 9; i += 1) { window.tapk('ArrowDown'); const m = window.__menu; assert.ok(m.index >= m.scroll && m.index < m.scroll + m.maxRows); }
  debug.show(false); dopaOpt.on = false; resume();
  ok('スペシャル・試し遊び・チュートリアル');
  assert.deepEqual(errors, []);
  console.log('ぜんぶ ok');
}
