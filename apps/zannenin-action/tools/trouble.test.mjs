// 遊んでいる途中のエラーの集め口（README「遊んでいる途中のエラー」）の検査。ブラウザなし。知らせの画面と立て直しは tools/trouble-view.test.mjs
//   知らせる線（1回きりでは知らせない・続いたら知らせる）、報告の文から個人の物が消えるか、手に入れた分の持ち帰り、端末の種類
// 使い方：node --test tools/trouble.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { trouble, LIMIT, clean, places, reportText } from '../src/trouble.js';

let now = 0, raised = [];
function fresh() { trouble.reset(); now = 1000; raised = []; trouble.now = () => now; trouble.onRaise = (w) => raised.push(w); trouble.facts = () => []; trouble.hide = () => []; }
// n コマ進める。bad(i)：そのコマでエラーを起こすか
function run(n, bad, { ms = 1000 / 60, calm = false } = {}) { for (let i = 0; i < n; i += 1) { now += ms; trouble.tick(); if (bad(i)) trouble.loop('play を進める', new Error('だめ'), calm); } }

test('1回きり・続かないエラーでは知らせない。続いたら1回だけ知らせる', () => {
  fresh(); run(600, (i) => i === 5); assert.deepEqual(raised, []); assert.equal(trouble.total, 1);
  fresh(); run(600, (i) => i < LIMIT.frames - 1); assert.deepEqual(raised, [], '線の手前で知らせた');
  fresh(); run(LIMIT.frames, () => true); assert.deepEqual(raised, ['loop']);
  fresh(); run(600, (i) => i % 60 === 0); assert.deepEqual(raised, [], '1秒に1回の物で知らせた');
  fresh(); run(60, (i) => i % 2 === 0); assert.equal(raised[0], 'loop', '144Hz の画面（進めるコマが飛び飛び）で、知らせない');
  fresh(); run(LIMIT.frames, () => true, { ms: 400 }); assert.deepEqual(raised, ['loop'], '重い端末（1秒に2〜3コマ）で、知らせない');
  // 1コマに何度起きても、1回に数える（重い端末は、1コマに4回まで進める）
  fresh(); for (let i = 0; i < LIMIT.frames - 1; i += 1) { now += 60; trouble.tick(); for (let k = 0; k < 4; k += 1) trouble.loop('x', new Error('だめ')); } assert.deepEqual(raised, []);
});

test('メニューで押すたびに落ちるとき・キーを受ける所・画面を開けないとき', () => {
  fresh(); run(300, (i) => i % 100 === 10, { calm: true }); assert.deepEqual(raised, ['menu']);
  fresh(); run(300, (i) => i % 100 === 10); assert.deepEqual(raised, [], '遊んでいる最中の、たまのエラーで知らせた');
  fresh(); run(5, () => true, { calm: true }); assert.deepEqual(raised, [], 'メニューで、続けて5コマだけの物を、3回と数えた');
  const on = {}; fresh(); trouble.listen({ addEventListener: (k, f) => { on[k] = f; } });
  const err = (file) => on.error({ filename: file, message: 'x', error: null });
  for (let i = 0; i < 9; i += 1) { err('chrome-extension://abc/x.js'); err('http://localhost/index.html'); } assert.equal(trouble.total, 0, 'ゲームの外のエラーを数えた');
  for (let i = 0; i < LIMIT.event - 1; i += 1) err('http://localhost/src/input.js'); assert.deepEqual(raised, []); err('http://localhost/src-0123456789/input.js'); assert.deepEqual(raised, ['event']);
  // 待っている処理は、覚えるだけ
  for (let i = 0; i < 50; i += 1) on.unhandledrejection({ reason: new Error('音') }); assert.deepEqual(raised, ['event']);
  // 画面を開けない：1回で知らせ、外側の受け口へ上がってきても、2度数えない
  fresh(); const e = new Error('開けない'); trouble.stop('play を開く', e); trouble.loop('home を進める', e); on.error({ filename: 'http://localhost/src/a.js', error: e }); assert.deepEqual([raised, trouble.total], [['stop'], 1]);
  // 「このまま 続ける」のあとは、しばらく黙る。画面を開けないときだけは、知らせる
  trouble.mute(); raised = []; run(300, () => true); assert.deepEqual(raised, []); trouble.stop('a', new Error('b')); assert.deepEqual(raised, ['stop']); now += LIMIT.mute; run(60, () => true); assert.ok(raised.includes('loop'));
  // Error でない物を投げられても、落ちない
  for (const x of [null, undefined, '文字', 0, {}, Object.create(null)]) { try { trouble.note('x', x); } catch (z) { assert.fail(`${typeof x}：${z.message}`); } }
});

test('報告の文：個人が分かる物・自作ステージの中身が消える。要る所は残る', () => {
  const parse = (s) => { try { JSON.parse(s); } catch (e) { return e.message; } return ''; };
  for (const [name, s] of Object.entries({ メール: 'login taro.yamada@example.com failed', 引用: 'だめ「たろうの家」', 番号: 'users/Ab3dEf6hIj9kLm2nOp5qRs8tUv1w denied', 共有: 'https://example.com/game/#lv=2.AbCdEfGhIjKl0123', 場所: 'C:\\Users\\taro\\x.js と /Users/taro/x', JSON1: parse('たろう'), JSON2: parse('{"name":"taro"'), JSON3: parse('taro'), JSON4: parse('{"title":"taroの家", x') })) {
    const c = clean(s); assert.ok(!/たろう|taro|example|Ab3d|AbCd/i.test(c), `${name}：${c}`);
  }
  assert.equal(clean("TypeError: Cannot read properties of undefined (reading 'hp')"), "TypeError: Cannot read properties of undefined (reading 'hp')");
  assert.equal(clean('読めない assets/sprites/niku/p-run.webp'), '読めない assets/sprites/niku/p-run.webp');
  assert.equal(clean('たろう が だめ', ['たろう']), '… が だめ');
  const chrome = 'TypeError: x\n    at step (https://a.example/g/src-0123abcdef/play/combat.js:12:5)\n    at async Object.update (https://a.example/g/src-0123abcdef/play.js:500:9)\n    at https://a.example/g/src/main.js:3:1', safari = 'step@https://a.example/g/src-0123abcdef/play/combat.js:12:5\nhttps://a.example/g/src/main.js:3:1';
  assert.deepEqual(places(chrome), ['play/combat.js:12(step)', 'play.js:500(Object.update)', 'main.js:3']); assert.deepEqual(places(safari), ['play/combat.js:12(step)', 'main.js:3']);
  // 項目の1つがこわれていても、ほかは出る。送る先が無ければ、どこへも渡さない
  fresh(); trouble.facts = () => [['a', '版', () => '1.2.3'], ['b', '数', () => { throw new Error('x'); }], ['c', '印', () => '']]; trouble.visit('title'); trouble.note('音', new Error('だめ')); trouble.note('音', new Error('だめ'));
  const r = trouble.report('loop'), text = reportText(r); assert.deepEqual(r.items, { a: '1.2.3', b: '（読めない）' }); assert.match(text, /版：1\.2\.3\n数：（読めない）\n画面の順：title\nエラー：2回/); assert.match(text, /1\. \[音\] Error: だめ（2回/);
  assert.equal(trouble.sender, null);
  // 覚える種類には上限がある。続いている物は、1回きりの物に押し出されない
  fresh(); for (let i = 0; i < 9; i += 1) trouble.note('続く', new Error('つづく')); for (let i = 0; i < 60; i += 1) trouble.note(`所${i}`, new Error('ほか')); assert.ok(trouble.list.length <= 12); assert.ok(trouble.list.some((x) => x.where === '続く' && x.n === 9));
});

test('手に入れた分は持ち帰る。数がこわれていたら、話に入る前へ戻す', async () => {
  const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
  const { save } = await import('../src/save.js');
  save.data = {}; save.data.coins = 100; save.tripStart(); save.data.coins += 7; assert.equal(save.tripRescue(), true); save.store(); assert.equal(JSON.parse(store.get('zanact.save.v1')).coins, 107); assert.equal(save.tripRescue(), false);
  for (const bad of [NaN, Infinity, undefined, -5]) { save.data = {}; save.data.coins = 100; save.tripStart(); save.data.coins = bad; assert.equal(save.tripRescue(), false); assert.equal(save.data.coins, 100, String(bad)); assert.equal(save.tripGain(), null); }
  delete globalThis.localStorage;
});

test('報告の項目：端末の種類は、大きな番号まで', async () => {
  const { device } = await import('../src/trouble-facts.js');
  const chrome = 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AB12) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.39 Mobile Safari/537.36', iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  assert.equal(device(chrome), 'Android 14／Chrome 131'); assert.equal(device(iphone), 'iPhone 18／Safari 18'); assert.equal(device('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605', 5), 'iPad／Safari 18'); assert.equal(device(''), 'ほか／ほか');
});
