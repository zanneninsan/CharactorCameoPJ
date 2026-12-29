// 生き残り戦（src/survival.js・survival-show.js・play.js・records.js）の、本物のゲームを通した点検。画面は出さない。
// tools/survival.test.mjs が呼ぶ。単独なら：node tools/headless-duel.mjs --run tools/survival-play.mjs [--char erise]
//   時間で次の波が来る／区切りの波は倒し切るまで来ない／5波ごとの確認／連打では選ばれない／延長戦へ進める
//   チケット：切り上げたときだけ、決まった枚数。やられた・ポーズでやめた・延長戦でやられたは0枚。二重にもらえない。記録と合計は1回だけ、前の記録は減らない、デバッグは残らない
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { save, whole } = await import('/src/save.js');
  const { GOAL_WAVE, FOE_MAX, EXP_RATE, COIN_RATE, SURE_TIER, leftOk, stepSure, stepTickets, waveSec, goalDone, survivalNote } = await import('/src/survival.js');
  const { prizeById } = await import('/src/gacha.js');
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
  // 確認で、つづける・切り上げる
  const rows = (n) => ['つづける', `ここで 切り上げる（チケット ${stepTickets(n)}枚）`];
  const more = (w) => { settle(w); assert.equal(w.survival.menu.menu.index, 0); window.tapk('Enter'); assert.equal(w.survival.menu, null, 'つづけるを選べない'); };
  const stop = (w) => { settle(w); window.tapk('ArrowDown'); window.tapk('Enter'); };
  // 波を倒しながら、n 波目が出るまで進める（自機は傷を受けない。途中の確認は「つづける」）
  const reach = (w, n) => assert.ok(until(() => { w.player.inv = 9; if (w.survival.menu) more(w); if (w.survival.wave < n) kill(w); return w.survival.wave >= n; }, 60 * 200), `第${n}波まで進まない（${w.survival.wave}）`);
  // 殻にこもった巻き貝などは、すぐには倒れないので、倒し切るまで毎コマたたく
  const toMenu = (w) => { assert.ok(until(() => { if (!w.cleared) kill(w); w.player.inv = Math.max(w.player.inv, 9); return !!w.survival.menu; }, 900), '確認が出ない'); return w.survival.menu; };
  const settle = (w) => { assert.ok(until(() => w.survival.menu.ready, 300), 'メニューを受けつけない'); return w.survival.menu.menu; };
  const die = (w) => { w.player.inv = 0; w.player.damage(1e6, null); assert.ok(w.player.dead); };
  const toResult = () => { assert.ok(until(() => { if (app.sceneName === 'gacha') { tick(60); if (app.sceneName === 'gacha') window.tapk('Enter'); } return app.sceneName === 'result'; }), `結果へ進まない（${app.sceneName}）`); };

  // 結果の画面に「やられたので チケットは なし」の字が出ているか（出そろうまで進めて、描いた字を拾う）
  const lostNote = () => {
    tick(600); const g = document.createElement('canvas').getContext('2d'), said = [], fill = g.fillText;
    g.fillText = function (s, ...r) { said.push(String(s)); return fill?.call(this, s, ...r); };
    res.draw(g); return said.includes('やられたので チケットは なし');
  };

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
    // 5波ごとの確認：出ている間は、ゲームが止まる。つづけると、つぎの波が来る。ここでは、まだ何ももらえない
    const m = toMenu(w), t = w.time; assert.equal(w.survival.goal, false);
    assert.deepEqual(m.menu.items.map((r) => r.label), rows(n)); assert.equal(m.menu.index, 0); assert.match(m.menu.items[0].sub, /もらえない/);
    window.tapk('Enter'); assert.equal(w.survival.menu, m, '出てすぐの押しで選ばれた');
    settle(w); tick(120); assert.equal(w.time, t, '確認の間に、時間が進んだ'); assert.equal(got(), n0.gacha);
    more(w); assert.ok(until(() => { w.player.inv = 9; return w.survival.wave > n; }, 300), 'つづけたあと、つぎの波が来ない');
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
  assert.deepEqual(menu.menu.items.map((r) => r.label), rows(GOAL_WAVE)); assert.equal(menu.menu.index, 0);
  // ゴールの記録は、メニューが出た時点で、もう残っている（ここで閉じても失わない）。チケットは、切り上げるまで無い
  const disk = () => JSON.parse(localStorage.getItem('zanact.save.v1'));
  assert.equal(save.data.cleared.survival, true); assert.equal(save.data.best.survival.wave, GOAL_WAVE); assert.ok(Object.values(disk().by).some((r) => goalDone(r)), '保存されていない');
  assert.equal(got(), n0.gacha, '選ぶ前に、もらえた'); assert.equal(save.data.total.clears, n0.clears + 1); assert.ok(save.data.medals.survive);
  ok('ゴールの波を倒し切ると終わる。突破と差し入れ');
  // 2. 戦っていたときの連打では、選ばれない。戻るキーでも選ばれない
  for (let i = 0; i < 40; i += 1) window.tapk(['KeyX', 'KeyZ', 'Enter'][i % 3], 4);
  assert.equal(app.sceneName, 'play'); assert.ok(w.survival.menu, '連打で選ばれた');
  settle(w); window.tapk('ArrowDown'); assert.equal(menu.menu.index, 1); window.tapk('KeyX'); assert.equal(menu.menu.index, 0); assert.ok(w.survival.menu);
  window.tapk('ArrowDown'); window.tapk('Enter'); window.tapk('Enter'); toResult();
  let p = shown;
  assert.equal(p.stats.goal, true); assert.equal(p.stats.deaths, 0); assert.equal(p.stats.wave, GOAL_WAVE); assert.equal(p.rec.newGoal, true); assert.ok(p.rec.medals.some((m) => m.id === 'survive')); assert.equal(p.gacha.results.length, stepTickets(GOAL_WAVE));
  assert.equal(got(), n0.gacha + stepTickets(GOAL_WAVE)); assert.equal(save.data.total.clears, n0.clears + 1); assert.equal(save.data.total.kills, n0.kills + w.kills); assert.equal(save.data.total.coins, n0.coins + w.coinsGot);
  ok('ゴールで切り上げる：チケットと、結果の画面。連打では選ばれない');

  // 3. 延長戦：続きの波から始まり、やられたら結果。クリアの数・合計は、二重に数えない。やられたら、チケットは無い
  n0 = count(); w = go(); reach(w, GOAL_WAVE); toMenu(w); more(w);
  assert.ok(w.survival.extra && !w.survival.menu && !w.cleared); assert.equal(app.sceneName, 'play');
  assert.ok(w.player.inv <= 2, `無敵が残っている（${w.player.inv}）`); assert.notEqual(w.player.state, 'win');
  const x0 = w.player.x; window.hold(['ArrowRight'], 20); assert.ok(w.player.x > x0, '動けない');
  reach(w, GOAL_WAVE + 3); assert.equal(w.survival.menu, null);
  die(w); toResult(); p = shown;
  assert.equal(p.stats.goal, true); assert.equal(p.stats.extra, true); assert.equal(p.stats.wave, GOAL_WAVE + 3); assert.ok(!p.gacha, '延長戦でやられたのに、もらえた'); assert.equal(lostNote(), true);
  assert.deepEqual(count(), { gacha: n0.gacha, clears: n0.clears + 1, kills: n0.kills + w.kills, coins: n0.coins + w.coinsGot });
  assert.equal(save.data.best.survival.wave, GOAL_WAVE + 3); assert.equal(save.data.cleared.survival, true); assert.match(survivalNote(save.data), /ゴール済.*第18波/);
  ok('延長戦へ進める。やられたらチケットは無く、記録は残る。合計は1回だけ');
  // 延長戦を、ポーズから終える
  n0 = count(); w = go(); reach(w, GOAL_WAVE); toMenu(w); more(w); tick(5);
  const pause = (label) => { window.tapk('Escape'); assert.ok(w.paused); const m = window.__menu, i = m.items.findIndex((r) => r.label === label); assert.ok(i >= 0, m.items.map((r) => r.label).join()); assert.match(m.items[i].sub, /チケットは もらえない/); m.index = i; window.tapk('Enter'); };
  // 手に入れた物があると、確かめの画面が出る（README「途中でやめたとき」）。失う分を返す
  const lose = (yes) => { const g = save.tripGain(), m = window.__menu; assert.deepEqual(m.items.map((r) => r.label), ['もどる', yes]); assert.equal(m.index, 0); m.index = 1; window.tapk('Enter'); return g; };
  const purse = () => ({ coins: save.data.coins, lv: save.data.lv, exp: save.data.exp }), onDisk = () => { const { coins, lv, exp } = disk(); return { coins, lv, exp }; };
  let sure = purse(); assert.deepEqual(onDisk(), sure, 'ゴールまでの分が、確かになっていない');
  const g0 = w.coinsGot, t0 = save.data.total.coins; save.data.coins += 9; w.coinsGot += 9; w.gainExp(500); assert.deepEqual(onDisk(), sure);
  pause('延長戦を 終える'); assert.equal(lose('持ち帰らずに 終える').coins, 9); assert.deepEqual(purse(), sure); toResult(); assert.deepEqual(purse(), sure); assert.deepEqual(onDisk(), sure); assert.equal(shown.stats.coins, g0); assert.equal(save.data.total.coins, t0); assert.equal(shown.stats.goal, true); assert.ok(!shown.gacha); assert.equal(lostNote(), false, 'やめただけなのに「やられたので」'); assert.equal(got(), n0.gacha); assert.equal(save.data.best.survival.wave, GOAL_WAVE + 3, '最高の波が減った');
  // ゴールの前に、ポーズでやめる。第5波を抜けていても、0枚
  // 5波ごとの確認まで来た分の金貨と経験値は残り、そのあとの分だけを失う
  n0 = count(); const before = purse(); w = go(); reach(w, 5); assert.deepEqual(onDisk(), before, '確認の前に、記録へ書いた'); toMenu(w); sure = purse(); assert.notDeepEqual(sure, before); assert.deepEqual(onDisk(), sure, '確認まで来た分が、確かになっていない'); more(w);
  reach(w, 7); assert.notDeepEqual(purse(), sure); pause('やめる'); assert.ok(lose('持ち帰らずに やめる').exp > 0); assert.equal(app.sceneName, 'home'); assert.deepEqual(purse(), sure); assert.deepEqual(onDisk(), sure); tick(30); assert.equal(got(), n0.gacha);
  // やられたら、確認のあとの分も持ち帰れる（今までどおり）
  w = go(); reach(w, 3); sure = purse(); die(w); toResult(); assert.deepEqual(purse(), sure); assert.deepEqual(onDisk(), sure);
  ok('ポーズから終えると、チケットは無い。確認のあとの金貨と経験値も持ち帰れない');
  // 結果の「やられたので チケットは なし」：切り上げればもらえた回（第5波を突破した）で、やられたときだけ
  for (const [n, want] of [[5, false], [6, true]]) { w = go(); reach(w, n); die(w); toResult(); assert.ok(!shown.gacha); assert.equal(lostNote(), want, `第${n}波でやられた`); }
  w = go(); reach(w, 5); toMenu(w); stop(w); toResult(); assert.ok(shown.gacha); assert.equal(lostNote(), false, 'もらえたのに「なし」');
  ok('結果の「チケットは なし」は、切り上げればもらえた回で、やられたときだけ');

  // 3-2. 切り上げた波で、枚数が決まる。貯める設定なら、チケットのまま（確定の分だけは、その場で引く）。二重にはもらえない
  for (const [n, mode] of [[5, 'stock'], [10, 'quick'], [25, 'stock'], [25, 'show']]) {
    const sure = stepSure(n);
    save.data.gacha.mode = mode; n0 = count(); const t0 = save.data.gacha.tickets, all = stepTickets(n);
    w = go(); reach(w, n); toMenu(w); stop(w); window.tapk('Enter'); toResult(); p = shown;
    assert.equal(got(), n0.gacha + all, `第${n}波・${mode}`); assert.equal(p.stats.deaths, 0); assert.equal(p.stats.wave, n); assert.equal(p.stats.goal, n >= GOAL_WAVE);
    if (mode === 'stock') { assert.equal(save.data.gacha.tickets, t0 + all - sure); assert.equal(p.gacha.add, all - sure); assert.equal(p.gacha.tickets, t0 + all - sure); assert.equal((p.gacha.results || []).length, sure); } else assert.equal(p.gacha.results.length, all);
    if (sure) assert.ok(p.gacha.results.slice(-sure).every((x) => prizeById(x.id).r >= SURE_TIER), '確定の段より下が出た');
    assert.equal(disk().gacha ? disk().gacha.tickets : save.data.gacha.tickets, save.data.gacha.tickets, '保存されていない');
    assert.deepEqual({ ...count(), gacha: 0 }, { gacha: 0, clears: n0.clears + (n >= GOAL_WAVE ? 1 : 0), kills: n0.kills + w.kills, coins: save.data.total.coins });
    tick(200); assert.equal(got(), n0.gacha + all, '結果の画面で、また増えた');
  }
  save.data.gacha.mode = 'show';
  ok('切り上げた波で、チケットの枚数が決まる');

  // 3-3. 時間で次の波：第5波までは来ない。第6波からは、倒さなくても来る。ポーズの間は進まない。区切りの波は、倒し切るまで来ない。数の上限を超えない
  const stay = (sec) => { for (let i = 0; i < sec * 60; i += 1) { w.player.inv = 9; for (const e of w.enemies) e.hp = e.maxHp = 1e9; tick(1); } };
  w = go(); reach(w, 4); stay(30); assert.equal(w.survival.wave, 4, '第5波より前に、時間で来た');
  reach(w, 6); const n6 = w.enemies.length; assert.ok(n6 > leftOk(6));
  stay(waveSec(6) / 2); const c = w.survival.clock; window.tapk('Escape'); assert.ok(w.paused); tick(600); assert.equal(w.survival.clock, c, 'ポーズの間に、時間が進んだ'); window.tapk('Escape'); assert.ok(!w.paused);
  stay(waveSec(6) / 2 - 1); assert.equal(w.survival.wave, 6, '早く来すぎる'); stay(1.5); assert.equal(w.survival.wave, 7, '時間で来ない'); assert.ok(w.enemies.length > n6, '重ならない');
  let most = 0; for (let i = 0; i < 90; i += 1) { stay(1); most = Math.max(most, w.enemies.length); }
  assert.ok(w.survival.wave <= 10, '区切りの波を、時間で越えた'); assert.ok(most > 20 && most <= FOE_MAX, `同時の敵の数 ${most}`);
  // 上限で待っていても、倒せば進む
  for (const e of w.enemies) e.hp = 1;
  reach(w, 10); for (let i = 0; i < 1800; i += 1) { w.player.inv = 9; for (const e of w.enemies) e.hp = e.maxHp = 1e9; tick(1); } assert.equal(w.survival.wave, 10); assert.equal(w.survival.menu, null);
  for (const e of w.enemies) e.hp = 1;
  toMenu(w); ok('時間で次の波。区切りの波は、倒し切るまで来ない');
  // 3-4. 経験値は少なめ（話では、そのまま）
  { let sum = 0; const add = save.addExp; save.addExp = function (n) { sum += n; return add.call(this, n); };
    const gain = (w2) => { tick(5); sum = 0; const e = w2.spawnEnemy('crab', w2.player.x + 300, w2.player.y); const k0 = w2.kills; e.hp = 1; e.veil = 0; for (let i = 0; i < 9 && !e.dead; i += 1) e.takeHit({ dmg: 1e6, kb: [0, 0], special: true }, 1); assert.equal(w2.kills, k0 + 1); return sum; };
    const a = gain(go()); app.go('play', { level: survivalLevel(), from: 'story', skipEntry: true, onExit: () => app.go('home') }); const b = gain(W()); save.addExp = add;
    assert.ok(a > 0 && Math.abs(a - b * EXP_RATE) <= 1, `経験値 ${a}／話 ${b}`); }
  // 金貨も少なめ：同じ敵をたくさん倒して、落とした数の平均を比べる
  { const avg = (w2) => { tick(5); w2.items.length = 0; for (let i = 0; i < 300; i += 1) { const e = w2.spawnEnemy('slime', w2.player.x + 500, w2.player.y); e.hp = 1; e.veil = 0; for (let k = 0; k < 9 && !e.dead; k += 1) e.takeHit({ dmg: 1e6, kb: [0, 0], special: true }, 1); w2.enemies.length = 0; } return w2.items.filter((it) => it.type === 'coin').length / 300; };
    const a = avg(go()); app.go('play', { level: survivalLevel(), from: 'story', skipEntry: true, onExit: () => app.go('home') }); const b = avg(W());
    assert.ok(b > 1.3 && Math.abs(a / b - COIN_RATE) < 0.12, `金貨 ${a}／話 ${b}`); }
  ok('経験値と金貨は少なめ');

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
  w = go(); reach(w, GOAL_WAVE); toMenu(w); stop(w); toResult();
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
  reach(w, GOAL_WAVE); toMenu(w); stop(w); toResult();
  assert.equal(shown.rec.debug, true); assert.equal(localStorage.getItem('zanact.save.v1'), raw, 'デバッグの回が残った');
  ok('デバッグの行き先。記録しない');
  if (errors.length) throw new Error([...new Set(errors)].slice(0, 4).join('\n'));
  console.log('生き残り戦の通し：すべて通った');
}
