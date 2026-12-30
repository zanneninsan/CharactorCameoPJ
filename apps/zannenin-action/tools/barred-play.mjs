// ランキングに載らない記録（デバッグで書きかえた物）の人への知らせと、記録の初期化の、本物のゲームを通した点検。画面は出さない。雲は偽物。tools/barred.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/barred-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { cloud } = await import('/src/cloud.js');
  const { save, cleanRecord } = await import('/src/save.js');
  const { debug } = await import('/src/debug.js');
  const { BARRED } = await import('/src/account-scene.js');
  const { tutorialFlag } = await import('/src/tutorial-flag.js');
  const fake = await import('/tools/cloud-fake.js');
  const app = window.__app, tick = window.__tick;
  const ok = (name) => console.log(`ok ${name}`);
  const labels = () => window.__menu.items.map((r) => r.label);
  const row = (head) => labels().some((l) => l.startsWith(head));
  const pick = (head) => { if (app.sceneName === 'rank' && app.scene.focus !== 'menu') window.tapk('Enter'); const i = labels().findIndex((l) => l.startsWith(head)); assert.ok(i >= 0, `行が無い：${head}（${labels().join(' / ')}）`); assert.ok(!window.__menu.items[i].disabled, `押せない：${head}`); window.__menu.index = i; window.tapk('Enter'); };
  const until = async (f, what) => { for (let i = 0; i < 300; i += 1) { tick(2); if (f()) return; await new Promise((r) => setTimeout(r, 4)); } assert.fail(`${what}（${app.sceneName}：${labels().join(' / ')}）`); };
  // 描いた字を集める（折り返しは、つなげて読む）
  const said = () => { const out = [], keep = {}; app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s) => out.push(String(s)) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 12 }) : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } })); return out.join(''); };
  const REC = { coins: 40, cleared: { s1: true }, total: { clears: 3 }, profile: { name: 'ためし', icon: '', hide: false } };
  const sit = async (rec, docs) => {
    app.go('home'); for (const k of ['v1', 'backup', 'owner', 'base', 'rank', 'turn', 'tags', 'shelf', 'known']) localStorage.removeItem(`zanact.cloud.${k}`); localStorage.removeItem('zanact.debug.backup'); await fake.off();
    save.data = cleanRecord(rec); save.store(); const s = await fake.show(null, { delay: 1, gap: 0 }); Object.assign(s.server.docs, docs); return s;
  };
  const home = () => { app.go('home'); tick(2); return said(); };
  tutorialFlag.mark('skip');

  // 1. 載る人・自分で「載らない」を選んでいる人・印の無い古い記録には、知らせも初期化も出ない
  await sit(REC); assert.ok(!home().includes('載らない')); app.go('rank'); tick(2); assert.ok(!said().includes(BARRED) && !row('記録を初期化する') && row('ログイン・連携')); app.go('account'); await until(() => row('アカウント連携'), '開かない'); assert.ok(!row('記録を初期化する')); ok('載る人には、出ない');

  // 2. ログインしていない人：ホームの印 → ランキングの知らせ → 初期化の確認 → やめると、何も変わらない
  const { server } = await sit(REC); debug.write(() => { save.data.coins = 9999; });
  assert.ok(home().includes('載らない')); ok('ホームに印');
  app.go('rank'); tick(2); assert.ok(said().includes(BARRED)); assert.deepEqual(labels(), ['記録を初期化する', 'プロフィール', 'もどる']); ok('ランキングに知らせ');
  pick('記録を初期化する'); assert.equal(app.sceneName, 'account'); assert.deepEqual([app.scene.mode, window.__menu.index, ...labels()], ['wipe', 0, 'やめる', 'デバッグ前の記録へ戻す', '記録を初期化する']);
  window.tapk('Enter'); assert.equal(app.sceneName, 'rank'); assert.equal(save.data.coins, 9999); ok('やめると、ランキングへもどる');
  // 初期化 → 連携 → 載る（通し）
  pick('記録を初期化する'); pick('記録を初期化する'); assert.deepEqual([save.data.coins, save.data.debugged, save.data.profile.name, cloud.rank.barred], [0, undefined, 'ためし', false]); assert.ok(said().includes('アカウント連携をすると、ランキングに載る')); assert.ok(!row('記録を初期化する')); assert.ok(!home().includes('載らない')); ok('初期化');
  app.go('account'); await until(() => row('アカウント連携') && !window.__menu.items[0].disabled, 'つながらない'); pick('アカウント連携'); await until(() => row('いま保存する') && Object.keys(server.ranks).length === 1, '載らない'); assert.equal(Object.values(server.ranks)[0].name, 'ためし'); ok('初期化 → 連携 → 載る');

  // 3. デバッグ前の控えへ戻しても、載る。控えに印があれば（前の版が置いた物）、出さない
  const b = await sit(REC); debug.write(() => { save.data.coins = 9999; }); app.go('account'); await until(() => row('アカウント連携') && !window.__menu.items[0].disabled, 'つながらない'); assert.ok(said().includes(BARRED));
  pick('記録を初期化する'); pick('デバッグ前の記録へ戻す'); await until(() => app.scene.mode === 'main', '戻らない'); assert.deepEqual([save.data.coins, cloud.rank.barred], [40, false]); pick('アカウント連携'); await until(() => Object.keys(b.server.ranks).length === 1, '載らない'); assert.equal(Object.values(b.server.ranks)[0].coins, 40); ok('デバッグ前へ戻す → 載る');
  await sit({ ...REC, debugged: true }); debug.saveBackup(); app.go('account', { wipe: true }); tick(2); assert.deepEqual(labels(), ['やめる', '記録を初期化する']); ok('印のある控えは、出さない');

  // 4. アカウントの記録に印がある：ログインの確認で伝える → ログインのあとも知らせが出て、初期化すると、クラウドも替わって載る。「載らない」を選んでいる人には、その旨
  const marked = JSON.stringify(cleanRecord({ ...REC, coins: 777, debugged: true, profile: { name: 'ためし', icon: '', hide: true } }));
  const d = await sit(REC, { 'user-a': { data: marked, rev: 3, v: '0.24.0', dbg: true, sum: {}, at: 1 } }); app.go('account'); await until(() => row('ログイン') && !window.__menu.items[1].disabled, 'つながらない');
  pick('ログイン'); await until(() => app.scene.mode === 'gate', '確かめない'); assert.ok(said().includes('アカウントの記録は、ランキングに載らない')); pick('ログインする'); await until(() => row('いま保存する'), 'ログインできない'); assert.ok(said().includes(BARRED)); assert.equal(Object.keys(d.server.ranks).length, 0); ok('ログインの確認で伝える');
  pick('記録を初期化する'); assert.ok(said().includes('ログイン中なので、クラウドの記録も入れかわる')); pick('記録を初期化する'); assert.ok(said().includes('「ランキングに載る」を「はい」にすると')); await until(() => { const r = JSON.parse(d.server.docs['user-a'].data); return r.coins === 0 && !r.debugged && !cloud.waiting; }, 'クラウドが替わらない'); assert.equal(Object.keys(d.server.ranks).length, 0);
  pick('ランキングに載る：いいえ'); await until(() => Object.keys(d.server.ranks).length === 1, '載らない'); ok('ログイン中の初期化 → 載る');

  // 5. 載らない記録のまま、ログアウト → まっさらなので出ない。ログインが切れているとき（札）も、初期化はすすめない。ログインすると、また出る
  save.data.debugged = true; save.store(); pick('いま保存する'); await until(() => !cloud.waiting, '保存できない'); pick('ログアウト'); pick('ログアウトする'); await until(() => row('アカウント連携') && !window.__menu.items[1].disabled, 'ログアウトできない'); assert.ok(!cloud.rank.barred && !row('記録を初期化する')); assert.ok(!home().includes('載らない'));
  app.go('account'); await until(() => row('ログイン') && !window.__menu.items[1].disabled, 'つながらない'); pick('ログイン'); await until(() => row('いま保存する'), 'ログインできない'); assert.ok(said().includes(BARRED) && row('記録を初期化する'));
  d.dev.uid = ''; app.go('home'); cloud._use(d.dev.connect); await cloud.prepare(); await until(() => app.sceneName === 'account' && row('ログインする'), '札が出ない'); assert.ok(!row('記録を初期化する')); ok('ログアウト中・札では、出さない');

  // 6. ログイン中に「デバッグ前の記録へ戻す」：選んだとおりにクラウドも替わり、「どちらの記録を使う？」とは聞かない → 載る
  const e = await sit(REC); app.go('account'); await until(() => row('アカウント連携') && !window.__menu.items[0].disabled, 'つながらない'); pick('アカウント連携'); await until(() => Object.keys(e.server.ranks).length === 1 && !cloud.waiting, '載らない');
  debug.write(() => { save.data.coins = 9999; save.data.cleared.s2 = true; }); pick('いま保存する'); await until(() => Object.keys(e.server.ranks).length === 0 && !cloud.waiting, '載ったまま'); app.go('account'); await until(() => row('記録を初期化する') && cloud.ready, '知らせが出ない');
  pick('記録を初期化する'); pick('デバッグ前の記録へ戻す'); await until(() => app.scene.mode !== 'wipe', '戻らない'); assert.ok(said().includes('ランキングに載るようになった')); await until(() => { assert.notEqual(app.scene.mode, 'ask', '選んだのに、また聞いた'); return JSON.parse(e.server.docs['user-a'].data).coins === 40; }, 'クラウドが替わらない'); save.data.profile.hide = true; cloud.rank.show(true); await until(() => Object.values(e.server.ranks)[0]?.coins === 40, '載らない'); ok('ログイン中に、デバッグ前へ戻す → 載る');

  // 7. 確認を開いている間に、別のタブが、別の人の記録に替えた：その記録は消さない・戻さない
  for (const head of ['記録を初期化する', 'デバッグ前の記録へ戻す']) {
    await sit(REC); debug.write(() => { save.data.coins = 9999; }); app.go('account', { back: 'rank', wipe: true }); assert.equal(app.scene.mode, 'wipe');
    const other = JSON.stringify(cleanRecord({ ...REC, coins: 555, medals: { other: true } })); localStorage.setItem('zanact.save.v1', other); localStorage.setItem('zanact.cloud.turn', 'other-tab');
    pick(head); assert.equal(JSON.parse(localStorage.getItem('zanact.save.v1')).coins, 555, `別のタブの記録が替わった：${head}`); assert.equal(app.scene.mode, 'main'); assert.ok(said().includes('別のタブ'));
  }
  ok('別のタブが替えていたら、消さない');

  // 8. 端末に保存できない（空きが無い）：できたとは言わず、記録も、デバッグ前の控えも、そのまま。空けば、もう一度できる（2026-12-30、PR 287 の指摘）
  const put = localStorage.setItem, KEY = 'zanact.save.v1', room = (on) => { localStorage.setItem = on ? put : (k, v) => { if (k === KEY) throw new Error('いっぱい'); put(k, v); }; };
  for (const [head, coins] of [['記録を初期化する', 0], ['デバッグ前の記録へ戻す', 40]]) for (const on of [false, true]) {
    const s = await sit(REC); if (on) { app.go('account'); await until(() => row('アカウント連携') && !window.__menu.items[0].disabled, 'つながらない'); pick('アカウント連携'); await until(() => Object.keys(s.server.ranks).length === 1 && !cloud.waiting, '載らない'); }
    debug.write(() => { save.data.coins = 9999; }); if (on) { await cloud.saveNow(); } app.go('account', { back: 'rank', wipe: true }); assert.equal(app.scene.mode, 'wipe'); const was = localStorage.getItem(KEY);
    room(false); try { pick(head); } finally { room(true); }
    assert.ok(said().includes('端末に保存できなかった') && !said().includes('初期化した。') && !said().includes('戻した。'), head); assert.deepEqual([localStorage.getItem(KEY), save.data.coins, cloud.rank.barred, !!debug.backup()], [was, 9999, true, true], head);
    if (on) { await cloud.saveNow(); assert.equal(JSON.parse(s.server.docs['user-a'].data).coins, 9999, 'クラウドだけ替わった'); }
    pick('記録を初期化する'); pick(head); assert.deepEqual([JSON.parse(localStorage.getItem(KEY)).coins, cloud.rank.barred], [coins, false], head);
    if (on) await until(() => JSON.parse(s.server.docs['user-a'].data).coins === coins, 'クラウドが替わらない');
  }
  { await sit(REC); debug.write(() => { save.data.coins = 9999; }); app.go('shop'); tick(2); const i = labels().findIndex((l) => l.startsWith('さいしょから')); assert.ok(i >= 0, labels().join()); window.__menu.index = i; window.tapk('Enter'); room(false); try { pick('記録をすべて消す'); } finally { room(true); } assert.ok(said().includes('端末に保存できないので、消さなかった')); assert.equal(save.data.coins, 9999); }
  ok('端末に置けなければ、何も変えず、できたと言わない');

  await fake.off(); assert.deepEqual(errors, []); ok('エラーなし');
}
