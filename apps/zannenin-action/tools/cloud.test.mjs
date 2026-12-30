// クラウド保存（src/cloud.js）の点検。使い方：node --test tools/cloud.test.mjs
// 雲の口を偽物（tools/cloud-fake.js）に差し替え、時計も止めて、2台の端末のやりとりを通す。本物の Firebase には、つながない。
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1.8e12 });
const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
const heard = {};
const on = (n, f) => { (heard[n] ||= []).push(f); };
let full = false; // 端末の保存がいっぱい（文字を入れると、その名前の物だけが置けない）
const phone = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (full === true || full === k) throw new Error('いっぱい'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) });
set('window', { addEventListener: on, get localStorage() { return globalThis.localStorage; } }); set('document', { addEventListener: on, visibilityState: 'visible' }); set('localStorage', phone(new Map()));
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
  const m = new Map([['zanact.save.v1', JSON.stringify(cleanRecord(rec))], ['zanact.userLevels', '{"version":1,"levels":{}}'], ['zanact.editorDraft', 'null']]), dev = server.device(account);
  return { m, dev, async use() { seat = this; set('localStorage', phone(m)); save.load(); cloud._use(dev.connect); await settle(); return this; }, saved: () => JSON.parse(m.get('zanact.save.v1')) };
}
const play = (fn) => { fn(save.data); save.store(); };
const inCloud = (server, id = 'user-a') => JSON.parse(server.docs[id].data);
// 連携する。もう連携ずみで、端末にも別の進みがあるときは、前の版（0.28.2 まで）で「どちらの記録を使うか」を選ばないままログインしていた端末にする（どの流れでそうなるかは、cloud-enter.test.mjs が見る）
let seat = null;
const login = async () => {
  assert.equal(await cloud.prepare(), true); let r = await cloud.login('link');
  if (r === 'gate') {
    assert.equal(cloud.gate.say, 'lose'); await cloud.refuse();
    seat.m.set('zanact.cloud.v1', JSON.stringify({ on: true, uid: seat.dev.account })); seat.m.delete('zanact.cloud.owner'); seat.dev.uid = seat.dev.account; cloud._use(seat.dev.connect); await cloud.prepare(); r = '';
  }
  await settle(); return r;
};
const FAR = { cleared: { s1: true, s2: true, s3: true }, coins: 300 }, NEAR = { cleared: { s1: true }, coins: 40 };

test('設定が空：行も見張りも無く、通信もしない。読み込みにも SDK が入らない', async () => {
  assert.equal(configured(FIREBASE), true); assert.equal(configured({}), false);
  assert.equal(configured({ apiKey: 'a', authDomain: 'b', projectId: 'c', appId: ' ' }), false);
  cloud._use(null, {});
  assert.equal(cloud.enabled, false); assert.equal(save.onStore, null);
  cloud.visit(); save.store(); await pass(120);
  assert.equal(await cloud.prepare(), false); assert.equal(cloud.on, false); assert.equal(cloud.due(), ''); assert.equal(cloud.keep(), null); assert.equal(cloud.ready, false);
  assert.equal(localStorage.getItem('zanact.cloud.v1'), null); assert.deepEqual(Object.keys(heard), []);
  // SDK の場所は1つのファイルだけ。そのファイルは、動的 import からしか読まれない
  for (const f of ['main', ...readdirSync(new URL('../src/scenes/', import.meta.url)).map((n) => `scenes/${n.slice(0, -3)}`), 'cloud', 'account-scene', 'save']) { const t = src(`src/${f}.js`); assert.ok(!t.includes('gstatic'), f); assert.ok(!/from '\.\.?\/cloud-firebase/.test(t), f); }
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
  assert.equal(inCloud(s).coins, 300); assert.equal(cloud.did, 'joined');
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
test('前の保存からすぐに書くとき：ルールの間（5秒）だけ待ってから上げる。断られない', async () => {
  const s = createServer(); await phoneOf(s, NEAR).use(); await login(); await pass(30);
  play((d) => { d.coins = 50; }); cloud.saveNow(); await settle(); assert.equal(inCloud(s).coins, 50);
  let end = null; play((d) => { d.coins = 51; }); cloud.saveNow().then((r) => { end = r; }); await pass(3); assert.equal(inCloud(s).coins, 50, '待たずに書いた');
  play((d) => { d.coins = 52; }); await pass(3); assert.equal(end, ''); assert.equal(inCloud(s).coins, 52, '待っている間の進みが入っていない');
  // ページを開きなおした直後・ログアウトの前でも、同じ
  const a = phoneOf(s, NEAR); await a.use(); await login(); if (cloud.due() === 'ask') cloud.pick('local'); play((d) => { d.coins = 53; }); let out = false; cloud.logout().then(() => { out = true; }); await pass(7); assert.equal(out, true); assert.equal(inCloud(s).coins, 53); assert.equal(cloud.note, '');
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
    // つなぐとき：何も変えずに、ログインを外す
    const t = createServer(); t.docs['user-a'] = { data, rev: 4, v, at: 1 }; const b = phoneOf(t, NEAR); await b.use(); await cloud.prepare();
    for (const kind of ['link', 'login']) { assert.equal(await cloud.login(kind), note); assert.deepEqual([cloud.on, b.dev.uid, t.docs['user-a'].rev, save.data.coins], [false, '', 4, 40]); }
    // ログイン中に、そうなったとき
    const s = createServer(); await phoneOf(s, NEAR).use(); await login(); await pass(20); s.docs['user-a'] = { data, rev: 4, v, at: 1 }; await pass(60); cloud.visit(); play((d) => { d.diff = 'hard'; }); await pass(90);
    assert.equal(cloud.note, note); assert.equal(s.docs['user-a'].rev, 4); assert.equal(s.docs['user-a'].data, data); assert.equal(cloud.due(), ''); assert.equal(save.data.coins, 40);
  }
});
test('キャラごとの成績と金の印、共通の金貨：ほかのキャラの分も丸ごと上がり、別の端末で戻る。あらましは全員の分', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); save.data.char = 'erise'; save.store(); await login(); await pass(20);
  play((d) => { d.char = 'hanabi'; d.coins += 7; d.seals.s1 = 3; d.cleared.s2 = true; d.best.s2 = { time: 50, maxCombo: 9, rank: 'S' }; }); await pass(30);
  const up = inCloud(s); assert.deepEqual([up.coins, up.by.hanabi.seals.s1, up.by.zannenin.seals.s1, up.by.hanabi.best.s2.rank], [47, 3, undefined, 'S']);
  assert.deepEqual([s.docs['user-a'].sum.stages, s.docs['user-a'].sum.coins, s.docs['user-a'].sum.seals], [2, 47, 2]);
  const b = phoneOf(s); await b.use(); await login(); await pass(20);
  assert.deepEqual([b.saved().coins, b.saved().by.hanabi.seals.s1, b.saved().by.zannenin.cleared.s1], [47, 3, true]);
});
test('古い形の記録がクラウドから戻る：済の印は1度だけ起き、二重にならない。起こし終えた印は落ちず、消した済は戻らない', async () => {
  const { SAMPLES, split, raised, dealt } = await import('./save-samples.mjs');
  const ids = (r, id) => Object.keys((r.by[id] || { cleared: {} }).cleared).sort().join();
  const five = 's1,s2,s3,s4,s5', H = 'rush,s1,s2,s3,s4,s5,s6';
  for (const [name, make, z, e, h, coins] of [['分ける前', SAMPLES.team, five, 's2', H, 210], ['0.23.2', split, five, 's2,s7', `${H},s7`, 242], ['0.23.3', raised, 's1,s2,s4,s5', 's2,s7', `${H},s7`, 242], ['0.23.5（金貨がキャラごと、金の印が共通）', dealt, five, 's2,s7', `${H},s7`, 282]]) {
    const check = (r, at, zz = z, cc = coins) => {
      assert.deepEqual([ids(r, 'zannenin'), ids(r, 'erise'), ids(r, 'hanabi'), outline(cleanRecord(r)).coins], [zz, e, h, cc], `${name}：${at}`);
      assert.equal(r.prologue['raised:st'], true, `${name}：${at}：起こし終えた印が無い`);
    };
    const doc = () => ({ data: JSON.stringify(make()), rev: 3, v: VERSION, dbg: false, sum: {}, at: 1 });
    // まっさらな端末が受け取る → 読み直す → 遊んで上げる
    const s = createServer(); s.docs['user-a'] = doc(); const a = phoneOf(s); await a.use(); await login(); await pass(20);
    assert.equal(cloud.did, 'joined', name); check(save.data, '受け取ったあと'); check(a.saved(), '端末'); await a.use(); await a.use(); check(save.data, '読み直したあと');
    cloud.visit(); await pass(60); assert.equal(cloud.due(), '', name); assert.equal(s.docs['user-a'].rev, 3, `${name}：受け取っただけなのに、また上げた`);
    play((d) => { d.coins += 1; }); await pass(30); check(inCloud(s), '上げたあと', z, coins + 1);
    // 済を1つ消して上げる（実績には残っている）→ 別の端末で受け取っても、戻らない
    play((d) => { delete d.by.zannenin.cleared.s1; }); await pass(30);
    const less = z.replace('s1,', ''); check(inCloud(s), '消して上げたあと', less, coins + 1); assert.equal(inCloud(s).feats.zannenin.st.s1, true);
    const b = phoneOf(s); await b.use(); await login(); await pass(20); await b.use(); await b.use(); check(save.data, '別の端末', less, coins + 1);
    // 端末にも同じ古い記録があれば、聞かない
    const t = createServer(); t.docs['user-a'] = doc(); const c = phoneOf(t); c.m.set('zanact.save.v1', JSON.stringify(make())); await c.use(); await login(); await pass(30);
    assert.equal(cloud.due(), '', `${name}：同じ記録なのに、聞いている`); check(save.data, '両方にあるとき');
    // 選ばずに控えへ回った古い記録を、あとで戻しても同じ
    const u = createServer(); u.docs['user-a'] = doc(); await phoneOf(u, NEAR).use(); await login(); await pass(20);
    assert.equal(cloud.due(), 'ask', name); assert.equal(cloud.pick('local'), true); assert.equal(cloud.restore(), true); check(save.data, '控えから戻したあと');
  }
});
// 引きつぎ先（0.23.4。src/save.js の swapHeir）を入れかえた記録が、別の端末から来るとき。記録の中の印（heir:だれ#回数）と、端末の移りかわり（zanact.save.heir）は、食いちがっていることがある
test('引きつぎ先を入れかえた記録を、別の端末で受け取る：合計は変わらず、二重に入れかわらない。開いたままの古い版が書き戻しても同じ', async () => {
  const { dealt } = await import('./save-samples.mjs'), { whole } = await import('../src/save.js'), { CHARACTERS } = await import('../src/characters.js');
  const KEY = 'zanact.save.v1', TRAIL = 'zanact.save.heir', gaps = [], IDS = CHARACTERS.map((c) => c.id);
  // はなびが引きついだ、3人で遊んだ記録。0.24.0 で1度読んで、札も閉じてある
  const first = () => { const o = dealt(); o.told = 'hanabi'; const r = JSON.parse(JSON.stringify(cleanRecord(o))); r.told = ''; r.moved = ''; return r; };
  const sorted = (v) => (v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
  const runs = (r) => { const { by } = cleanRecord(JSON.parse(JSON.stringify(r))); return JSON.stringify(IDS.map((x) => sorted(by[x] || { cleared: {}, best: {}, ending: false, seals: {} }))); }, sum = (r) => { const { coins, cleared, best, ending, seals } = whole(cleanRecord(JSON.parse(JSON.stringify(r)))); return JSON.stringify(sorted({ coins, cleared, best, ending, seals })); };
  const W = sum(first()), go = (road) => { for (const id of road) assert.equal(save.swapHeir(id), true); };
  // 古い版のタブが書き戻す物：0.23.3 は by を残すが、中の金の印（seals）は知らないので落とし、頭の金貨は選んでいるキャラの分になる。0.22.9 は by を知らない。
  // bare は、引きつぎ先の印（0.23.4）も金貨の印（0.23.6）もまだ無いころに開いた物で、金貨はキャラごと
  const old = (m, keepBy, bare) => {
    const o = JSON.parse(m.get(KEY));
    if (bare) { const was = dealt().by; for (const k of Object.keys(o.by)) o.by[k].coins = was[k] ? was[k].coins : 0; o.prologue = Object.fromEntries(Object.entries(o.prologue).filter(([k]) => !/^(heir|coins):/.test(k))); }
    o.coins = (o.by[o.char] || { coins: 0 }).coins; for (const r of Object.values(o.by)) delete r.seals;
    for (const k of ['moved', 'heirs']) delete o[k]; if (!keepBy) { delete o.by; delete o.told; }
    return JSON.stringify(o);
  };
  for (const [name, roadA, roadB, how] of [
    ['受け取る', ['zannenin'], [], 'take'], ['3人にわたって替えた物を受け取る', ['zannenin', 'erise', 'niku'], [], 'take'],
    ['こちらも同じ回数だけ、別の順に替えていた', ['zannenin', 'erise'], ['niku', 'erise'], 'ask'], ['こちらのほうが多く替えていた', ['erise'], ['niku', 'zannenin', 'erise'], 'ask'],
  ]) for (const who of ['hanabi', 'zannenin', 'erise', 'niku']) for (const keepBy of [true, false]) for (const bare of [true, false]) {
    const tag = `${name}・${who}・${keepBy ? '0.23.3' : '0.22.9'}${bare ? '・印なし' : ''}`, is = (ok, at) => { if (!ok) gaps.push(`${tag}：${at}`); };
    const s = createServer(), rec = { ...first(), char: who }, a = phoneOf(s, rec), b = phoneOf(s, rec);
    await a.use(); await login(); await pass(20); await b.use(); await login(); await pass(20); save.store(); assert.equal(cloud.due(), '', tag); const tab = old(b.m, keepBy, bare);
    let late = ''; roadB.forEach((id, i) => { go([id]); if (!i) late = old(b.m, keepBy, false); }); const mine = runs(save.data);
    await a.use(); go(roadA); await pass(30); const want = runs(save.data), heir = save.heir(); is(sum(inCloud(s)) === W && runs(inCloud(s)) === want, '上げた記録');
    await b.use(); cloud.visit(); await pass(30); assert.equal(cloud.due(), how, tag);
    const two = cloud.sides(); is(two.local.coins === two.cloud.coins && two.local.stages === two.cloud.stages, 'あらまし');
    if (how === 'take') cloud.take(); else cloud.pick('cloud');
    const same = (at) => is(runs(save.data) === want && sum(save.data) === W && save.heir() === heir, at);
    same('受け取ったあと'); save.load(); same('読み直したあと'); save.store(); save.load(); same('もう一度');
    // 開いたままの古い版が、受け取る前の形を書き戻す
    const back = (t) => { b.m.set(KEY, t); if (keepBy) b.m.set('zanact.save.by', JSON.stringify({ by: JSON.parse(t).by })); }; // 0.23.3 は、写しも書きかえる
    back(tab); save.load(); same('古い版が書き戻したあと'); save.store(); save.load(); same('書き戻しのあとの読み直し');
    // 控えと入れかえて、また戻す
    if (how === 'ask') { assert.equal(cloud.restore(), true); is(runs(save.data) === mine && sum(save.data) === W, '控えへ戻したあと'); save.load(); is(runs(save.data) === mine && sum(save.data) === W, '控えへ戻して、読み直したあと'); cloud.restore(); save.load(); same('控えから、また戻したあと'); }
    // こちらで別の順に替えたあとに開いた古い版は、順がたどれない。だれの物か決められなくても、合計は増やさない
    if (late) { const keep = new Map(b.m); back(late); save.load(); is(sum(save.data) === W, '別の順に替えたあとの古い版'); save.store(); save.load(); is(sum(save.data) === W, '別の順に替えたあとの古い版（読み直し）'); for (const [k, v] of keep) b.m.set(k, v); save.load(); same('元に置き直したあと'); }
    // 移りかわりの写しだけが、前の端末の物のまま残っていても、合計は変わらない
    b.m.set(TRAIL, '{"n":9,"path":["erise","hanabi"]}'); save.load(); is(sum(save.data) === W, '写しが別の物'); b.m.delete(TRAIL); save.load(); is(sum(save.data) === W, '写しが無い');
  }
  assert.deepEqual(gaps.slice(0, 12), [], `${gaps.length}通り`);
  // 入れかえて、また戻しただけ（替えた順だけが違う）なら、「どちらを使う？」と聞かない
  const s = createServer(), a = phoneOf(s, first()), b = phoneOf(s, first()); await a.use(); await login(); await pass(20); await b.use(); go(['erise', 'hanabi']); await login(); await pass(30);
  assert.equal(cloud.due(), ''); assert.equal(sum(inCloud(s)), W); assert.deepEqual(inCloud(s).heirs, { n: 2, path: ['hanabi', 'erise', 'hanabi'] });
});
// 0.23.6 より前の形の記録（金貨がキャラごと・金の印が共通）が、クラウドや端末に残っているとき。gen：0.23.5 が書く形
const oldForm = async (fn = () => {}) => { const { dealt } = await import('./save-samples.mjs'), o = dealt(); o.told = ''; o.prologue = { 'by:zannenin': true, 'raised:st': true, 'heir:hanabi#0': true }; o.by.erise.cleared.s7 = true; fn(o); return JSON.stringify(o); };
test('版が上がって記録の形が変わっても、同じ進みなら聞かない。片方だけ進んでいれば続き、両方なら聞く', async () => {
  const more = (o) => { o.by.hanabi.coins += 5; o.total.kills += 9; }, less = (o) => { o.by.erise.coins += 3; o.total.coins += 3; };
  for (const [name, here, there, how, coins] of [['同じ', null, null, '', 282], ['クラウドだけ進んだ', null, more, 'take', 287], ['端末だけ進んだ', less, null, '', 285], ['両方が進んだ', less, more, 'ask', 285]]) for (const fresh of [false, true]) {
    const s = createServer(), a = phoneOf(s, JSON.parse(await oldForm())); await a.use(); await login(); await pass(20);
    // 前の版が残した物に置きかえる：要約は、いまの版と出し方がちがう。もとになった記録の文字は、古い形
    const M = 'zanact.cloud.v1', B = 'zanact.cloud.base', m = JSON.parse(a.m.get(M)); assert.equal(JSON.parse(a.m.get(B)).rev, m.rev);
    for (const k of ['zanact.save.by', 'zanact.save.seals', 'zanact.save.heir']) a.m.delete(k);
    a.m.set('zanact.save.v1', await oldForm(here || undefined)); a.m.set(M, JSON.stringify({ ...m, all: '前の版', prog: '前の版' })); a.m.set(B, JSON.stringify({ uid: m.uid, rev: m.rev, text: await oldForm() }));
    // 別の端末が、同じ版（古い形）か、いまの版（新しい形）で書いた
    const t = await oldForm(there || undefined); s.docs['user-a'] = { ...s.docs['user-a'], rev: m.rev + 1, data: fresh ? JSON.stringify(cleanRecord(JSON.parse(t))) : t };
    await a.use(); cloud.visit(); await pass(30); const tag = `${name}・${fresh ? '新しい形' : '古い形'}`;
    assert.equal(cloud.due(), how, tag); if (how === 'take') cloud.take(); assert.equal(save.data.coins, coins, tag); await pass(30);
    assert.equal(cleanRecord(inCloud(s)).coins, how === 'ask' ? 287 : coins, tag);
    if (how === 'take') { const n = s.docs['user-a'].rev; await a.use(); cloud.visit(); await pass(60); assert.equal(s.docs['user-a'].rev, n, `${tag}：受け取っただけなのに、また上げた`); }
  }
  // もとになった記録が置けなかった・別の番号の物なら、使わない（分からないときは、聞くほうへ）
  for (const base of [null, { uid: 'user-a', rev: 99 }, { uid: 'だれか', rev: 1 }]) {
    const s = createServer(), a = phoneOf(s, FAR); await a.use(); await login(); await pass(20);
    const m = JSON.parse(a.m.get('zanact.cloud.v1')), t = JSON.parse(a.m.get('zanact.cloud.base')).text; a.m.set('zanact.cloud.v1', JSON.stringify({ ...m, all: '前の版', prog: '前の版' }));
    if (base) a.m.set('zanact.cloud.base', JSON.stringify({ ...base, text: t })); else a.m.delete('zanact.cloud.base');
    s.docs['user-a'] = { ...s.docs['user-a'], rev: 2, data: JSON.stringify(cleanRecord({ ...FAR, coins: 500 })) }; await a.use(); cloud.visit(); await pass(30); assert.equal(cloud.due(), 'ask');
  }
});
test('クラウドの記録で置きかえたあと、開いたままの 0.23.5 が書き戻しても：続きなら金の印は減らず、別の遊びなら混ざらない', async () => {
  const { whole } = await import('../src/save.js'), seals = () => JSON.stringify(Object.entries(whole(save.data).seals).sort());
  const back = (m, t) => { m.set('zanact.save.v1', t); m.set('zanact.save.by', JSON.stringify({ by: JSON.parse(t).by })); save.load(); };
  // 続き：別の端末で、話の時間をぜんぶ縮めて、印を1つ取った
  { const s = createServer(), t = await oldForm(), a = phoneOf(s), b = phoneOf(s); for (const x of [a, b]) x.m.set('zanact.save.v1', t);
    await b.use(); await login(); await pass(20); save.store(); await a.use(); await login(); await pass(20);
    play((d) => { for (const r of Object.values(d.by)) for (const k of Object.keys(r.best)) r.best[k].time -= 1; d.total.kills += 50; d.seals.s3 = 4; }); await pass(30); const want = seals();
    await b.use(); cloud.visit(); await pass(30); assert.equal(cloud.due(), 'take'); cloud.take(); assert.equal(seals(), want);
    back(b.m, t); assert.equal(seals(), want, '続きなのに、金の印が減った'); assert.equal(save.data.coins, 282); }
  // 別の遊び：この端末の記録を選ばず、クラウドの記録（たくさん遊んだ物）にした
  { const s = createServer(); await phoneOf(s, { ...FAR, best: { s1: { time: 41, maxCombo: 9, rank: 'S' } }, seals: { s8: 7 }, total: { kills: 9000, coins: 9000, clears: 90, daily: 0 } }).use(); await login(); await pass(20);
    const b = phoneOf(s), t = await oldForm(); b.m.set('zanact.save.v1', t); await b.use(); const own = seals(); await login(); await pass(20); assert.equal(cloud.due(), 'ask'); cloud.pick('cloud'); assert.equal(seals(), '[["s8",7]]');
    back(b.m, t); assert.equal(seals(), own, '別の遊びの金の印が混ざった'); }
});
test('クラウドの記録で置きかえたあと、時間を数える前から開いていた古い版のタブが書き戻しても、プレイ時間は消えない', async () => {
  const { kept } = await import('./save-samples.mjs'), s = createServer(), t = JSON.stringify(kept()), a = phoneOf(s), b = phoneOf(s); assert.equal(kept().time, undefined);
  for (const x of [a, b]) x.m.set('zanact.save.v1', t);
  await b.use(); await login(); await pass(20); play((d) => { d.time.all = 5000; }); await pass(30); await a.use(); await login(); await pass(20);
  play((d) => { for (const r of Object.values(d.by)) for (const k of Object.keys(r.best)) r.best[k].time -= 1; d.total.kills += 50; }); await pass(30);
  await b.use(); cloud.visit(); await pass(30); assert.equal(cloud.due(), 'take'); cloud.take(); assert.equal(save.data.time.all, 5000);
  b.m.set('zanact.save.v1', t); save.load(); assert.equal(save.data.time.all, 5000);
});
test('クラウドの記録を、端末に置けないとき：何も変えず、つぎに開いたときも、古い記録でクラウドを上書きしない', async () => {
  const K = 'zanact.save.v1', s = createServer(), a = phoneOf(s, NEAR), b = phoneOf(s, NEAR); await a.use(); await login(); await pass(20); await b.use(); await login(); await pass(20);
  await a.use(); play((d) => { d.coins = 500; }); await pass(30); const { rev } = s.docs['user-a'];
  await b.use(); cloud.visit(); await pass(30); assert.equal(cloud.due(), 'take'); const was = JSON.stringify([...b.m].sort());
  full = K; try { assert.equal(cloud.take(), false); assert.equal(save.data.coins, 40); assert.equal(cloud.due(), 'take'); assert.equal(JSON.stringify([...b.m].sort()), was); } finally { full = false; }
  await pass(60); await b.use(); cloud.visit(); await pass(60); assert.equal(s.docs['user-a'].rev, rev, '古い記録で上書きした'); assert.equal(cloud.due(), 'take'); assert.equal(cloud.take(), true); assert.equal(save.data.coins, 500);
  // 選ぶとき・控えへ戻すとき：前の控えも、そのまま
  await a.use(); play((d) => { d.coins = 600; }); await pass(30); await b.use(); play((d) => { d.coins = 550; }); cloud.visit(); await pass(30); assert.equal(cloud.due(), 'ask'); const B = 'zanact.cloud.backup';
  full = K; try { assert.equal(cloud.pick('cloud'), false); assert.equal(b.m.has(B), false); } finally { full = false; }
  assert.equal(cloud.due(), 'ask'); assert.equal(cloud.pick('cloud'), true); assert.equal(save.data.coins, 600); const keep = b.m.get(B); assert.equal(cloud.keep().sum.coins, 550);
  full = K; try { assert.equal(cloud.restore(), false); assert.equal(save.data.coins, 600); assert.equal(b.m.get(B), keep); } finally { full = false; }
  assert.equal(cloud.restore(), true); assert.equal(save.data.coins, 550);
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
  // こちらだけ、古い版で消して遊びなおした（クラウドは前のまま）→ 端末の保存が消えたのと見分けられないので、聞く（0.28.4 から）。端末のほうを選べば、前の時間は戻らない
  const s = createServer(), a = phoneOf(s, { total: { kills: 50 }, time: { all: 5000 } }), b = phoneOf(s, {});
  await a.use(); await login(); await pass(20); await b.use(); await login(); await pass(20); if (cloud.due() === 'take') cloud.take(); play((d) => { d.diff = 'hard'; }); await pass(60);
  await a.use(); wipeOld(); play((d) => { d.total.kills = 1; d.time.all = 30; }); cloud.visit(); await pass(60); assert.equal(cloud.due(), 'ask'); assert.equal(inCloud(s).time.all, 5000); assert.equal(cloud.pick('local'), true); assert.equal(save.data.time.all, 30); await pass(60); assert.equal(inCloud(s).time.all, 30);
});
test('大きすぎる記録は上げない', async () => {
  const s = createServer(), dex = {}; for (let i = 0; i < 20000; i += 1) dex[`x${i}`] = 1;
  await phoneOf(s, { ...NEAR, dex }).use(); await login(); await pass(30);
  assert.ok(JSON.stringify(save.data).length > DATA_MAX); assert.equal(cloud.note, 'big'); assert.deepEqual(s.docs, {});
});
test('ログアウト：先に上げきり、端末はまっさらになり、あとは通信しない。別のアカウントへは、混ざらない', async () => {
  const s = createServer(); const a = phoneOf(s, NEAR); await a.use(); await login(); await pass(20);
  play((d) => { d.coins = 88; }); await cloud.logout();
  assert.equal(inCloud(s).coins, 88); assert.equal(cloud.on, false); assert.equal(a.saved().coins, 0);
  const n = s.log.length; play((d) => { d.coins = 3; }); await pass(90); cloud.visit(); await settle(); assert.equal(s.log.length, n);
  s.docs['user-b'] = { data: JSON.stringify(cleanRecord(FAR)), rev: 7, v: VERSION, at: 1 };
  a.dev.account = 'user-b'; await cloud.prepare(); assert.equal(await cloud.login('link'), 'gate'); assert.equal(cloud.gate.say, 'lose'); assert.equal(await cloud.accept(), true); await pass(30);
  assert.equal(cloud.due(), ''); assert.equal(save.data.coins, 300); assert.equal(inCloud(s, 'user-b').coins, 300); assert.equal(inCloud(s).coins, 88);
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
  assert.equal(inCloud(s).coins, 300); assert.equal(cloud.due(), ''); assert.equal(save.data.coins, 300);
  await pass(20); a.m.delete('zanact.save.v1'); save.data = cleanRecord(null); cloud._use(a.dev.connect); cloud.visit(); await pass(60); assert.equal(inCloud(s).coins, 300); assert.equal(cloud.due(), 'take');
});
test('ガチャ：引いても、クラウドの同じ記録から始めれば、同じ物が出る', async () => {
  const { useTickets } = await import('../src/gacha.js');
  const s = createServer(); await phoneOf(s, { ...NEAR, gacha: { tickets: 1 } }).use(); await login(); await pass(20);
  const got = new Set();
  for (let i = 0; i < 6; i += 1) { await phoneOf(s, {}).use(); await login(); await pass(10); assert.equal(cloud.due(), ''); assert.equal(save.data.gacha.tickets, 1); assert.equal(cloud.waiting, false, '種だけの違いで、上げ直している'); got.add(useTickets(1)[0].id); } // 引いた分は、上がる前に、つぎの端末へ
  assert.equal(got.size, 1, [...got].join());
  assert.equal(Object.keys(cleanRecord(null).gacha).includes('seed'), true);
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
test('消すのを、ルールに断られたとき：何も消えていないので、保存は続く。途中まで消えていたら、消している途中のまま', async () => {
  const s = createServer(), a = phoneOf(s, FAR), refuse = async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); }; await a.use(); await login(); await pass(10);
  const { erase, removeUser } = a.dev.api; a.dev.api.erase = refuse;
  assert.equal(await cloud.remove(), 'denied'); assert.equal(cloud.removing, false, '消している途中のままで、保存が止まる'); assert.equal(cloud.on, true); play((d) => { d.coins = 321; }); await pass(90); assert.equal(inCloud(s).coins, 321, '保存が止まった');
  // 記録は消えて、アカウントだけ残った回のつぎに断られても、印は戻さない（戻すと、消した記録がまた上がる）
  a.dev.api.erase = erase; a.dev.api.removeUser = async () => { throw new TypeError('x'); }; assert.equal(await cloud.remove(), 'net'); assert.equal(cloud.removing, true); a.dev.api.erase = refuse; assert.equal(await cloud.remove(), 'denied'); assert.equal(cloud.removing, true);
  a.dev.api.erase = erase; a.dev.api.removeUser = removeUser; assert.equal(await cloud.remove(), ''); assert.deepEqual([s.docs, s.users], [{}, {}]);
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
  const s = createServer(); await phoneOf(s, FAR).use(); await login(); await pass(20); s.docs['user-a'] = { ...s.docs['user-a'], data: JSON.stringify(cleanRecord({ ...FAR, coins: 900 })), rev: 2 }; await pass(60); cloud.visit(); await settle();
  debug.taint({}); assert.equal(cloud.due(), ''); assert.equal(cloud.take(), false); debug.end(); assert.equal(cloud.due(), 'take');
});
test('小窓の失敗のわけ', async () => {
  const s = createServer(); await phoneOf(s, NEAR).use(); await cloud.prepare();
  for (const [code, r] of [['popup-closed-by-user', 'closed'], ['popup-blocked', 'blocked'], ['operation-not-supported-in-this-environment', 'unsupported'], ['unauthorized-domain', 'domain'], ['network-request-failed', 'net'], ['internal-error', 'other']]) {
    s.popup = code; assert.equal(await cloud.login('link'), r); assert.equal(cloud.on, false);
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
  const ALL = src('firebase/firestore.rules').replace(/\/\/.*/g, ''), RANK = /match \/ranks\/\{no\} \{[\s\S]*?\n    \}/.exec(ALL)[0], R = ALL.replace(RANK, ''), F = src('src/cloud-firebase.js').replace(/\/\/.*/g, '');
  for (const n of ['COLLECTION', 'STAGES', 'MEMBERS']) assert.ok(R.includes(`match /${new RegExp(`${n} = '(\\w+)'`).exec(F)[1]}/{uid}`), n); assert.match(R, /function me\(uid\) \{\s*return request\.auth != null && request\.auth\.uid == uid;\s*\}/); assert.ok(R.includes(`d.data.size() <= ${DATA_MAX}`));
  assert.ok(R.includes(`request.resource.data.rev == resource.data.rev + 1`)); assert.ok(R.includes(`request.time.toMillis() - resource.data.at.toMillis() >= ${/WRITE_GAP = (\d+)/.exec(F)[1]};`));
  assert.equal((R.match(/allow update: if me\(uid\) && shapeOk\(request\.resource\.data\) && nextOk\(\);/g) || []).length, 2); assert.equal((R.match(/allow create: if me\(uid\) && shapeOk\(request\.resource\.data\) && request\.resource\.data\.rev == 1;/g) || []).length, 2);
  // 自作ステージ：本数・1本の大きさ。10本ぶん、1つも抜けずに見ている
  const { STAGE_MAX } = await import('../src/userlevels.js'), { STAGE_LEN } = await import('../src/cloud-stages.js');
  assert.ok(R.includes(`list.size() <= ${STAGE_MAX}\n`) || R.includes(`list.size() <= ${STAGE_MAX}\r\n`)); assert.ok(R.includes(`list[i].size() <= ${STAGE_LEN})`)); assert.deepEqual([...R.matchAll(/textOk\(list, (\d+)\)/g)].map((m) => Number(m[1])), Array.from({ length: STAGE_MAX }, (_, i) => i));
  const lists = [...R.matchAll(/\[('[a-z]+'(?:, '[a-z]+')*)\]/g)].map((m) => m[1].replace(/'/g, '').split(', ').sort().join());
  const s = createServer(); await phoneOf(s, FAR).use(); await login(); await pass(20);
  const sum = Object.keys(outline(save.data)).sort().join(), body = Object.keys(s.docs['user-a']).sort().join();
  assert.deepEqual(lists, [sum, sum, body, body, 'at,rev,stages,v', 'at,rev,stages,v', 'at,no', 'at,no', 'n']);
  // アカウントID：番号と「最後に配った番号」を、かならず一緒に、1つずつ。書きかえは無し
  const M = /match \/members\/\{uid\} \{[\s\S]*?\n    \}/.exec(R)[0], C = /match \/counters\/members \{[\s\S]*?\n    \}/.exec(R)[0];
  assert.ok(M.includes('/counters/members).data.n + 1') && /getAfter\([^;]*counters\/members\)\.data\.n == d\.no;/.test(M)); assert.ok(!/allow[^;]*(update|write)/.test(M));
  assert.ok(C.includes('!exists(/databases/$(database)/documents/members/$(request.auth.uid))') && C.includes('.data.no == d.n;') && C.includes('request.resource.data.n == resource.data.n + 1') && C.includes('request.resource.data.n == 1')); assert.ok(!/allow[^;]*delete/.test(C));
  assert.match(VERSION, /^[0-9]{1,4}[.][0-9]{1,4}[.][0-9]{1,4}$/);
  // だれでも通る決まり・一覧の読み取りが無い（ランキングの ranks だけは別。tools/rank.test.mjs が見る）
  assert.ok(!/if true/.test(R)); assert.ok(!/allow[^;]*\b(list|read|write)\b/.test(R)); assert.equal((R.match(/allow /g) || []).length, 12); for (const l of R.match(/allow [^;]*;/g)) assert.ok(l.includes(C.includes(l) ? 'if request.auth != null' : 'if me(uid)'), l);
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
test('公開の用意：設定が空なら、プライバシーポリシーを公開へ写さず、更新履歴にも載せない。設定を入れるなら、仕上げて写す', async () => {
  const { FIREBASE, configured } = await import('../src/cloud-config.js'), { HISTORY } = await import('../src/version.js');
  const on = configured(FIREBASE), page = src('privacy.html');
  assert.equal(/^\s*copyFile\('privacy\.html'\)/m.test(src('tools/make-site.mjs')), on);
  assert.equal(HISTORY.some((h) => h.headline === '続きはどこでも！'), on);
  if (on) assert.ok(!/下書き|未定|noindex/.test(page), 'privacy.html が下書きのまま');
});
test('アカウントID：登録した順に1番から。どの端末でも同じで、ログアウトしても変わらない。消した番号は、配り直さない', async () => {
  const s = createServer(), a = phoneOf(s, NEAR, 'user-a'), b = phoneOf(s, {}, 'user-b');
  const wait = async (p) => { await pass(8); return p; }, swap = async (who) => { await wait(cloud.logout()); assert.equal(cloud.id, ''); a.dev.account = who; await cloud.prepare(); const r = await wait(cloud.login('login')); if (r === 'gate') await wait(cloud.accept()); }; // 時計を止めてあるので、待ちの分だけ進める
  await a.use(); assert.equal(cloud.id, ''); await login(); assert.equal(cloud.id, '000001');
  await b.use(); await login(); assert.equal(cloud.id, '000002');
  await phoneOf(s, {}, 'user-a').use(); await login(); assert.equal(cloud.id, '000001');
  const n = s.log.length; await a.use(); assert.equal(cloud.id, '000001', '開いてすぐ出ない'); assert.equal(s.log.length, n); await swap('user-a'); assert.equal(cloud.id, '000001');
  await swap('user-b'); assert.equal(cloud.id, '000002', '前の人の番号のまま'); await swap('user-a');
  assert.equal(await wait(cloud.remove()), ''); assert.equal(cloud.id, ''); assert.deepEqual(Object.keys(s.members), ['user-b']); assert.equal(s.last, 2);
  a.dev.account = 'user-c'; await login(); assert.equal(cloud.id, '000003');
});
test('アカウントID：もらえなくても、記録の保存は止まらない。つぎに見に行くと、もらえる', async () => {
  const s = createServer(), a = phoneOf(s, NEAR); await a.use(); const real = a.dev.api.member; a.dev.api.member = async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); };
  await login(); await pass(20); assert.equal(cloud.id, ''); assert.equal(cloud.note, ''); assert.equal(inCloud(s).coins, 40);
  a.dev.api.member = real; const p = cloud.saveNow(); await pass(8); await p; assert.equal(cloud.id, '000001');
});
test('メールアドレス・名前・アイコンを、読まない・出さない・送らない', () => {
  for (const f of ['cloud', 'cloud-firebase', 'cloud-stages', 'cloud-rank', 'account-scene', 'profile', 'profile-scene', 'rank-scene']) { const t = src(`src/${f}.js`).split('\n').filter((l) => !l.trim().startsWith('//')).join('\n'); assert.ok(!/\bemail\b|displayName|photoURL|providerData/.test(t), f); }
});
for (const more of [[], ['--touch']]) test(`画面：本物のゲームで、ログインから消すまで${more.length ? '（タッチ）' : ''}`, async () => {
  const { execFile } = await import('node:child_process'), { fileURLToPath } = await import('node:url');
  const out = await new Promise((done) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/account-play.mjs', ...more], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }, (e, a, b) => done(e ? `${a}\n${b}` : a)); });
  assert.equal((out.match(/^ok /gm) || []).length, 19, out);
});
