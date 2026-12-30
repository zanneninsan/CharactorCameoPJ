// アカウントの画面（src/account-scene.js）の、本物のゲームを通した点検。画面は出さない。雲は偽物（tools/cloud-fake.js）。tools/cloud.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/account-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { cloud } = await import('/src/cloud.js');
  const { save, cleanRecord } = await import('/src/save.js');
  const fake = await import('/tools/cloud-fake.js');
  const app = window.__app, tick = window.__tick;
  const ok = (name) => console.log(`ok ${name}`);
  const labels = () => window.__menu.items.map((r) => r.label);
  const pick = (head) => { const i = labels().findIndex((l) => l.startsWith(head)); assert.ok(i >= 0, `行が無い：${head}（${labels().join(' / ')}）`); assert.ok(!window.__menu.items[i].disabled, `押せない：${head}`); window.__menu.index = i; window.tapk('Enter'); };
  const until = async (f, what) => { for (let i = 0; i < 300; i += 1) { tick(2); if (f()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail(`${what}（${app.sceneName}：${labels().join(' / ')}）`); };
  const row = (head) => labels().some((l) => l.startsWith(head));
  const settings = () => app.go('home', { open: 'settings' });
  const sit = (rec) => { save.data = cleanRecord(rec); save.store(); for (const k of ['v1', 'backup', 'owner', 'base', 'turn', 'tags', 'shelf', 'known']) localStorage.removeItem(`zanact.cloud.${k}`); };


  // 1. 設定が空のとき：行が無い
  const near = { cleared: { s1: true }, coins: 40 }; // 引きついだ人の形なので、設定に「引きつぎ先を えらぶ」も出る。行の数は、同じ記録どうしで比べる
  sit(near); cloud._use(null, {}); settings(); assert.ok(!row('アカウント')); const plain = labels().length; ok('設定が空なら、行が無い');

  // 2. ログイン → 保存
  sit(near);
  const { server, dev } = await fake.show(app, { delay: 1, gap: 0 });
  assert.equal(labels().length, plain + 1); pick('アカウント'); assert.equal(app.sceneName, 'account');
  await until(() => window.__menu.items[0].label === 'アカウント連携' && !window.__menu.items[0].disabled, 'つながらない');
  server.popup = 'popup-closed-by-user'; pick('アカウント連携'); await until(() => server.log.includes('login') && row('アカウント連携'), 'やめたのに戻らない'); assert.equal(cloud.on, false); server.popup = '';
  // ログインを選んだのに、まだ記録が無い → やめる（作りかけのアカウントも残らない）
  pick('ログイン'); await until(() => row('この端末の記録を連携する'), '確かめの画面が出ない'); assert.equal(labels()[0], 'やめる'); assert.equal(window.__menu.index, 0); assert.equal(cloud.on, false); window.tapk('Enter'); await until(() => row('アカウント連携') && !window.__menu.items[0].disabled, 'やめられない'); assert.deepEqual([server.users, server.docs, server.members], [{}, {}, {}]); ok('ログイン → 記録が無い → やめる');
  // 確かめている途中で画面を離れたら、やめたのと同じ
  pick('ログイン'); await until(() => row('この端末の記録を連携する'), '確かめの画面が出ない'); app.go('home'); await until(() => !dev.uid, 'ログインが残った'); assert.deepEqual([cloud.on, cloud.gate, server.users], [false, null, {}]);
  app.go('account'); await until(() => row('アカウント連携') && !window.__menu.items[0].disabled, 'つながらない'); ok('途中で離れる');
  pick('アカウント連携'); await until(() => row('いま保存する'), '連携できない'); await until(() => !cloud.waiting, '上がらない');
  assert.equal(JSON.parse(server.docs['user-a'].data).coins, 40); ok('連携すると、記録が上がる');
  save.data.coins = 50; save.store(); pick('いま保存する'); await until(() => row('いま保存する') && !cloud.waiting, '保存できない'); assert.equal(JSON.parse(server.docs['user-a'].data).coins, 50); ok('いま保存する');
  window.tapk('Escape'); assert.equal(app.sceneName, 'home'); assert.equal(window.__menu.items[window.__menu.index].label, 'アカウント'); ok('もどると、設定のアカウントの行');

  // 3. 別の端末で進んでいた → ホームで選ぶ画面 → あとで → もう一度は出さない → 選ぶ → 控えから戻す
  await fake.other({ cleared: { s1: true, s2: true }, coins: 500 });
  save.data.coins = 60; save.store(); await cloud.saveNow(); assert.equal(cloud.due(), 'ask');
  settings(); tick(60); assert.equal(app.sceneName, 'home', '設定を開いている最中に、画面が移った');
  app.go('home'); tick(60); assert.equal(app.sceneName, 'account'); tick(2); assert.equal(labels()[0], 'あとで選ぶ'); window.tapk('Escape'); assert.equal(app.sceneName, 'home'); tick(90); assert.equal(app.sceneName, 'home', 'あとで、と言ったのに、また出た');
  app.go('home'); tick(60); tick(2); pick('クラウドの記録を使う'); await until(() => app.sceneName === 'home', 'ホームへ戻らない'); assert.equal(save.data.coins, 500); ok('ホームで選ぶ');
  app.go('account'); await until(() => row('選ばなかった記録へ戻す'), '控えの行が無い'); pick('選ばなかった記録へ戻す'); assert.equal(labels()[0], 'やめる'); pick('控えの記録へ戻す'); assert.equal(save.data.coins, 60); await until(() => row('いま保存する'), '戻らない'); ok('控えから戻す');

  // 4. 片方だけ進んでいる → 選ばせずに、続きを使う
  await cloud.saveNow(); await fake.other({ cleared: { s1: true, s2: true, s3: true }, coins: 700 }); await cloud.saveNow(); app.go('home'); tick(60); await until(() => app.sceneName === 'home' && save.data.coins === 700, '続きにならない'); ok('片方だけなら、続き');

  // 4.5 自作ステージ：保存すると上がり、別の端末の物が一覧に届く。11本目は足せない
  const lv = await import('/src/userlevels.js'), { blankLevel, serializeLevel } = await import('/src/level.js');
  const stage = (name) => ({ ...serializeLevel(blankLevel()), name });
  lv.saveUserLevel(stage('ひとつめ')); await cloud.saveNow(); assert.equal(Object.keys(server.stages['user-a'].stages).length, 1);
  app.go('userlevels'); tick(2); assert.ok(row('ひとつめ')); pick('ひとつめ'); tick(5); assert.equal(app.sceneName, 'play'); app.go('userlevels'); tick(2); window.__menu.index = labels().indexOf('ステージをつくる');
  const box = server.stages['user-a']; box.stages.ufromother = JSON.stringify({ at: 5, level: stage('別の端末から') }); box.rev += 1;
  await cloud.saveNow(); tick(2); assert.ok(row('別の端末から'), '届いたのに、一覧に出ない'); assert.equal(labels()[window.__menu.index], 'ステージをつくる', '選んでいた行がずれた');
  for (let i = 0; i < 8; i += 1) assert.ok(lv.saveUserLevel(stage(`数${i}`))); assert.equal(lv.saveUserLevel(stage('11本目')), ''); await cloud.saveNow(); assert.equal(cloud.stages.kept, 10); ok('自作ステージ');

  // 5. ログアウト → 確かめる → 端末はまっさら（記録はしまってある）
  const logout = async () => { app.go('account'); await until(() => row('ログアウト'), 'ログアウトの行'); pick('ログアウト'); assert.equal(labels()[0], 'やめる'); assert.equal(window.__menu.index, 0); pick('ログアウトする'); await until(() => row('ログイン') && !window.__menu.items[0].disabled, 'ログアウトできない'); assert.equal(save.data.coins, 0); };
  app.go('account'); await until(() => row('ログアウト'), 'ログアウトの行'); pick('ログアウト'); window.tapk('Enter'); await until(() => row('いま保存する'), 'やめられない'); assert.equal(cloud.on, true); assert.equal(save.data.coins, 700);
  await logout(); assert.equal(lv.listUserLevels().length, 10, '自作ステージが消えた'); assert.equal(labels()[window.__menu.index], 'ログイン', 'しまってあるのに、ログインの行に置かれない'); ok('ログアウト');
  // まっさらで少し遊んでから、別のアカウント（記録あり）へ：連携を選んでも、ログインになる事と、失われる事を伝える → やめる → 進む。前の人の記録へは戻せない
  save.data.coins = 7; save.store();
  server.docs['user-b'] = { ...server.docs['user-a'], data: JSON.stringify(cleanRecord({ cleared: { s1: true }, coins: 11 })), rev: 2 }; dev.account = 'user-b';
  app.go('home'); app.go('account'); await until(() => row('ログイン') && !window.__menu.items[1].disabled, 'つながらない'); assert.equal(labels()[window.__menu.index], 'ログイン', '前にログインしていた端末で、ログインの行に置かれない');
  pick('アカウント連携'); await until(() => row('ログインする'), '確かめの画面が出ない'); assert.equal(window.__menu.index, 0); assert.equal(cloud.gate.kind, 'link'); assert.equal(cloud.gate.say, 'lose'); window.tapk('Escape'); await until(() => row('アカウント連携') && !window.__menu.items[0].disabled, 'やめられない'); assert.equal(save.data.coins, 7); assert.ok(server.docs['user-b']);
  pick('アカウント連携'); await until(() => row('ログインする'), '確かめの画面が出ない'); pick('ログインする'); await until(() => row('ログアウト'), 'ログインできない'); assert.equal(save.data.coins, 11); assert.ok(!row('選ばなかった記録へ戻す'), 'ほかの人の控えが出ている');
  await logout(); assert.equal(JSON.parse(server.docs['user-b'].data).coins, 11); assert.equal(JSON.parse(server.docs['user-a'].data).coins, 700); dev.account = 'user-a'; ok('連携を選んで、ログインになる');
  // 同じアカウントで入り直すと、聞かずに続き。ログインが切れると、ホームから札へ → ログインで続き → 切れる → まっさらで始める → ログインで戻る
  pick('ログイン'); await until(() => row('連携を切る'), '入り直せない'); assert.equal(save.data.coins, 700);
  const cut = async () => { dev.uid = ''; app.go('home'); cloud._use(dev.connect); await cloud.prepare(); tick(60); await until(() => app.sceneName === 'account' && row('ログインする') && !window.__menu.items[0].disabled, '札が出ない'); assert.equal(cloud.locked, 'login'); };
  await cut(); pick('ログインする'); await until(() => app.sceneName === 'home' || row('連携を切る'), '札から入れない'); assert.equal(cloud.locked, ''); assert.equal(save.data.coins, 700);
  // ホームに来た直後の連打や、ホームを通らない入口からも、遊び始められない。ログインすると、行こうとしていた先へ進む
  dev.uid = ''; app.go('title'); cloud._use(dev.connect); await cloud.prepare(); assert.equal(cloud.locked, 'login'); app.go('home', { hello: true });
  for (let i = 0; i < 8; i += 1) { window.tapk('Enter'); assert.ok(['home', 'account'].includes(app.sceneName), app.sceneName); if (app.sceneName === 'account') break; Object.assign(app.pointer, { x: 1100, y: 250, clicked: true, moved: true }); tick(1); }
  app.go('home'); tick(1); window.startS('s1', 5); assert.equal(app.sceneName, 'account'); await until(() => row('ログインする') && !window.__menu.items[0].disabled, '札が出ない'); pick('ログインする'); await until(() => app.sceneName === 'play', '行こうとしていた先へ進まない'); assert.equal(cloud.on, true); app.go('home'); ok('遊び始める入口');
  // うでだめしなど、ホームを通らずに遊び始める画面にいる間に、別のタブがログインの状態を変えた：遊び始めずに、合わせてからホームへ
  app.go('challenge'); tick(5); localStorage.setItem('zanact.cloud.turn', 'other-tab'); assert.deepEqual([cloud.locked, cloud.moved], ['', true]); window.startS('s1', 0); assert.equal(app.sceneName, 'account', '古い記録のまま、遊び始めた'); await until(() => app.sceneName === 'home', 'ホームへ戻らない'); assert.equal(cloud.moved, false); assert.equal(save.data.coins, 700); ok('別のタブが変えたあとの入口');
  // 別の人の記録が置いてある（古いタブが書き戻した）まま、もらったステージの URL で開いた：いまの人の記録に替えてから、そのステージへ。つながらない間は、遊び始めない
  for (const down of ['', 'unavailable']) {
    const { stageLevel } = await import('/src/levels.js'), other = JSON.stringify(cleanRecord({ cleared: { s1: true }, medals: { other: true }, coins: 333, total: { kills: 50, coins: 333, clears: 1 } }));
    localStorage.setItem('zanact.cloud.known', JSON.stringify([...JSON.parse(localStorage.getItem('zanact.cloud.known') || '[]'), { uid: 'user-z', signs: ['cs1', 'mother'] }]));
    localStorage.setItem('zanact.save.v1', other); save.load(); app.go('title'); server.down = down; cloud._use(dev.connect); assert.deepEqual([cloud.on, cloud.locked, cloud.moved, cloud.foreign, cloud.shut], [true, '', false, true, true]);
    app.go('play', { level: stageLevel('s1'), from: 'share', onExit: () => app.go('home') }); assert.equal(app.sceneName, 'account', '別の人の記録で、遊び始めた');
    if (down) { for (let i = 0; i < 40; i += 1) { tick(2); await new Promise((r) => setTimeout(r, 5)); } assert.equal(app.sceneName, 'account'); assert.equal(save.data.coins, 333); window.tapk('Escape'); assert.equal(app.sceneName, 'title'); server.down = ''; app.go('home'); await until(() => save.data.coins === 700 && app.sceneName === 'home', 'つながったのに、替わらない'); }
    else { await until(() => app.sceneName === 'play', 'もらったステージへ進まない'); assert.equal(save.data.coins, 700); app.go('home'); tick(2); }
    assert.equal(cloud.shut, false);
  }
  ok('別の人の記録が置いてあるときの入口');
  await cut(); pick('まっさらの記録で始める'); await until(() => save.data.coins === 0 && !cloud.locked, 'まっさらにならない'); assert.equal(cloud.on, false); app.go('home'); tick(60); assert.equal(app.sceneName, 'home', '札がまた出た');
  app.go('account'); await until(() => row('ログイン') && !window.__menu.items[1].disabled, 'つながらない'); pick('ログイン'); await until(() => row('連携を切る'), 'しまった記録へ戻れない'); assert.equal(save.data.coins, 700); ok('札');
  pick('連携を切る'); assert.equal(labels()[0], 'やめる'); assert.equal(window.__menu.index, 0); window.tapk('Enter'); tick(2); assert.ok(row('いま保存する')); assert.ok(server.docs['user-a']);
  dev.fresh = false; pick('連携を切る'); tick(1); pick('連携を切って、消す'); await until(() => row('Google でログインし直して消す'), '確かめの画面が出ない'); assert.ok(server.docs['user-a']);
  pick('Google でログインし直して消す'); await until(() => row('アカウント連携'), '消し終わらない'); assert.deepEqual([Object.keys(server.docs), server.stages], [['user-b'], {}]); assert.equal(lv.listUserLevels().length, 10); assert.equal(save.data.coins, 700); assert.equal(cloud.on, false); ok('消す');

  // 6. つながらないとき：遊べて、もう一度ためせる
  server.down = 'unavailable'; cloud._use(dev.connect); app.go('account'); await until(() => row('もう一度つなぐ'), 'つながらない案内が出ない'); server.down = ''; pick('もう一度つなぐ'); await until(() => row('アカウント連携') && !window.__menu.items[0].disabled, 'つなぎ直せない'); ok('つながらないとき');

  // 7. 話の最中は、画面が移らない
  pick('アカウント連携'); await until(() => row('いま保存する'), '入れない'); await cloud.saveNow(); await fake.other({ cleared: { s1: true }, coins: 9 }); save.data.coins += 1; save.store(); await cloud.saveNow(); assert.equal(cloud.due(), 'ask');
  window.startS('s1', 5); tick(120); assert.equal(app.sceneName, 'play'); ok('遊んでいる最中は、出ない');
  await fake.off(); cloud._use(null, {}); settings(); assert.ok(!row('アカウント')); assert.deepEqual(errors, []);
}
