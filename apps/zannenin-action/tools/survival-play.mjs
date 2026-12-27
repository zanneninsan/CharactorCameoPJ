// 生き残り戦（src/survival.js・survival-show.js・play.js・records.js）の、本物のゲームを通した点検。画面は出さない。
// tools/survival.test.mjs が呼ぶ。単独なら：node tools/headless-duel.mjs --run tools/survival-play.mjs [--char erise]
//   ゴールで終わる／連打では選ばれない／延長戦へ進める／ガチャと合計は1回だけ／ゴール前にやられたら今までどおり／前の記録が減らない／デバッグは残らない
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { save, whole } = await import('/src/save.js');
  const { GOAL_WAVE, goalDone, survivalNote } = await import('/src/survival.js');
  const { survivalLevel } = await import('/src/levels.js');
  const { charById } = await import('/src/characters.js');
  const { assets } = await import('/src/assets.js');
  const { debug } = await import('/src/debug.js');
  const app = window.__app, W = window.W, tick = window.__tick;
  const at = process.argv.indexOf('--char'), char = at < 0 ? '' : process.argv[at + 1];
  for (let i = 0; i < 800 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  save.data.char = char; if (charById(char).key) assert.ok(await assets.loadChar(charById(char).key), '自機の絵を読めない');
  // 結果の画面に渡った中身を控える
  const res = app.scenes.result, enter = res.enter; let shown = null;
  res.enter = function (o) { shown = o; return enter.call(this, o); };
  const ok = (name) => console.log(`ok ${name}`);
  const until = (fn, max = 3000) => { for (let i = 0; i < max && !fn(); i += 1) tick(1); return fn(); };
  const got = () => save.data.gacha.tickets + Object.values(save.data.gacha.got).reduce((a, n) => a + n, 0);
  const count = () => ({ gacha: got(), clears: save.data.total.clears, kills: save.data.total.kills, coins: save.data.total.coins });
  const go = (o = {}) => { app.go('play', { level: survivalLevel(), from: 'survival', bgm: 'survival', skipEntry: true, onExit: () => app.go('home'), ...o }); tick(2); return W(); };
  const kill = (w) => { for (const e of [...w.enemies]) if (!e.dead) { e.veil = 0; for (let i = 0; i < 9 && !e.dead; i += 1) e.takeHit({ dmg: 1e6, kb: [0, 0], special: true }, 1); } };
  // 波を倒しながら、n 波目が出るまで進める（自機は傷を受けない）
  const reach = (w, n) => assert.ok(until(() => { w.player.inv = 9; if (w.survival.wave < n) kill(w); return w.survival.wave >= n; }, 60 * 200), `第${n}波まで進まない（${w.survival.wave}）`);
  // 殻にこもった巻き貝などは、すぐには倒れないので、倒し切るまで毎コマたたく
  const toMenu = (w) => { assert.ok(until(() => { if (!w.cleared) kill(w); w.player.inv = Math.max(w.player.inv, 9); return !!w.survival.menu; }, 900), 'ゴールのメニューが出ない'); return w.survival.menu; };
  const settle = (w) => { assert.ok(until(() => w.survival.menu.ready, 300), 'メニューを受けつけない'); return w.survival.menu.menu; };
  const die = (w) => { w.player.inv = 0; w.player.damage(1e6, null); assert.ok(w.player.dead); };
  const toResult = () => { assert.ok(until(() => { if (app.sceneName === 'gacha') { tick(60); if (app.sceneName === 'gacha') window.tapk('Enter'); } return app.sceneName === 'result'; }), `結果へ進まない（${app.sceneName}）`); };

  // 1. ゴールの波を倒し切ると終わる。区切りの波で、突破の字と差し入れ
  let w = go(), n0 = count();
  assert.equal(w.survival.wave, 0);
  for (const n of [5, 10]) {
    reach(w, n); assert.equal(w.survival.praise, null);
    w.items.length = 0;
    assert.ok(until(() => { w.player.inv = 9; if (!w.survival.praise) kill(w); return w.survival.praise; }, 600), `第${n}波の突破が出ない`);
    assert.match(w.survival.praise.big, new RegExp(`第 ${n} 波`)); assert.match(w.survival.praise.sub, new RegExp(`あと ${GOAL_WAVE - n} 波`));
    assert.ok(w.items.some((it) => it.type === 'ramen') && w.items.some((it) => it.type === 'drink'), '差し入れが無い');
    assert.equal(w.survival.banner, 0, '「第N波」の字が、突破の字をかくす'); tick(60); assert.equal(w.survival.wave, n, '突破の字のうちに、つぎの波が来た');
  }
  reach(w, GOAL_WAVE);
  for (const k of ['bigslime', 'bigocto', 'bigsnail']) assert.ok(w.enemies.some((e) => e.variant === k), `ゴールの波に ${k} がいない`);
  assert.equal(w.survival.goal, false);
  { // 1体でも残っていれば、終わらない
    const keep = w.enemies[0]; keep.hp = keep.maxHp = 1e9;
    for (const e of [...w.enemies]) if (e !== keep) for (let i = 0; i < 9 && !e.dead; i += 1) { e.veil = 0; e.takeHit({ dmg: 1e6, kb: [0, 0], special: true }, 1); }
    for (let i = 0; i < 200; i += 1) { w.player.inv = 9; tick(1); }
    assert.equal(w.survival.goal, false, '倒し切る前にゴールした'); assert.equal(w.survival.wave, GOAL_WAVE); keep.hp = 1;
  }
  const menu = toMenu(w);
  assert.equal(app.sceneName, 'play'); assert.equal(app.scene.touchHide(), '', 'メニューの間に、タッチのボタンが残る');
  assert.deepEqual(menu.menu.items.map((r) => r.label), ['ここで終える', '延長戦へ']); assert.equal(menu.menu.index, 0);
  // メニューが出た時点で、もう残っている（ここで閉じても失わない）
  const disk = () => JSON.parse(localStorage.getItem('zanact.save.v1'));
  assert.equal(save.data.cleared.survival, true); assert.equal(save.data.best.survival.wave, GOAL_WAVE); assert.ok(Object.values(disk().by).some((r) => goalDone(r)), '保存されていない');
  assert.equal(got(), n0.gacha + 1); assert.equal(save.data.total.clears, n0.clears + 1); assert.ok(save.data.medals.survive);
  ok('ゴールの波を倒し切ると終わる。突破と差し入れ');
  // 2. 戦っていたときの連打では、選ばれない。戻るキーでも選ばれない
  for (let i = 0; i < 40; i += 1) window.tapk(['KeyX', 'KeyZ', 'Enter'][i % 3], 4);
  assert.equal(app.sceneName, 'play'); assert.ok(w.survival.menu, '連打で選ばれた');
  settle(w); window.tapk('ArrowDown'); assert.equal(menu.menu.index, 1); window.tapk('KeyX'); assert.equal(menu.menu.index, 0); assert.ok(w.survival.menu);
  window.tapk('Enter'); toResult();
  let p = shown;
  assert.equal(p.stats.goal, true); assert.equal(p.stats.deaths, 0); assert.equal(p.stats.wave, GOAL_WAVE); assert.equal(p.rec.newGoal, true); assert.ok(p.rec.medals.some((m) => m.id === 'survive')); assert.ok(p.gacha);
  assert.equal(got(), n0.gacha + 1); assert.equal(save.data.total.clears, n0.clears + 1); assert.equal(save.data.total.kills, n0.kills + w.kills); assert.equal(save.data.total.coins, n0.coins + w.coinsGot);
  ok('ここで終える：結果の画面。連打では選ばれない');

  // 3. 延長戦：続きの波から始まり、やられたら結果。ガチャ・クリアの数・合計は、二重に数えない
  n0 = count(); w = go(); reach(w, GOAL_WAVE); toMenu(w); settle(w);
  window.tapk('ArrowDown'); window.tapk('Enter');
  assert.ok(w.survival.extra && !w.survival.menu && !w.cleared); assert.equal(app.sceneName, 'play');
  assert.ok(w.player.inv <= 2, `無敵が残っている（${w.player.inv}）`); assert.notEqual(w.player.state, 'win');
  const x0 = w.player.x; window.hold(['ArrowRight'], 20); assert.ok(w.player.x > x0, '動けない');
  reach(w, GOAL_WAVE + 3); assert.equal(w.survival.menu, null);
  die(w); toResult(); p = shown;
  assert.equal(p.stats.goal, true); assert.equal(p.stats.extra, true); assert.equal(p.stats.wave, GOAL_WAVE + 3); assert.ok(p.gacha);
  assert.deepEqual(count(), { gacha: n0.gacha + 1, clears: n0.clears + 1, kills: n0.kills + w.kills, coins: n0.coins + w.coinsGot });
  assert.equal(save.data.best.survival.wave, GOAL_WAVE + 3); assert.equal(save.data.cleared.survival, true); assert.match(survivalNote(save.data), /ゴール済.*第18波/);
  ok('延長戦へ進める。ガチャと合計は1回だけ');
  // 延長戦を、ポーズから終える
  n0 = count(); w = go(); reach(w, GOAL_WAVE); toMenu(w); settle(w); window.tapk('ArrowDown'); window.tapk('Enter'); tick(5);
  window.tapk('Escape'); assert.ok(w.paused);
  { const m = window.__menu, i = m.items.findIndex((r) => r.label === '延長戦を 終える'); assert.ok(i >= 0, m.items.map((r) => r.label).join()); m.index = i; window.tapk('Enter'); }
  toResult(); assert.equal(shown.stats.goal, true); assert.equal(got(), n0.gacha + 1); assert.equal(save.data.best.survival.wave, GOAL_WAVE + 3, '最高の波が減った');
  ok('延長戦を、ポーズから終える');

  // 4. ゴールの前にやられたら、今までどおり
  const best = { ...save.data.best.survival };
  n0 = count(); w = go(); reach(w, 3); die(w); toResult(); p = shown;
  assert.equal(app.sceneName, 'result'); assert.equal(p.stats.goal, false); assert.equal(p.stats.deaths, 1); assert.ok(!p.gacha);
  assert.equal(got(), n0.gacha); assert.equal(save.data.total.clears, n0.clears); assert.equal(save.data.best.survival.wave, best.wave); assert.equal(save.data.cleared.survival, true);
  delete save.data.cleared.survival; delete save.data.best.survival;
  w = go(); reach(w, GOAL_WAVE); die(w); toResult(); p = shown; // ゴールの波でやられても、ゴールではない
  assert.equal(p.stats.goal, false); assert.ok(!goalDone(save.data)); assert.equal(survivalNote(save.data), `最高 第${GOAL_WAVE}波`);
  ok('ゴールの前にやられたら、今までどおり');

  // 5. 前の記録：ゴールができる前に、先の波まで行った人は、ゴール済と見なす。ゴールしても、最高の波は減らない
  save.data.best.survival = { time: 500, maxCombo: 9, rank: 'S', wave: 24 };
  assert.ok(goalDone(save.data) && goalDone(whole(save.data)));
  w = go(); reach(w, GOAL_WAVE); toMenu(w); settle(w); window.tapk('Enter'); toResult();
  assert.equal(save.data.best.survival.wave, 24); assert.equal(save.data.best.survival.rank, 'S'); assert.equal(shown.rec.newGoal, false); assert.equal(shown.rec.newBest, false);
  ok('前の記録は減らない');

  // 6. デバッグ：ゴールの手前の波から。記録も、ガチャも残らない
  debug.show(true);
  app.go('home', { open: 'settings', at: 'デバッグ' });
  const pick = (head) => { const m = window.__menu, i = m.items.findIndex((r) => r.label.startsWith(head)); assert.ok(i >= 0, `行が無い：${head}（${m.items.map((r) => r.label).join(' / ')}）`); m.index = i; window.tapk('Enter'); };
  pick('デバッグ'); pick('行き先'); pick('生き残り戦　ゴールの手前');
  assert.equal(app.sceneName, 'play'); tick(2); w = W(); assert.ok(w.dbg, '記録しない回になっていない');
  const raw = localStorage.getItem('zanact.save.v1');
  assert.ok(until(() => w.enemies.length > 0, 400)); assert.equal(w.survival.wave, GOAL_WAVE - 1);
  reach(w, GOAL_WAVE); toMenu(w); settle(w); window.tapk('Enter'); toResult();
  assert.equal(shown.rec.debug, true); assert.equal(localStorage.getItem('zanact.save.v1'), raw, 'デバッグの回が残った');
  ok('デバッグの行き先。記録しない');
  if (errors.length) throw new Error([...new Set(errors)].slice(0, 4).join('\n'));
  console.log('生き残り戦の通し：すべて通った');
}
