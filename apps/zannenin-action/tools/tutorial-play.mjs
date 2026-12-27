// 操作のおけいこ（src/tutorial.js）の的を、全キャラ・色ちがいが、求められた操作で割れるかの点検。本物のゲームを通す（画面は出さない）。tools/tutorial.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --touch --run tools/tutorial-play.mjs
//   キャラは CHARACTERS から取るので、足したキャラは自動で入る。
//   的の高さは、手引きの札の下端で変わる（札が大きいスマホの横持ちほど、低い）。ここでは札の代わりに、下端だけを決められる箱を置く。
//   1. 段ごと：玉を取る段と的の段を、tools/tutorial-run.js の手順（決まった操作）で終えられる
//   2. 「上」の的：真下から多少ずれて立っても、上へ撃てば割れる（ボタン6つと、「攻」を長押しする3つの形、弾の2種類で）
import assert from 'node:assert/strict';

const CARDS = [0, 460];   // 札の下端（720 の座標）。0：札が的にかからない　460：的が、下げられるだけ下がる
// 「上」の的を撃つときの立ち方 [的からのずれ, 向き]（世界の座標）。手前で的を向いて止まった・通りすぎて、的に背を向けた。
// 0.25.1 までは、どちらも割れないキャラがいた（ほぼ真下の、幅80ほどでしか割れなかった）
const STAND = [[0, 1], [-90, 1], [90, -1], [25, 1], [-25, -1]];
const NEXT = { jump: 'crouch', air: 'dup', dup: 'akick', akick: 'sweep', sweep: 'slide', slide: 'shot', shot: 'aim', aim: 'stand2', special: 'ultimate', ultimate: 'pause' };

export default async function run(errors) {
  const app = window.__app, tick = window.__tick;
  const { CHARACTERS, setChar, setColor, colorsOf } = await import('/src/characters.js'), { assets } = await import('/src/assets.js');
  const { tutorialParams } = await import('/src/tutorial.js'), { input, touchOpt } = await import('/src/input.js');
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  let bottom = 0;
  const make = document.createElement;
  const box = () => Object.assign(make('div'), { querySelector: () => box(), offsetHeight: 10, getBoundingClientRect: () => ({ left: 0, top: 0, right: 1280, width: 1280, height: bottom, bottom }) });
  document.createElement = (t) => (t === 'div' ? box() : make(t));
  await import('/tools/tutorial-run.js');
  window.__freeze = true;

  const bad = [];
  let runs = 0;
  for (const c of CHARACTERS) for (const col of [null, ...colorsOf(c)]) {
    await assets.loadChar(c.key); setChar(c.id);
    if (col) { col.need = 0; await assets.loadSkin(col.key, c.key); }
    setColor(c, col ? col.id : '');
    const who = col ? `${c.id}（${col.id}）` : c.id;
    for (bottom of CARDS) {
      touchOpt.btns = 'full';
      app.go('play', tutorialParams(app, {})); tick(30);
      const w = app.scene.world, p = w.player, t = w.tutorial;
      assert.equal(p.char.id, c.id, `${who}：選んだキャラで始まっていない`); assert.equal(p.char.colorId || null, col ? col.id : null, `${who}：色がちがう`);
      for (const [id, next] of Object.entries(NEXT)) {
        runs += 1; t.goto(id);
        const r = window.tutRun(next);
        if (/✗|ERR/.test(r)) bad.push(`${who}・札${bottom}：${r}`);
      }
      const up = (btns, ammo, dx, facing) => {
        t.goto('aim'); tick(20);
        const e = w.enemies.find((q) => q.tut && !q.dead), few = btns !== 'full', key = few ? 'attack' : 'shot';
        assert.equal(e.label, '上'); w.shots.length = 0;
        Object.assign(p, { x: e.x + dx, vx: 0, facing, ammo, shotCd: 0 }); tick(2);
        input._stick = new Set(['up']); tick(3); input._touch.add(key); input._touchLatch.add(key);
        tick(few ? 40 : 3); input._touch.clear(); tick(25); input._stick = new Set(); tick(10);
        return e.dead;
      };
      for (const btns of ['full', 'compact']) for (const ammo of [0, 9]) {
        touchOpt.btns = btns;
        for (const [dx, facing] of STAND) { runs += 1; if (!up(btns, ammo, dx, facing)) bad.push(`${who}・札${bottom}：「上」の的が割れない（ずれ ${dx}、向き ${facing}、ボタン ${btns}、弾${ammo ? 2 : 1}）`); }
      }
    }
    setColor(c, '');
  }
  assert.deepEqual(bad, []);
  app.go('title'); tick(1); assert.deepEqual(errors, []);
  console.log(`おけいこの的：${CHARACTERS.length}人・${runs}通り、すべて通った`);
}
