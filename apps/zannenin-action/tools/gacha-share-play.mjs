// ガチャの、引いた物を見せる画面（src/gacha-scene.js の gacha）の「シェア」の、本物のゲームを通した点検。画面は出さない。共有シートと別タブは偽物（外へは何も出さない）。
// tools/share.test.mjs が呼ぶ。単独なら：node tools/headless-duel.mjs --run tools/gacha-share-play.mjs
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { SHARE_BTN } = await import('/src/gacha-scene.js');
  const { goResult } = await import('/src/gacha.js');
  const { NAV } = await import('/src/ui.js');
  const app = window.__app, sc = app.scenes.gacha, p = app.pointer, h = SHARE_BTN.hit;
  const tick = (n = 1) => window.__tick(n), rest = () => new Promise((r) => { setTimeout(r, 20); });
  const tap = (x, y) => { Object.assign(p, { x, y, clicked: true, moved: true, down: false }); tick(1); };
  const ok = (name) => { assert.deepEqual(errors.splice(0), [], name); console.log(`ok ${name}`); };
  for (let i = 0; i < 600 && !app.heavyReady; i += 1) await new Promise((r) => { setTimeout(r, 10); });
  // 渡す物の中身は share.test.mjs が見るので、ここでは、作る・開くの呼ばれ方だけを数える
  let next = 0, starts = 0, made = []; const start = sc.share.start, prep = sc.share.prepareGacha;
  sc.share.prepareGacha = (l) => { made.push(l.length); }; sc.share.start = () => { starts += 1; };
  const open = (ids, o = {}) => { next = 0; starts = 0; made = []; app.go('gacha', { results: ids.map((id) => ({ id, isNew: true, dup: false, coins: 0 })), next: () => { next += 1; }, ...o }); };
  const shown = () => { for (let i = 0; i < 1200 && !sc.canShare; i += 1) tick(1); assert.ok(sc.canShare, 'シェアが出ない'); tick(30); };
  const TEN = ['zannenin-title-kv', 'upa-cutin-tea', ...Array(8).fill('bg-harbor')];

  // 押せる大きさと場所。まとめて引いたときの1枚目の札（左上は 138, 114。「はじめて」の札は 133, 109）に掛からない
  assert.ok(h.w >= NAV && h.h >= NAV && h.x >= 0 && h.y >= 0 && h.x + h.w <= 132 && h.y + h.h <= 108); ok('大きさ');

  // その場で・まとめて・演出なし・演出ありの、どれでも出る。画像は、出そろったときに1回だけ作る
  for (const ids of [['zannenin-title-kv'], TEN]) for (const fast of [true, false]) {
    open(ids, { fast }); tick(1); assert.equal(sc.canShare, false, '出そろう前から出ている'); shown(); assert.deepEqual(made, [ids.length]);
    tap(h.x + h.w / 2, h.y + h.h / 2); assert.equal(starts, 1); assert.equal(next, 0, 'シェアを押したら、画面が進んだ');
    tap(h.x + h.w / 2, h.y + h.h / 2); assert.equal(starts, 1, '続けて押したら、もう1つ開く'); assert.equal(next, 0);
    tick(30); window.tapk('KeyV'); assert.equal(starts, 2, '必殺技のボタンで開かない'); assert.equal(next, 0);
    tick(30); tap(640, 300); assert.equal(next, 1, 'ほかの所を押しても、進まない'); assert.equal(starts, 2);
  }
  ok('どの引き方でも');

  // メニューの間は、うしろが進まない。閉じた一押しでも進まない
  sc.share.prepareGacha = prep; sc.share.start = start;
  open(['bg-harbor'], { fast: true }); shown(); await rest(); assert.equal(sc.touchHide(), 'cine');
  sc.share.start(); assert.ok(sc.share.open, 'メニューが開かない'); assert.equal(sc.touchHide(), '', 'メニューの間、スティックとボタンが出ない');
  tick(60); assert.equal(next, 0); window.tapk('Escape'); assert.equal(sc.share.open, false); tick(1); assert.equal(next, 0, 'メニューを閉じたら、画面も進んだ');
  tick(60); window.tapk('Enter'); assert.equal(next, 1);
  sc.share.start(); app.go('home'); assert.equal(sc.share.open, false, '画面を離れても、メニューが残る'); ok('メニュー');

  // デバッグの、記録しない回には出さない
  open(['bg-harbor'], { fast: true, dbg: true }); tick(300); assert.equal(sc.canShare, false); window.tapk('KeyV'); assert.equal(sc.share.open, false);
  goResult(app, { rec: { debug: true }, gacha: { mode: 'quick', results: [{ id: 'bg-harbor', isNew: true, dup: false, coins: 0 }] } }); tick(300); assert.equal(sc.canShare, false);
  goResult(app, { rec: {}, gacha: { mode: 'quick', results: [{ id: 'bg-harbor', isNew: true, dup: false, coins: 0 }] } }); shown(); app.go('home');
  ok('デバッグの回');
}
