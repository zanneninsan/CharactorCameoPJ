// 絵が読めないときの、本物のゲームを通した点検。画面は出さない（README「読み込みの失敗」）。tools/boot.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --fail "\.(png|jpg|webp)$" --run tools/boot-play.mjs [--skip]
//   付けなければ：待ちの画面 → 戻る → もう一度 → そろって先へ進む
//   --skip：絵が1枚も無いまま「このまま 進む」を選び、話・ボス・小話・ガチャなどを回す（止まらない・エラーが出ない）
import assert from 'node:assert/strict';

export default async function run(errors) {
  const app = window.__app, tick = window.__tick, W = window.W, wait = app.scenes.wait;
  const ok = (name) => console.log(`ok ${name}`);
  const rest = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, what, max = 1500) => { for (let i = 0; i < max && !fn(); i += 1) { tick(1); await rest(10); } assert.ok(fn(), what); };
  const pick = (head) => { wait.menu.index = wait.menu.items.findIndex((r) => r.label.startsWith(head)); assert.ok(wait.menu.index >= 0, head); window.tapk('Enter'); };
  const { assets } = await import('/src/assets.js');

  assert.equal(app.sceneName, 'title'); // 絵が無くても、題名は出る
  tick(30);
  app.go('chars');
  assert.equal(app.sceneName, 'wait');
  assert.equal(app.heavyReady, false);
  await until(() => wait.menu, '聞く画面が出ない');
  assert.ok(app.heavyFailed && !assets.ready);
  ok('やり直しても読めないと、もう一度読むか聞く');

  if (!process.argv.includes('--skip')) {
    window.tapk('Escape');
    assert.equal(app.sceneName, 'home');
    app.go('chars');
    assert.equal(app.heavyFailed, false); assert.equal(wait.menu, null); // 入り直すと、聞く前に、まず読む
    await until(() => wait.menu, '2度目の聞く画面が出ない');
    ok('戻って入り直すと、まずもう一度読む');
    window.__fail = null;
    pick('もう一度');
    await until(() => app.sceneName === 'chars', '読めたのに、先へ進まない');
    assert.ok(app.heavyReady && assets.ready && assets.sheet('p-run') && assets.img('title-kv'));
    ok('読めたら、行こうとしていた画面へ進む');
    assert.deepEqual(errors, []);
    return;
  }

  pick('このまま');
  await until(() => app.sceneName === 'chars', '進まない');
  assert.ok(!assets.sheet('p-run'));
  tick(60);
  ok('欠けたまま進める');
  const calm = (name) => { assert.deepEqual(errors.splice(0), [], name); ok(name); };
  const { storyParams, SPECIAL } = await import('/src/debug-menu.js');
  const { STAGES } = await import('/src/levels.js');
  const { bossSpot } = await import('/src/debug.js');
  const { TRICKS, trickParams } = await import('/src/trick-levels.js');
  const { PRIZES } = await import('/src/gacha-prizes.js');
  const { save } = await import('/src/save.js');
  const home = () => app.go('home');
  const act = () => { for (const k of ['ArrowRight', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'Space']) { window.tapk(k); tick(20); } };
  const play = (p) => { app.go('play', { ...p, debug: true, skipOpening: true }); assert.equal(app.sceneName, 'play'); tick(60); act(); };
  for (const s of STAGES) {
    play(storyParams(s.id, home));
    const b = bossSpot(W().level);
    if (b) { window.warp(b.x, b.y + 1); tick(400); act(); tick(200); }
  }
  calm('話とボス');
  for (const k of [1, 2]) { play(SPECIAL[k].params(home)); tick(600); act(); }
  for (const t of TRICKS) play(trickParams(t, home));
  calm('スペシャルとからくり');
  for (const id of ['s1', 's19']) { app.go('prologue', { stageId: id, onExit: home }); tick(900); }
  app.go('ending', { back: 'home', keep: false }); tick(1200); window.tapk('Escape'); tick(300);
  app.go('doctor', { keep: false, onExit: home }); tick(900);
  calm('小話・エンディング・博士');
  for (const p of PRIZES) save.data.gacha.got[p.id] = 1;
  let next = 0;
  for (const p of [...new Map(PRIZES.map((x) => [`${x.type}${x.r}`, x])).values()]) {
    app.go('gacha', { results: [{ id: p.id, isNew: true, dup: false, coins: 0 }], next: () => { next += 1; home(); } });
    for (let i = 0; i < 40 && app.sceneName === 'gacha'; i += 1) { tick(60); if (app.sceneName === 'gacha') window.tapk('Enter'); }
    assert.equal(app.sceneName, 'home', `ガチャが止まる：${p.id}`);
  }
  assert.ok(next > 0);
  for (const name of ['home', 'gachalist', 'gachabox', 'dex', 'medals', 'shop', 'coinshop', 'select', 'challenge', 'tricks', 'userlevels']) { app.go(name, {}); assert.equal(app.sceneName, name); tick(60); window.tapk('Enter'); tick(60); }
  calm('ガチャと、ほかの画面');
}
