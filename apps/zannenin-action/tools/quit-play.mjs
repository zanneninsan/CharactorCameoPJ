// 途中でやめたら、その話で手に入れた金貨・金の印・経験値を持ち帰れない決まりの、本物のゲームを通した点検。画面は出さない。tools/quit.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/quit-play.mjs
//   道すじ：クリア／ポーズからやめる／最初からやり直す／よその画面へ移る／やられて中間地点から・ゲームオーバー／自作ステージ／修行場・エディタ／出張布教所
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { save, whole } = await import('/src/save.js'), { clear } = await import('/src/play/items.js');
  const { blankLevel } = await import('/src/level.js'), { trainingLevel } = await import('/src/levels.js');
  const app = window.__app, W = window.W, tick = window.__tick;
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  const ok = (name) => console.log(`ok ${name}`);
  const until = (fn, max = 3000) => { for (let i = 0; i < max && !fn(); i += 1) tick(1); return fn(); };
  const M = () => window.__menu, labels = () => M().items.map((r) => r.label);
  const pick = (label) => { const i = labels().indexOf(label); assert.ok(i >= 0, `行が無い：${label}（${labels().join(' / ')}）`); M().index = i; window.tapk('Enter'); };
  const pause = () => { window.tapk('Escape'); assert.ok(W().paused, 'ポーズに入れない'); };
  const see = (d) => ({ coins: d.coins, lv: d.lv, exp: d.exp, seals: { ...d.seals } });
  const mine = () => see(save.data), disk = () => see(JSON.parse(localStorage.getItem('zanact.save.v1')));
  // 画面に出た字
  const text = () => { const said = [], o = {}; app.scene.draw(new Proxy(o, { get: (t, k) => (k === 'fillText' ? (s) => { said.push(String(s)); } : k in t ? t[k] : k === 'measureText' ? (x) => ({ width: String(x).length * 10 }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) })); return said; };
  // 本当に拾う：金貨2枚、金の印1つ、レベルが上がる経験値
  const coin = (n = 2) => { const w = W(), c = save.data.coins; for (let i = 0; i < n; i += 1) w.spawnItem('coin', w.player.x, w.player.y - 40, 0, 0, true); w.player.inv = 9; tick(30); assert.equal(save.data.coins, c + n, '金貨を拾えない'); };
  const seal = () => { const w = W(), s = w.seals.find((x) => !x.got); w.player.x = s.x; w.player.y = s.y + 60; w.player.inv = 9; tick(1); assert.ok(s.got, '金の印を取れない'); return s.i; };
  const earn = () => { coin(); seal(); const lv = save.data.lv; W().gainExp(save.expNext()); assert.equal(save.data.lv, lv + 1); assert.ok(W().lvToast > 0); };
  Object.assign(save.data, { coins: 100, lv: 4, exp: 30, skills: { doubleJump: 1 } }); save.data.seals = { s1: 0, s2: 0 }; save.data.cleared = { s1: true, s2: true }; save.data.doctor = true; save.store();

  // 1. 何も手に入れていなければ、すぐやめられる
  window.startS('s2', 5); pause(); pick('やめる'); assert.equal(app.sceneName, 'select'); ok('何も無ければ、確かめの画面は出ない');

  // 2. ポーズからやめる：確かめの画面 → もどる → やめる
  let was = mine(); window.startS('s2', 5); earn(); W().spawnEnemy('slime', W().player.x + 300, W().player.y).takeHit({ dmg: 1e6, kb: [0, 0], special: true }, 1); W().items.length = 0;
  const now = mine(), kills = save.data.dex.slime; assert.ok(kills > 0); assert.deepEqual(disk(), was, '途中の記録に、手に入れた分が入った'); assert.deepEqual(whole(JSON.parse(localStorage.getItem('zanact.save.v1'))).seals.s2 || 0, 0);
  pause(); const row = () => { const m = M(), pl = m.place(); return (label) => pl.rect(labels().indexOf(label) - m.scroll); };
  const hit = ['やめる', '最初からやり直す'].map(row()); pick('やめる');
  assert.deepEqual(labels(), ['もどる', '持ち帰らずに やめる']); assert.equal(M().index, 0, 'はじめから「やめる」を指している'); assert.equal(app.sceneName, 'play');
  const yes = row()('持ち帰らずに やめる'); for (const r of hit) assert.ok(yes.y + yes.h <= r.y, '同じ所の二度押しで、やめてしまう');
  const said = text().join('\n'); assert.match(said, /この話で 手に入れた物は、持ち帰れません。/); const lost = save.tripGain(); assert.ok(lost.coins >= 2 && lost.seals === 1); assert.ok(said.includes(`金貨 ${lost.coins}枚　金の印 1個　経験値 ${lost.exp}（レベル 5 → 4）`), said);
  window.tapk('Enter'); assert.ok(labels().includes('つづける')); assert.equal(labels()[M().index], 'やめる'); assert.deepEqual(mine(), now);
  pick('やめる'); window.tapk('Escape'); assert.ok(labels().includes('つづける'), '戻るキーで、ポーズへ戻らない');
  window.tapk('Escape'); assert.ok(!W().paused); tick(5); assert.deepEqual(mine(), now, 'つづけたら、手に入れた分が消えた');
  pause(); pick('やめる'); pick('持ち帰らずに やめる'); assert.equal(app.sceneName, 'select');
  assert.deepEqual(mine(), was); assert.deepEqual(disk(), was); assert.equal(save.data.dex.slime, kills, '図鑑の数まで戻った'); ok('ポーズからやめると、入る前へ戻る');

  // 3. 最初からやり直す：入る前へ戻って、同じ印をもう一度取れる
  window.startS('s2', 5); earn(); pause(); pick('最初からやり直す'); assert.deepEqual(labels(), ['もどる', '持ち帰らずに やり直す']); pick('持ち帰らずに やり直す');
  assert.ok(['prologue', 'play'].includes(app.sceneName), app.sceneName); assert.deepEqual(mine(), was); assert.deepEqual(disk(), was);
  assert.ok(until(() => { if (app.sceneName === 'prologue') { tick(40); window.tapk('Escape'); } return app.sceneName === 'play'; }, 60), app.sceneName);
  until(() => !W().entry?.busy, 1200); assert.ok(W().seals.every((s) => !s.got)); assert.equal(W().player.maxHp, save.maxHp());
  seal(); app.go('home'); assert.deepEqual(mine(), was, 'よその画面へ移ったのに、残った'); assert.deepEqual(disk(), was); ok('やり直す・よその画面へ移る');

  // 4. クリア：残る。結果へ進んだあとも減らない
  window.startS('s2', 5); earn(); W().items.length = 0; let end = mine(); clear(app, W());
  assert.ok(until(() => { if (app.sceneName === 'gacha') { tick(60); if (app.sceneName === 'gacha') window.tapk('Enter'); } return app.sceneName === 'result'; }), app.sceneName);
  assert.equal(save.tripGain(), null); assert.ok(save.data.coins >= end.coins); assert.deepEqual({ ...mine(), coins: 0 }, { ...end, coins: 0 }); assert.deepEqual(disk(), mine()); ok('クリアすると残る');

  // 5. やられて中間地点から：話が続いているので、そのまま。残機が尽きたら（ゲームオーバー）、持ち帰れる
  window.startS('s2', 5); earn(); end = mine(); was = disk(); assert.notDeepEqual(end, was);
  const die = () => { W().player.inv = 0; W().player.damage(1e6, null); assert.ok(W().player.dead); };
  W().lives = 1; die(); assert.ok(until(() => !W().player.dead)); assert.deepEqual(mine(), end); assert.deepEqual(disk(), was);
  W().lives = 0; die(); assert.ok(until(() => app.sceneName === 'gameover')); assert.deepEqual(mine(), end); assert.deepEqual(disk(), end); app.go('home'); assert.deepEqual(mine(), end); ok('中間地点から・ゲームオーバー');

  // 6. 自作・共有のステージも、話と同じ。修行場とエディタの試し遊びは、そのまま残る（確かめの画面も出ない）
  const go = (from, level) => { app.go('play', { from, level, skipEntry: true, onExit: () => app.go('home') }); tick(5); };
  for (const from of ['user', 'share']) { was = mine(); go(from, blankLevel(60, 20)); coin(3); W().gainExp(5); assert.deepEqual(disk(), was); pause(); pick('やめる'); assert.match(text().join('\n'), /このステージで 手に入れた物は/); pick('持ち帰らずに やめる'); assert.equal(app.sceneName, 'home'); assert.deepEqual(mine(), was); }
  for (const [from, level, label] of [['training', trainingLevel(), 'やめる'], ['editor', blankLevel(60, 20), 'エディタへ戻る']]) { go(from, level); coin(3); end = mine(); pause(); pick(label); assert.equal(app.sceneName, 'home'); assert.equal(save.data.coins, end.coins); assert.deepEqual(disk(), mine()); }
  ok('自作・共有・修行場・エディタ');

  // 7. 出張布教所（第一話）：納めた金貨は戻らず、授かった二段跳びは残る。手に入れた残りの金貨だけを失う
  for (const id of Object.keys(save.data.grow)) save.data.grow[id].skills = {}; save.data.coins = 20; save.store();
  window.startS('s1', 5); coin(15); const pr = W().props.find((q) => q.t === 'stall'); W().player.x = pr.x; W().player.y = pr.y; W().player.vy = 0; W().player.inv = 9;
  assert.ok(until(() => W().stallUI, 120), '出張布教所が開かない'); const have = save.data.coins, pay = Math.min(30, have); tick(60); window.tapk('Enter'); assert.equal(W().stallUI, null); assert.equal(save.data.coins, have - pay);
  app.go('home'); assert.equal(save.skill('doubleJump'), 1); assert.equal(save.data.coins, Math.min(20, have - pay)); assert.equal(disk().coins, save.data.coins); 
  // 記録しない回（デバッグ）での買い物は、技も金貨も元のまま
  for (const id of Object.keys(save.data.grow)) save.data.grow[id].skills = {}; save.data.coins = 20; save.store(); const { debug } = await import('/src/debug.js');
  debug.show(true); debug.set('hit', 5); window.startS('s1', 5); assert.ok(W().dbg); const p2 = W().props.find((q) => q.t === 'stall'); W().player.x = p2.x; W().player.y = p2.y; W().player.vy = 0; W().player.inv = 9;
  assert.ok(until(() => W().stallUI, 120)); tick(60); window.tapk('Enter'); assert.equal(save.data.coins, 0); app.go('home'); debug.show(false);
  assert.equal(save.data.coins, 20, '記録しない回の買い物で、前から持っていた金貨が減った'); assert.equal(save.skill('doubleJump'), 0); assert.equal(disk().coins, 20); ok('出張布教所');

  assert.deepEqual(errors, []);
  console.log('途中でやめたとき：すべて通った');
}
