// ゲームパッドの案内（おけいこの札・つないだ瞬間のひとこと・ホームの知らせ）の、本物のゲームを通した点検。画面は出さない。
// tools/pad.test.mjs が、PC とタッチ（--touch）の両方で呼ぶ。単独なら：node tools/headless-duel.mjs --run tools/pad-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { TOUCH_CAPABLE } = await import('/src/input.js');
  const { tutorialParams } = await import('/src/tutorial.js');
  const { tutorialFlag } = await import('/src/tutorial-flag.js');
  const { padOpt } = await import('/src/pad.js');
  const { save } = await import('/src/save.js');
  const { assets } = await import('/src/assets.js');
  const { CHARACTERS } = await import('/src/characters.js');
  const { bubbleAt, BUBBLE } = await import('/src/home.js');
  const { createPadNotice, PAD_NOTICE } = await import('/src/pad-notice.js');
  const app = window.__app, tick = window.__tick;
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  const ok = (name) => console.log(`ok ${name}`);
  const KEY = 'zannenin-action-pad-told', told = () => localStorage.getItem(KEY);
  // 見本のパッド。つないでも、ボタンを1つ押すまでは、ブラウザは教えない
  const gp = { id: '見本', buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] };
  let on = false; navigator.getGamepads = () => (on ? [gp] : [null, null]);
  const press = (i, after = 1) => { on = true; gp.buttons[i].pressed = true; tick(2); gp.buttons[i].pressed = false; tick(after); };
  const tut = () => app.scene.world.tutorial, st = () => tut().state;
  // 手引きの札（DOM）の代用品：中に書かれた文だけを持つ
  const make = document.createElement; let root = null;
  const card = () => { const el = make(), kids = {}; el.querySelector = (q) => (kids[q] ||= Object.assign(make(), { querySelector: () => make() })); el.contains = () => false; root = el; return el; };
  const enter = () => { on = false; document.createElement = (t) => (t === 'div' ? card() : make(t)); app.go('play', tutorialParams(app, { first: true })); document.createElement = make; tick(5); };
  const say = (q) => root.querySelector(q).innerHTML;
  const home = () => { on = false; app.go('home'); tick(5); };
  const notice = () => app.padNotice.shown;

  // 1. パッドが無ければ、何も起きない（印も書かない）
  home(); tick(600); assert.ok(!notice()); assert.equal(told(), null);
  enter(); tick(300); assert.equal(st().dev, 'key'); assert.equal(st().stat.praise, 0); assert.ok(!st().padSeen);
  assert.match(say('.tut-acts'), /ゲームパッド.*1回.*パッドの割り当て/, '「操作をえらぶ」の札に、案内が無い'); ok('無ければ、案内だけ');

  // 2. おけいこの途中で、はじめて押す：案内がパッドの名前に替わり、1度だけ ほめる
  tut().goto('attack'); tick(5); assert.match(say('.tut-body'), TOUCH_CAPABLE ? />攻</ : />X</); press(8); // 8＝どの動作にも割り当てていないボタン
  assert.equal(st().dev, 'pad'); assert.ok(st().padT > 0); assert.equal(st().stat.praise, 88);
  assert.match(say('.tut-body'), />X（左）</, '案内が、パッドの名前に替わらない');
  assert.equal(st().L.id, 'attack', '課は進まない'); assert.equal(st().count, 0);
  tick(300); assert.ok(st().padT <= 0);
  if (TOUCH_CAPABLE) { app.input._touch.add('left'); tick(1); app.input._touch.delete('left'); } else window.tapk('ArrowLeft');
  assert.equal(st().dev, 'key', '持ちかえると、案内も戻る'); assert.doesNotMatch(say('.tut-body'), /X（左）/);
  press(8); assert.equal(st().dev, 'pad'); assert.ok(st().padT <= 0, '2度めは、ほめない'); assert.equal(st().stat.praise, 88);
  assert.ok(!notice(), 'おけいこの間は、外の知らせを出さない'); ok('つないだ瞬間のひとこと');
  // 「できた！」の大きな字の間に つないだら、消えるまで待って出す
  enter(); tut().goto('stand'); for (let i = 0; i < 400 && st().phase !== 'done'; i += 1) tick(1);
  assert.equal(st().phase, 'done'); press(8); const t0 = st().padT; tick(30); assert.equal(st().padT, t0); ok('大きな字に重ねない');
  // ポーズのボタンは、「これで はじめる」の決定になる（前からの決まり）
  enter(); assert.equal(st().phase, 'pick'); press(9, 2); assert.equal(st().L.id, 'stand'); ok('パッドだけで始められる');

  // 3. ホームの知らせ：ほかの画面で押しても、ホームに来るまで待つ。読めるだけの間が過ぎたら、二度と出さない
  assert.equal(told(), null); window.startS('s1', 60); press(8, 200); assert.ok(!notice(), 'ステージの途中に出た'); assert.equal(told(), null);
  home(); assert.ok(notice()); tick(30); app.go('dex'); tick(5); assert.ok(!notice()); assert.equal(told(), null);
  home(); tick(5); assert.ok(notice(), '読む前に離れたら、もう一度');
  app.go('home', { open: 'settings' }); tick(5); assert.ok(!notice(), '設定に重なる'); window.tapk('Escape'); tick(5); assert.ok(notice());
  const cur = app.scene.cur; window.tapk('ArrowLeft'); assert.notEqual(app.scene.cur, cur, '知らせの間も、カーソルは動く');
  tick(Math.round(PAD_NOTICE.read * 60) + 10); assert.equal(told(), '1'); assert.ok(notice());
  tick(Math.round(PAD_NOTICE.life * 60)); assert.ok(!notice()); press(8, 30); assert.ok(!notice()); home(); press(8, 30); assert.ok(!notice()); ok('ホームの知らせは1回だけ');

  // 4. 印は、記録にも、記録の引っこしにも入らない。おけいこの済みの印も動かさない
  const text = save.exportText(); assert.ok(!Buffer.from(text.replace(/^ZANACT1:/, ''), 'base64').toString('utf8').includes('pad-told'));
  save.reset(); assert.equal(told(), '1'); assert.equal(tutorialFlag.how, 'skip'); ok('印の置き場');

  // 5. つぎに開いたとき（作り直して読み直す）：見た人・割り当てを変えた人には、出さない。保存できないブラウザでも落ちない
  const again = () => { const n = createPadNotice(app); app.input.padHeld = [8]; n.update(1 / 60, false); n.update(1 / 60, false); app.input.padHeld = []; return n.shown; };
  home(); assert.ok(!again()); localStorage.removeItem(KEY); assert.ok(again());
  padOpt.set('jump', 0, 10); assert.ok(!again()); assert.equal(told(), '1'); padOpt.reset(); localStorage.removeItem(KEY);
  const real = globalThis.localStorage; globalThis.localStorage = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() {} };
  assert.ok(again()); globalThis.localStorage = real; ok('つぎに開いたとき');

  // 6. 知らせは、どのキャラの吹き出しにも、ホームの押せる物にも重ならない
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, box = PAD_NOTICE.box;
  for (const c of CHARACTERS) { await assets.loadChar(c.key); const p = bubbleAt(c, assets.sheet(`${c.key}p-idle`)); assert.ok(!hit(box, { ...p, w: BUBBLE.w, h: BUBBLE.h }), `${c.id} の吹き出しに重なる（下のはし ${p.y + BUBBLE.h}）`); }
  for (const i of app.scene.items) assert.ok(!hit(box, i), `${i.key} に重なる`);
  ok('ほかの物に重ならない');

  assert.deepEqual(errors, []);
  console.log('ぜんぶ ok');
}
