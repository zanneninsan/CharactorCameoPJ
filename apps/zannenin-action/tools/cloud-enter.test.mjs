// アカウント連携とログイン（src/cloud.js の login・gate・accept・refuse と、src/cloud-owner.js）の点検。使い方：node --test tools/cloud-enter.test.mjs
// 小窓のあとの流れを1つずつと、「だれの記録か」が混ざらない事を見る。雲は偽物（tools/cloud-fake.js）。README「アカウントとクラウド保存」の表と、同じ並び。
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1.8e12 });
const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
let full = '';
const phone = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (full === k) throw new Error('いっぱい'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) });
set('window', { addEventListener() {}, get localStorage() { return globalThis.localStorage; } }); set('document', { addEventListener() {}, visibilityState: 'visible' }); set('localStorage', phone(new Map()));
console.warn = () => {};

await import('../src/characters.js');
const { save, cleanRecord } = await import('../src/save.js');
const { cloud } = await import('../src/cloud.js');
const { readOwner } = await import('../src/cloud-owner.js');
const { debug } = await import('../src/debug.js');
const { createServer } = await import('./cloud-fake.js');
const { VERSION } = await import('../src/version.js');

const settle = async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setImmediate(r)); };
const pass = async (sec) => { for (let i = 0; i < sec; i += 1) { mock.timers.tick(1000); await settle(); } };
// 時計を止めてあるので、終わるまで進める（保存の間の5秒などを待つため）
const w = async (p) => { let end = false; const q = Promise.resolve(p).finally(() => { end = true; }); q.catch(() => {}); await settle(); for (let i = 0; i < 60 && !end; i += 1) await pass(1); assert.ok(end, '終わらない'); return q; };
const K = 'zanact.save.v1', OWNER = 'zanact.cloud.owner';
function phoneOf(server, rec = {}, account = 'user-a') {
  const m = new Map([[K, JSON.stringify(cleanRecord(rec))], ['zanact.userLevels', '{"version":1,"levels":{}}'], ['zanact.editorDraft', 'null']]), dev = server.device(account);
  return { m, dev, async use() { set('localStorage', phone(m)); save.load(); cloud._use(dev.connect); await w(cloud.prepare()); await settle(); return this; }, saved: () => JSON.parse(m.get(K)) };
}
const play = (fn) => { fn(save.data); save.store(); };
const run = (id, time) => ({ [id]: { time, maxCombo: 5, rank: 'A' } });
const ANI = { cleared: { s1: true, s2: true, s3: true }, best: { ...run('s1', 61), ...run('s2', 80), ...run('s3', 99) }, total: { kills: 90, coins: 400, clears: 5, daily: 0 }, coins: 300, time: { all: 9000, by: {} }, profile: { name: 'あに', icon: '', hide: true } };
const OTO = { cleared: { s1: true }, best: run('s1', 55), total: { kills: 20, coins: 50, clears: 1, daily: 0 }, coins: 40, time: { all: 100, by: {} }, profile: { name: 'おとうと', icon: '', hide: false } };
const put = (s, id, rec, rev = 7) => { s.docs[id] = { data: JSON.stringify(cleanRecord(rec)), rev, v: VERSION, dbg: false, sum: {}, at: 1 }; s.users[id] = true; };
const coins = (s, id) => (s.docs[id] ? JSON.parse(s.docs[id].data).coins : null);
const go = async (kind) => { const r = await w(cloud.login(kind)); await settle(); return r; };
const yes = async () => { const r = await w(cloud.accept()); await pass(30); return r; };
const swapTo = async (a, id) => { await w(cloud.logout()); a.dev.account = id; };

test('連携：記録の無いアカウントなら、聞かずに、端末の記録を上げる', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); assert.equal(await go('link'), ''); await pass(20);
  assert.deepEqual([cloud.on, cloud.did, coins(s, 'user-a'), save.data.coins, cloud.keep()], [true, 'link', 40, 40, null]); assert.equal(a.dev.uid, 'user-a');
});
test('連携を選んだが、連携ずみ：ログインになる事と、失われる事を確かめる。答えるまで、何も書かない', async () => {
  const s = createServer(); put(s, 'user-a', ANI); const a = await phoneOf(s, OTO).use(), before = JSON.stringify([...a.m]); assert.equal(await go('link'), 'gate');
  const g = cloud.gate; assert.deepEqual([g.kind, g.say, g.local.coins, g.cloud.coins, cloud.on, cloud.id], ['link', 'lose', 40, 300, false, '']);
  await pass(90); cloud.visit(); await pass(5); assert.deepEqual([s.docs['user-a'].rev, s.members, JSON.stringify([...a.m])], [7, {}, before]);
  // やめる
  await cloud.refuse(); assert.deepEqual([cloud.gate, cloud.on, a.dev.uid, save.data.coins, s.docs['user-a'].rev, JSON.stringify([...a.m])], [null, false, '', 40, 7, before]); assert.equal(await cloud.accept(), false); assert.deepEqual(Object.keys(s.users), ['user-a']);
  // 進む：アカウントの記録が、そのまま端末へ。プレイ時間・名前・「載らない」を混ぜない
  assert.equal(await go('link'), 'gate'); assert.equal(await yes(), true); assert.equal(cloud.did, 'joined');
  assert.deepEqual([a.saved().coins, a.saved().time.all, a.saved().profile.name, a.saved().profile.hide], [300, 9000, 'あに', true]); assert.equal(s.docs['user-a'].rev, 7, '受け取っただけなのに、また上げた');
});
test('ログイン：端末の記録は失われる事を確かめて、アカウントの記録にする。前の人のプレイ時間と「載らない」は混ざらない', async () => {
  const s = createServer(); put(s, 'user-a', OTO); const a = await phoneOf(s, ANI).use(); assert.equal(await go('login'), 'gate'); assert.equal(cloud.gate.say, 'lose'); assert.equal(await yes(), true); assert.equal(cloud.did, 'login');
  assert.deepEqual([save.data.coins, save.data.time.all, save.data.profile.name, save.data.profile.hide], [40, 100, 'おとうと', false]); await a.use(); await pass(30);
  assert.deepEqual([save.data.time.all, save.data.profile.hide, JSON.parse(s.docs['user-a'].data).time.all], [100, false, 100]);
});
test('ログインを選んだが、まだ記録が無い：聞いてから連携する。やめたら、作りかけのアカウントも残さない', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); assert.equal(await go('login'), 'gate'); assert.deepEqual([cloud.gate.say, cloud.gate.cloud, cloud.gate.none], ['empty', null, false]); assert.deepEqual(s.users, { 'user-a': true });
  await cloud.refuse(); assert.deepEqual([s.users, s.docs, s.members, a.dev.uid], [{}, {}, {}, '']);
  assert.equal(await go('login'), 'gate'); assert.equal(await yes(), true); assert.deepEqual([cloud.did, coins(s, 'user-a'), save.data.coins], ['link', 40, 40]);
  // 前からあるアカウントは、やめても消さない
  const t = createServer({ users: { 'user-a': true } }); await phoneOf(t, OTO).use(); assert.equal(await go('login'), 'gate'); await cloud.refuse(); assert.deepEqual(t.users, { 'user-a': true });
});
test('端末がまっさら：失う物が無いので、記録があれば聞かずに受け取る。無ければ、連携は聞かずに、ログインは聞く', async () => {
  for (const [kind, did] of [['login', 'login'], ['link', 'joined']]) { const s = createServer(); put(s, 'user-a', ANI); await phoneOf(s).use(); assert.equal(await go(kind), ''); assert.deepEqual([cloud.did, save.data.coins, cloud.keep()], [did, 300, null]); }
  const s = createServer(); await phoneOf(s).use(); assert.equal(await go('login'), 'gate'); assert.deepEqual([cloud.gate.say, cloud.gate.none], ['empty', true]); await cloud.refuse(); assert.equal(await go('link'), ''); assert.equal(cloud.did, 'link');
  play((d) => { d.coins = 5; }); await pass(30); assert.equal(coins(s, 'user-a'), 5);
});
test('クラウドの記録がまっさら（前に消した）なら、記録が無いのと同じ：連携は、端末の記録を上げる', async () => {
  const s = createServer(); put(s, 'user-a', {}); await phoneOf(s, OTO).use(); assert.equal(await go('login'), 'gate'); assert.equal(cloud.gate.say, 'empty'); await cloud.refuse(); assert.equal(await go('link'), ''); await pass(30); assert.equal(coins(s, 'user-a'), 40); assert.equal(s.docs['user-a'].rev, 8);
});
test('中身の進みが同じなら、失う物が無いので聞かない', async () => {
  const s = createServer(); put(s, 'user-a', OTO); await phoneOf(s, OTO).use(); assert.equal(await go('login'), ''); await pass(20); assert.deepEqual([cloud.did, cloud.due(), save.data.coins], ['login', '', 40]);
});

test('ログアウトのあと、同じアカウントでログイン：クラウドだけが進んでいれば続きを受け取り、両方なら選んでもらう', async () => {
  for (const kind of ['login', 'link']) {
    const s = createServer(); await phoneOf(s, OTO).use(); await go('link'); await pass(20); await w(cloud.logout()); play((d) => { d.coins = 77; }); assert.equal(await go(kind), ''); await pass(30); assert.deepEqual([cloud.did, coins(s, 'user-a'), cloud.due()], ['resume', 77, '']);
    await w(cloud.logout()); put(s, 'user-a', ANI, 9); assert.equal(await go(kind), ''); assert.equal(cloud.due(), 'take'); cloud.take(); assert.equal(save.data.coins, 300); await pass(20);
    await w(cloud.logout()); play((d) => { d.coins = 310; }); put(s, 'user-a', { ...ANI, coins: 500 }, 12); assert.equal(await go(kind), ''); assert.equal(cloud.due(), 'ask'); await pass(60); assert.equal(coins(s, 'user-a'), 500);
  }
});
test('ログアウトのあと、別のアカウント：前の人の記録は、上がらない（仮-051）', async () => {
  for (const kind of ['link', 'login']) {
    const s = createServer(), a = await phoneOf(s, ANI).use(); await go('link'); await pass(20); await swapTo(a, 'user-b'); play((d) => { d.coins = 333; });
    assert.equal(await go(kind), 'gate'); assert.equal(cloud.gate.say, 'other'); await pass(60); assert.equal(coins(s, 'user-b'), null); await cloud.refuse(); assert.deepEqual([save.data.coins, Object.keys(s.users)], [333, ['user-a']]);
    assert.equal(await go(kind), 'gate'); assert.equal(await yes(), true); assert.equal(cloud.did, 'start'); assert.deepEqual([save.data.coins, save.data.profile.name, save.data.profile.hide, save.data.time.all], [0, '', false, 0]); await pass(60); assert.equal(coins(s, 'user-b'), null);
    play((d) => { d.coins = 3; }); await pass(30); assert.deepEqual([coins(s, 'user-b'), coins(s, 'user-a')], [3, 300]);
    // 別の人がログイン中は、前の人の控えは出ない・戻せない。ログアウトすると出て、持ち主も一緒に戻る
    assert.equal(cloud.keep(), null); assert.equal(cloud.restore(), false); await w(cloud.logout()); assert.equal(cloud.keep().sum.coins, 333); assert.equal(cloud.restore(), true); assert.equal(save.data.coins, 333);
    assert.equal(await go('link'), 'gate'); assert.equal(cloud.gate.say, 'lose', 'user-b の記録とは別の物'); await cloud.refuse(); a.dev.account = 'user-c'; assert.equal(await go('link'), 'gate'); assert.equal(cloud.gate.say, 'other'); await cloud.refuse();
    a.dev.account = 'user-a'; assert.equal(await go('login'), ''); if (cloud.due() === 'ask') cloud.pick('local'); await pass(30); assert.deepEqual([coins(s, 'user-a'), coins(s, 'user-b')], [333, 3]);
  }
});
test('ログインで入れかわった記録は、控えに残る。ログアウトすると戻せて、だれの物でもない記録に戻る', async () => {
  const s = createServer(); put(s, 'user-a', ANI); const a = await phoneOf(s, OTO).use(); await go('login'); await yes(); assert.equal(cloud.keep(), null); await a.use(); assert.equal(cloud.keep(), null);
  await swapTo(a, 'user-b'); assert.equal(cloud.keep().sum.coins, 40); assert.equal(cloud.restore(), true); assert.deepEqual([save.data.coins, save.data.profile.name, save.data.profile.hide, cloud.owned], [40, 'おとうと', false, false]); assert.equal(await go('link'), ''); await pass(30); assert.deepEqual([coins(s, 'user-b'), coins(s, 'user-a')], [40, 300]);
  await swapTo(a, 'user-a'); assert.equal(cloud.restore(), true); assert.equal(cloud.owned, true); assert.equal(await go('login'), ''); await pass(30); assert.deepEqual([save.data.coins, cloud.due(), coins(s, 'user-a')], [300, '', 300]);
});
test('ログアウト中に記録を消した：クラウドはそのまま。遊んでからログインすると、確かめて、クラウドの記録が戻る', async () => {
  const s = createServer(), a = await phoneOf(s, ANI).use(); await go('link'); await pass(20); await w(cloud.logout()); save.reset(); cloud.wiped(); assert.equal(cloud.owned, false); play((d) => { d.coins = 7; }); await a.use(); await pass(60); assert.equal(coins(s, 'user-a'), 300);
  assert.equal(await go('login'), 'gate'); assert.equal(cloud.gate.say, 'lose'); await yes(); assert.deepEqual([save.data.coins, coins(s, 'user-a')], [300, 300]);
  // 消したあとの記録は、だれの物でもないので、別のアカウントに連携できる
  await w(cloud.logout()); save.reset(); cloud.wiped(); play((d) => { d.coins = 8; }); a.dev.account = 'user-b'; assert.equal(await go('link'), ''); await pass(30); assert.deepEqual([coins(s, 'user-b'), coins(s, 'user-a')], [8, 300]);
});
test('ログイン中に消して、上げる前にログアウトしても、同じアカウントなら、消したことが伝わる', async () => {
  const s = createServer(); await phoneOf(s, ANI).use(); await go('link'); await pass(20); s.down = 'unavailable'; save.reset(); cloud.wiped(); await pass(5); await w(cloud.logout()); s.down = ''; assert.equal(await go('login'), ''); await pass(30); assert.deepEqual([coins(s, 'user-a'), save.data.coins, cloud.due()], [0, 0, '']);
});
test('アカウントを消した・別の端末で消されていた：端末の記録は、だれの物でもなくなり、つぎの連携で上がる', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); assert.equal(await w(cloud.remove()), ''); assert.equal(cloud.owned, false); assert.equal(await go('link'), ''); await pass(30); assert.equal(coins(s, 'user-a'), 40);
  delete s.docs['user-a']; delete s.members['user-a']; await pass(60); cloud.visit(); await pass(5); assert.deepEqual([cloud.on, cloud.note, cloud.owned], [false, 'gone', false]); a.dev.account = 'user-b'; assert.equal(await go('link'), ''); await pass(30); assert.equal(coins(s, 'user-b'), 40);
  // ログアウト中に消されていた：連携なら上げ直し、ログインなら聞く
  await w(cloud.logout()); delete s.docs['user-b']; assert.equal(await go('login'), 'gate'); assert.equal(cloud.gate.say, 'empty'); await cloud.refuse(); assert.equal(await go('link'), ''); await pass(30); assert.equal(coins(s, 'user-b'), 40);
});

test('つながらない・読めない・端末に置けないとき：何も変えずに、ログインを外す', async () => {
  const s = createServer(); put(s, 'user-a', ANI); const a = await phoneOf(s, OTO).use(), read = a.dev.api.read, before = JSON.stringify([...a.m]);
  a.dev.api.read = async () => { throw Object.assign(new Error('x'), { code: 'unavailable' }); }; assert.equal(await go('login'), 'net'); a.dev.api.read = read; assert.deepEqual([a.dev.uid, cloud.on, JSON.stringify([...a.m])], ['', false, before]);
  for (const k of ['zanact.cloud.backup', K]) { assert.equal(await go('login'), 'gate'); full = k; assert.equal(await w(cloud.accept()), false, k); full = ''; assert.deepEqual([cloud.on, a.dev.uid, save.data.coins, a.saved().coins, s.docs['user-a'].rev, cloud.keep()], [false, '', 40, 40, 7, null], k); }
  assert.equal(await go('login'), 'gate'); await yes(); assert.equal(save.data.coins, 300);
});
test('小窓を開いたまま画面を離れた：あとからログインできても、つながない', async () => {
  const s = createServer(); put(s, 'user-a', ANI); const a = await phoneOf(s, OTO).use(); let open; const real = a.dev.api.login; a.dev.api.login = async () => { await new Promise((r) => { open = r; }); return real(); };
  const p = cloud.login('login'); await settle(); await cloud.refuse(); open(); assert.equal(await p, 'closed'); assert.deepEqual([cloud.on, cloud.gate, a.dev.uid, save.data.coins], [false, null, '', 40]);
});
test('確かめている途中でページが閉じられた：つぎに開いたときも、つながっていない', async () => {
  const s = createServer(); put(s, 'user-a', ANI); const a = await phoneOf(s, OTO).use(); assert.equal(await go('login'), 'gate'); assert.equal(a.dev.uid, 'user-a'); await a.use(); await pass(60); assert.deepEqual([a.dev.uid, cloud.on, save.data.coins, s.docs['user-a'].rev], ['', false, 40, 7]);
});
test('デバッグ前の控えは、別の人の記録へ持ちこまない', async () => {
  const s = createServer(); put(s, 'user-a', ANI); await phoneOf(s, OTO).use(); debug.write(() => { save.data.coins = 9999; }); assert.ok(debug.backup()); await go('login'); await yes(); assert.equal(debug.backup(), null); assert.equal(save.data.debugged, undefined);
});

// ---- 開いたままの古いタブ（だれの記録かの印を知らない）が、入れかえる前の記録を書き戻したとき ----
test('古いタブの書き戻し：前の人の記録は、いまの人のクラウドへ上がらない', async () => {
  for (const [mine, theirs] of [[OTO, ANI], [ANI, OTO]]) {
    const s = createServer(); put(s, 'user-a', theirs); const a = await phoneOf(s, mine).use(), old = a.m.get(K); await go('login'); await yes();
    a.m.set(K, old); await a.use(); await pass(90); assert.equal(coins(s, 'user-a'), theirs.coins, '前の人の記録が、上がった'); assert.ok(['take', 'ask'].includes(cloud.due()));
    if (cloud.due() === 'ask') cloud.pick('cloud'); else cloud.take(); await pass(30); assert.deepEqual([save.data.coins, save.data.time.all, save.data.profile.name, save.data.profile.hide, coins(s, 'user-a')], [theirs.coins, theirs.time.all, theirs.profile.name, theirs.profile.hide, theirs.coins]);
    assert.equal(cloud.keep(), null); await a.use(); await pass(60); assert.equal(cloud.due(), ''); await w(cloud.logout()); assert.equal(cloud.keep().sum.coins, mine.coins);
  }
});
test('古いタブが、同じ人の続きを書いたとき：いままでどおり、聞かずに上がる', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); const r = a.saved(); r.coins = 55; r.by.zannenin.cleared.s2 = true; r.total.clears = 2; a.m.set(K, JSON.stringify(r)); await a.use(); await pass(60); assert.deepEqual([cloud.due(), coins(s, 'user-a')], ['', 55]);
});
test('前の版でログインしていた端末・ログアウトしていた端末は、印が無くても、いままでどおり続く', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); a.m.delete(OWNER); await a.use(); play((d) => { d.coins = 50; }); await pass(30); assert.equal(coins(s, 'user-a'), 50);
  await w(cloud.logout()); a.m.delete(OWNER); await a.use(); assert.equal(cloud.owned, true); a.dev.account = 'user-b'; assert.equal(await go('link'), 'gate'); assert.equal(cloud.gate.say, 'other'); await cloud.refuse(); a.dev.account = 'user-a'; assert.equal(await go('login'), ''); assert.equal(cloud.did, 'resume');
  // 前の版で、ログアウト中に消して、遊んでいた：だれの物でもない
  await w(cloud.logout()); const f = cleanRecord({ cleared: { s1: true }, best: run('s1', 70), coins: 3 }); a.m.set(K, JSON.stringify(f)); a.m.delete(OWNER); await a.use(); assert.equal(cloud.owned, false);
});
test('2つのタブ：別のタブで別の人がログインしたら、その覚えを上書きしない。書き戻した記録も、上がらない', async () => {
  const s = createServer(); put(s, 'user-b', OTO); const a = await phoneOf(s, ANI).use(); await go('link'); await pass(20); const tab = { meta: a.m.get('zanact.cloud.v1'), rec: a.m.get(K), owner: a.m.get(OWNER) };
  await swapTo(a, 'user-b'); await go('login'); await yes(); const now = a.m.get('zanact.cloud.v1');
  // 前のタブ（user-a のつもり）が、自分の記録と印を書き戻す
  a.m.set(K, tab.rec); a.m.set(OWNER, tab.owner); await a.use(); await pass(90); assert.equal(coins(s, 'user-b'), 40); assert.equal(cloud.due(), 'take'); cloud.take(); await pass(20); assert.deepEqual([save.data.coins, coins(s, 'user-a')], [40, 300]);
  a.m.set('zanact.cloud.v1', tab.meta); a.m.set(K, tab.rec); a.m.set(OWNER, tab.owner); const b = a; set('localStorage', phone(b.m)); save.load(); cloud._use(b.dev.connect); b.m.set('zanact.cloud.v1', now); await w(cloud.prepare()); await settle(); assert.equal(cloud.on, false); assert.equal(JSON.parse(b.m.get('zanact.cloud.v1')).uid, 'user-b');
});
test('端末の記録が消えて、続きを受け取る前に遊んだ：開き直しても、聞かずにはクラウドを上書きしない', async () => {
  const s = createServer(), a = await phoneOf(s, ANI).use(); await go('link'); await pass(20); a.m.set(K, JSON.stringify(cleanRecord(null))); await a.use(); assert.equal(cloud.due(), 'take'); play((d) => { d.coins = 9; d.cleared.s1 = true; d.total.clears = 1; });
  await a.use(); await pass(60); assert.deepEqual([cloud.due(), coins(s, 'user-a')], ['ask', 300]); cloud.pick('local'); await a.use(); await pass(60); assert.deepEqual([cloud.due(), coins(s, 'user-a')], ['', 9], '選んだあとは、開き直しても、もう聞かない');
  // 控えから戻したときも、選んだのと同じ
  assert.equal(cloud.restore(), true); await a.use(); await pass(60); assert.deepEqual([cloud.due(), coins(s, 'user-a')], ['', 300]);
});
test('ログイン中に消して上げきったあとに遊んだ：くらべる元も新しくなり、聞かれない', async () => {
  const s = createServer(), a = await phoneOf(s, ANI).use(); await go('link'); await pass(20); await a.use(); save.reset(); cloud.wiped(); await pass(30); assert.equal(coins(s, 'user-a'), 0);
  play((d) => { d.coins = 5; d.total.clears = 1; }); await pass(30); assert.equal(coins(s, 'user-a'), 5); play((d) => { d.coins = 6; }); await w(cloud.saveNow()); await pass(30); assert.deepEqual([cloud.due(), coins(s, 'user-a')], ['', 6]);
});
test('別のタブが書いた記録に、この人の物の印を付けない', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(), theirs = JSON.stringify(cleanRecord(ANI)); a.m.set(K, theirs); // このタブは OTO のつもりのまま
  await go('link'); await pass(30); assert.deepEqual([coins(s, 'user-a'), readOwner(theirs)], [40, null]); await a.use(); await pass(60); assert.deepEqual([coins(s, 'user-a'), cloud.due()], [40, 'ask'], '続きではない記録が、聞かずに上がった');
});
test('でたらめな順に動かしても、混ざらない・減らない（いまの版の、2つのタブ。古い版との組は、公開の前に手で動かす）', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./old-mix.mjs', import.meta.url)), '--old', '', '--runs', '120'], { encoding: 'utf8' }); assert.match(out, /^ok$/m);
});
