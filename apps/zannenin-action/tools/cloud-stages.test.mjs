// 自作ステージのクラウド保存（src/cloud-stages.js）と、持てる数の上限の点検。使い方：node --test tools/cloud-stages.test.mjs
// 雲の口は偽物（tools/cloud-fake.js）、時計も止める。本物の Firebase には、つながない。
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1.8e12 });
const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
let full = false;
const phone = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (full && k === 'zanact.userLevels') throw new Error('いっぱい'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) });
set('window', { addEventListener() {}, get localStorage() { return globalThis.localStorage; } }); set('document', { addEventListener() {}, visibilityState: 'visible' }); set('localStorage', phone(new Map()));
console.warn = () => {};

await import('../src/characters.js');
const { save, cleanRecord } = await import('../src/save.js');
const { cloud } = await import('../src/cloud.js');
const { createServer } = await import('./cloud-fake.js');
const { VERSION } = await import('../src/version.js');
const { listUserLevels, loadUserLevel, saveUserLevel, deleteUserLevel, saveDraft, hasRoom, userStages, STAGE_MAX } = await import('../src/userlevels.js');
const { STAGE_LEN } = await import('../src/cloud-stages.js');

const settle = async () => { for (let i = 0; i < 12; i += 1) await new Promise((r) => setImmediate(r)); };
const pass = async (sec) => { for (let i = 0; i < sec; i += 1) { mock.timers.tick(1000); await settle(); } };
const NONE = '{"version":1,"levels":{}}';
function phoneOf(server, account) {
  const m = new Map([['zanact.save.v1', JSON.stringify(cleanRecord({ cleared: { s1: true }, coins: 5 }))], ['zanact.userLevels', NONE], ['zanact.editorDraft', 'null']]), dev = server.device(account);
  return { m, dev, async use() { set('localStorage', phone(m)); save.load(); cloud._use(dev.connect); await settle(); return this; } };
}
const login = async () => { assert.equal(await cloud.prepare(), true); const r = cloud.login('link'); await pass(8); if ((await r) === 'gate') { const g = cloud.accept(); await pass(8); assert.equal(await g, true); } else assert.equal(await r, ''); if (cloud.due() === 'take') cloud.take(); };
const look = async () => { const p = cloud.saveNow(); await pass(12); await p; };
const stage = (name, extra = {}) => ({ version: 2, name, theme: 'cathedral', w: 20, h: 12, tiles: Array.from({ length: 12 }, () => '.'.repeat(20)), ents: [{ t: 'start', x: 2, y: 9 }], ...extra });
const names = () => listUserLevels().map((l) => l.name).sort();
const inCloud = (s, id = 'user-a') => Object.values(s.stages[id].stages).map((t) => JSON.parse(t).level.name).sort();
const writes = (s) => s.log.filter((x) => x === 'writeStages').length;

test('上限：10本までは保存でき、11本目は足せない。上書きはでき、1本消すと足せる。ログインしていなくても同じ', async () => {
  const s = createServer(); await phoneOf(s).use();
  const ids = Array.from({ length: STAGE_MAX }, (_, i) => saveUserLevel(stage(`面${i}`)));
  assert.equal(new Set(ids).size, 10); assert.equal(hasRoom(), false);
  assert.equal(saveUserLevel(stage('はみ出し')), ''); assert.equal(listUserLevels().length, 10);
  assert.equal(saveUserLevel(stage('直した'), ids[3]), ids[3]); assert.ok(names().includes('直した'));
  deleteUserLevel(ids[0]); assert.equal(hasRoom(), true); assert.ok(saveUserLevel(stage('足した'))); assert.equal(listUserLevels().length, 10);
  assert.deepEqual(s.log, [], 'ログインしていないのに、通信した');
});
test('ログインすると端末のステージが上がり、別の端末で受け取れる。変わらなければ、もう書かない', async () => {
  const s = createServer(); await phoneOf(s).use(); saveUserLevel(stage('一')); await pass(1); const id = saveUserLevel(stage('二'));
  assert.equal(listUserLevels()[0].away, false); await login(); assert.deepEqual(inCloud(s), ['一', '二']); assert.equal(s.stages['user-a'].v, VERSION);
  assert.ok(listUserLevels().every((l) => !l.away)); assert.equal(cloud.stages.kept, 2);
  const n = writes(s); await pass(90); await look(); assert.equal(writes(s), n);
  await phoneOf(s).use(); await login(); assert.deepEqual(names(), ['一', '二']); assert.deepEqual(loadUserLevel(id), stage('二')); assert.equal(writes(s), n, '受け取っただけなのに、書いた');
});
test('1本も無ければ、何も書かない。クラウドの設定が空なら、見張らない', async () => {
  const s = createServer(); await phoneOf(s).use(); await login(); await pass(60); assert.deepEqual(s.stages, {});
  cloud._use(null, {}); assert.equal(userStages.onChange, null); assert.ok(saveUserLevel(stage('ひとり'))); await pass(60); assert.deepEqual(s.stages, {});
});
test('保存・直し・削除が、もう1台へ伝わる', async () => {
  const s = createServer(), a = phoneOf(s), b = phoneOf(s);
  await a.use(); await login(); const x = saveUserLevel(stage('甲')); saveUserLevel(stage('乙')); assert.equal(cloud.waiting, true); assert.equal(listUserLevels()[0].away, true); await pass(30); assert.equal(cloud.waiting, false); assert.deepEqual(inCloud(s), ['乙', '甲']);
  await b.use(); await login(); assert.deepEqual(names(), ['乙', '甲']); saveUserLevel(stage('甲の直し'), x); await pass(30);
  await a.use(); await look(); assert.deepEqual(names(), ['乙', '甲の直し']); deleteUserLevel(x); await pass(30); assert.deepEqual(inCloud(s), ['乙']);
  await b.use(); await look(); assert.deepEqual(names(), ['乙']);
  deleteUserLevel(listUserLevels()[0].id); await pass(30); assert.deepEqual(inCloud(s), []); await a.use(); await look(); assert.deepEqual(names(), [], '最後の1本の削除が伝わらない'); assert.equal(cloud.on, true);
});
test('両方で同じステージを直した：どちらも消えない。何度見に行っても、増えつづけない', async () => {
  const s = createServer(), a = phoneOf(s), b = phoneOf(s);
  await a.use(); await login(); const x = saveUserLevel(stage('もと')); await pass(30); await b.use(); await login();
  saveUserLevel(stage('Bで直した'), x); await pass(30);
  await a.use(); saveUserLevel(stage('Aで直した'), x); await look();
  assert.equal(loadUserLevel(x).name, 'Aで直した'); assert.deepEqual(names(), ['Aで直した', 'Bで直した（別の端末）']); assert.deepEqual(inCloud(s), names());
  for (let i = 0; i < 3; i += 1) { await a.use(); await look(); await b.use(); await look(); } assert.deepEqual(names(), ['Aで直した', 'Bで直した（別の端末）']); assert.deepEqual(inCloud(s), names());
});
test('片方で消して、もう片方で直した：直したほうが残る', async () => {
  for (const cut of ['a', 'b']) {
    const s = createServer(), a = phoneOf(s), b = phoneOf(s);
    await a.use(); await login(); const x = saveUserLevel(stage('もと')); await pass(30); await b.use(); await login();
    if (cut === 'b') deleteUserLevel(x); else saveUserLevel(stage('直した'), x); await pass(30);
    await a.use(); if (cut === 'a') deleteUserLevel(x); else saveUserLevel(stage('直した'), x); await look();
    assert.deepEqual(names(), ['直した'], cut); assert.deepEqual(inCloud(s), ['直した'], cut);
  }
});
test('上限からはみ出した分は、消さずに端末だけに残す。空きができたら上がる', async () => {
  const s = createServer(), a = phoneOf(s), b = phoneOf(s);
  await a.use(); await login(); for (let i = 0; i < 8; i += 1) saveUserLevel(stage(`A${i}`)); await pass(30);
  const old = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`uold${i}xx`, { id: `uold${i}xx`, name: `B${i}`, theme: 'cathedral', w: 20, h: 12, updatedAt: 1000 + i, level: stage(`B${i}`) }])); // 上限ができる前から、13本持っている
  await b.use(); b.m.set('zanact.userLevels', JSON.stringify({ version: 1, levels: old })); await login();
  assert.equal(listUserLevels().length, 21); assert.equal(inCloud(s).length, 10); assert.ok(inCloud(s).includes('B12') && inCloud(s).includes('B11'), '新しい順でない');
  assert.equal(listUserLevels().filter((l) => l.away).length, 11); assert.equal(hasRoom(), false); assert.deepEqual(cloud.stages, { kept: 10, mine: 21, note: '' });
  const n = writes(s); await pass(120); await look(); assert.equal(writes(s), n, '入らないのに、書きつづけた');
  deleteUserLevel(listUserLevels().find((l) => l.name === 'A0').id); await pass(30); assert.ok(inCloud(s).includes('B10')); assert.equal(inCloud(s).length, 10);
});
test('大きすぎる1本は上げない。ほかは上がる', async () => {
  const s = createServer(); await phoneOf(s).use(); await login();
  saveUserLevel(stage('大', { ents: [{ t: 'sign', x: 1, y: 1, text: 'あ'.repeat(STAGE_LEN) }] })); saveUserLevel(stage('小')); await pass(40);
  assert.deepEqual(inCloud(s), ['小']); assert.equal(cloud.stages.note, 'big'); assert.equal(cloud.on, true); assert.deepEqual(names(), ['大', '小']);
});
test('工房で編集中の1本は、入れかえない。保存すると、両方が残る', async () => {
  const s = createServer(), a = phoneOf(s), b = phoneOf(s);
  await a.use(); await login(); const x = saveUserLevel(stage('もと')); await pass(30); await b.use(); await login(); saveUserLevel(stage('Bで直した'), x); await pass(30);
  await a.use(); saveDraft(stage('編集中'), { savedId: x, dirty: true }); await look(); assert.equal(loadUserLevel(x).name, 'もと'); assert.deepEqual(inCloud(s), ['Bで直した']);
  saveUserLevel(stage('編集中'), x); saveDraft(stage('編集中'), { savedId: x, dirty: false }); await look(); assert.deepEqual(names(), ['Bで直した（別の端末）', '編集中']); assert.deepEqual(inCloud(s), names());
});
test('編集をやめたら、つぎに見に行ったときに受け取る', async () => {
  const s = createServer(), a = phoneOf(s), b = phoneOf(s);
  await a.use(); await login(); const x = saveUserLevel(stage('もと')); await pass(30); await b.use(); await login(); saveUserLevel(stage('Bで直した'), x); await pass(30);
  await a.use(); saveDraft(stage('もと'), { savedId: x, dirty: false }); userStages.open = true; await look(); assert.equal(loadUserLevel(x).name, 'もと');
  userStages.open = false; await look(); assert.equal(loadUserLevel(x).name, 'Bで直した');
});
test('書けたのに返事だけ届かない・通信の失敗：増えも減りもせず、あとで上がる', async () => {
  const s = createServer(), a = phoneOf(s); await a.use(); await login(); const x = saveUserLevel(stage('一')); await pass(30);
  s.dropReply = 1; saveUserLevel(stage('二'), x); await pass(8); saveUserLevel(stage('三'), x); await pass(150); assert.deepEqual(names(), ['三']); assert.deepEqual(inCloud(s), ['三']);
  s.dropReply = 1; saveUserLevel(stage('四'), x); await pass(20); deleteUserLevel(x); await pass(150); assert.deepEqual(names(), []); assert.deepEqual(inCloud(s), []);
  s.down = 'unavailable'; saveUserLevel(stage('五')); await pass(30); assert.equal(cloud.stages.note, 'net'); assert.equal(cloud.waiting, true); s.down = ''; await pass(90); assert.deepEqual(inCloud(s), ['五']); assert.equal(cloud.stages.note, '');
});
test('端末のしまい場所が消えた・書けない：クラウドのステージを消さない', async () => {
  const s = createServer(), a = phoneOf(s); await a.use(); await login(); saveUserLevel(stage('一')); saveUserLevel(stage('二')); await pass(30);
  for (const bad of ['{こわれた', '']) { a.m.set('zanact.userLevels', bad); await a.use(); await look(); assert.deepEqual(names(), ['一', '二']); assert.deepEqual(inCloud(s), ['一', '二']); }
  const b = phoneOf(s); await b.use(); full = true; await login(); assert.equal(cloud.stages.note, 'full'); await pass(90); assert.deepEqual(inCloud(s), ['一', '二']);
  full = false; await b.use(); await look(); await pass(90); assert.deepEqual(inCloud(s), ['一', '二']);
});
test('同じ端末で別のアカウント：前の人のステージは混ざらず、数にも入らない。どちらにも戻れる', async () => {
  const s = createServer(), a = phoneOf(s); await a.use(); await login(); for (let i = 0; i < 10; i += 1) saveUserLevel(stage(`甲${i}`)); await pass(30);
  let out = cloud.logout(); await pass(10); await out; assert.equal(listUserLevels().length, 10);
  a.dev.account = 'user-b'; await login(); assert.equal(s.stages['user-b'], undefined); assert.equal(hasRoom(), true); saveUserLevel(stage('乙')); await pass(30); assert.deepEqual(inCloud(s, 'user-b'), ['乙']); assert.equal(inCloud(s).length, 10); assert.equal(listUserLevels().length, 11);
  out = cloud.logout(); await pass(10); await out; a.dev.account = 'user-a'; await login(); await pass(30); assert.equal(inCloud(s).length, 10); assert.ok(!inCloud(s).includes('乙'));
});
test('同じ端末で別のアカウント：前の人の物を直しても消しても、前の人のクラウドは変わらない', async () => {
  const s = createServer(), a = phoneOf(s), swap = async (who) => { const p = cloud.logout(); await pass(10); await p; a.dev.account = who; await login(); await pass(30); };
  await a.use(); await login(); const x = saveUserLevel(stage('甲')), y = saveUserLevel(stage('甲2')); await pass(30); await swap('user-b');
  const z = saveUserLevel(stage('乙が直した'), x); assert.notEqual(z, x); assert.deepEqual(names(), ['乙が直した', '甲', '甲2']); assert.equal(saveUserLevel(stage('乙が直した2'), z), z); deleteUserLevel(y); await pass(30); assert.deepEqual(inCloud(s, 'user-b'), ['乙が直した2']);
  const n = writes(s); await swap('user-a'); assert.equal(writes(s), n); assert.deepEqual(inCloud(s), ['甲', '甲2']); assert.deepEqual(names(), ['乙が直した2', '甲', '甲2']); assert.equal(loadUserLevel(x).name, '甲');
  await swap('user-b'); assert.equal(writes(s), n); for (let i = 1; i < 10; i += 1) saveUserLevel(stage(`乙${i}`)); assert.equal(saveUserLevel(stage('あふれ'), x), '', '10本持っているのに、前の人の物から増やせた'); assert.equal(loadUserLevel(x).name, '甲');
});
test('別のアカウントに入っているあいだに、もう1台で消した・直した：戻ったら、そのとおりになる', async () => {
  const s = createServer(), a = phoneOf(s), b = phoneOf(s), swap = async (who) => { const p = cloud.logout(); await pass(10); await p; a.dev.account = who; await login(); await pass(30); };
  await a.use(); await login(); const x = saveUserLevel(stage('一')), y = saveUserLevel(stage('二')); await pass(30); await swap('user-b'); saveUserLevel(stage('乙')); await pass(30);
  await b.use(); await login(); deleteUserLevel(x); saveUserLevel(stage('二の直し'), y); await pass(30);
  await a.use(); await swap('user-a'); assert.deepEqual(inCloud(s), ['二の直し']); assert.deepEqual(names(), ['乙', '二の直し']);
  await swap('user-b'); delete s.stages['user-a']; await swap('user-a'); assert.equal(cloud.on, true); assert.deepEqual(inCloud(s), ['二の直し'], '前の分が無くなっていたら、はじめから');
});
test('書きこめないまま別のアカウントへ替えた：受け取った物・作った物・両方で直した物の写しが、つぎの人へ混ざらない', async () => {
  const s = createServer(), a = phoneOf(s), b = phoneOf(s), out = async () => { const p = cloud.logout(); await pass(10); await p; };
  await b.use(); await login(); const x = saveUserLevel(stage('クラウドの物')); await pass(30);
  await a.use(); await login(); assert.deepEqual(names(), ['クラウドの物']);
  await b.use(); saveUserLevel(stage('向こうの直し'), x); saveUserLevel(stage('向こうの新作')); await pass(30);
  const real = a.dev.api.writeStages; a.dev.api.writeStages = async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); };
  await a.use(); saveUserLevel(stage('こちらの直し'), x); saveUserLevel(stage('上がらない新作')); await look();
  const all = ['こちらの直し', '上がらない新作', '向こうの新作', '向こうの直し（別の端末）']; assert.deepEqual(names(), all); assert.ok(listUserLevels().find((l) => l.name === '上がらない新作').away); assert.ok(!listUserLevels().find((l) => l.name === '向こうの新作').away);
  await out(); a.dev.api.writeStages = real; a.dev.account = 'user-b'; await login(); await pass(90); assert.equal(s.stages['user-b'], undefined, '前の人のステージが混ざった'); assert.equal(hasRoom(), true);
  await out(); a.dev.account = 'user-a'; await login(); await pass(90); assert.deepEqual(inCloud(s), all); assert.ok(listUserLevels().every((l) => !l.away));
});
test('ログインする前に作った物が上がれなくても、はじめにログインした人の物になり、つぎの人へ混ざらない', async () => {
  for (const why of ['いっぱい', '読めない', '書けない', '新しい版']) {
    const s = createServer(), a = phoneOf(s), b = phoneOf(s), out = async () => { const p = cloud.logout(); await pass(10); await p; };
    await b.use(); await login(); for (let i = 0; i < (why === 'いっぱい' ? 10 : 1); i += 1) saveUserLevel(stage(`雲${i}`)); await pass(30);
    const { readStages, writeStages } = a.dev.api, no = async () => { throw Object.assign(new Error('x'), { code: 'unavailable' }); };
    if (why === '読めない') a.dev.api.readStages = no; if (why === '書けない') a.dev.api.writeStages = no; if (why === '新しい版') s.stages['user-a'].v = '99.0.0';
    await a.use(); const x = saveUserLevel(stage('ログイン前')); await login(); await look();
    assert.ok(!inCloud(s).includes('ログイン前'), why); assert.ok(listUserLevels().find((l) => l.id === x).away, why);
    await out(); Object.assign(a.dev.api, { readStages, writeStages }); a.dev.account = 'user-b'; await login(); await pass(90);
    assert.equal(s.stages['user-b'], undefined, `${why}：前の人のステージが混ざった`); assert.equal(hasRoom(), true); assert.equal(loadUserLevel(x).name, 'ログイン前');
    // 戻ると、空きができていれば上がる
    if (why === '新しい版') s.stages['user-a'].v = VERSION;
    await out(); a.dev.account = 'user-a'; await login(); if (why === 'いっぱい') deleteUserLevel(listUserLevels().find((l) => l.name === '雲0').id); await pass(90); assert.ok(inCloud(s).includes('ログイン前'), `${why}：戻っても上がらない`);
  }
});
test('ログアウトの前に上げきる。ログアウト中の直しは、つぎのログインで上がる', async () => {
  const s = createServer(), a = phoneOf(s); await a.use(); await login(); const x = saveUserLevel(stage('一')); const out = cloud.logout(); await pass(10); await out; assert.deepEqual(inCloud(s), ['一']);
  const n = s.log.length; saveUserLevel(stage('留守'), x); await pass(90); assert.equal(s.log.length, n); await login(); assert.deepEqual(inCloud(s), ['留守']); assert.deepEqual(names(), ['留守']);
});
test('アカウントを消す：クラウドのステージも消え、端末には残る。入り直すと、また上がる', async () => {
  const s = createServer(), a = phoneOf(s), b = phoneOf(s); await a.use(); await login(); saveUserLevel(stage('一')); await pass(30); await b.use(); await login();
  await a.use(); const r = cloud.remove(); await pass(10); assert.equal(await r, ''); assert.deepEqual([s.docs, s.stages, s.users], [{}, {}, {}]); assert.deepEqual(names(), ['一']);
  await b.use(); await look(); await pass(60); assert.equal(cloud.on, false); assert.deepEqual(s.stages, {}, '消したのに、別の端末が作り直した'); assert.deepEqual(names(), ['一'], '別の端末のステージが消えた');
  a.dev.account = 'user-c'; await a.use(); await login(); assert.deepEqual(inCloud(s, 'user-c'), ['一']);
});
test('新しい版の文書・読めない1本には、さわらない', async () => {
  const s = createServer(), a = phoneOf(s); s.stages['user-a'] = { stages: { ux1111: 'こわれた' }, rev: 3, v: '99.0.0', at: 1 };
  await a.use(); saveUserLevel(stage('一')); await login(); await pass(60); assert.equal(cloud.stages.note, 'newer'); assert.equal(s.stages['user-a'].rev, 3); assert.deepEqual(names(), ['一']);
  s.stages['user-a'].v = VERSION; await look(); assert.equal(cloud.stages.note, ''); assert.equal(s.stages['user-a'].stages.ux1111, 'こわれた'); assert.equal(Object.keys(s.stages['user-a'].stages).length, 2); assert.deepEqual(names(), ['一']);
});
