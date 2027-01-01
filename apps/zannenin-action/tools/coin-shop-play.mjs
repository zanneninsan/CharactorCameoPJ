// コインショップの画面を、本物のゲームで通す（画面は出さない）。tools/coin-shop.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/coin-shop-play.mjs [--touch]
// 見る事：ホームから入る→もらう→金貨が減って記録される→プロフィールで選べる→もどる／連打で2回もらわない／足りない・持っている物はもらえない／指は2回目で決まる／押せる大きさ（88）と重なり／ダイアログを呼ばない
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { save } = await import('/src/save.js'), { whyNot } = await import('/src/coin-shop.js'), { ownedIcons } = await import('/src/icons.js');
  const { TOUCH_CAPABLE } = await import('/src/input.js'), { tutorialFlag } = await import('/src/tutorial-flag.js');
  const app = window.__app, tick = window.__tick, tapk = window.tapk, ok = (name) => console.log(`ok ${name}`);
  const S = app.scenes.coinshop; tutorialFlag.mark('skip');
  for (const k of ['confirm', 'alert', 'prompt']) window[k] = () => { throw new Error(`${k} を呼んだ`); };
  const sfx = []; const was = app.audio.sfx; app.audio.sfx = (n, ...a) => { sfx.push(n); return was.call(app.audio, n, ...a); };
  // 画面の部品の代わり（headless-duel.mjs）は、イベントを受けない。この画面が付ける受け口だけを、ここで受ける
  const hear = {}; app.canvas.addEventListener = (n, f) => { (hear[n] ??= new Set()).add(f); }; app.canvas.removeEventListener = (n, f) => { hear[n]?.delete(f); };
  const send = (type, x, y, pointerType) => {
    const e = Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: 1, button: 0, pointerType }); window.dispatchEvent(e);
    if (type === 'pointermove') Object.assign(app.pointer, { x, y, moved: true });
    if (type === 'pointerdown') { for (const f of hear.pointerdown || []) f(e); Object.assign(app.pointer, { x, y, clicked: true, down: true }); }
  };
  const press = (q, type = 'touch') => { const x = q.x + q.w / 2, y = q.y + q.h / 2; send('pointerdown', x, y, type); tick(1); send('pointerup', x, y, type); tick(1); };
  const texts = () => { const out = [], keep = {}; app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s) => out.push(String(s)) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 12 }) : () => ({ addColorStop() {} })) })); return out; };
  const cell = (id) => S.cells.find((c) => c.id === id), disk = () => { const d = save.data; return [d.coins, d.gacha.tickets, Object.keys(d.gacha.bought).length]; };
  const enter = (coins, tickets = 0) => { save.data.coins = coins; save.data.gacha = { ...save.data.gacha, tickets, got: {}, bought: {} }; app.go('home', { at: 'coinshop' }); tick(40); app.go('coinshop'); tick(40); sfx.length = 0; };
  const go = (id) => { for (let i = 0; i < 40 && S.cells[S.cur]?.id !== id; i += 1) { const to = S.cells.findIndex((c) => c.id === id), a = S.cur < 0 ? 0 : S.cur; tapk(S.cur < 0 ? 'ArrowUp' : Math.floor(to / 5) > Math.floor(a / 5) ? 'ArrowDown' : Math.floor(to / 5) < Math.floor(a / 5) ? 'ArrowUp' : to > a ? 'ArrowRight' : 'ArrowLeft'); } assert.equal(S.cells[S.cur].id, id); };
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));

  // 1. ホームから、キーで：チケットをもらう
  save.data.coins = 4000; app.go('home', { at: 'coinshop' }); tick(60); assert.equal(app.scene.cur, 'coinshop'); tapk('Enter'); assert.equal(app.sceneName, 'coinshop'); tick(40);
  const t0 = save.data.gacha.tickets;
  tapk('Enter'); assert.equal(S.phase, 'ask'); assert.ok(texts().includes('金貨 300枚で、ガチャチケ 1枚を もらいますか'));
  tapk('Escape'); assert.equal(S.phase, 'ask', '出た直後の一押しで閉じた'); tick(30); tapk('Escape'); assert.equal(S.phase, 'list'); assert.deepEqual(disk(), [4000, t0, 0], 'やめたのに動いた');
  tapk('Enter'); tick(30); tapk('Enter'); assert.equal(S.phase, 'got'); assert.deepEqual(disk(), [3700, t0 + 1, 0]); assert.ok(sfx.includes('coin') && sfx.includes('gacha_get'), '音が無い');
  assert.ok(texts().includes('ガチャチケ 1枚を もらいました'));
  save.load(); assert.deepEqual(disk(), [3700, t0 + 1, 0], '記録されていない');
  tick(30); assert.equal(S.buttons[S.btn].label, 'つづける'); tapk('Enter'); assert.equal(S.phase, 'list'); ok('チケットをもらって、記録される');

  // 2. アイコンをもらう → プロフィールで選べる → 店では「入手ずみ」
  assert.ok(!ownedIcons().some((i) => i.id === 'foe-slime')); go('icon-foe-slime'); tapk('Enter'); tick(30); tapk('Enter'); assert.deepEqual(disk(), [2700, t0 + 1, 1]);
  tick(30); tapk('Enter'); assert.equal(S.phase, 'list'); assert.equal(cell('icon-foe-slime').why, 'have'); assert.ok(texts().includes('入手ずみ'));
  sfx.length = 0; tapk('Enter'); assert.equal(S.phase, 'list', '持っている物が、もう一度もらえる'); assert.ok(sfx.includes('ui_cancel'));
  tapk('Escape'); assert.equal(app.sceneName, 'home'); assert.equal(app.scene.cur, 'coinshop');
  app.go('profile'); tick(40); assert.ok(ownedIcons().some((i) => i.id === 'foe-slime')); app.go('home'); ok('アイコンをもらって、プロフィールで選べる');

  // 3. 連打：何十回押しても、手を止めないかぎり、1回ももらわない。もらったあとの連打でも、2回目が走らない
  enter(100000); tapk('Enter'); for (let i = 0; i < 60; i += 1) { tapk('Enter'); tick(3); } assert.equal(S.phase, 'ask'); assert.deepEqual(disk(), [100000, 0, 0], '連打で、もらった');
  tick(30); for (let i = 0; i < 60; i += 1) { tapk('Enter'); tick(3); } assert.equal(S.phase, 'got'); assert.deepEqual(disk(), [99700, 1, 0], '連打で、2回もらった'); ok('連打で、2回もらわない');

  // 4. 足りないとき：確かめの札が出ない。お代の字は、赤
  enter(299); tapk('Enter'); assert.equal(S.phase, 'list'); assert.ok(texts().includes('金貨が あと 1枚 足りません。')); assert.deepEqual(disk(), [299, 0, 0]); assert.ok(S.cells.every((c) => c.why === 'short'));
  // 札を出している間に、別の所で使って足りなくなった：もらえず、一覧へ戻る
  enter(300); tapk('Enter'); assert.equal(S.phase, 'ask'); save.data.coins = 0; tick(30); tapk('Enter'); assert.equal(S.phase, 'list'); assert.deepEqual(disk(), [0, 0, 0]); ok('足りないときは、もらえない');

  // 5. ガチャへ：もらったチケットで、そのまま引ける
  enter(2500); go('ticket-10'); tapk('Enter'); tick(30); tapk('Enter'); assert.deepEqual(disk(), [0, 10, 0]); tick(30); tapk('ArrowLeft'); assert.equal(S.buttons[S.btn].label, 'ガチャへ'); tapk('Enter'); assert.equal(app.sceneName, 'gachabox');
  assert.ok(!window.__menu.items[1].disabled, '10回まとめて引けない'); ok('ガチャへ行ける');

  // 6. キーだけで、全部の品と「もどる」に届く
  enter(0); const seen = new Set([S.cur]); for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowDown']) { tapk(k); seen.add(S.cur); }
  assert.equal(seen.size, S.cells.length + 1, `届かない品がある（${[...seen]}）`); assert.equal(S.cur, -1); tapk('ArrowUp'); assert.ok(S.cur >= 5); tapk('ArrowDown'); tapk('Enter'); assert.equal(app.sceneName, 'home');

  // 7. 指：1回目は選ぶだけ、2回目で札。札のボタンを押した指を離しても、うしろの品は選ばれない
  enter(9000); press(cell('icon-foe-octo').hit); assert.equal(S.phase, 'list'); assert.equal(S.cells[S.cur].id, 'icon-foe-octo'); assert.ok(texts().some((s) => s.startsWith('もう一度押す')));
  press(cell('icon-foe-octo').hit); assert.equal(S.phase, 'ask'); tick(30); press(S.buttons[1]); assert.equal(S.phase, 'list'); assert.deepEqual(disk(), [9000, 0, 0]); const at = S.cur; tick(5); assert.equal(S.cur, at, '離した指で、うしろの品を選んだ');
  press(cell('icon-foe-octo').hit); press(cell('icon-foe-octo').hit); assert.equal(S.phase, 'ask'); press(S.buttons[0]); assert.equal(S.phase, 'ask', '出た直後の一押しを受けた'); tick(30); press(S.buttons[0]); assert.deepEqual(disk(), [8000, 0, 1]); tick(30); press(S.buttons[0]); assert.equal(S.phase, 'list');
  if (S.okHit) { press(cell('ticket-1').hit); press(S.okHit); assert.equal(S.phase, 'ask', '右下の「決定」で、札が出ない'); tick(30); tapk('Escape'); }
  assert.equal(!!S.okHit, TOUCH_CAPABLE && !app.portrait); assert.equal(S.touchHide(), app.portrait ? '' : 'cine');
  press(S.backHit); assert.equal(app.sceneName, 'home');
  // マウス：乗せると選び、1回押すと札
  enter(9000); const m = cell('icon-item-ramen').hit; send('pointermove', m.x + 20, m.y + 20, 'mouse'); tick(1); assert.equal(S.cells[S.cur].id, 'icon-item-ramen'); press(m, 'mouse'); assert.equal(S.phase, 'ask'); tick(30); tapk('Escape'); ok('指とマウス');

  // 8. 押せる大きさと重なり
  const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, base = [...S.cells.map((c) => c.hit), S.backHit, ...(S.okHit ? [S.okHit] : [])];
  const check = (list) => list.forEach((a, i) => { assert.ok(a.w >= 88 && a.h >= 88, `小さい ${a.w}×${a.h}`); assert.ok(a.x >= 0 && a.y >= 96 && a.x + a.w <= 1280 && a.y + a.h <= 720); list.slice(i + 1).forEach((b) => assert.ok(!over(a, b), '重なる')); });
  check(base); tapk('Enter'); check(S.buttons); assert.equal(S.buttons.length, 2); tick(30); tapk('Enter'); check(S.buttons); tick(30); app.go('home');
  assert.ok(S.cells.every((c) => whyNot(c) === c.why)); for (const f of Object.values(hear)) assert.equal(f.size, 0, '出たあとも、受け口が残る'); ok('押せる大きさ');
  assert.deepEqual(errors, []); console.log('ぜんぶ ok');
}
