// クラウド保存（src/cloud.js）の点検。使い方：node --test tools/cloud.test.mjs
// 雲の口を偽物（tools/cloud-fake.js）に差し替え、時計も止めて、2台の端末のやりとりを通す。本物の Firebase には、つながない。
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1.8e12 });
const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
const heard = {};
const on = (n, f) => { (heard[n] ||= []).push(f); };
let full = false; // 端末の保存がいっぱい
const phone = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('いっぱい'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) });
set('window', { addEventListener: on }); set('document', { addEventListener: on, visibilityState: 'visible' }); set('localStorage', phone(new Map()));
console.warn = () => {};

await import('../src/characters.js');
const { save, cleanRecord } = await import('../src/save.js');
const { cloud, outline, inApp, why, DATA_MAX } = await import('../src/cloud.js');
const { FIREBASE, configured } = await import('../src/cloud-config.js');
const { createServer } = await import('./cloud-fake.js');
const { VERSION } = await import('../src/version.js');
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const settle = async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setImmediate(r)); };
const pass = async (sec) => { for (let i = 0; i < sec; i += 1) { mock.timers.tick(1000); await settle(); } };
// 端末を1台つくる。use で、その端末の前に座る（ページを開きなおしたのと同じ）
function phoneOf(server, rec = {}, account) {
  const m = new Map([['zanact.save.v1', JSON.stringify(cleanRecord(rec))]]), dev = server.device(account);
  return { m, dev, async use() { set('localStorage', phone(m)); save.load(); cloud._use(dev.connect); await settle(); return this; }, saved: () => JSON.parse(m.get('zanact.save.v1')) };
}
const play = (fn) => { fn(save.data); save.store(); };
const inCloud = (server, id = 'user-a') => JSON.parse(server.docs[id].data);
const login = async () => { assert.equal(await cloud.prepare(), true); const r = await cloud.login(); await settle(); return r; };
const FAR = { cleared: { s1: true, s2: true, s3: true }, coins: 300 }, NEAR = { cleared: { s1: true }, coins: 40 };

test('設定が空：行も見張りも無く、通信もしない。読み込みにも SDK が入らない', async () => {
  assert.deepEqual(Object.values(FIREBASE), ['', '', '', '']); assert.equal(configured(FIREBASE), false);
  assert.equal(configured({ apiKey: 'a', authDomain: 'b', projectId: 'c', appId: ' ' }), false);
  cloud._use(null);
  assert.equal(cloud.enabled, false); assert.equal(save.onStore, null);
  cloud.visit(); save.store(); await pass(120);
  assert.equal(await cloud.prepare(), false); assert.equal(cloud.on, false); assert.equal(cloud.due(), ''); assert.equal(cloud.keep(), null); assert.equal(cloud.ready, false);
  assert.equal(localStorage.getItem('zanact.cloud.v1'), null); assert.deepEqual(Object.keys(heard), []);
  // SDK の場所は1つのファイルだけ。そのファイルは、動的 import からしか読まれない
  for (const f of ['main', 'menus', 'cloud', 'account-scene', 'save']) { const t = src(`src/${f}.js`); assert.ok(!t.includes('gstatic'), f); assert.ok(!/from '\.\/cloud-firebase/.test(t), f); }
});
test('ログインしていない人：設定があっても、画面を開くまで何も読まない', async () => {
  const s = createServer(); await phoneOf(s, NEAR).use();
  cloud.visit(); play((d) => { d.coins += 1; }); await pass(120);
  assert.deepEqual(s.log, []); assert.equal(cloud.on, false);
});
test('はじめてのログイン1：クラウドが空なら、端末の記録を上げる', async () => {
  const s = createServer(); await phoneOf(s, NEAR).use();
  assert.equal(await login(), ''); await pass(20);
  assert.equal(s.docs['user-a'].rev, 1); assert.equal(inCloud(s).coins, 40); assert.deepEqual(s.docs['user-a'].sum, outline(save.data)); assert.equal(s.docs['user-a'].dbg, false); assert.equal(s.docs['user-a'].v, VERSION);
  assert.equal(cloud.due(), ''); assert.equal(cloud.waiting, false); assert.ok(cloud.at > 0);
});
test('はじめてのログイン2：端末がまっさらなら、クラウドを使う（まっさらな記録では上書きしない）', async () => {
  const s = createServer(); await phoneOf(s, FAR).use(); await login(); await pass(20);
  const b = phoneOf(s, { char: 'erise', diff: 'hard' }); await b.use(); await login(); await pass(30);
  assert.equal(inCloud(s).coins, 300); assert.equal(cloud.due(), 'take'); assert.equal(cloud.take(), true);
  assert.equal(save.data.coins, 300); assert.equal(b.saved().coins, 300); assert.equal(cloud.keep(), null); assert.equal(cloud.due(), '');
  await pass(60); assert.equal(s.docs['user-a'].rev, 1, '受け取っただけなのに、また上げた');
});
test('両方がまっさら：何も上げない', async () => {
  const s = createServer(); await phoneOf(s).use(); await login(); await pass(60);
  assert.deepEqual(s.docs, {}); assert.equal(cloud.waiting, false);
});
test('はじめてのログイン3：両方に記録があれば、選ぶまで何も変えない。選ばなかった側は控えになり、戻せる', async () => {
  for (const side of ['cloud', 'local']) {
    const s = createServer(); await phoneOf(s, FAR).use(); await login(); await pass(20);
    const b = phoneOf(s, NEAR); await b.use(); await login(); await pass(90);
    assert.equal(cloud.due(), 'ask'); assert.equal(b.saved().coins, 40); assert.equal(inCloud(s).coins, 300); assert.equal(cloud.take(), false);
    const two = cloud.sides(); assert.deepEqual([two.local.stages, two.cloud.stages, two.local.coins, two.cloud.coins], [1, 3, 40, 300]);
    play((d) => { d.coins += 2; }); await pass(30); assert.equal(inCloud(s).coins, 300, '選ぶ前に上げた');
    assert.equal(cloud.pick(side), true); await pass(30);
    const won = side === 'cloud' ? 300 : 42, lost = 342 - won;
    assert.equal(save.data.coins, won); assert.equal(inCloud(s).coins, won); assert.equal(cloud.due(), '');
    assert.equal(cloud.keep().from, side === 'cloud' ? 'local' : 'cloud'); assert.equal(cloud.keep().sum.coins, lost);
    assert.equal(cloud.restore(), true); await pass(30);
    assert.equal(save.data.coins, lost); assert.equal(inCloud(s).coins, lost); assert.equal(cloud.keep().sum.coins, won);
  }
});
test('控えを置けないときは、何も変えない', async () => {
  const s = createServer(); await phoneOf(s, FAR).use(); await login(); await pass(20);
  await phoneOf(s, NEAR).use(); await login();
  full = true; try { assert.equal(cloud.pick('cloud'), false); assert.equal(cloud.restore(), false); } finally { full = false; }
  assert.equal(save.data.coins, 40); assert.equal(cloud.due(), 'ask');
});
test('ふだん：続けて変わっても、まとめて上げる。変わらなければ上げない', async () => {
  const s = createServer(); await phoneOf(s, NEAR).use(); await login(); await pass(30);
  const n = s.log.filter((x) => x === 'write').length;
  for (let i = 0; i < 10; i += 1) { play((d) => { d.coins += 1; }); await pass(1); }
  await pass(20); const m = s.log.filter((x) => x === 'write').length - n;
  assert.ok(m >= 1 && m <= 2, `${m}回`); assert.equal(inCloud(s).coins, 50);
  const k = s.log.length; save.store(); await pass(60); assert.equal(s.log.filter((x) => x === 'write').length, n + m); assert.ok(s.log.length - k <= 1);
});
test('タブが隠れたら、待たずに上げる', async () => {
  const s = createServer(); await phoneOf(s, NEAR).use(); await login(); await pass(30);
  play((d) => { d.coins = 77; }); document.visibilityState = 'hidden'; for (const f of heard.visibilitychange) f(); await settle(); document.visibilityState = 'visible';
  assert.equal(inCloud(s).coins, 77);
});
test('番号の食い違い：別の端末で進んでいたら上書きせず、選んでもらう。片方だけ進んでいれば、その続き', async () => {
  const s = createServer(), a = phoneOf(s, NEAR), b = phoneOf(s);
  await a.use(); await login(); await pass(20); await b.use(); await login(); cloud.take(); await pass(20);
  play((d) => { d.coins = 90; d.cleared.s2 = true; }); await pass(30); assert.equal(s.docs['user-a'].rev, 2);
  // a は進んでいない → 続きを使う（設定だけ変えていても）
  await a.use(); play((d) => { d.diff = 'hard'; }); cloud.visit(); await pass(30);
  assert.equal(cloud.due(), 'take'); assert.equal(inCloud(s).coins, 90); cloud.take(); assert.equal(save.data.coins, 90); await pass(20);
  // 両方で進めた → 選んでもらう
  play((d) => { d.coins = 95; }); await pass(30); await b.use(); play((d) => { d.coins = 200; }); await pass(30);
  assert.equal(inCloud(s).coins, 95, '別の端末の進みを上書きした'); assert.equal(cloud.due(), 'ask');
  cloud.pick('local'); await pass(30); assert.equal(inCloud(s).coins, 200); assert.equal(cloud.keep().sum.coins, 95);
});
test('通信の失敗：端末の記録で遊べて、つながったら上げる', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); await login(); await pass(20);
  s.down = 'unavailable'; play((d) => { d.coins = 60; }); await pass(30);
  assert.equal(cloud.note, 'net'); assert.equal(cloud.waiting, true); assert.equal(a.saved().coins, 60); assert.equal(cloud.on, true);
  await a.use(); cloud.visit(); await pass(5); assert.equal(cloud.on, true, 'SDK を読めないだけで、ログアウトした'); assert.equal(cloud.note, 'net');
  s.down = ''; for (const f of heard.online) f(); await pass(30); assert.equal(inCloud(s).coins, 60); assert.equal(cloud.note, ''); assert.equal(cloud.waiting, false);
  s.down = 'unavailable'; play((d) => { d.coins = 61; }); await pass(30); s.down = ''; await pass(90); assert.equal(inCloud(s).coins, 61, '知らせが来なくても、間をおいて上げ直す');
});
test('書けたのに返事だけ届かない：別の端末の進みと取りちがえない', async () => {
  const s = createServer(); await phoneOf(s, NEAR).use(); await login(); await pass(20);
  s.dropReply = 1; play((d) => { d.coins = 70; }); await pass(6); play((d) => { d.coins = 71; }); await pass(150);
  assert.equal(cloud.due(), ''); assert.equal(inCloud(s).coins, 71); assert.equal(cloud.keep(), null);
});
test('返事が来ないまま：20秒であきらめて、画面を待たせない', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); await login(); await pass(20);
  const read = a.dev.api.read; a.dev.api.read = () => new Promise(() => {});
  let end = false; cloud.saveNow().then((r) => { end = r; }); await pass(25); assert.equal(end, 'net'); a.dev.api.read = read;
});
test('より新しい版で保存された記録・読めない記録には、さわらない', async () => {
  for (const [v, data, note] of [['99.0.0', JSON.stringify(cleanRecord(FAR)), 'newer'], [VERSION, '{こわれた', 'broken']]) {
    const s = createServer(); s.docs['user-a'] = { data, rev: 4, v, at: 1 };
    await phoneOf(s, NEAR).use(); await login(); await pass(90);
    assert.equal(cloud.note, note); assert.equal(s.docs['user-a'].rev, 4); assert.equal(s.docs['user-a'].data, data); assert.equal(cloud.due(), ''); assert.equal(save.data.coins, 40);
  }
});
test('キャラごとの成績と金の印、共通の金貨：ほかのキャラの分も丸ごと上がり、別の端末で戻る。あらましは全員の分', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); save.data.char = 'erise'; save.store(); await login(); await pass(20);
  play((d) => { d.char = 'hanabi'; d.coins += 7; d.seals.s1 = 3; d.cleared.s2 = true; d.best.s2 = { time: 50, maxCombo: 9, rank: 'S' }; }); await pass(30);
  const up = inCloud(s); assert.deepEqual([up.coins, up.by.hanabi.seals.s1, up.by.zannenin.seals.s1, up.by.hanabi.best.s2.rank], [47, 3, undefined, 'S']);
  assert.deepEqual([s.docs['user-a'].sum.stages, s.docs['user-a'].sum.coins, s.docs['user-a'].sum.seals], [2, 47, 2]);
  const b = phoneOf(s); await b.use(); await login(); await pass(20);
  assert.equal(cloud.due(), 'take'); assert.equal(cloud.take(), true); assert.deepEqual([b.saved().coins, b.saved().by.hanabi.seals.s1, b.saved().by.zannenin.cleared.s1], [47, 3, true]);
});
test('キャラを替えただけ・知らせの札を閉じただけでは、「進みがちがう」と聞かない', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); await login(); await pass(20);
  const b = phoneOf(s, NEAR); await b.use(); save.data.char = 'hanabi'; save.data.told = ''; void save.data.seals; save.store(); await login(); await pass(20);
  assert.equal(cloud.due(), ''); assert.equal(inCloud(s).coins, 40);
});
test('プレイ時間：増えただけでは「進みがちがう」と聞かない。どちらの記録を使っても、多いほうが残る', async () => {
  const s = createServer(), a = phoneOf(s, NEAR), b = phoneOf(s, NEAR);
  await a.use(); await login(); await pass(20); await b.use(); await login(); await pass(20);
  // 時間だけの置き場へ書いても、上げない。つぎの保存で上がる
  const n = s.docs['user-a'].rev; save.data.time.all += 600; save.keepTime(); await pass(120); assert.equal(s.docs['user-a'].rev, n);
  play(() => {}); await pass(30); assert.equal(inCloud(s).time.all, 600);
  // a は、進みが同じで時間だけ短い → 聞かずに、多いほうになる。上げるときも、短くしない
  await a.use(); save.data.time.all = 100; save.data.time.by.erise = 40; save.store(); cloud.visit(); await pass(60);
  assert.equal(cloud.due(), ''); assert.equal(save.data.time.all, 600); play(() => {}); await pass(30); assert.deepEqual(inCloud(s).time, { all: 600, by: { erise: 40 } });
  // b が進んだ → a は続きを使うが、a で長く遊んだ時間は減らない
  await b.use(); cloud.visit(); await pass(60); assert.equal(cloud.due(), 'take'); cloud.take(); play((d) => { d.coins = 90; }); await pass(30); await a.use(); play((d) => { d.time.all = 900; }); cloud.visit(); await pass(60);
  assert.equal(cloud.due(), 'take'); cloud.take(); assert.equal(save.data.coins, 90); assert.equal(save.data.time.all, 900);
  // 別の端末で「記録をすべて消す」をしていたら、時間も0へ
  play(() => {}); await pass(30); await b.use(); cloud.visit(); await pass(60); if (cloud.due() === 'take') cloud.take(); play((d) => Object.assign(d, cleanRecord(null))); cloud.wiped(); await pass(60); assert.equal(inCloud(s).time.all, 0);
  await a.use(); cloud.visit(); await pass(60); assert.equal(cloud.due(), 'take'); cloud.take(); assert.equal(save.data.time.all, 0);
  // 別の端末が時間だけ延ばしたあとに、こちらで難しさだけ変えて上げても、クラウドの時間を短くしない
  await b.use(); cloud.visit(); await pass(60); if (cloud.due() === 'take') cloud.take(); play((d) => { d.time.all = 700; }); await pass(30); assert.equal(inCloud(s).time.all, 700);
  await a.use(); play((d) => { d.diff = d.diff === 'hard' ? 'normal' : 'hard'; }); await pass(60); assert.equal(save.data.time.all, 700); assert.equal(inCloud(s).time.all, 700); assert.equal(inCloud(s).diff, save.data.diff);
  // 両方で進んで、選んでもらったとき：どちらを選んでも、多いほう
  for (const side of ['local', 'cloud']) {
    await b.use(); cloud.visit(); await pass(60); if (cloud.due() === 'take') cloud.take(); await a.use(); cloud.visit(); await pass(60); if (cloud.due() === 'take') cloud.take();
    const top = save.data.time.all + 50; await b.use(); play((d) => { d.coins += 3; if (side === 'local') d.time.all = top; }); await pass(30);
    await a.use(); play((d) => { d.coins += 7; if (side === 'cloud') d.time.all = top; }); await pass(60);
    assert.equal(cloud.due(), 'ask'); assert.equal(cloud.pick(side), true); assert.equal(save.data.time.all, top, side); play(() => {}); await pass(60); assert.equal(inCloud(s).time.all, top, side);
  }
  // こちらで消した直後に、別の端末が時間だけ上げていても、消した時間は戻らない
  play((d) => { d.coins = 5; d.time.all = 300; }); await pass(30); await b.use(); cloud.visit(); await pass(60); if (cloud.due() === 'take') cloud.take(); play((d) => { d.time.all = 5000; }); await pass(30); assert.equal(inCloud(s).time.all, 5000);
  await a.use(); play((d) => Object.assign(d, cleanRecord(null))); cloud.wiped(); await pass(60); assert.equal(save.data.time.all, 0); assert.equal(inCloud(s).time.all, 0);
});
test('プレイ時間：まだ何も進めていない人は多いほうが残り、別の端末で消して遊びなおした記録には、消す前の時間を足さない', async () => {
  // どちらも進みが無いまま、別の端末が設定だけを変えた → 消したのではないので、この端末の長い時間を残す
  const s = createServer(), a = phoneOf(s, NEAR), b = phoneOf(s, {}), sync = async (d) => { await d.use(); cloud.visit(); await pass(60); if (cloud.due() === 'take') cloud.take(); };
  await a.use(); await login(); await pass(20); save.reset(); cloud.wiped(); play((d) => { d.time.all = 100; }); await pass(60); assert.equal(inCloud(s).time.all, 100); await b.use(); await login(); await pass(20); await sync(b);
  play((d) => { d.diff = 'hard'; }); await pass(30); assert.equal(inCloud(s).diff, 'hard');
  await a.use(); save.data.time.all = 1700; save.keepTime(); cloud.visit(); await pass(60); assert.equal(cloud.due(), 'take'); cloud.take();
  assert.equal(save.data.diff, 'hard'); assert.equal(save.data.time.all, 1700);
  // 進んだあと、別の端末で消して、少し遊んだ → 前の遊びの時間は足さない。ふつうに進んだだけなら、長いほうが残る
  play((d) => { d.total.kills = 50; }); await pass(60); await sync(b); play((d) => { d.total.kills = 60; }); await pass(60); await sync(a); assert.equal(save.data.total.kills, 60); assert.equal(save.data.time.all, 1700);
  play(() => {}); await pass(60); await sync(b); save.reset(); cloud.wiped(); play((d) => { d.total.kills = 1; d.time.all = 30; }); await pass(60); assert.equal(inCloud(s).time.all, 30);
  await sync(a); assert.equal(save.data.total.kills, 1); assert.equal(save.data.time.all, 30);
});
test('プレイ時間：消して遊びなおした記録と、前の遊びの記録とでは、どう合わせても時間を足し引きしない', async () => {
  const wipeOld = () => save.reset(); // 古い版で消したとき：クラウドの「消した」印（wiped）は付かない
  for (const [who, side] of [['b', 'cloud'], ['b', 'local'], ['a', 'cloud'], ['a', 'local'], ['same', 'cloud'], ['same', 'local']]) {
    const s = createServer(), a = phoneOf(s, { total: { kills: 50 }, time: { all: 5000, by: { erise: 4000 } } }), b = phoneOf(s, {});
    await a.use(); await login(); await pass(20); await b.use(); await login(); await pass(20); if (cloud.due() === 'take') cloud.take(); await pass(60);
    if (who === 'b') { save.reset(); cloud.wiped(); } play((d) => { d.total.kills += 1; d.time.all += 30; }); await pass(60); // b が進む（who が b なら、消してから）
    await a.use(); if (who === 'a') wipeOld(); play((d) => { d.total.kills += 2; d.time.all += 70; }); cloud.visit(); await pass(60);
    assert.equal(cloud.due(), 'ask', who); assert.equal(cloud.pick(side), true);
    const want = who === 'same' ? 5070 : (who === 'b') === (side === 'cloud') ? (who === 'b' ? 30 : 70) : (who === 'b' ? 5070 : 5030);
    assert.equal(save.data.time.all, want, `${who}・${side}`); play(() => {}); await pass(60); assert.equal(inCloud(s).time.all, want, `${who}・${side}（クラウド）`);
  }
  // こちらだけ、古い版で消して遊びなおした（クラウドは前のまま）→ 聞かずに上げる。前の時間は戻らない
  const s = createServer(), a = phoneOf(s, { total: { kills: 50 }, time: { all: 5000 } }), b = phoneOf(s, {});
  await a.use(); await login(); await pass(20); await b.use(); await login(); await pass(20); if (cloud.due() === 'take') cloud.take(); play((d) => { d.diff = 'hard'; }); await pass(60);
  await a.use(); wipeOld(); play((d) => { d.total.kills = 1; d.time.all = 30; }); cloud.visit(); await pass(60); assert.equal(cloud.due(), ''); assert.equal(save.data.time.all, 30); await pass(60); assert.equal(inCloud(s).time.all, 30);
});
test('大きすぎる記録は上げない', async () => {
  const s = createServer(), dex = {}; for (let i = 0; i < 20000; i += 1) dex[`x${i}`] = 1;
  await phoneOf(s, { ...NEAR, dex }).use(); await login(); await pass(30);
  assert.ok(JSON.stringify(save.data).length > DATA_MAX); assert.equal(cloud.note, 'big'); assert.deepEqual(s.docs, {});
});
test('ログアウト：先に上げきり、端末の記録は残し、あとは通信しない。別のアカウントへは、混ざらない', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); await login(); await pass(20);
  play((d) => { d.coins = 88; }); await cloud.logout();
  assert.equal(inCloud(s).coins, 88); assert.equal(cloud.on, false); assert.equal(a.saved().coins, 88);
  const n = s.log.length; play((d) => { d.coins = 99; }); await pass(90); cloud.visit(); await settle(); assert.equal(s.log.length, n);
  s.docs['user-b'] = { data: JSON.stringify(cleanRecord(FAR)), rev: 7, v: VERSION, at: 1 };
  a.dev.account = 'user-b'; await login(); await pass(30);
  assert.equal(cloud.due(), 'ask'); assert.equal(inCloud(s, 'user-b').coins, 300); assert.equal(inCloud(s).coins, 88);
});
test('記録をすべて消す：ログイン中ならクラウドも消える（選ぶのを待っている間でも、続きが戻ってこない）', async () => {
  const wipe = () => { save.reset(); cloud.wiped(); };
  const s = createServer(); await phoneOf(s, NEAR).use(); await login(); await pass(20); wipe(); await pass(30);
  assert.equal(inCloud(s).coins, 0); assert.equal(cloud.due(), ''); assert.equal(save.data.coins, 0);
  const t = createServer(); await phoneOf(t, FAR).use(); await login(); await pass(20); const b = phoneOf(t, NEAR); await b.use(); await login(); assert.equal(cloud.due(), 'ask');
  wipe(); assert.equal(cloud.due(), ''); await b.use(); cloud.visit(); await pass(60); assert.equal(cloud.due(), ''); assert.equal(inCloud(t).coins, 0); assert.equal(save.data.coins, 0);
  // 消したあとに、まだ見ていない別の端末の進みがあったら、黙って消さずに、選んでもらう
  const u = createServer(); await phoneOf(u, NEAR).use(); await login(); await pass(20); u.docs['user-a'] = { ...u.docs['user-a'], data: JSON.stringify(cleanRecord(FAR)), rev: 2 };
  wipe(); await pass(30); assert.equal(inCloud(u).coins, 300); assert.equal(cloud.due(), 'ask'); cloud.pick('local'); await pass(30); assert.equal(inCloud(u).coins, 0); assert.equal(cloud.keep().sum.coins, 300);
});
test('ログアウト中に消した・端末の記録が無くなった：ログインし直すと、クラウドの続きが戻る（まっさらで上書きしない）', async () => {
  const s = createServer(); const a = phoneOf(s, FAR); await a.use(); await login(); await pass(20);
  await cloud.logout(); save.reset(); cloud.wiped(); await login(); await pass(60);
  assert.equal(inCloud(s).coins, 300); assert.equal(cloud.due(), 'take'); cloud.take(); assert.equal(save.data.coins, 300);
  await pass(20); a.m.delete('zanact.save.v1'); save.data = cleanRecord(null); cloud._use(a.dev.connect); cloud.visit(); await pass(60); assert.equal(inCloud(s).coins, 300); assert.equal(cloud.due(), 'take');
});
test('ログインが切れていた：印を消して、端末の記録で続ける。もう一度ログインすると続きから', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); await login(); await pass(20);
  a.dev.uid = ''; await a.use(); cloud.visit(); await settle(); assert.equal(cloud.on, false); assert.equal(cloud.note, 'expired');
  play((d) => { d.coins = 55; }); await login(); await pass(30); assert.equal(inCloud(s).coins, 55); assert.equal(cloud.keep(), null);
});
test('消す：クラウドの記録とアカウントが消え、端末の記録は残る。古いログインなら、先に確かめる', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); await login(); await pass(20);
  a.dev.fresh = false; assert.equal(await cloud.remove(), 'again'); assert.ok(s.docs['user-a'], '確かめる前に消した'); assert.equal(cloud.removing, false);
  s.popup = 'popup-closed-by-user'; assert.equal(await cloud.reauth(), 'closed'); s.popup = '';
  assert.equal(await cloud.reauth(), ''); assert.equal(await cloud.remove(), '');
  assert.deepEqual([s.docs, s.users], [{}, {}]); assert.equal(cloud.on, false); assert.equal(a.saved().coins, 40);
  const n = s.log.length; play((d) => { d.coins += 1; }); await pass(90); assert.equal(s.log.length, n);
});
test('消す途中で止まったら：上げ直さず、もう一度押すと最後まで消える', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); await login(); await pass(20);
  const gone = a.dev.api.removeUser; a.dev.api.removeUser = async () => { throw Object.assign(new Error('x'), { code: 'auth/network-request-failed' }); };
  assert.equal(await cloud.remove(), 'net'); assert.equal(cloud.removing, true); play((d) => { d.coins = 9; }); await pass(90); assert.deepEqual(s.docs, {});
  a.dev.api.removeUser = gone; await a.use(); assert.equal(cloud.removing, true); assert.equal(await cloud.remove(), ''); assert.deepEqual(s.users, {});
});
test('別の端末で消されていた：作り直さずに、ログアウトする', async () => {
  const s = createServer(), a = phoneOf(s, NEAR); await a.use(); await login(); await pass(20);
  delete s.docs['user-a']; play((d) => { d.coins = 41; }); await pass(30);
  assert.deepEqual(s.docs, {}); assert.equal(cloud.on, false); assert.equal(cloud.note, 'gone'); assert.equal(a.saved().coins, 41);
});
test('デバッグ：記録しない回の中身は上がらない。書きかえた記録には印が付いて、一緒に保存される', async () => {
  const { debug } = await import('../src/debug.js');
  const s = createServer(); await phoneOf(s, NEAR).use(); await login(); await pass(20);
  debug.show(true); debug.taint({}); save.data.coins = 9999; save.store(); await pass(60);
  assert.equal(inCloud(s).coins, 40); assert.equal(cloud.due(), '');
  debug.end(); assert.equal(save.data.coins, 40); save.store(); await pass(60); assert.equal(inCloud(s).coins, 40); assert.equal(s.docs['user-a'].dbg, false);
  debug.write(() => { save.data.diff = 'hard'; }, true); await pass(60); assert.equal(s.docs['user-a'].dbg, false, '難しさの切りかえに印が付いた');
  debug.write(() => { save.data.coins = 5000; }); await pass(60); assert.equal(s.docs['user-a'].dbg, true); assert.equal(inCloud(s).debugged, true);
  debug.restore(); await pass(60); assert.equal(s.docs['user-a'].dbg, false); assert.equal(inCloud(s).coins, 40);
});
test('記録しない回の間は、クラウドの続きに入れかえない', async () => {
  const { debug } = await import('../src/debug.js');
  const s = createServer(); await phoneOf(s, FAR).use(); await login(); await pass(20); await phoneOf(s).use(); await login();
  debug.taint({}); assert.equal(cloud.due(), ''); assert.equal(cloud.take(), false); debug.end(); assert.equal(cloud.due(), 'take');
});
test('小窓の失敗のわけ', async () => {
  const s = createServer(); await phoneOf(s, NEAR).use(); await cloud.prepare();
  for (const [code, r] of [['popup-closed-by-user', 'closed'], ['popup-blocked', 'blocked'], ['operation-not-supported-in-this-environment', 'unsupported'], ['unauthorized-domain', 'domain'], ['network-request-failed', 'net'], ['internal-error', 'other']]) {
    s.popup = code; assert.equal(await cloud.login(), r); assert.equal(cloud.on, false);
  }
  assert.equal(why(new TypeError('x')), 'net');
});
test('アプリの中のブラウザの見分け', () => {
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  assert.equal(inApp(`${ios} Version/18.0 Mobile/15E148 Safari/604.1`), false); assert.equal(inApp(`${ios} Mobile/15E148`), true); assert.equal(inApp(`${ios} Mobile/15E148`, true), false);
  assert.equal(inApp(`${ios} CriOS/140.0 Mobile/15E148 Safari/604.1`), false); assert.equal(inApp(`${ios} Mobile/15E148 Safari Line/15.0`), true);
  assert.equal(inApp('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36'), false); assert.equal(inApp('Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 Version/4.0 Chrome/140 Mobile Safari/537.36'), true);
  assert.equal(inApp('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36'), false);
});
// ルールそのものは、ここでは動かせない（エミュレーターに JDK が要る）。書く側と、欄・上限・場所の名前がそろっているかだけを見る
test('Firestore のルールと、書く側の欄・上限・場所がそろっている', async () => {
  const R = src('firebase/firestore.rules').replace(/\/\/.*/g, ''), F = src('src/cloud-firebase.js').replace(/\/\/.*/g, '');
  assert.ok(R.includes(`match /${/COLLECTION = '(\w+)'/.exec(F)[1]}/{uid}`)); assert.ok(R.includes('request.auth.uid == uid')); assert.ok(R.includes(`d.data.size() <= ${DATA_MAX}`));
  const lists = [...R.matchAll(/\[('[a-z]+'(?:, '[a-z]+')*)\]/g)].map((m) => m[1].replace(/'/g, '').split(', ').sort().join());
  const s = createServer(); await phoneOf(s, FAR).use(); await login(); await pass(20);
  const sum = Object.keys(outline(save.data)).sort().join(), body = Object.keys(s.docs['user-a']).sort().join();
  assert.deepEqual(lists, [sum, sum, body, body]);
  assert.match(VERSION, /^[0-9]{1,4}[.][0-9]{1,4}[.][0-9]{1,4}$/);
  // だれでも通る決まり・一覧の読み取りが無い
  assert.ok(!/if true/.test(R)); assert.ok(!/allow[^;]*\b(list|read|write)\b/.test(R)); assert.equal((R.match(/allow /g) || []).length, 3); for (const l of R.match(/allow [^;]*;/g)) assert.ok(l.includes('if mine()'), l);
  // はみ出す数は、上限で切って送る
  const max = Object.fromEntries([...R.matchAll(/count\(s\.(\w+), (\d+)\)/g)].map((m) => [m[1], Number(m[2])]));
  for (const [k, v] of Object.entries(outline(cleanRecord({ coins: 1e15, grow: { zannenin: { lv: 1e9 } } })))) assert.ok(v <= max[k], k);
});
test('別の端末で「記録をすべて消す」をしていた：設定を変えただけなら、消したほうを受け取る。こちらも進んでいたら、聞く', async () => {
  const s = createServer(), a = phoneOf(s, NEAR), b = phoneOf(s);
  const reset = async () => { await b.use(); await login(); if (cloud.due() === 'take') cloud.take(); await pass(20); play((d) => Object.assign(d, cleanRecord(null))); cloud.wiped(); await pass(30); assert.deepEqual(inCloud(s).cleared, {}); };
  await a.use(); await login(); await pass(20); await reset();
  await a.use(); play((d) => { d.diff = 'hard'; }); await cloud.saveNow(); await pass(60);
  assert.deepEqual(inCloud(s).cleared, {}, '消した記録が戻った'); assert.equal(cloud.due(), 'take'); assert.equal(cloud.take(), true); assert.equal(a.saved().coins, 0);
  play((d) => { d.coins = 70; }); await pass(60); assert.equal(inCloud(s).coins, 70); await reset();
  await a.use(); play((d) => { d.coins = 80; }); await cloud.saveNow(); await pass(60); assert.equal(inCloud(s).coins, 0); assert.equal(cloud.due(), 'ask');
  assert.equal(cloud.pick('local'), true); await pass(60); assert.equal(inCloud(s).coins, 80);
});
test('大鹿ニク（7体目）の成長も、進みとあらましに入る。マップのあり／なしは、記録に入らず、端末ごと', async () => {
  const { minimapOpt } = await import('../src/minimap.js');
  const s = createServer(), a = phoneOf(s, NEAR), b = phoneOf(s, { char: 'niku', grow: { niku: { lv: 9, exp: 0, skills: { hpUp: 1 } } } });
  await a.use(); await login(); await pass(20); assert.equal(inCloud(s).coins, 40);
  minimapOpt.on = false; await pass(60); assert.equal(cloud.waiting, false); assert.ok(!/map/i.test(s.docs['user-a'].data)); minimapOpt.on = true;
  await b.use(); await login(); assert.equal(cloud.due(), 'ask'); assert.equal(cloud.sides().local.lv, 9);
  assert.equal(cloud.pick('local'), true); await pass(60); assert.equal(inCloud(s).grow.niku.lv, 9); assert.equal(inCloud(s).char, 'niku'); assert.equal(s.docs['user-a'].sum.lv, 9);
});
test('公開の用意：設定が空なら、プライバシーの下書きを公開へ写さず、更新履歴にも載せない。設定を入れるなら、仕上げて写す', async () => {
  const { FIREBASE, configured } = await import('../src/cloud-config.js'), { HISTORY } = await import('../src/version.js');
  const on = configured(FIREBASE), page = src('privacy.html');
  assert.equal(/^\s*copyFile\('privacy\.html'\)/m.test(src('tools/make-site.mjs')), on);
  assert.equal(HISTORY.some((h) => h.headline === '続きはどこでも！'), on);
  if (on) assert.ok(!/下書き|未定|noindex/.test(page), 'privacy.html が下書きのまま');
});
test('メールアドレス・名前・アイコンを、読まない・出さない・送らない', () => {
  for (const f of ['cloud', 'cloud-firebase', 'account-scene']) { const t = src(`src/${f}.js`).split('\n').filter((l) => !l.trim().startsWith('//')).join('\n'); assert.ok(!/\bemail\b|displayName|photoURL|providerData/.test(t), f); }
});
for (const more of [[], ['--touch']]) test(`画面：本物のゲームで、ログインから消すまで${more.length ? '（タッチ）' : ''}`, async () => {
  const { execFile } = await import('node:child_process'), { fileURLToPath } = await import('node:url');
  const out = await new Promise((done) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/account-play.mjs', ...more], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }, (e, a, b) => done(e ? `${a}\n${b}` : a)); });
  assert.equal((out.match(/^ok /gm) || []).length, 11, out);
});
