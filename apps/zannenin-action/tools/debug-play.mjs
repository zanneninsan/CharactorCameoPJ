// デバッグ（src/debug.js・src/debug-menu.js）の、本物のゲームを通した点検。画面は出さない。
// tools/debug.test.mjs が呼ぶ。単独なら：node tools/headless-duel.mjs --run tools/debug-play.mjs
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { debug, DEBUG_ITEMS, bossSpot, goalSpot } = await import('/src/debug.js');
  const { save, SKILLS, LV_MAX } = await import('/src/save.js');
  const { STAGES, stageLevel } = await import('/src/levels.js');
  const { RARITY } = await import('/src/gacha-prizes.js');
  const { normalizeLevel } = await import('/src/level.js');
  const app = window.__app, W = window.W, tick = window.__tick;
  const disk = () => JSON.parse(localStorage.getItem('zanact.save.v1'));
  const ok = (name) => console.log(`ok ${name}`);
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');

  // メニューの行を、頭の字で選ぶ（題名でもポーズでも、同じ道を通る）
  const labels = () => window.__menu.items.map((r) => r.label);
  const pick = (head) => {
    const m = window.__menu, i = m.items.findIndex((r) => r.label.startsWith(head));
    assert.ok(i >= 0, `行が無い：${head}（${labels().join(' / ')}）`);
    assert.ok(!m.items[i].disabled, `選べない：${head}`);
    m.index = i; window.tapk('Enter');
  };
  const pause = () => { window.tapk('Escape'); assert.ok(W().paused, 'ポーズに入れない'); };
  const until = (fn, max = 1500) => { for (let i = 0; i < max && !fn(); i += 1) tick(1); return fn(); };
  // クリアから結果まで。間のガチャは、押して送る（手を止めてから押さないと送れないので、間をあける）
  const toResult = () => until(() => { if (app.sceneName === 'gacha') { tick(60); if (app.sceneName === 'gacha') window.tapk('Enter'); } return app.sceneName === 'result'; });

  const { storiesOf } = await import('/src/records.js'), STORIES = (await import('/src/chapters.js')).ALL_STAGES.length;
  const { RIVALS, rivalLink, rivalStage, setRivals } = await import('/src/dex-rivals.js');
  // 1. 出し方：ふだんは行が出ない。隠し操作（左左右右左右）で出る
  app.go('home', { open: 'settings' });
  assert.ok(!labels().includes('デバッグ'));
  for (const k of ['Left', 'Right', 'Left', 'Left', 'Right', 'Right', 'Left', 'Right']) window.tapk(`Arrow${k}`);
  assert.ok(labels().includes('デバッグ'), '隠し操作で出ない');
  assert.equal(debug.on, false);
  ok('隠し操作で「デバッグ」の行が出る');

  // 2. レベルと技：メニューから変えると、記録に残る。はじめての書きかえで控えができる
  save.data.lv = 7; save.data.exp = 30; save.data.coins = 55; save.store();
  pick('デバッグ'); pick('レベルと技'); pick('レベルを 最大');
  assert.equal(save.data.lv, LV_MAX); assert.equal(disk().lv, LV_MAX); assert.equal(save.data.exp, 0);
  pick('レベル −1'); assert.equal(save.data.lv, LV_MAX - 1);
  pick('レベルを 1 へ戻す'); assert.equal(disk().lv, 1);
  pick('レベルを えらぶ'); pick('レベル 20'); assert.equal(disk().lv, 20);
  pick('技と強化を ぜんぶ授ける'); assert.ok(SKILLS.every((s) => save.skill(s.id) === s.max));
  save.data.grow.hanabi = { lv: 1, exp: 0, skills: { doubleJump: 1 } };
  pick('技と強化を ぜんぶ外す'); assert.ok(SKILLS.every((s) => save.skill(s.id) === 0), '二段跳びが残っている');
  pick('技と強化を 1つずつ'); pick('体力の上限'); pick('体力の上限'); assert.equal(disk().skills.hpUp, 2); pick('もどる');
  pick('技と強化を ぜんぶ授ける');
  assert.equal(debug.backup().data.lv, 7);
  ok('レベル・技の書きかえと、控え');

  // 3. 解放：そろえる → 消す
  pick('もどる'); pick('記録と解放'); pick('金貨 ＋1000'); assert.equal(disk().coins, 1055);
  for (const name of ['話のクリア', '金の印', '図鑑', '称号', 'このキャラの実績', 'ガチャのコレクション']) {
    pick(name); assert.ok(labels().find((l) => l.startsWith(name)).endsWith('消す'), `${name} がそろわない`);
    pick(name); assert.ok(labels().find((l) => l.startsWith(name)).endsWith('そろえる'), `${name} が消えない`);
  }
  pick('プレイ時間 ＋1時間'); assert.ok(disk().time.all >= 3600 && Object.values(disk().time.by).some((v) => v >= 3600)); pick('プレイ時間を 0'); assert.ok(disk().time.all < 60);
  pick('ガチャチケ ＋10'); pick('ガチャチケ ＋10'); assert.equal(disk().gacha.tickets, 20); pick('ガチャチケを 0'); assert.equal(disk().gacha.tickets, 0);
  // 図鑑の相手役：まだ → 会った → 勝った → まだ
  for (const want of ['1', '2', '0']) { pick('図鑑の相手役'); assert.equal(RIVALS.map((r) => rivalStage(r.id, disk())).join(''), want.repeat(RIVALS.length)); }
  // キャラ別の記録：えらんだキャラだけが変わる。知らせの出し直しと、分ける前の記録へ戻す
  {
    const keep = now => JSON.stringify(now.by.zannenin), mine = keep(disk());
    pick('キャラ別の記録'); pick('夜桜はなび'); pick('第三話まで'); pick('金の印');
    assert.deepEqual([Object.keys(disk().by.hanabi.cleared), Object.keys(disk().by.hanabi.seals).length, disk().by.hanabi.seals.s1, keep(disk())], [['s1', 's2', 's3'], STORIES, 7, mine]);
    pick('話のクリア'); assert.equal(Object.keys(disk().by.hanabi.cleared).length, STORIES); pick('話のクリア'); assert.equal(Object.keys(disk().by.hanabi.cleared).length, 0);
    pick('エンディング'); assert.equal(disk().by.hanabi.ending, true); pick('金の印'); assert.deepEqual(disk().by.hanabi.seals, {});
    pick('このキャラの記録を'); pick('やめる'); assert.equal(disk().by.hanabi.ending, true); pick('このキャラの記録を'); pick('夜桜はなび'); assert.ok(!disk().by.hanabi); assert.equal(keep(disk()), mine);
    pick('もどる'); pick('もどる'); pick('キャラごとになった知らせ'); assert.deepEqual([disk().told, disk().moved], ['', 'zannenin']); save.data.moved = ''; save.store();
    const all = localStorage.getItem('zanact.save.v1');
    localStorage.setItem('zanact.save.before-by', JSON.stringify({ lv: 3, coins: 12, cleared: { s1: true }, char: '' })); (await import('/src/keep-owner.js')).keepOwner.mark('zanact.save.before-by'); pick('もどる'); pick('記録と解放');
    pick('キャラごとに分ける前'); pick('分ける前の記録へ戻す'); assert.deepEqual([disk().coins, disk().told, storiesOf('zannenin')], [12, 'zannenin', 1]);
    save.data = JSON.parse(all); save.store(); localStorage.removeItem('zanact.save.before-by'); pick('記録と解放');
  }
  pick('もどる'); pick('もどる');
  ok('解放と取り消し');

  // 4. 与えるダメージ 20倍で、ボスを倒して結果まで。記録は1字も変わらない
  debug.set('hit', 20); debug.set('inv', true);
  save.store();
  const before = localStorage.getItem('zanact.save.v1');
  window.startS('s3', 1);
  assert.ok(W().dbg && save.hold);
  const s = bossSpot(W().level); assert.ok(s);
  window.warp(s.x, s.y + 1);
  const boss = W().boss, hp0 = boss.hp, base = 10 * W().atk * 20;
  boss.takeHit({ dmg: 10, kb: [0, 0], stun: 0.1 }, 1);
  assert.ok(hp0 - boss.hp >= base * 0.89 && hp0 - boss.hp <= base * 1.11 + 1, `20倍の傷 ${hp0 - boss.hp}`);
  assert.equal(W().player.damage(50, null), false, '無敵なのに受けた');
  for (let i = 0; i < 600 && !boss.dead; i += 1) { boss.takeHit({ dmg: 60, kb: [0, 0], stun: 0.1 }, 1); tick(1); }
  assert.ok(until(() => !W().boss), 'ボスが倒れない');
  const g = goalSpot(W().level); window.warp(g.x, g.y + 1);
  window.hold(['ArrowRight'], 60);
  assert.ok(until(() => app.sceneName === 'gacha'), `ガチャが出ない（${app.sceneName}）`);
  assert.ok(toResult(), `結果まで進まない（${app.sceneName}）`);
  assert.equal(localStorage.getItem('zanact.save.v1'), before, '保存した記録が変わった');
  assert.equal(JSON.stringify(save.data), before, '記録が変わった'); assert.equal(save.hold, false);
  until(() => labels().length > 2, 1200); assert.ok(!labels().includes('シェア'));
  ok('20倍でボスを倒して結果まで。記録は変わらない・シェアは出ない');

  // 5. 途中で切っても、その回は残らない。記録しない回の間でも、わざとの書きかえは記録へ届く
  window.startS('s1', 5);
  W().spawnItem('coin', W().player.x, W().player.y - 40); tick(40);
  assert.equal(save.data.coins, 1056);
  debug.allOff();
  pause(); pick('デバッグ'); pick('レベルと技'); pick('レベル ＋1');
  assert.equal(disk().lv, 21); assert.equal(disk().coins, 1055); assert.equal(W().player.maxHp, save.maxHp());
  pick('もどる'); pick('いまの話'); pick('クリアにする');
  assert.ok(toResult());
  assert.deepEqual(save.data.gacha.got, {}, 'ガチャの景品が残った');
  assert.equal(save.data.lv, 21); assert.equal(save.data.coins, 1055); assert.ok(!save.data.cleared.s1);
  ok('途中で切っても残らない。わざとの書きかえは残る');

  // 6. 効いていない回は、いつもどおり残る。途中から入れたら、そこまでの分は残る（終わりまで遊んだとき。途中でやめたら、どちらも残らない：2026-12-29。tools/quit-play.mjs）
  const over = () => { W().lives = 0; W().player.inv = 0; W().player.damage(1e6, null); assert.ok(until(() => app.sceneName === 'gameover'), app.sceneName); };
  window.startS('s1', 5); assert.ok(!W().dbg);
  W().gainExp(10); const exp = save.data.exp;
  debug.set('hit', 5); tick(1); assert.ok(W().dbg);
  W().gainExp(10); assert.equal(save.data.exp, exp + 10); over();
  assert.equal(save.data.exp, exp); assert.equal(disk().exp, exp);
  debug.allOff();
  window.startS('s1', 5); W().gainExp(10); over(); assert.equal(disk().exp, exp + 10);
  // 途中から入れて、やめた：入れる前の分も残らない。その間のわざとの書きかえ（金貨 ＋100）は残る
  const c0 = save.data.coins; window.startS('s1', 5); W().gainExp(10); save.data.coins += 3; debug.set('hit', 5); tick(1); W().gainExp(10);
  debug.write(() => { save.data.coins += 100; }); app.go('home');
  assert.equal(save.data.exp, exp + 10); assert.equal(save.data.coins, c0 + 100); assert.equal(disk().coins, c0 + 100); assert.equal(save.tripGain(), null);
  debug.allOff();
  // 効いていない回での、わざとの書きかえも、やめても残る（手に入れた分だけが無くなる）
  window.startS('s1', 5); save.data.coins += 7; debug.write(() => { save.data.coins += 100; }); assert.equal(disk().coins, c0 + 200); app.go('home'); assert.equal(save.data.coins, c0 + 200); assert.equal(disk().coins, c0 + 200);
  ok('入れる前の分は残り、入れたあとは残らない');

  // 7. ゲームオーバーにする（無敵・残機そのまま が入っていても）、残機、受けるダメージ、ゲージ
  debug.set('inv', true); debug.set('lives', true);
  window.startS('s2', 5); pause(); pick('デバッグ'); pick('いまの話'); pick('ゲームオーバーにする');
  assert.ok(until(() => app.sceneName === 'gameover'), app.sceneName);
  debug.allOff(); debug.set('lives', true);
  window.startS('s2', 5);
  const n0 = W().lives; W().player.inv = 0; W().player.damage(99999, null); assert.ok(W().player.dead);
  assert.ok(until(() => !W().player.dead)); tick(1); assert.equal(W().lives, n0);
  for (const [k, want] of [[1, 10], [2, 20], [0, 0]]) { debug.set('take', k); const p = W().player; p.inv = 0; p.hp = p.maxHp; p.state = 'idle'; assert.ok(p.damage(10, null)); assert.equal(p.maxHp - p.hp, want); }
  debug.set('gauge', true); W().player.gauge = 0; tick(30); assert.equal(W().player.gauge, 300);
  debug.allOff(); app.go('home');
  ok('ゲームオーバー・残機・受けるダメージ・ゲージ');

  // 8. 生き残り戦も残らない
  debug.set('hit', 5);
  const dir = await import('/src/levels.js');
  app.go('play', { level: dir.survivalLevel(), from: 'survival', onExit: () => app.go('home') }); tick(5);
  const raw = localStorage.getItem('zanact.save.v1');
  pause(); pick('デバッグ'); pick('いまの話'); pick('ゲームオーバーにする');
  assert.ok(until(() => app.sceneName === 'result'), app.sceneName);
  assert.equal(localStorage.getItem('zanact.save.v1'), raw);
  debug.allOff();
  ok('生き残り戦も残らない');

  // 9. 行き先：ぜんぶの話で、ボス・ゴールの手前に立てる所がある
  for (const st of [...STAGES, ...(await import('/src/chapter2.js')).CHAPTER2]) {
    const lv = normalizeLevel(stageLevel(st.id));
    if (lv.ents.some((e) => e.t.startsWith('boss'))) assert.ok(bossSpot(lv), `${st.id} ボスの手前`);
    if (lv.ents.some((e) => e.t === 'goal')) assert.ok(goalSpot(lv), `${st.id} ゴールの手前`);
  }
  app.go('home', { open: 'settings', at: 'デバッグ' });
  pick('デバッグ'); pick('行き先'); pick('始める所'); pick(stageLevel('s3').name);
  assert.equal(app.sceneName, 'play'); tick(5); assert.ok(W().dbg, '行き先からの回なのに、記録する');
  assert.ok(Math.abs(W().boss.x - W().player.x) < 64 * 15, 'ボスの手前から始まらない');
  app.go('home', { open: 'settings', at: 'デバッグ' });
  // 話の前の小話・博士・変身：はじめは飛ばす。「流す」にすると、小話のある話の前に出て、終わると記録しない回で始まる。やり直しも同じ
  pick('デバッグ'); pick('行き先'); pick('始める所'); pick('始める所'); pick(stageLevel('s4').name); assert.equal(app.sceneName, 'play');
  tick(5); pause(); pick('最初からやり直す'); assert.equal(app.sceneName, 'play', 'やり直しで小話が流れた');
  app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ'); pick('行き先'); pick('話の前の小話・博士・変身：飛ばす'); pick(stageLevel('s4').name);
  assert.equal(app.sceneName, 'prologue');
  assert.ok(until(() => { if (app.sceneName === 'prologue') { tick(40); window.tapk('Escape'); } return app.sceneName === 'play'; }, 60), app.sceneName);
  tick(5); assert.ok(W().dbg);
  app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ'); pick('行き先'); pick('話の前の小話・博士・変身：流す'); app.go('home', { open: 'settings', at: 'デバッグ' });
  // 小話だけ見る：声だけ・影・姿のコマまで送って、題名へ戻る。音声が無くても、放っておけば最後まで進む
  for (const id of ['s1', 's16', 's19']) {
    pick('デバッグ'); pick('行き先'); pick('小話だけ見る'); pick(stageLevel(id).name); assert.equal(app.sceneName, 'prologue');
    let n = 0; while (app.sceneName === 'prologue' && n < 60 * 60) { tick(1); n += 1; }
    assert.equal(app.sceneName, 'home', `${id} の小話が終わらない`); assert.ok(n > 60 * 12, `${id} の小話が短すぎる`);
    app.go('home', { open: 'settings', at: 'デバッグ' });
  }
  // 博士：第三話を「流す」で始めると出る。行き先からは、会った印を残さない。印は「記録と解放」で行き来できる
  const skip = (name, to) => until(() => { if (app.sceneName === name) { tick(40); window.tapk('Escape'); } return app.sceneName === to; }, 60);
  pick('デバッグ'); pick('行き先'); pick(stageLevel('s3').name); assert.equal(app.sceneName, 'play', '飛ばすのに博士が出た');
  app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ'); pick('行き先'); pick('話の前の小話・博士・変身：飛ばす');
  for (let i = 0; i < 2; i += 1) {
    pick(stageLevel('s3').name); assert.equal(app.sceneName, 'doctor'); assert.ok(skip('doctor', 'play'), app.sceneName);
    app.go('home', { open: 'settings', at: 'デバッグ' }); assert.ok(!disk().doctor, '博士に会った印が残った'); pick('デバッグ'); pick('行き先');
  }
  pick('話の前の小話・博士・変身：流す'); pick('ザンネーン博士'); assert.equal(app.sceneName, 'doctor'); assert.ok(skip('doctor', 'home')); assert.ok(!disk().doctor);
  pick('デバッグ'); pick('記録と解放'); pick('ザンネーン博士：会った'); assert.equal(disk().doctor, true); pick('ザンネーン博士：まだ'); assert.equal(disk().doctor, false);
  // 変身のムービー（魔法少女）：「飛ばす」なら出ない。「流す」なら出て、見た印は残さない。「いまの話」の操作をすると、すぐに済む。印は「記録と解放」で行き来できる
  await (await import('/src/assets.js')).assets.loadChar('mahou/');
  const was = save.data.char; save.data.char = 'mahou'; save.store();
  const dest = (id) => { app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ'); pick('行き先'); if (id) pick(stageLevel(id).name); };
  dest('s1'); assert.equal(app.sceneName, 'play'); assert.equal(W().player.char.id, 'mahou'); assert.equal(W().entry, null, '飛ばすのに変身が出た');
  dest(); pick('話の前の小話・博士・変身：飛ばす'); pick(stageLevel('s1').name); assert.ok(skip('prologue', 'play'), app.sceneName);
  assert.ok(W().entry.busy); assert.equal(W().time, 0); assert.ok(until(() => !W().entry.busy, 600)); assert.ok(W().dbg);
  dest('s2'); assert.ok(W().entry.busy, '行き先からの回で、変身を見た印が残った'); assert.ok(!disk().entry.mahou);
  pause(); pick('デバッグ'); pick('いまの話'); pick('体力を 残り1割に'); tick(2); assert.ok(!W().entry.busy); assert.ok(!W().paused);
  dest(); pick('話の前の小話・博士・変身：流す'); app.go('home', { open: 'settings', at: 'デバッグ' });
  pick('デバッグ'); pick('記録と解放'); pick('変身のムービー：見た'); assert.equal(disk().entry.mahou, true); pick('変身のムービー：まだ'); assert.ok(!disk().entry.mahou);
  save.data.char = was; save.store(); app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ'); pick('記録と解放'); assert.ok(!labels().some((l) => l.startsWith('変身のムービー')));
  // 行き先でない始め方なら、いつもどおり印が付く
  const { startStory } = await import('/src/prologue.js');
  startStory(app, 's3', { level: stageLevel('s3'), from: 'story', stageId: 's3', onExit: () => app.go('home') });
  assert.equal(app.sceneName, 'doctor'); assert.ok(skip('doctor', 'play')); assert.equal(disk().doctor, true);
  app.go('home', { open: 'settings', at: 'デバッグ' });
  // 第一章の終わり：第十九話の前の小話 → うーぱ戦（ボスの手前から）→ 掛け合い → ガチャ → 結果の「エンディングへ」。記録には残らない
  const last = stageLevel('s19').name, g19 = localStorage.getItem('zanact.save.v1');
  const { assets } = await import('/src/assets.js');
  const ready = async () => { for (let i = 0; i < 400 && app.sceneName === 'home'; i += 1) { await new Promise((r) => setTimeout(r, 5)); tick(1); } };
  pick('デバッグ'); pick('行き先'); pick('話の前の小話・博士・変身：飛ばす'); pick(last); await ready();
  assert.equal(app.sceneName, 'prologue', '第十九話の前の小話が出ない'); assert.ok(assets.charReady('upa/'), 'うーぱの絵を読まずに始まった');
  assert.ok(skip('prologue', 'play'), app.sceneName);
  app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ'); pick('行き先'); pick('話の前の小話・博士・変身：流す');
  pick(stageLevel('s18').name); assert.equal(app.sceneName, 'play'); tick(5); assert.ok(W().turn, '第十八話のひとことが無い');
  let n19 = 0;
  // 掛け合いを攻撃のキーで飛ばす（Enter はポーズも兼ねるので、終わりぎわに押すとポーズが開く）
  const skipTalk = (w) => { if (w.talk?.busy || w.live?.busy) { tick(40); if (w.talk?.busy || w.live?.busy) window.tapk('KeyJ'); } };
  for (const how of ['ボスの体力を 残り1に', 'クリアにする']) {
    app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ'); pick('行き先'); pick('始める所：はじめから'); pick(last);
    assert.equal(app.sceneName, 'play'); tick(5); const w = W();
    assert.ok(w.dbg && w.boss.x - w.player.x < 64 * 15, 'うーぱの手前から始まらない');
    const hp0 = w.boss.hp; w.boss.takeHit({ dmg: 60, kb: [0, 0], stun: 0.1, special: true }, 1); assert.equal(w.boss.hp, hp0, '登場の前に、傷が入る');
    if (how !== 'クリアにする') {
      // 近づくと掛け合い。飛ばすと、戦いが始まる
      window.warp(Math.floor(w.boss.x / 64) - 6, Math.round(w.boss.y / 64));
      assert.ok(until(() => { skipTalk(w); return w.boss.awake && !w.boss.invAll; }, 900), '戦いが始まらない');
    }
    pause(); pick('デバッグ'); pick('いまの話'); pick(how);
    if (how !== 'クリアにする') {
      debug.set('inv', true);
      assert.ok(until(() => { const b = w.bosses[0]; if (b && !b.dead && (n19 += 1) % 12 === 0) b.takeHit({ dmg: 60, kb: [0, 0], stun: 0.1 }, 1); return w.cleared; }, 9000), 'うーぱが倒れない');
      debug.set('inv', false);
    }
    assert.ok(until(() => { if (app.sceneName === 'play') skipTalk(w); if (app.sceneName === 'gacha') { tick(60); if (app.sceneName === 'gacha') window.tapk('Enter'); } return app.sceneName === 'result'; }, 3000), `${how}：結果まで進まない（${app.sceneName}）`);
    assert.ok(until(() => labels().includes('エンディングへ')), `${how}：「エンディングへ」が無い（${labels().join(' / ')}）`);
    assert.ok(until(() => { tick(60); if (app.sceneName === 'result') pick('エンディングへ'); return app.sceneName === 'ending'; }, 60), `${how}：「エンディングへ」が押せない`); // 結果のメニューは、手が止まってから使える
    save.store(); assert.ok(!disk().ending, `${how}：記録しない回のエンディングで、見た印が残った`);
    app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ'); pick('行き先'); pick('始める所：ボスの手前'); pick('始める所：ゴールの手前');
    app.go('home', { open: 'settings', at: 'デバッグ' });
  }
  save.store(); assert.equal(localStorage.getItem('zanact.save.v1'), g19, '第十九話の回が記録に残った');
  pick('デバッグ'); pick('記録と解放'); pick('エンディング：見た'); assert.equal(disk().ending, true); pick('エンディング：まだ'); assert.equal(disk().ending, false);
  // 行き先から見ても、印は付かない。いつもの見方なら付く
  app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ'); pick('行き先'); pick('エンディング'); assert.equal(app.sceneName, 'ending');
  tick(30); save.store(); assert.equal(disk().ending, false, '行き先からのエンディングで、見た印が残った');
  app.go('ending', { back: 'select' }); assert.equal(disk().ending, true, 'ふつうに見たのに、印が付かない'); save.data.ending = false; save.store();
  app.go('home', { open: 'settings', at: 'デバッグ' });
  ok('第十八・十九話と、うーぱ戦');
  // 図鑑の相手役：戦いが始まると「会った」、勝つと「勝った数」。始まる前は載らない。画面は、キーで全部のますへ行けて、会った相手にだけ札が出る
  const setR = (v) => { setRivals(v, save.data); save.store(); };
  setR(0);
  for (const which of [1, 2, 3]) {
    await window.startSpecial(false, 0, which); const w = W(), b = w.boss, id = b.variant; tick(5);
    assert.equal(rivalStage(id, save.data), 0, `${id}：会う前に載る`);
    window.warp(Math.floor(b.x / 64) - 6, Math.round(b.y / 64));
    assert.ok(until(() => { skipTalk(w); return b.awake; })); tick(2); assert.equal(rivalStage(id, disk()), 1, `${id}：会ったのに、記録に無い`);
    b.hpFloor = 0; w.onEnemyKilled(b); assert.equal(rivalStage(id, save.data), 2); assert.equal(save.data.dex[id], 1);
    app.go('home');
  }
  setR(0); const opened = []; const openWas = window.open; window.open = (u) => { opened.push(u); return {}; };
  const settle = async () => { for (let i = 0; i < 30; i += 1) { await new Promise((r) => setTimeout(r, 5)); tick(1); } };
  for (const v of [0, 1, 2]) {
    setR(v); app.go('dex'); tick(2);
    for (let i = 0; i < 3; i += 1) window.tapk('ArrowUp'); for (let i = 0; i < 8; i += 1) window.tapk('ArrowLeft');
    for (let i = 0; i < 3; i += 1) window.tapk('ArrowDown'); // 左の列を下りて、相手役の左端へ
    opened.length = 0;
    for (const r of RIVALS) { const n = opened.length; window.tapk('Enter'); await settle(); assert.equal(opened[n], v && rivalLink(r) ? rivalLink(r).url : undefined, `${r.name}（段階${v}）の札`); assert.equal(app.sceneName, 'dex'); window.tapk('ArrowRight'); }
    window.tapk('ArrowDown'); window.tapk('ArrowDown'); window.tapk('Enter'); assert.equal(app.sceneName, 'home', '相手役の段から、メニューへ下りられない');
  }
  window.open = openWas; setR(0);
  ok('図鑑の相手役');
  // 対バン・対戦の相手も、登場の前は（必殺技でも）傷が入らない。登場して構えたら、入る
  for (const which of [1, 2]) {
    await window.startSpecial(false, 0, which); // 0：1コマも進んでいないうちから
    const w = W(), b = w.boss, hp0 = b.hp, hit = () => { for (const special of [false, true]) b.takeHit({ dmg: 60, kb: [0, 0], stun: 0.1, special, heavy: true }, 1); };
    hit(); for (let i = 0; i < 40; i += 1) { tick(1); hit(); }
    assert.ok(!b.awake, '始まった所で、もう気づいている'); assert.equal(b.hp, hp0, `${b.def.title}：登場の前に、傷が入る`); assert.equal(b.hitstunAcc || 0, 0);
    window.warp(Math.floor(b.x / 64) - 6, Math.round(b.y / 64));
    assert.ok(until(() => b.awake && b.rv.act === 'intro'), '登場しない'); hit(); assert.equal(b.hp, hp0, '登場の間に、傷が入る');
    assert.ok(until(() => { if (b.rv.act !== 'intro') hit(); return b.hp < hp0; }), `${b.def.title}：登場のあとも、傷が入らない`);
  }
  app.go('home', { open: 'settings', at: 'デバッグ' });
  ok('対バン・対戦の相手は、登場の前に傷が入らない');
  // ガチャの演出：レア度を選べて、チケットも出た物も記録に触らない
  const g0 = localStorage.getItem('zanact.save.v1');
  for (const row of [...RARITY.map((q) => `1回：${q.name}`), '10回']) {
    pick('デバッグ'); pick('行き先'); pick('ガチャの演出'); pick(row);
    assert.equal(app.sceneName, 'gacha');
    assert.ok(until(() => { if (app.sceneName === 'gacha') { tick(60); if (app.sceneName === 'gacha') window.tapk('Enter'); } return app.sceneName === 'home'; }), `ガチャから戻らない：${row}`);
  }
  save.store(); assert.equal(localStorage.getItem('zanact.save.v1'), g0);
  ok('行き先');

  // 10. 全部の項目を入れて、ぜんぶ切る
  pick('デバッグ');
  for (const [page, group] of [['強さ', 'power'], ['画面の確認', 'view']]) { pick(page); for (const it of DEBUG_ITEMS.filter((x) => x.group === group)) pick(it.name); pick('もどる'); }
  assert.equal(debug.marks().length, DEBUG_ITEMS.length); assert.ok(debug.on);
  tick(2);
  pick('効いている項目'); assert.equal(debug.on, false);
  ok('項目の入り切り');

  // 10b. コマ送り：止まっている間も、キーとパッドでポーズを何度でも開け閉めできる。離して押し直したボタンも効く
  const playing = () => app.sceneName === 'play' && !W().paused;
  const frame = (n = 1) => { for (let i = 0; i < n; i += 1) if (debug.time(1 / 60, playing(), 1 / 60) >= 1 / 60) tick(1); };
  const key = (type, code) => window.dispatchEvent(Object.assign(new Event(type), { code, key: code }));
  const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0] };
  const padWas = navigator.getGamepads;
  navigator.getGamepads = () => [pad];
  const { input } = await import('/src/input.js');
  window.startS('s1', 5); debug.set('step', true); frame(2);
  const press = {
    Esc: (n) => { key('keydown', 'Escape'); frame(n); key('keyup', 'Escape'); frame(n); },
    パッド: (n) => { const b = pad.buttons[W().paused ? 1 : 9]; b.pressed = true; frame(n); b.pressed = false; frame(n); }, // 開くのは Start、閉じるのは B
  };
  for (const [name, push] of Object.entries(press)) for (let i = 0; i < 3; i += 1) {
    push(3); assert.ok(W().paused, `${name} でポーズに入れない（${i + 1}回目）`);
    push(3); assert.ok(!W().paused, `${name} でポーズから戻れない（${i + 1}回目）`);
  }
  let t = W().time; frame(20); assert.equal(W().time, t, '押していないのに進む');
  for (let i = 0; i < 3; i += 1) {
    t = W().time; pad.buttons[2].pressed = true; frame(5);
    assert.ok(W().time > t && W().time < t + 1.5 / 60, 'パッドのボタンで、ちょうど1コマ進まない'); assert.ok(input.pressed('attack'), `押し直しが効かない（${i + 1}回目）`);
    pad.buttons[2].pressed = false; frame(5);
  }
  navigator.getGamepads = padWas; debug.allOff();
  app.go('home', { open: 'settings', at: 'デバッグ' }); pick('デバッグ');
  ok('コマ送りの間の、キーとパッド');

  // 11. デバッグ前へ戻す・行を隠す
  pick('記録の控え'); pick('デバッグ前へ戻す'); pick(labels().find((l) => l.endsWith('の記録へ戻す')));
  assert.equal(save.data.lv, 7); assert.equal(save.data.coins, 55); assert.equal(disk().exp, 30); assert.equal(debug.backup(), null);
  pick('デバッグの行を隠す'); assert.equal(debug.shown, false); assert.equal(localStorage.getItem('zanact.debug'), null);
  assert.ok(!labels().includes('デバッグ'));
  ok('デバッグ前へ戻す・行を隠す');
  assert.deepEqual(errors, []);
  console.log('ぜんぶ ok');
}
