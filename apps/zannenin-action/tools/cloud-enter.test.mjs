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
const K = 'zanact.save.v1', OWNER = 'zanact.cloud.owner', SHELF = 'zanact.cloud.shelf', NEW = [OWNER, SHELF, 'zanact.cloud.tags'];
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

test('ログアウト：記録は端末にしまわれ、まっさらで始まる。同じアカウントでログインすると、続きから', async () => {
  for (const kind of ['login', 'link']) {
    const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); assert.deepEqual(await w(cloud.logout()), { ok: true, left: false, kept: false });
    assert.deepEqual([save.data.coins, save.data.profile.name, cloud.owned, cloud.locked, cloud.stowed, cloud.keep(), a.saved().coins], [0, '', false, '', true, null, 0]); await a.use(); assert.deepEqual([cloud.blank, cloud.locked, cloud.stowed], [true, '', true]);
    assert.equal(await go(kind), ''); await pass(20); assert.deepEqual([save.data.coins, save.data.profile.name, coins(s, 'user-a'), cloud.due(), cloud.stowed], [40, 'おとうと', 40, '', false]);
    // 別の端末で進んでいた：その続きを受け取る
    await w(cloud.logout()); put(s, 'user-a', ANI, 9); assert.equal(await go(kind), ''); await pass(20); assert.deepEqual([save.data.coins, cloud.due()], [300, '']);
  }
});
test('通信できないままログアウト：上げていない分は、しまった中に残り、同じアカウントで戻る。両方が進んでいれば、選んでもらう', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); s.down = 'unavailable'; play((d) => { d.coins = 77; }); assert.equal((await w(cloud.logout())).kept, true); s.down = ''; assert.equal(save.data.coins, 0);
  // あいだに、別の人が使う
  a.dev.account = 'user-b'; assert.equal(await go('link'), ''); play((d) => { d.coins = 5; }); await pass(30); await w(cloud.logout()); assert.deepEqual([coins(s, 'user-b'), coins(s, 'user-a')], [5, 40]);
  a.dev.account = 'user-a'; assert.equal(await go('login'), ''); assert.equal(cloud.did, 'back'); await pass(30); assert.deepEqual([save.data.coins, coins(s, 'user-a'), cloud.due()], [77, 77, '']);
  s.down = 'unavailable'; play((d) => { d.coins = 78; }); await w(cloud.logout()); s.down = ''; put(s, 'user-a', { ...ANI, coins: 500 }, 12); assert.equal(await go('login'), ''); assert.equal(cloud.due(), 'ask'); await pass(60); assert.equal(coins(s, 'user-a'), 500); cloud.pick('local'); await pass(30); assert.equal(coins(s, 'user-a'), 78);
});
test('ログアウトのあとに遊んだ記録は、だれの物でもない：続きとしては混ざらず、ログインでは、失われる事を確かめる', async () => {
  const s = createServer(), a = await phoneOf(s, ANI).use(); await go('link'); await pass(20); await w(cloud.logout()); play((d) => { d.coins = 9; d.cleared.s1 = true; }); await a.use(); assert.equal(cloud.locked, '');
  assert.equal(await go('login'), 'gate'); assert.deepEqual([cloud.gate.say, cloud.gate.local.coins, cloud.gate.cloud.coins], ['lose', 9, 300]); await cloud.refuse(); assert.deepEqual([save.data.coins, cloud.stowed], [9, true]);
  assert.equal(await go('login'), 'gate'); await yes(); assert.deepEqual([save.data.coins, coins(s, 'user-a'), cloud.keep()], [300, 300, null]); await w(cloud.logout()); assert.equal(cloud.keep().sum.coins, 9); assert.equal(cloud.restore(), true); assert.deepEqual([save.data.coins, cloud.keep()], [9, null]);
});
test('端末に置けないとき：上げてあればログアウトでき、まだの分があれば、ログアウトせずに断る', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); full = SHELF; s.down = 'unavailable'; play((d) => { d.coins = 50; }); assert.equal((await w(cloud.logout())).ok, false); assert.deepEqual([cloud.on, save.data.coins, a.saved().coins], [true, 50, 50]);
  s.down = ''; await pass(90); assert.equal(coins(s, 'user-a'), 50); assert.equal((await w(cloud.logout())).ok, true); full = ''; assert.deepEqual([save.data.coins, cloud.stowed], [0, false]); assert.equal(await go('login'), ''); assert.equal(save.data.coins, 50);
  full = K; assert.equal((await w(cloud.logout())).ok, false); full = ''; assert.deepEqual([cloud.on, cloud.stowed, save.data.coins, a.saved().coins], [true, false, 50, 50]);
});
test('ログアウトのあと、別のアカウント：端末はまっさらなので、聞かずに始まる。前の人の記録は、上がらない', async () => {
  for (const kind of ['link', 'login']) {
    const s = createServer(); put(s, 'user-c', OTO); const a = await phoneOf(s, ANI).use(); await go('link'); await pass(20); await swapTo(a, 'user-c'); assert.equal(await go(kind), ''); await pass(30); assert.deepEqual([save.data.coins, save.data.time.all, save.data.profile.name, save.data.profile.hide, cloud.keep()], [40, 100, 'おとうと', false, null]);
    await swapTo(a, 'user-b'); assert.equal(await go('link'), ''); play((d) => { d.coins = 3; }); await pass(30); assert.deepEqual([coins(s, 'user-a'), coins(s, 'user-b'), coins(s, 'user-c')], [300, 3, 40]);
    await swapTo(a, 'user-a'); assert.equal(await go(kind), ''); await pass(30); assert.deepEqual([save.data.coins, save.data.profile.hide, coins(s, 'user-a')], [300, true, 300]);
  }
});
test('ログインで入れかわった記録は、控えに残る。ログアウトすると戻せて、だれの物でもない記録に戻る', async () => {
  const s = createServer(); put(s, 'user-a', ANI); const a = await phoneOf(s, OTO).use(); await go('login'); await yes(); assert.equal(cloud.keep(), null); assert.equal(cloud.restore(), false); await a.use(); assert.equal(cloud.keep(), null);
  await swapTo(a, 'user-b'); assert.equal(cloud.keep().sum.coins, 40); assert.equal(cloud.restore(), true); assert.deepEqual([save.data.coins, save.data.profile.name, save.data.profile.hide, cloud.owned], [40, 'おとうと', false, false]); assert.equal(await go('link'), ''); await pass(30); assert.deepEqual([coins(s, 'user-b'), coins(s, 'user-a')], [40, 300]);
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
test('連携を切る（アカウントを消す）：切った端末の記録だけが、だれの物でもなくなり、つぎの連携で上がる', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); assert.equal(await w(cloud.remove()), ''); assert.deepEqual([cloud.owned, cloud.locked, cloud.stowed, save.data.coins], [false, '', false, 40]); a.dev.account = 'user-b'; assert.equal(await go('link'), ''); await pass(30); assert.deepEqual([coins(s, 'user-a'), coins(s, 'user-b')], [null, 40]);
});
test('別の端末で連携を切られていた：この端末の記録は遊べず、まっさらで始める。別のアカウントには入らない', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); delete s.docs['user-a']; delete s.members['user-a']; delete s.users['user-a']; await pass(60); cloud.visit(); await pass(5); assert.deepEqual([cloud.on, cloud.note, cloud.locked], [false, 'gone', 'gone']); await a.use(); assert.equal(cloud.locked, 'gone', '開き直しても、わけが分かる');
  assert.equal(cloud.fresh(), true); assert.deepEqual([save.data.coins, cloud.locked, cloud.owned], [0, '', false]); a.dev.account = 'user-b'; assert.equal(await go('link'), ''); await pass(30); assert.notEqual(coins(s, 'user-b'), 40);
  // 札で選ぶ前に、別のアカウントでログインしても同じ
  const t = createServer(), b = await phoneOf(t, OTO).use(); await go('link'); await pass(20); delete t.docs['user-a']; await pass(60); cloud.visit(); await pass(5); b.dev.account = 'user-b'; assert.equal(await go('login'), 'gate'); assert.deepEqual([cloud.gate.say, cloud.gate.none], ['empty', true]); await cloud.refuse(); assert.equal(save.data.coins, 40, 'やめたら、何も変わらない');
  assert.equal(await go('login'), 'gate'); await yes(); assert.deepEqual([cloud.did, save.data.coins], ['start', 0]); await pass(30); assert.notEqual(coins(t, 'user-b'), 40);
});
test('ログインが切れていた：札が出て、ログインすれば続きから、まっさらを選んでも消えない。通信できないだけなら、切れない', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); s.down = 'unavailable'; await a.use(); play((d) => { d.coins = 41; }); await pass(90); assert.deepEqual([cloud.on, cloud.locked, save.data.coins], [true, '', 41]); s.down = '';
  a.dev.uid = ''; await a.use(); assert.deepEqual([cloud.on, cloud.locked, cloud.note, cloud.keep(), cloud.restore()], [false, 'login', 'expired', null, false]); play((d) => { d.coins = 42; }); await a.use(); assert.equal(cloud.locked, 'login');
  assert.equal(await go('login'), ''); assert.equal(cloud.did, 'resume'); await pass(30); assert.deepEqual([coins(s, 'user-a'), cloud.locked], [42, '']);
  a.dev.uid = ''; await a.use(); play((d) => { d.coins = 43; }); full = SHELF; assert.equal(cloud.fresh(), false); full = ''; assert.equal(save.data.coins, 43); assert.equal(cloud.fresh(), true); assert.deepEqual([save.data.coins, cloud.locked, cloud.stowed], [0, '', true]); assert.equal(await go('login'), ''); await pass(30); assert.deepEqual([save.data.coins, coins(s, 'user-a')], [43, 43]);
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
test('前の版でログインしていた端末は、印が無くても、いままでどおり続く。ログアウトしていた端末は、札で選んでもらう', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); for (const k of NEW) a.m.delete(k); await a.use(); play((d) => { d.coins = 50; }); await pass(30); assert.equal(coins(s, 'user-a'), 50);
  const past = () => { a.m.set('zanact.cloud.v1', JSON.stringify({ ...JSON.parse(a.m.get('zanact.cloud.v1')), on: false })); a.dev.uid = ''; for (const k of NEW) a.m.delete(k); }; // 0.28.2 までのログアウト：印だけが外れて、記録は端末に残る
  past(); await a.use(); assert.equal(cloud.locked, 'login'); play((d) => { d.coins = 51; }); assert.equal(await go('login'), ''); assert.equal(cloud.did, 'resume'); await pass(30); assert.equal(coins(s, 'user-a'), 51);
  past(); await a.use(); assert.equal(cloud.fresh(), true); a.dev.account = 'user-b'; assert.equal(await go('link'), ''); await pass(30); assert.notEqual(coins(s, 'user-b'), 51); await swapTo(a, 'user-a'); assert.equal(await go('login'), ''); await pass(20); assert.equal(save.data.coins, 51);
  // 前の版で、ログアウト中に消して、遊んでいた：だれの物でもない
  const f = cleanRecord({ cleared: { s7: true }, best: run('s7', 70), coins: 3 }); past(); a.m.set(K, JSON.stringify(f)); await a.use(); assert.deepEqual([cloud.owned, cloud.locked], [false, '']);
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
test('別のタブが書いた記録：つなぐ前に読み直して、いま端末にある物でつなぐ', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(), theirs = JSON.stringify(cleanRecord(ANI)); a.m.set(K, theirs); // このタブは OTO のつもりのまま
  await go('link'); await pass(30); assert.deepEqual([coins(s, 'user-a'), save.data.coins], [300, 300]);
  // つないだあとに、別のタブが、続きではない記録を書いた：この人の物の印は付かず、聞かずには上がらない
  a.m.set(K, JSON.stringify(cleanRecord(OTO))); assert.equal(readOwner(a.m.get(K), ''), null); await w(cloud.logout()); assert.equal(coins(s, 'user-a'), 300); assert.deepEqual([save.data.coins, cloud.stowed], [0, true]); await a.use(); assert.equal(await go('login'), ''); await pass(60); assert.deepEqual([cloud.due(), coins(s, 'user-a')], ['ask', 300]); cloud.pick('cloud'); assert.equal(save.data.coins, 300);
});
// ---- 同じ記録が、2つのアカウントに入る道が無い事（経路ごとに1つ。2026-12-30 ユーザー指定） ----
// 1つめのアカウント（user-a）に入れた記録に印を付け、経路のあとで、ほかのアカウントのどこにも印が無い事を見る
const MARK = 'seal-of-a', holds = (s, id) => !!(s.docs[id] && s.docs[id].data.includes(MARK));
const owners = (s) => Object.keys(s.docs).filter((id) => holds(s, id)).sort();
async function first(rec = OTO) { const s = createServer(), a = await phoneOf(s, { ...rec, medals: { [MARK]: true } }).use(); assert.equal(await go('link'), ''); await pass(20); assert.deepEqual(owners(s), ['user-a']); return { s, a }; }
// 別のアカウントでつなぎ、聞かれたら進む。そのあと遊んで、上がるまで待つ
async function link(a, id, kind = 'link') { a.dev.account = id; if (await go(kind) === 'gate') await yes(); await pass(20); for (let i = 0; i < 3 && cloud.due(); i += 1) { if (cloud.due() === 'ask') cloud.pick('local'); else cloud.take(); await pass(20); } play((d) => { d.coins += 1; }); await pass(40); }
const PATHS = {
  'ログアウト': async ({ a }) => { await w(cloud.logout()); await link(a, 'user-b'); },
  'ログアウト → 控えへ戻す': async ({ a, s }) => { put(s, 'user-a', { ...ANI, medals: { [MARK]: true } }, 20); await pass(61); cloud.visit(); await pass(5); play((d) => { d.coins = 45; }); assert.equal(cloud.due(), 'ask'); cloud.pick('cloud'); assert.ok(cloud.keep()); await w(cloud.logout()); assert.equal(cloud.restore(), false); await link(a, 'user-b'); },
  'ログアウト → 消す → デバッグ前へ戻す': async ({ a }) => { debug.write(() => { save.data.coins = 999; }); assert.ok(debug.backup()); await pass(30); await w(cloud.logout()); save.reset(); cloud.wiped(); assert.equal(debug.backup(), null); assert.equal(debug.restore(), false); await link(a, 'user-b'); assert.equal(debug.restore(), false); await pass(30); },
  '別の人のログイン中に、分ける前の控えへ戻す': async ({ a }) => { await w(cloud.logout()); await link(a, 'user-b'); assert.deepEqual([save.hasBefore(), save.restoreBefore()], [false, false]); await pass(30); },
  '丸ごと置きかえる前の控え': async ({ a }) => { assert.equal(save.restoreBefore(), true); await pass(30); await w(cloud.logout()); assert.equal(save.restoreBefore(), false); await link(a, 'user-b'); assert.equal(save.restoreBefore(), false); await pass(30); },
  'ログアウト → 古いタブが書き戻す': async ({ a, old }) => { await w(cloud.logout()); a.m.set(K, old); await a.use(); assert.equal(cloud.locked, 'login'); await link(a, 'user-b'); },
  'ログアウト → 古いタブが、しまった後の続きを書く': async ({ a, old }) => { play((d) => { d.cleared.s2 = true; d.coins = 60; }); await pass(30); await w(cloud.logout()); const r = JSON.parse(old); r.by.zannenin.cleared.s4 = true; r.coins = 70; r.total.clears += 1; a.m.set(K, JSON.stringify(r)); await a.use(); assert.equal(cloud.fresh(), true); await link(a, 'user-b'); },
  '別の人のログイン中に、古いタブが書き戻す': async ({ a, old }) => { await w(cloud.logout()); await link(a, 'user-b'); a.m.set(K, old); await a.use(); await pass(60); for (let i = 0; i < 3 && cloud.due(); i += 1) { assert.equal(cloud.due(), 'take'); cloud.take(); await pass(20); } await pass(60); },
  '連携した直後（まだ何も上げていない）に、古いタブが書き戻す': async ({ a, old, s }) => { await w(cloud.logout()); a.dev.account = 'user-b'; await go('link'); assert.equal(s.docs['user-b'], undefined); a.m.set(K, old); await a.use(); await pass(60); assert.equal(cloud.due(), 'take'); cloud.take(); await pass(60); },
  'ログインが切れた → 別のアカウント': async ({ a }) => { a.dev.uid = ''; await a.use(); await link(a, 'user-b', 'login'); },
  '別の人のログイン中に、控えへ戻す': async ({ a, old }) => { await w(cloud.logout()); await link(a, 'user-b'); a.m.set(K, old); await a.use(); await pass(5); if (cloud.due() === 'take') cloud.take(); assert.equal(cloud.keep(), null); assert.equal(cloud.restore(), false); await w(cloud.logout()); assert.equal(cloud.restore(), false); await link(a, 'user-c'); },
};
for (const [name, path] of Object.entries(PATHS)) test(`2つのアカウントに入らない：${name}`, async () => {
  const rec = { ...OTO, medals: { [MARK]: true } }, s = createServer(), a = phoneOf(s, rec); const old0 = JSON.stringify(cleanRecord(rec)); a.m.set('zanact.save.before-by', old0); await a.use(); assert.equal(await go('link'), ''); await pass(20); assert.deepEqual(owners(s), ['user-a']);
  await path({ s, a, old: a.m.get(K) }); await a.use(); await pass(90); cloud.visit(); await pass(5); assert.deepEqual(owners(s).filter((id) => id !== 'user-a'), [], '2つめのアカウントに入った');
});
test('2つのアカウントに入らない：始めたばかりで、目じるしの無い記録でも、書き戻されたら、だれの物か分かる', async () => {
  const NEW = { coins: 40, total: { kills: 20, coins: 40 }, time: { all: 60, by: {} } }, more = (t) => { const r = JSON.parse(t); r.coins = 55; r.total.kills += 9; return JSON.stringify(r); };
  for (const change of [(t) => t, more]) for (const on of [false, true]) {
    const s = createServer(), a = await phoneOf(s, NEW).use(); assert.equal(await go('link'), ''); await pass(20); const old = a.m.get(K);
    await w(cloud.logout()); if (on) { a.dev.account = 'user-b'; assert.equal(await go('link'), ''); await pass(20); }
    a.m.set(K, change(old)); await a.use(); await pass(60);
    if (on) { assert.equal(cloud.due(), 'take'); cloud.take(); await pass(60); assert.equal(save.data.coins, 0); } else { assert.equal(cloud.locked, 'login'); await link(a, 'user-b'); }
    assert.ok((coins(s, 'user-b') || 0) < 2, 'もう1人のアカウントにも入った'); assert.equal(coins(s, 'user-a'), 40);
  }
  // ログアウトのあとに、まっさらから遊んだ物は、だれの物でもない
  const s = createServer(), a = await phoneOf(s, NEW).use(); await go('link'); await pass(20); await w(cloud.logout()); a.m.set(K, JSON.stringify(cleanRecord({ coins: 5, total: { kills: 2, coins: 5 } }))); await a.use(); assert.equal(cloud.locked, ''); assert.equal(save.data.coins, 5);
});
// 公開ずみの古い版（0.28.4 まで）のタブが、端末に残っていた記録を、id のアカウントへ連携・ログインし直した跡を作る。古い版は、だれの物かの印も、しまった分も書かない
const BASED = 'zanact.cloud.base', METAS = 'zanact.cloud.v1';
function oldLink(s, a, id, text, rev = 1) { s.docs[id] = { data: text, rev, v: '0.28.1', dbg: false, sum: {}, at: 1 }; s.users[id] = true; a.m.set(K, text); a.m.set(BASED, JSON.stringify({ uid: id, rev, text })); a.m.set(METAS, JSON.stringify({ on: true, uid: id, rev, all: '', prog: '', sent: '', at: 1, no: 0, removing: false, wiped: false })); a.dev.uid = id; }
const more = (t, fn) => { const r = JSON.parse(t); fn(r); return JSON.stringify(cleanRecord(r)); };
test('2つのアカウントに入らない：古いタブがアカウントを替えたあとの記録は、だれでも持つ印の数でなく、前に合わせた記録から、だれの物か分かる', async () => {
  // user-a は、終えた話が多い（だれでも持つ印が、たくさん重なる）。user-b の記録は、連携したあとに、大きく進んでいる
  const many = Object.fromEntries(['s1', 's2', 's3', 's4', 's5', 's6', 's7'].map((k) => [k, true])), s = createServer(), a = await phoneOf(s, { ...ANI, cleared: many, best: { ...run('s1', 61), ...run('s7', 90) } }).use(); assert.equal(await go('link'), ''); await pass(20); await w(cloud.logout());
  const b0 = JSON.stringify(cleanRecord({ ...OTO, medals: { [MARK]: true } })); oldLink(s, a, 'user-b', b0); await a.use(); await pass(5); assert.equal(cloud.on, true);
  const b1 = more(b0, (r) => { r.by.zannenin.cleared = { ...many }; r.by.zannenin.best = { ...run('s1', 50), ...run('s2', 71), ...run('s3', 72), ...run('s4', 73), ...run('s5', 74), ...run('s6', 75) }; r.coins = 500; r.total.clears = 9; r.total.kills = 200; });
  oldLink(s, a, 'user-b', b1, 3);
  // 古いタブが、ログアウトして、記録を端末に残したまま、user-a でログインした
  a.m.set(METAS, JSON.stringify({ on: true, uid: 'user-a', rev: 0, all: '', prog: '', sent: '', at: 0, no: 0, removing: false, wiped: false })); a.dev.uid = 'user-a'; a.m.set(K, more(b1, (r) => { r.coins = 510; r.total.kills = 210; }));
  await a.use(); await pass(60); assert.equal(cloud.due(), 'take', '別の人の記録を、この人の物と取りちがえた'); cloud.take(); await pass(60); assert.deepEqual([save.data.coins, owners(s)], [300, ['user-b']]);
});
test('2つのアカウントに入らない：しまった分・控えと同じ記録を、古いタブが別のアカウントに連携していたら、元の人では戻さない', async () => {
  const text = JSON.stringify(cleanRecord({ ...OTO, medals: { [MARK]: true } })), BACK = 'zanact.cloud.backup', on = more(text, (r) => { r.coins = 60; r.total.clears = 2; r.total.kills = 29; });
  const shelve = (a, t, base = '') => a.m.set(SHELF, JSON.stringify([{ uid: 'user-a', at: 1, text: t, base, meta: { uid: 'user-a', rev: base ? 7 : 0 }, sent: false }]));
  for (const b of [text, on]) { // 連携したときのまま・そのあと遊んだ
    const s = createServer(); put(s, 'user-a', {}); const a = phoneOf(s); shelve(a, text); a.m.set(BACK, JSON.stringify({ from: 'local', at: 1, text, uid: 'user-a' })); oldLink(s, a, 'user-b', b);
    await a.use(); await pass(30); assert.equal(cloud.stowed, false, 'しまった分に残っている'); assert.equal(JSON.parse(a.m.get(BACK)).uid, 'user-b'); await w(cloud.logout()); a.dev.account = 'user-a'; await go('login'); await pass(60);
    assert.deepEqual([save.data.coins, cloud.keep(), cloud.restore()], [0, null, false]); assert.deepEqual(owners(s), ['user-b']);
  }
  // さわらない物：本人のクラウドの続き・たまたま中身が小さいだけの、別の遊び・消して始めたばかりで、たまたま中身（数の合計・そこから決まるガチャの種）が同じ、別の遊び
  const young = JSON.stringify(cleanRecord({ coins: 5, total: { kills: 1, coins: 5, clears: 0, daily: 0 } })), solo = (time, kills = 1) => { const r = cleanRecord({ cleared: { s1: true }, best: run('s1', time), coins: 5, total: { kills: 1, coins: 5, clears: 1, daily: 0 } }); r.total.kills = kills; return JSON.stringify(r); };
  assert.equal(JSON.parse(solo(58)).gacha.seed, JSON.parse(solo(55, 9)).gacha.seed);
  const other = JSON.stringify(cleanRecord({ cleared: { s1: true }, best: run('s1', 58), total: { kills: 3, coins: 4, clears: 1, daily: 0 }, coins: 4 }));
  for (const [t, base, theirs = on] of [[text, more(text, (r) => { r.coins = 20; r.total.kills = 9; })], [other, ''], [young, JSON.stringify(cleanRecord(ANI)), young], [solo(58), JSON.stringify(cleanRecord(ANI)), solo(55, 9)]]) { const s = createServer(); put(s, 'user-a', base ? JSON.parse(base) : {}); const a = phoneOf(s); shelve(a, t, base); oldLink(s, a, 'user-b', theirs); await a.use(); await pass(30); assert.equal(cloud.stowed, true, 'まだ上げていない分が消えた'); await w(cloud.logout()); a.dev.account = 'user-a'; await go('login'); await pass(60); if (cloud.due() === 'ask') cloud.pick('local'); assert.equal(save.data.coins, JSON.parse(t).coins); }
});
test('しまってあった分の、前に合わせた記録が分からないとき：続きなら端末に戻し、はじめて合わせるときと同じに見くらべる（聞かずには上げない）', async () => { for (const here of [OTO, {}]) { // 端末にあるのは、しまう前の記録・まっさら
  const s = createServer(), a = await phoneOf(s, OTO).use(); assert.equal(await go('link'), ''); await pass(20); s.down = 'unavailable'; play((d) => { d.medals.offline = true; d.coins = 80; d.total.coins = 90; }); assert.equal((await w(cloud.logout())).kept, true); s.down = '';
  const e = JSON.parse(a.m.get(SHELF)); e[0].base = ''; a.m.set(SHELF, JSON.stringify(e)); put(s, 'user-a', ANI, e[0].meta.rev); // クラウドは、番号は同じでも、中身がちがう（番号だけを信じると、上書きする）
  // 古い版のタブで、同じ人がログインした。前に合わせた記録は、端末に置けていない
  a.m.set(K, JSON.stringify(cleanRecord(here))); a.m.set(METAS, JSON.stringify({ ...e[0].meta, on: true })); a.m.delete(BASED); a.m.delete(OWNER); a.dev.uid = 'user-a';
  await a.use(); await pass(60); assert.deepEqual([save.data.medals.offline, save.data.coins, cloud.stowed], [true, 80, false], 'しまってあった分が、戻っていない'); assert.deepEqual([cloud.due(), coins(s, 'user-a')], ['ask', 300]);
  cloud.pick('local'); await pass(30); assert.equal(coins(s, 'user-a'), 80);
} });
test('前に合わせた記録が端末に無いのに、番号だけが進んでいる：持ち主の印が合っていても、番号を信じて上書きせず、選んでもらう', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); assert.equal(await go('link'), ''); await pass(20); put(s, 'user-a', ANI, 12);
  // 古い版のタブが、クラウドの番号と要約だけを書いた。端末の記録と、持ち主の印は、そのまま
  a.m.set(METAS, JSON.stringify({ ...JSON.parse(a.m.get(METAS)), rev: 12, all: 'x', prog: 'x', sent: '' })); a.m.delete(BASED); assert.ok(a.m.get(OWNER));
  await a.use(); await pass(90); assert.deepEqual([coins(s, 'user-a'), cloud.due(), save.data.coins], [300, 'ask', 40]); cloud.pick('cloud'); await pass(30); assert.deepEqual([save.data.coins, cloud.keep().sum.coins], [300, 40]);
});
test('しまう：別々に進んだ分がもうしまってあって、控えかしまう所の空きが無ければ、何も変えない（まだ上げていない分が消えない）', async () => {
  const BACK = 'zanact.cloud.backup';
  for (const k of [BACK, SHELF, K]) {
    const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20); const old = JSON.parse(a.m.get(K));
    s.down = 'unavailable'; play((d) => { d.medals.offline = true; d.coins = 80; }); assert.equal((await w(cloud.logout())).kept, true); s.down = '';
    old.coins = 60; old.medals.late = true; a.m.set(K, JSON.stringify(old)); await a.use(); assert.equal(cloud.locked, 'login'); const was = [a.m.get(SHELF), a.m.get(BACK)];
    full = k; assert.equal(cloud.fresh(), false, k); full = ''; assert.deepEqual([a.m.get(BACK), save.data.medals.late, cloud.locked], [was[1], true, 'login'], k); assert.deepEqual(JSON.parse(a.m.get(SHELF)).map((e) => e.text), JSON.parse(was[0]).map((e) => e.text), k);
    assert.equal(cloud.fresh(), true); assert.ok(a.m.get(BACK).includes('offline') && a.m.get(SHELF).includes('late'), '片方が消えた');
  }
});
test('話の途中でログインが切れ、エラーで立て直しても、持ち帰った分は持ち主の記録に入り、まっさらの記録・別のタブの記録に混ざらない', async () => {
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await pass(20);
  save.tripStart(); save.data.coins += 30; a.dev.uid = ''; cloud.visit(); await pass(61); cloud.visit(); await pass(5); assert.equal(cloud.on, false); assert.equal(save.data.coins, 70, '遊んでいる途中で替わった');
  assert.equal(save.tripRescue(), true); save.store(); assert.equal(a.saved().coins, 70); assert.equal(cloud.locked, 'login'); assert.equal(cloud.fresh(), true); assert.deepEqual([save.data.coins, a.saved().coins], [0, 0]);
  assert.equal(await go('login'), ''); await pass(60); assert.equal(save.data.coins, 70); assert.equal(coins(s, 'user-a'), 70);
  // 片づけが途中で落ちて、控えが残っていた：別のタブの記録を読み直しても、当てはめない
  save.tripStart(); const turn = a.m.get('zanact.cloud.turn'); a.m.set('zanact.cloud.turn', `${turn}x`); a.m.set(K, JSON.stringify(cleanRecord({ coins: 3, total: { kills: 1, coins: 3 } }))); assert.equal(cloud.look(true), true); save.store(); assert.equal(a.saved().coins, 3);
});
test('2つのアカウントに入らない：2台でログインして、1台で連携を切り、それぞれ別のアカウントで連携する', async () => {
  for (const seen of [true, false]) {
    const { s, a } = await first(), b = phoneOf(s, {}, 'user-a'); await b.use(); assert.equal(await go('login'), ''); await pass(20); assert.equal(save.data.medals[MARK], true);
    await a.use(); assert.equal(await w(cloud.remove()), ''); await link(a, 'user-b'); assert.deepEqual(owners(s), ['user-b']);
    if (!seen) b.dev.uid = ''; // 消された事が分かる前に、ログインのほうが切れた
    await b.use(); await pass(90); cloud.visit(); await pass(5); assert.equal(cloud.locked, seen ? 'gone' : 'login'); await link(b, 'user-c'); await b.use(); await pass(60); assert.deepEqual(owners(s), ['user-b']);
  }
});
test('2つのアカウントに入らない：連携を切った端末の控えは、つぎに連携した人の物になる', async () => {
  const { s, a } = await first(); debug.write(() => { save.data.coins = 999; }); await pass(30); put(s, 'user-a', { ...ANI, medals: { [MARK]: true } }, 20); await pass(61); cloud.visit(); await pass(5); play((d) => { d.coins = 998; }); assert.equal(cloud.due(), 'ask'); cloud.pick('cloud'); await pass(30); assert.ok(cloud.keep());
  assert.equal(await w(cloud.remove()), ''); assert.ok(cloud.keep()); assert.ok(debug.backup()); await link(a, 'user-b'); assert.deepEqual(owners(s), ['user-b']); assert.ok(cloud.keep(), 'つないだ人は、戻せる'); await w(cloud.logout()); assert.deepEqual([cloud.keep(), cloud.restore(), debug.backup(), debug.restore()], [null, false, null, false]); await link(a, 'user-c'); assert.deepEqual(owners(s), ['user-b']);
});
test('同じ人の2つのタブ：「この端末の記録を使う」と選んだ・消した印は、別のタブが合わせ直したあとには使わない（聞かずに上書きしない）', async () => {
  const META = 'zanact.cloud.v1', BASE = 'zanact.cloud.base';
  for (const wipe of [false, true]) for (const known of [true, false]) {
    const at = `${wipe ? '消した' : '選んだ'}・もとの記録が${known ? 'ある' : '無い'}`, { s, a } = await first(); await pass(30); let back = s.docs['user-a'].data;
    if (wipe) { save.reset(); cloud.wiped(); } else { put(s, 'user-a', { ...JSON.parse(back), coins: 41 }, 20); await pass(61); cloud.visit(); await pass(5); play((d) => { d.medals = { other: true }; d.coins = 7; }); assert.equal(cloud.due(), 'ask', at); cloud.pick('local'); back = s.docs['user-a'].data; }
    // 別のタブ：いまの答えのとおりに上げたあと、控えから前の記録に戻して、また上げた
    const rev = s.docs['user-a'].rev + 2, m = JSON.parse(a.m.get(META)); assert.equal(m[wipe ? 'wiped' : 'mine'], true, at);
    s.docs['user-a'] = { ...s.docs['user-a'], data: back, rev, at: Date.now() }; a.m.set(K, back); a.m.set(META, JSON.stringify({ ...m, rev, mine: false, wiped: false })); if (known) a.m.set(BASE, JSON.stringify({ uid: 'user-a', rev, text: back }));
    play((d) => { d.medals.late = true; d.coins += 3; }); await pass(90); cloud.visit(); await pass(5);
    assert.equal(s.docs['user-a'].data, back, `${at}：聞かずに上書きした`); assert.equal(cloud.due(), 'ask', at);
    assert.equal(cloud.pick('cloud'), true); await pass(30); assert.equal(save.data.medals[MARK], true, at);
  }
});
test('同じ人の2つのタブ：別のタブが書いた、まだ上げていない分を、クラウドの続き・控え・合わせる途中の書き戻しで消さない', async () => {
  const late = (a) => { const r = JSON.parse(a.m.get(K)); r.medals.late = true; r.coins += 5; a.m.set(K, JSON.stringify(r)); }, has = (a) => a.saved().medals.late === true;
  // クラウドの続きを受け取る前に、別のタブが書いた：読み直して、選んでもらう
  { const { s, a } = await first(); await pass(30); const r = JSON.parse(s.docs['user-a'].data); r.medals.far = true; r.coins += 1; put(s, 'user-a', r, 20); await pass(61); cloud.visit(); await pass(5); late(a); assert.equal(cloud.take(), false); assert.equal(has(a), true); assert.equal(cloud.due(), 'ask'); }
  // クラウドで名前だけ変わっていた：合わせるときに、古い手もとの記録を書き戻さない
  { const { s, a } = await first(); await pass(30); const r = JSON.parse(s.docs['user-a'].data); r.profile = { ...r.profile, name: 'あたらしい' }; play((d) => { d.medals.here = true; }); late(a); put(s, 'user-a', r, 20); await pass(61); cloud.visit(); await pass(90); assert.equal(has(a), true); cloud.due(); await pass(90); assert.equal(has(a), true); assert.equal(JSON.parse(s.docs['user-a'].data).medals.late, true); assert.equal(save.data.profile.name, 'あたらしい'); }
  // 上げている最中（読み直せない）に、控えへ戻す
  { const { s, a } = await first(); await pass(30); a.m.set('zanact.cloud.backup', JSON.stringify({ from: 'local', at: 1, text: s.docs['user-a'].data, uid: 'user-a' })); play((d) => { d.coins += 1; }); const q = cloud.saveNow(); assert.equal(cloud.busy, true); late(a); assert.equal(cloud.restore(), false); assert.equal(has(a), true); await w(q); }
});
test('同じ人の2つのタブ：上げる番を待っている間に、別のタブが先に合わせたら、聞かずに上書きしない', async () => {
  const { s, a } = await first(); await pass(30); const back = JSON.stringify({ ...JSON.parse(s.docs['user-a'].data), medals: { [MARK]: true, other: true }, coins: 90 });
  play((d) => { d.coins += 1; }); await w(cloud.saveNow()); play((d) => { d.medals.mine = true; d.coins += 1; }); const q = cloud.saveNow(); await settle(); assert.equal(cloud.busy, true);
  const rev = s.docs['user-a'].rev + 1, m = JSON.parse(a.m.get('zanact.cloud.v1')); s.docs['user-a'] = { ...s.docs['user-a'], data: back, rev, at: Date.now() }; a.m.set('zanact.cloud.v1', JSON.stringify({ ...m, rev })); a.m.set('zanact.cloud.base', JSON.stringify({ uid: 'user-a', rev, text: back }));
  await w(q); await pass(90); assert.equal(s.docs['user-a'].data, back, '聞かずに上書きした'); assert.equal(cloud.due(), 'ask');
});
test('別のタブで、別の人がログインしたあとに届いた返事で、その人の番号・もとの記録・持ち主を書きかえない', async () => {
  const { a } = await first(); await pass(30); play((d) => { d.coins += 1; });
  const now = { 'zanact.cloud.v1': JSON.stringify({ on: true, uid: 'user-b', rev: 5 }), 'zanact.cloud.base': JSON.stringify({ uid: 'user-b', rev: 5, text: JSON.stringify(cleanRecord(ANI)) }), 'zanact.cloud.turn': 'other', [K]: JSON.stringify(cleanRecord(ANI)) };
  const write = a.dev.api.write; let n = 0; a.dev.api.write = async (...o) => { const r = await write(...o); n += 1; for (const [k, v] of Object.entries(now)) a.m.set(k, v); return r; };
  await w(cloud.saveNow()); await pass(90); assert.equal(n, 1); for (const [k, v] of Object.entries(now)) assert.equal(a.m.get(k), v, k);
});
test('ランキング：端末にあるのが別の人の記録の間・別のタブがログインの状態を変えたあとは、いまの人の番号で載せない・消さない', async () => {
  const mine = (s, id) => s.ranks[s.members[id]?.no], long = async () => { await pass(200); cloud.visit(); await pass(200); };
  for (const hide of [false, true]) {
    const s = createServer(), a = await phoneOf(s, OTO).use(); assert.equal(await go('link'), ''); await long(); assert.equal(mine(s, 'user-a').coins, 40); if (hide) { save.data.profile.hide = true; save.store(); await pass(90); } const old = a.m.get(K);
    await w(cloud.logout()); a.dev.account = 'user-b'; assert.equal(await go('link'), ''); if (hide) { play((d) => { d.coins = 9; d.profile.name = 'ほかの人'; }); await long(); assert.equal(mine(s, 'user-b').coins, 9); }
    a.m.set(K, old); await a.use(); await long(); assert.equal(cloud.due(), 'take');
    assert.equal(mine(s, 'user-b')?.coins || 0, hide ? 9 : 0, hide ? 'いまの人の行が消えた' : '別の人の成績が載った');
    assert.equal((await w(cloud.rank.board('coins'))).mine, null, '自分の行に、別の人の成績が出た');
    cloud.take(); await long(); assert.equal(mine(s, 'user-b')?.coins || 0, hide ? 9 : 0);
  }
  const s = createServer(), a = await phoneOf(s, OTO).use(); await go('link'); await long(); const n = s.log.filter((l) => /writeRank/.test(l)).length; a.m.set('zanact.cloud.turn', 'other'); play((d) => { d.coins = 99; }); await long(); assert.equal(s.log.filter((l) => /writeRank/.test(l)).length, n); assert.notEqual(mine(s, 'user-a').coins, 99);
});
test('控えは、持ち主なら、いままでどおり戻せる（デバッグ前・分ける前）', async () => {
  const s = createServer(), a = phoneOf(s, OTO); a.m.set('zanact.save.before-by', JSON.stringify(cleanRecord({ ...OTO, coins: 11 }))); await a.use(); await go('link'); await pass(20); debug.write(() => { save.data.coins = 999; }); await a.use(); assert.equal(debug.restore(), true); assert.equal(save.data.coins, 40);
  await w(cloud.logout()); assert.equal(await go('login'), ''); await pass(20); assert.equal(save.hasBefore(), true); assert.equal(save.restoreBefore(), true); assert.equal(save.data.coins, 11);
  // クラウド保存を使わない（設定が空の）ときは、持ち主を見ない
  cloud._use(null, {}); assert.equal(save.hasBefore(), true); cloud._use(a.dev.connect);
});
test('でたらめな順に動かしても、混ざらない・減らない（いまの版の、2つのタブ。古い版との組は、公開の前に手で動かす）', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./old-mix.mjs', import.meta.url)), '--old', '', '--runs', '120'], { encoding: 'utf8' }); assert.match(out, /^ok$/m);
});
