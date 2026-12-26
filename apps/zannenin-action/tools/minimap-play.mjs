// 広域マップ（src/minimap.js）の、本物のゲームを通した点検。画面は出さない。tools/minimap.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ
// 単独なら：node tools/headless-duel.mjs --run tools/minimap-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { minimapOpt, hasMinimap } = await import('/src/minimap.js');
  const { STAGES, stageLevel } = await import('/src/levels.js');
  const { TRICKS, trickParams } = await import('/src/trick-levels.js');
  const { tallLevel } = await import('/tools/parts-demo.js');
  const { dopaOpt } = await import('/src/dopa.js');
  const { debug } = await import('/src/debug.js');
  const app = window.__app, W = window.W, tick = window.__tick, KEY = 'zanact.minimap';
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  const ok = (name) => console.log(`ok ${name}`);
  const labels = () => window.__menu.items.map((r) => r.label);
  const pick = (head) => { const i = labels().findIndex((l) => l.startsWith(head)); assert.ok(i >= 0, `行が無い：${head}（${labels().join(' / ')}）`); window.__menu.index = i; window.tapk('Enter'); };
  // 描いた回数を数える：small＝小さい版（濃さつき）、big＝大きい版の枠
  let small = [], big = [];
  const spy = () => {
    const m = W().map; if (!m) return;
    const draw = m.draw, drawBig = m.drawBig;
    m.draw = (g, o) => { small.push(o); draw(g, o); }; m.drawBig = (g, b) => { big.push(b); drawBig(g, b); };
  };
  const look = (n = 1) => { small = []; big = []; tick(n); return { shown: small.some((o) => !o.hide), dim: small.some((o) => o.dim), big: big.at(-1) || null }; };
  const start = (level, more = {}) => { app.go('play', { level, from: 'editor', onExit: () => app.go('title'), ...more }); spy(); tick(5); };

  // 1. 横長の話では作らない・行も出ない。からくりステージと、背の高い工房のステージでは出る
  for (const s of STAGES) { start(stageLevel(s.id)); assert.equal(W().map, null, s.id); }
  window.tapk('Escape'); assert.ok(!labels().some((l) => l.startsWith('マップ')), '出ないステージに、行がある'); window.tapk('Escape');
  for (const t of TRICKS) { app.go('play', trickParams(t, () => app.go('title'))); spy(); tick(5); assert.ok(look().shown, t.id); }
  start(tallLevel()); assert.ok(hasMinimap(W().level) && look().shown, '工房のステージ');
  ok('出すステージ');

  // 2. ポーズ：小さい版は隠れ、大きい版がメニューの行・送りの右に、画面の中に出る
  for (const dopa of [false, true]) for (const dbg of [false, true]) {
    dopaOpt.on = dopa; debug.show(dbg);
    start(tallLevel()); window.tapk('Escape'); assert.ok(W().paused);
    const v = look(); assert.ok(!v.shown && v.big, `ポーズ ドパ${dopa} デバッグ${dbg}`);
    const pl = window.__menu.place(), right = Math.max(pl.mx + pl.mw, ...window.__menu.navs(pl).map((n) => n.hit.x + n.hit.w));
    assert.ok(v.big.x > right && v.big.w >= 200 && v.big.x + v.big.w <= 1280 && v.big.h >= 200 && v.big.y + v.big.h <= 720, JSON.stringify({ right, ...v.big }));
    window.tapk('Escape'); tick(2); assert.ok(look().shown);
  }
  dopaOpt.on = false; debug.show(false);
  ok('ポーズの大きい版');

  // 3. 入り切り：ポーズと設定で同じ値。保存され、なしの間はどちらも出ない
  assert.equal(minimapOpt.on, true, 'はじめは あり');
  start(tallLevel()); window.tapk('Escape'); pick('マップ：あり'); assert.equal(minimapOpt.on, false); assert.equal(localStorage.getItem(KEY), '0'); assert.ok(labels().includes('マップ：なし'));
  window.tapk('Escape'); assert.equal(W().map.box(), null);
  app.go('title', { open: 'settings' }); assert.ok(labels().includes('マップ：なし')); pick('マップ：なし'); assert.equal(minimapOpt.on, true); assert.equal(localStorage.getItem(KEY), '1');
  ok('入り切り');

  // 設定の行：いちばん長いとき（ドパ＋デバッグ）でも、左下の権利の一言（字の上の端が y 692 あたり）に掛からない
  for (const dopa of [false, true]) for (const dbg of [false, true]) {
    dopaOpt.on = dopa; debug.show(dbg); app.go('title', { open: 'settings' }); tick(2);
    const m = window.__menu, pl = m.place(), last = pl.rect(Math.min(m.items.length, m.maxRows) - 1); // 行が多いときは送って見せるので、見えている最後の行
    assert.ok(last.y + last.h <= 690, `設定 ドパ${dopa} デバッグ${dbg}：${window.__menu.items.length}行で、下の端が ${last.y + last.h}`);
  }
  dopaOpt.on = false; debug.show(false);
  ok('設定の行');

  // 動かない物は1枚の絵にしてある：毎コマは作らない。中間地点にふれたら、1度だけ描き直す
  start(tallLevel()); look(3);
  const make = document.createElement; let made = 0;
  document.createElement = function count(...a) { made += 1; return make.apply(this, a); };
  try {
    const face = document.createElement('canvas').getContext('2d'), m = W().map, bell = W().props.find((p) => p.t === 'checkpoint'); made = 0;
    for (let i = 0; i < 30; i += 1) m.draw(face); assert.equal(made, 0, '毎コマ作っている');
    bell.on = true; for (let i = 0; i < 30; i += 1) m.draw(face); assert.equal(made, 1, '中間地点にふれても、絵が変わらない');
  } finally { document.createElement = make; }
  ok('1枚の絵');

  // 4. 操作を受けない演出の間は、隠れる（やられた・クリア）
  start(tallLevel()); assert.ok(look().shown);
  W().player.inv = 0; W().player.damage(99999, null); assert.ok(W().player.dead); assert.ok(!look().shown, 'やられた絵の上に出る');
  start(tallLevel()); W().cleared = true; assert.ok(!look().shown, 'クリアの演出に出る');
  ok('演出の間は隠れる');

  // 5. 自分・敵が下に入ったら、薄くする。離れたら戻す
  start(tallLevel()); W().enemies.length = 0;
  const b = W().map.box(), w = W(), hang = (e, x, y) => { e.x = w.camX + x / 1.3; e.y = w.camY + y / 1.3; };
  const p = w.player, keep = { x: p.x, y: p.y };
  hang(p, b.x + b.w / 2, b.y + b.h); app.scene.draw(document.createElement('canvas').getContext('2d')); assert.equal(small.at(-1).dim, true, '自分');
  Object.assign(p, keep); app.scene.draw(document.createElement('canvas').getContext('2d')); assert.equal(small.at(-1).dim, false, '離れたのに薄い');
  ok('薄くする');

  // 6. ステージの外（上へ跳び出した・穴へ落ちた）でも落ちない
  p.y = -900; tick(2); p.x = -50; app.scene.draw(document.createElement('canvas').getContext('2d'));
  app.go('title');
  assert.deepEqual(errors, []);
  ok('落ちない');
}
