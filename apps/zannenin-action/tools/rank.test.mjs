// ランキング（src/rank-score.js・src/cloud-rank.js・firebase/firestore.rules の ranks）の点検。使い方：node --test tools/rank.test.mjs
// 雲は偽物（tools/cloud-fake.js）。本物の Firebase には、つながない。ルールは、数と欄の食いちがいだけを見る（本当に動かすのは rules.test.mjs）。
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1.8e12 });
const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
const phone = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) });
const heard = {}, on = (n, f) => { (heard[n] ||= []).push(f); };
set('window', { addEventListener: on, get localStorage() { return globalThis.localStorage; } }); set('document', { addEventListener: on, visibilityState: 'visible' }); set('localStorage', phone(new Map()));
console.warn = () => {};

const { CHARACTERS } = await import('../src/characters.js');
const { save, cleanRecord, LV_MAX } = await import('../src/save.js');
const { cloud } = await import('../src/cloud.js');
const { TOP, COUNT_MAX, OPEN_TO_ALL } = await import('../src/cloud-rank.js');
const { RANK_CAP, BOARDS, FEATS_ALL, COLL_ALL, scoreOf, scoreIn, fieldOf, placed, pct } = await import('../src/rank-score.js');
const { NAME_UNITS } = await import('../src/profile.js');
const { FEATS } = await import('../src/feats.js');
const { PRIZES } = await import('../src/gacha-prizes.js');
const { createServer } = await import('./cloud-fake.js');
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const settle = async () => { for (let i = 0; i < 12; i += 1) await new Promise((r) => setImmediate(r)); };
const pass = async (sec) => { for (let i = 0; i < sec; i += 1) { mock.timers.tick(1000); await settle(); } };
function phoneOf(server, rec = {}, account) {
  const m = new Map([['zanact.save.v1', JSON.stringify(cleanRecord(rec))]]), dev = server.device(account);
  return { m, dev, async use() { seat = this; set('localStorage', phone(m)); save.load(); cloud._use(dev.connect); await settle(); return this; } };
}
const play = (fn) => { fn(save.data); save.store(); };
// 連携する。もう連携ずみで、端末にも別の進みがあるときは、前の版（0.28.2 まで）で「どちらの記録を使うか」を選ばないままログインしていた端末にする（どの流れでそうなるかは、cloud-enter.test.mjs が見る）
let seat = null;
const login = async () => {
  assert.equal(await cloud.prepare(), true); let r = await cloud.login('link');
  if (r === 'gate') {
    assert.equal(cloud.gate.say, 'lose'); await cloud.refuse();
    seat.m.set('zanact.cloud.v1', JSON.stringify({ on: true, uid: seat.dev.account })); seat.m.delete('zanact.cloud.owner'); seat.dev.uid = seat.dev.account; cloud._use(seat.dev.connect); await cloud.prepare(); r = '';
  }
  await settle(); await pass(20); return r;
};
const row = (no, o = {}) => [no, { name: `人${no}`, icon: 'face-non', lvAll: 9, lv: {}, coins: 0, clears: 0, feats: 0, coll: 0, v: '0.25.0', at: 0, ...o }];
const crowd = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => row(1000 + i, f(i))));

test('6種の点数（作り物の記録で）', () => {
  assert.deepEqual(BOARDS.map((b) => b.id), ['lvAll', 'lv', 'coins', 'clears', 'feats', 'coll']);
  const zero = scoreOf(cleanRecord({})); assert.deepEqual(zero, { lvAll: CHARACTERS.length, lv: {}, coins: 0, clears: 0, feats: 0, coll: 0 });
  const [p, q] = PRIZES;
  const rec = cleanRecord({ char: 'erise', grow: { zannenin: { lv: 7 }, erise: { lv: 12 } }, by: { zannenin: { coins: 100 }, erise: { coins: 23 } }, coins: 23, total: { clears: 8 }, gacha: { got: { [p.id]: 3, [q.id]: 1, nakunatta: 2 } }, feats: { erise: { st: { s1: true }, boss: 1 }, zannenin: { st: { s1: true } } } });
  const s = scoreOf(rec);
  assert.equal(s.lvAll, 7 + 12 + CHARACTERS.length - 2); assert.deepEqual(s.lv, { zannenin: 7, erise: 12 }); assert.equal(s.coins, 123); assert.equal(s.clears, 8); assert.equal(s.coll, 2, '同じ景品は1つ、無くなった景品は数えない');
  assert.equal(s.feats, 3, '全キャラの合計'); assert.ok(s.feats <= FEATS_ALL); assert.equal(FEATS_ALL, FEATS.length * CHARACTERS.length); assert.equal(COLL_ALL, PRIZES.length);
  const big = scoreOf(cleanRecord({ grow: Object.fromEntries(CHARACTERS.map((c) => [c.id, { lv: 1e9 }])), coins: 1e15, total: { clears: 1e15 } }));
  assert.equal(big.lvAll, LV_MAX * CHARACTERS.length); assert.ok(big.coins <= RANK_CAP.coins && big.clears <= RANK_CAP.clears);
  assert.ok(FEATS_ALL <= RANK_CAP.feats && COLL_ALL <= RANK_CAP.coll && CHARACTERS.length <= RANK_CAP.chars, '上限が、いまの数より小さい。ルールも一緒に上げる');
  assert.equal(pct(999, 1000), '99.9%'); assert.equal(pct(9999, 10000), '99.9%'); assert.equal(pct(5, 5), '100.0%'); assert.equal(pct(9, 5), '100.0%');
  assert.deepEqual(BOARDS[2].text(1234567), ['1,234,567', '枚']);
});
test('引きつぎ先を入れかえても、6種の数は同じ（キャラ別も）', async () => {
  const { split, raised, swapped, dealt, kept, timed, carried, named } = await import('./save-samples.mjs'), ids = CHARACTERS.map((c) => c.id); let n = 0;
  for (const make of [dealt, kept, timed, carried, named]) assert.equal(scoreOf(cleanRecord(make())).coins, 282, `${make.name}：財布は1つ。by の中の写しを、二重に数えない`);
  for (const make of [split, raised, swapped, dealt, kept, timed, carried, named]) for (const from of ids) for (const road of ids.filter((id) => id !== from).map((id, i, l) => [id, l[(i + 3) % l.length], from])) {
    set('localStorage', phone(new Map())); const o = make(); o.prologue = { 'by:zannenin': true, 'raised:st': true, [`heir:${from}#0`]: true }; delete o.heirs; o.told = '';
    save.data = cleanRecord(o); save.store(); const was = scoreOf(save.data); assert.ok(was.coins > 0 && was.clears > 0 && was.feats > 0 && Object.keys(was.lv).length > 1);
    for (const id of road) { if (id === save.heir()) continue; assert.equal(save.swapHeir(id), true); assert.deepEqual(scoreOf(save.data), was, `${from} → ${road}`); assert.deepEqual(scoreOf(cleanRecord(JSON.parse(JSON.stringify(save.data)))), was, '読み直したあと'); n += 1; }
  }
  assert.ok(n > 500, String(n));
});
test('順位：同じ点数は同じ順位。0点とこわれた値は出さない', () => {
  const l = placed([{ no: 4, coins: 5 }, { no: 2, coins: 9 }, { no: 3, coins: 9 }, { no: 5, coins: 0 }, { no: 6, coins: 'x' }, { no: 7 }], 'coins');
  assert.deepEqual(l.map((r) => [r.no, r.rank]), [[2, 1], [3, 1], [4, 3]]);
  assert.equal(scoreIn({ lv: { oto: 4 } }, fieldOf(BOARDS[1], 'oto')), 4); assert.equal(scoreIn({ lv: null }, 'lv.oto'), 0);
});
test('ルールと、書く側の数・欄がそろっている', async () => {
  const R = /match \/ranks\/\{no\} \{[\s\S]*?\n    \}/.exec(src('firebase/firestore.rules').replace(/\/\/.*/g, ''))[0].replace(/\r/g, '');
  const s = createServer(); await phoneOf(s, { coins: 5 }).use(); await login();
  const keys = Object.keys(s.ranks[1]).sort(), lists = [...R.matchAll(/\[('\w+'(?:, '\w+')+)\]/g)].map((m) => m[1].replace(/'/g, '').split(', ').sort());
  assert.deepEqual(lists, [keys, keys]);
  for (const k of ['lvAll', 'coins', 'clears', 'feats', 'coll']) assert.ok(R.includes(`count(d.${k}, ${RANK_CAP[k]})`), k);
  assert.ok(R.includes(`list[i] >= 2 && list[i] <= ${RANK_CAP.lv}`)); assert.ok(R.includes(`m.size() <= ${RANK_CAP.chars}`));
  assert.deepEqual([...R.matchAll(/lvAt\(m\.values\(\), (\d+)\)/g)].map((m) => Number(m[1])), Array.from({ length: RANK_CAP.chars }, (_, i) => i));
  assert.ok(R.includes(`d.name.size() <= ${NAME_UNITS}`)); assert.ok(R.includes(`request.query.limit <= ${COUNT_MAX};`)); assert.ok(TOP <= COUNT_MAX);
  // だれでも見られる。ログインした人だけに戻すときは、ルールと OPEN_TO_ALL を一緒に替える
  assert.equal(OPEN_TO_ALL, true);
  assert.ok(R.includes(`allow list: if ${OPEN_TO_ALL ? '' : 'request.auth != null && '}request.query.limit <= ${COUNT_MAX};`));
  const gap = /WRITE_GAP = (\d+)/.exec(src('src/cloud-firebase.js'))[1]; assert.ok(R.includes(`resource.data.at.toMillis() >= ${gap};`));
  // 書く・消すのは自分の番号だけ。読めるのは一覧だけで、数の上限つき
  assert.ok(!/if true/.test(R)); const allow = R.match(/allow [^;]*;/g); assert.equal(allow.length, 4);
  assert.deepEqual(allow.map((l) => l.replace(/:[\s\S]*/, '')), ['allow list', 'allow create', 'allow update', 'allow delete']);
  for (const l of allow.slice(1)) assert.ok(/writeOk\(\)/.test(l) || (l.includes('request.auth != null') && l.includes('string(member().no) == no')), l);
  assert.ok(/function writeOk\(\) \{[^}]*request\.auth != null[^}]*string\(member\(\)\.no\) == no[^}]*mute[^}]*rankOk/.test(R));
});
test('mute（載せない印）を、本人は付けられない・外せない。番号を消せるのは、載っていないか、一緒に消すとき', () => {
  const R = src('firebase/firestore.rules').replace(/\/\/.*/g, '').replace(/\r/g, ''), M = /match \/members\/\{uid\} \{[\s\S]*?\n    \}/.exec(R)[0];
  assert.ok(M.includes("d.keys().hasOnly(['no', 'at']) && d.keys().hasAll(['no', 'at'])"), '作るときに、ほかの欄を付けられる');
  assert.deepEqual(M.match(/allow [a-z, ]+/g), ['allow get', 'allow delete', 'allow create'], '書きかえられる'); assert.ok(!/match \/\{[a-z]+=\*\*\}/.test(R), 'どこでも通る決まりがある');
  assert.match(M, /allow delete: if me\(uid\)\s*&& \(resource == null \|\| !existsAfter\(\/databases\/\$\(database\)\/documents\/ranks\/\$\(string\(resource\.data\.no\)\)\)\);/);
});
test('設定が空：入口も通信も出ない。ログインしていない人は、開くまで通信をしない。開けば見られて、載らない', async () => {
  cloud._use(null, {}); play((d) => { d.coins += 1; }); await pass(400);
  assert.equal(cloud.enabled, false); assert.equal(cloud.rank.state, 'out'); assert.equal(await cloud.rank.open(), false); await assert.rejects(cloud.rank.board('coins'));
  const s = createServer({ ranks: crowd(3, (i) => ({ coins: 10 + i })) }); await phoneOf(s, { coins: 50 }).use(); cloud.visit(); play((d) => { d.coins += 1; }); await pass(400); assert.deepEqual(s.log, [], '開いていないのに、通信をした');
  const see = async () => { const b = await cloud.rank.board('coins'); return [b.rows.map((r) => [r.no, r.rank, !!r.me]), b.mine]; }, all = [[1002, 1, false], [1001, 2, false], [1000, 3, false]];
  assert.equal(cloud.rank.closed, false); assert.equal(await cloud.rank.open(), true); assert.deepEqual(await see(), [all, null]); assert.equal(cloud.rank.state, 'out');
  play((d) => { d.coins += 1; }); cloud.rank.show(true); await pass(200); await cloud.rank.open(); await see(); assert.deepEqual(s.log, ['connect', 'ranks'], '読むのは1回だけ（5分おぼえる）。何も書かない'); assert.equal(Object.keys(s.ranks).length, 3); await pass(200); await see(); assert.deepEqual(s.log, ['connect', 'ranks', 'ranks']);
  await login(); assert.equal(cloud.rank.closed, false); assert.equal(await cloud.rank.open(), true); assert.deepEqual((await cloud.rank.board('coins')).rows.map((r) => r.no), [1, 1002, 1001, 1000]);
  // ログアウトしても見られる。前に載せた自分の行は残り、「自分」の印は付かない
  await cloud.logout(); const n = s.log.length; assert.equal(cloud.rank.closed, false); assert.equal(await cloud.rank.open(), true); await pass(301); assert.deepEqual(await see(), [[[1, 1, false], [1002, 2, false], [1001, 3, false], [1000, 4, false]], null]); assert.deepEqual(s.log.slice(n), ['ranks']);
});
test('ルールが前のまま（ログインした人だけ）：断られたら閉じて、くり返し読まない。ログインすれば見られる。つながらないだけなら、閉じない', async () => {
  const s = createServer({ open: false, ranks: crowd(3, (i) => ({ coins: 10 + i })) }); await phoneOf(s, { coins: 50 }).use();
  s.down = 'unavailable'; assert.equal(await cloud.rank.open(), false); assert.equal(cloud.rank.closed, false); s.down = ''; assert.equal(await cloud.rank.open(), true);
  s.down = 'unavailable'; await assert.rejects(cloud.rank.board('coins')); assert.equal(cloud.rank.closed, false, 'つながらないだけで閉じた'); s.down = '';
  await assert.rejects(cloud.rank.board('coins')); assert.equal(cloud.rank.closed, true); const n = s.log.length;
  assert.equal(await cloud.rank.open(), false); await assert.rejects(cloud.rank.board('clears')); await pass(400); assert.equal(s.log.length, n, '断られたのに、また読みに行った');
  await login(); assert.equal(cloud.rank.closed, false); assert.equal(await cloud.rank.open(), true); assert.equal((await cloud.rank.board('coins')).mine.rank, 1);
  await cloud.logout(); assert.equal(cloud.rank.closed, true); await assert.rejects(cloud.rank.board('coins'));
});
test('ログインが切れていた人も、ログインしていない人として見られる', async () => {
  const s = createServer({ ranks: crowd(2, (i) => ({ coins: 10 + i })) }), a = phoneOf(s, { coins: 50 }); await a.use(); await login(); a.dev.uid = ''; await a.use();
  assert.equal(await cloud.rank.open(), true); assert.equal(cloud.on, false); assert.equal(cloud.rank.state, 'out'); const b = await cloud.rank.board('coins'); assert.equal(b.rows.length, 3); assert.equal(b.mine, null);
});
test('ログインすると、自動で載る。送るのは変わったときだけで、3分あける。開いたときは待たない', async () => {
  const s = createServer(), a = phoneOf(s, { coins: 40, profile: { name: 'たろう', icon: 'face-oto' } }); await a.use(); await login();
  assert.equal(cloud.rank.state, ''); const r = s.ranks[1]; assert.equal(r.name, 'たろう'); assert.equal(r.icon, 'face-oto'); assert.equal(r.coins, 40);
  assert.ok(!JSON.stringify(s.ranks).includes('user-a'), 'uid が出ている');
  const n = () => s.log.filter((x) => x === 'writeRank').length; assert.equal(n(), 1); await pass(600); assert.equal(n(), 1, '変わっていないのに送った');
  play((d) => { d.coins = 41; }); await pass(30); assert.equal(s.ranks[1].coins, 41); play((d) => { d.coins = 42; }); await pass(120); assert.equal(s.ranks[1].coins, 41, '3分あけていない'); await pass(60); assert.equal(s.ranks[1].coins, 42); assert.equal(n(), 3);
  play((d) => { d.coins = 44; }); await cloud.rank.open(); await pass(10); assert.equal(s.ranks[1].coins, 44);
  // ページを開き直しても、送った覚えは残る
  const k = n(); await a.use(); await cloud.prepare(); cloud.visit(); await pass(300); assert.equal(n(), k);
});
test('名前の無い人・使えない名前は、空で送る。デバッグで書きかえた記録は載せず、載っていた物は消す', async () => {
  const s = createServer(); await phoneOf(s, { coins: 1, profile: { name: '死ね' } }).use(); await login(); assert.equal(s.ranks[1].name, '');
  play((d) => { d.debugged = true; }); await pass(200); assert.deepEqual(s.ranks, {}); assert.equal(cloud.rank.state, 'debug');
  const t = createServer(); await phoneOf(t, { coins: 1, debugged: true }).use(); await login(); await pass(200); assert.deepEqual(t.ranks, {});
});
test('載らないにすると、すぐ消える。別の端末でも載らない。戻すと、また載る', async () => {
  const s = createServer(), a = phoneOf(s, { coins: 9 }); await a.use(); await login(); assert.ok(s.ranks[1]);
  cloud.rank.show(false); assert.equal(cloud.rank.state, 'hide'); await pass(6); assert.deepEqual(s.ranks, {}); await pass(30);
  const b = phoneOf(s, { coins: 9 }); await b.use(); await login(); if (cloud.due() === 'take') cloud.take(); await pass(300); assert.equal(save.data.profile.hide, true); assert.deepEqual(s.ranks, {});
  // こちらの記録を選んでも、知らないうちに載らない
  const c = phoneOf(s, { coins: 77, cleared: { s1: true } }); await c.use(); await login(); assert.equal(cloud.due(), 'ask'); await pass(300); assert.deepEqual(s.ranks, {}); cloud.pick('local'); await pass(300); assert.equal(save.data.profile.hide, true); assert.deepEqual(s.ranks, {});
  cloud.rank.show(true); await pass(10); assert.equal(s.ranks[1].coins, 77);
});
test('クラウドの記録に入れかえても、この端末で「載らない」にしたことは残る。別の端末で「載る」に戻したのは、受け取る', async () => {
  const s = createServer(); await phoneOf(s, { coins: 300, cleared: { s1: true, s2: true } }).use(); await login(); await pass(30);
  const b = phoneOf(s, { coins: 40, cleared: { s1: true } }); await b.use(); await login(); assert.equal(cloud.due(), 'ask'); cloud.rank.show(false); await pass(10); assert.deepEqual(s.ranks, {});
  cloud.pick('cloud'); await pass(300); assert.equal(save.data.coins, 300); assert.equal(save.data.profile.hide, true); assert.deepEqual(s.ranks, {}, '選んだら、また載った'); assert.equal(JSON.parse(s.docs['user-a'].data).profile.hide, true);
  // b は「載らない」のまま上げ終わっている。c で「載る」に戻して進める → b は、受け取って、載る
  const c = phoneOf(s); await c.use(); await login(); if (cloud.due() === 'take') cloud.take(); await pass(30); cloud.rank.show(true); play((d) => { d.coins = 310; }); await pass(200); assert.equal(s.ranks[1].coins, 310);
  await b.use(); cloud.visit(); await pass(30); assert.equal(cloud.due(), 'take'); cloud.take(); await pass(300); assert.equal(save.data.profile.hide, false); assert.equal(s.ranks[1].coins, 310);
  // 上げる前の「載らない」は、クラウドの続きを受け取っても残る
  s.down = 'unavailable'; cloud.rank.show(false); await pass(2); s.down = ''; const d = JSON.parse(s.docs['user-a'].data); d.by[d.char || 'zannenin'] = { ...d.by[d.char || 'zannenin'], coins: 900 }; d.coins = 900; s.docs['user-a'] = { ...s.docs['user-a'], data: JSON.stringify(cleanRecord(d)), rev: s.docs['user-a'].rev + 1 };
  await b.use(); cloud.visit(); await pass(30); if (cloud.due() === 'take') cloud.take(); await pass(300); assert.equal(save.data.profile.hide, true); assert.deepEqual(s.ranks, {});
});
test('別の端末で変えた名前・「載る」は、この端末のプレイ時間が増えていても、受け取る。この端末で変えた物は残る', async () => {
  const s = createServer(), p = () => JSON.parse(s.docs['user-a'].data).profile, join = async (x) => { await x.use(); await login(); if (cloud.due() === 'take') cloud.take(); await pass(30); }, back = async (x, f) => { await x.use(); if (f) play(f); cloud.visit(); await pass(30); if (cloud.due() === 'take') cloud.take(); await pass(60); };
  const a = phoneOf(s, { coins: 9, cleared: { s1: true }, profile: { name: 'まえ', icon: 'face-oto', hide: true } }), b = phoneOf(s); await join(a); await join(b); assert.equal(save.data.profile.name, 'まえ');
  play((d) => { d.profile.name = 'あと'; }); cloud.rank.show(true); await pass(200); assert.equal(s.ranks[1].name, 'あと');
  await back(a, (d) => { d.time.all += 600; }); assert.deepEqual(save.data.profile, { name: 'あと', icon: 'face-oto', hide: false }, '開いていただけの端末が、前の名前で上書きした'); assert.deepEqual(p(), save.data.profile); assert.equal(s.ranks[1].name, 'あと');
  // どちらでも変えた：別々の欄なら両方残り、同じ欄なら使うほうの記録の物
  await back(b); play((d) => { d.profile.icon = 'face-non'; }); await pass(60);
  await back(a, (d) => { d.time.all += 60; d.profile.name = 'こちら'; }); assert.deepEqual(p(), { name: 'こちら', icon: 'face-non', hide: false });
  await back(b); play((d) => { d.profile.name = 'むこう'; }); await pass(60); await back(a, (d) => { d.time.all += 60; d.profile.name = 'てもと'; }); assert.equal(p().name, 'てもと');
  // 記録しない回の間に見つけても、消さない（終わってから合わせる）
  await back(b); cloud.rank.show(false); await pass(60); await a.use(); play((d) => { d.time.all += 60; }); save.hold = true; cloud.visit(); await pass(120); save.hold = false; assert.equal(p().hide, true, '遊んでいる間に、また載せた'); cloud.due(); await pass(60); assert.equal(save.data.profile.hide, true); assert.equal(p().hide, true); assert.deepEqual(s.ranks, {});
});
test('クラウドの記録にプロフィールの欄が無い（0.24.0 までの端末が書いた）ときは、この端末の名前と「載らない」を残す', async () => {
  for (const [more, side] of [[{ coins: 900 }, 'take'], [{ diff: 'hard' }, ''], [{ coins: 900 }, 'cloud'], [{ coins: 900 }, 'local']]) {
    const s = createServer(), a = phoneOf(s, { coins: 9, cleared: { s1: true }, profile: { name: 'たろう', icon: 'face-oto', hide: true } }); await a.use(); await login(); await pass(30); assert.deepEqual(s.ranks, {});
    const doc = s.docs['user-a'], old = { ...JSON.parse(doc.data), ...more }; delete old.profile; s.docs['user-a'] = { ...doc, data: JSON.stringify(old), v: '0.24.0', rev: doc.rev + 1 };
    if (side !== 'take') play((d) => { if (side) d.coins = 20; else d.time.all += 60; }); await a.use(); cloud.visit(); await pass(30);
    const due = cloud.due(); assert.equal(due, side === 'cloud' || side === 'local' ? 'ask' : side); if (due === 'take') cloud.take(); if (due === 'ask') cloud.pick(side); await pass(200);
    assert.deepEqual(save.data.profile, { name: 'たろう', icon: 'face-oto', hide: true }, side); assert.deepEqual(JSON.parse(s.docs['user-a'].data).profile, save.data.profile); assert.deepEqual(s.ranks, {}, '知らないうちに載った');
  }
});
test('ほかの人のアカウントの記録を選んでも、この端末の名前は渡さない', async () => {
  const s = createServer(); await phoneOf(s, { coins: 300, cleared: { s1: true, s2: true } }, 'user-b').use(); await login(); await pass(30);
  await phoneOf(s, { coins: 40, cleared: { s1: true }, profile: { name: 'あに' } }, 'user-b').use(); await login(); assert.equal(cloud.due(), 'ask'); cloud.pick('cloud'); await pass(200); assert.equal(save.data.profile.name, ''); assert.equal(s.ranks[1].name, '');
});
test('開いたままの 0.24.0 のタブが書き戻しても、名前と「載らない」は消えない', async () => {
  const s = createServer(), a = phoneOf(s, { coins: 9, profile: { name: 'たろう', icon: 'face-oto', hide: true } }); await a.use(); save.store();
  const old = JSON.parse(a.m.get('zanact.save.v1')); delete old.profile; old.coins = 12; a.m.set('zanact.save.v1', JSON.stringify(old)); await a.use();
  assert.equal(save.data.coins, 12); assert.deepEqual(save.data.profile, { name: 'たろう', icon: 'face-oto', hide: true }); await login(); await pass(200); assert.deepEqual(s.ranks, {}, '知らないうちに載った');
});
test('金貨が減った直後：載っている自分の前の点を、上の人に数えない', async () => {
  const s = createServer({ ranks: crowd(40, (i) => ({ coins: 1000 - i })) }), a = phoneOf(s, { coins: 965 }); await a.use(); await login(); assert.equal((await cloud.rank.board('coins')).mine.rank, 36, '同点の下でなく、同じ順位');
  play((d) => { d.coins = 963; }); s.down = ''; const w = a.dev.api.writeRank; a.dev.api.writeRank = async () => { throw Object.assign(new Error('x'), { code: 'unavailable' }); }; await pass(20);
  const m = (await cloud.rank.board('coins')).mine; assert.equal(s.ranks[1].coins, 965, '前の点が残っているとき'); assert.equal(m.rank, 38); a.dev.api.writeRank = w;
});
test('どちらの記録を使うか選ぶまでは、送らない。選んだほうの値になる', async () => {
  const s = createServer(); await phoneOf(s, { coins: 300, cleared: { s1: true, s2: true } }).use(); await login();
  await phoneOf(s, { coins: 40, cleared: { s1: true } }).use(); await login(); await pass(300); assert.equal(cloud.rank.state, 'wait'); assert.equal(s.ranks[1].coins, 300);
  cloud.pick('local'); await pass(200); assert.equal(s.ranks[1].coins, 40);
});
test('アカウントを消すと、ランキングも消える。ログアウトでは残る', async () => {
  const s = createServer({ ranks: crowd(1, () => ({ coins: 3 })) }), a = phoneOf(s, { coins: 9 }); await a.use(); await login(); assert.ok(s.ranks[1]);
  const w = async (p) => { await pass(8); return p; };
  await w(cloud.logout()); await pass(200); assert.ok(s.ranks[1]); assert.equal(cloud.rank.state, 'out');
  await login(); assert.equal(await w(cloud.remove()), ''); assert.deepEqual(Object.keys(s.ranks), ['1000']); await pass(300); assert.deepEqual(Object.keys(s.ranks), ['1000']);
});
test('「載らない」にした直後のログアウト：消してからログアウトする。消せなければ知らせて、つぎのログインで消す', async () => {
  const ready = async () => { const s = createServer(), a = phoneOf(s, { coins: 9 }); await a.use(); await login(); play((d) => { d.coins = 10; }); await cloud.rank.open(); await settle(); assert.equal(s.ranks[1].coins, 10); return { s, a }; };
  // 送ってから5秒たっていなくても、すぐ消える
  let { s, a } = await ready(); cloud.rank.show(false); await settle(); assert.deepEqual(s.ranks, {}, 'すぐ消えない');
  ({ s, a } = await ready()); cloud.rank.show(false); let p = cloud.logout(); await pass(20); assert.equal((await p).left, false); assert.deepEqual(s.ranks, {}); assert.equal(s.log.at(-1), 'logout');
  // 点を送っている途中に「載らない」にして、ログアウト
  ({ s, a } = await ready()); await pass(10); const w = a.dev.api.writeRank; let go; a.dev.api.writeRank = async (...x) => { await new Promise((r) => { go = r; }); return w(...x); };
  play((d) => { d.coins = 11; }); cloud.rank.open(); await settle(); cloud.rank.show(false); p = cloud.logout(); await settle(); go(); await pass(20); assert.equal((await p).left, false); assert.deepEqual(s.ranks, {}, '送っていた分が残った');
  // 圏外などで消せない
  ({ s, a } = await ready()); const e = a.dev.api.eraseRank; a.dev.api.eraseRank = async () => { throw Object.assign(new Error('x'), { code: 'unavailable' }); }; cloud.rank.show(false); await settle();
  p = cloud.logout(); await pass(20); assert.equal((await p).left, true, '消せなかったのに、知らせない'); assert.ok(s.ranks[1]); assert.equal(cloud.on, false);
  a.dev.api.eraseRank = e; await login(); await pass(10); assert.deepEqual(s.ranks, {}, 'つぎのログインで消えない');
  // 消せないまま開き直して、ログインを確かめる前に、ログアウト
  ({ s, a } = await ready()); a.dev.api.eraseRank = async () => { throw Object.assign(new Error('x'), { code: 'unavailable' }); }; cloud.rank.show(false); await settle(); assert.ok(s.ranks[1]); a.dev.api.eraseRank = async (no) => { s.log.push('eraseRank'); delete s.ranks[no]; };
  await a.use(); p = cloud.logout(); await pass(20); assert.equal((await p).left, false); assert.deepEqual(s.ranks, {}, '開き直したあとに残った');
  await login();
  // もう消えているときは、よけいな通信をしない
  const n = s.log.filter((x) => x.startsWith('eraseRank')).length; p = cloud.logout(); await pass(20); assert.equal((await p).left, false); assert.equal(s.log.filter((x) => x.startsWith('eraseRank')).length, n);
});
test('2台：最後に選んだほうになり、記録の印と、載っている物が食いちがわない。どちらの記録か聞かれないときも、ログアウトするときも', async () => {
  const hide = (s) => JSON.parse(s.docs['user-a'].data).profile.hide, two = async () => { const s = createServer(), a = phoneOf(s, { coins: 9 }), b = phoneOf(s, { coins: 9 }); await a.use(); await login(); await b.use(); await login(); if (cloud.due() === 'take') cloud.take(); await pass(60); await a.use(); await cloud.prepare(); await pass(200); assert.ok(s.ranks[1]); return { s, a, b }; };
  const ends = [async () => { await cloud.prepare(); cloud.visit(); await pass(60); assert.equal(cloud.due(), ''); }, async () => { await cloud.prepare(); const p = cloud.logout(); await pass(60); assert.deepEqual(await p, { ok: true, left: false, kept: false }); assert.equal(save.data.coins, 0); await login(); await pass(60); }];
  for (const end of ends) {
    // こちらで載らない（保存も済み）→ あちらで載る → こちらで遊ぶ：載る
    let { s, a, b } = await two(); cloud.rank.show(false); await pass(60); assert.deepEqual(s.ranks, {}); assert.equal(hide(s), true);
    await b.use(); await cloud.prepare(); if (cloud.due() === 'take') cloud.take(); await pass(60); assert.equal(save.data.profile.hide, true); cloud.rank.show(true); await pass(60); assert.ok(s.ranks[1]); assert.equal(hide(s), false);
    await a.use(); play((d) => { d.coins += 1; }); await end(); assert.equal(save.data.profile.hide, false); assert.equal(hide(s), false); assert.ok(s.ranks[1], '「載る」なのに、載っていない');
    // こちらで載らない（消したが、保存はまだ）→ あちらが名前を変えて載せ直す → こちらを開く：載らない（「もう消した」の覚えは、古くなっている）
    ({ s, a, b } = await two()); cloud.rank.show(false); await pass(2); assert.deepEqual(s.ranks, {}); assert.equal(hide(s), false);
    await b.use(); play((d) => { d.profile.name = 'あちら'; }); await cloud.prepare(); await pass(200); assert.equal(s.ranks[1].name, 'あちら');
    await a.use(); await end(); assert.equal(save.data.profile.hide, true); assert.equal(save.data.profile.name, 'あちら'); assert.equal(hide(s), true); assert.deepEqual(s.ranks, {}, '「載らない」なのに、載ったまま');
  }
});
test('開いたままの 0.24.0 の消し方：載っていない人は消せる。載っている人は、何も消えずに断られ、読み直せば消せる', async () => {
  const old = async (rec) => { const s = createServer(), a = phoneOf(s, { coins: 9, ...rec }); await a.use(); await login(); const now = a.dev.api.erase; a.dev.api.erase = a.dev.api.erase0240; return { s, a, now }; };
  let { s, a, now } = await old({ profile: { hide: true } }); assert.deepEqual(s.ranks, {}); assert.equal(await cloud.remove(), ''); assert.deepEqual([s.docs, s.members, s.users], [{}, {}, {}]);
  ({ s, a, now } = await old({})); assert.ok(s.ranks[1]); assert.equal(await cloud.remove(), 'denied');
  assert.ok(s.docs['user-a'] && s.members['user-a'] && s.ranks[1] && s.users['user-a'], '途中まで消えた'); assert.equal(cloud.removing, false, '消している途中のままで、保存が止まる'); assert.equal(cloud.on, true);
  play((d) => { d.coins = 12; }); await pass(60); assert.equal(JSON.parse(s.docs['user-a'].data).coins, 12, '断られたあと、保存が止まった');
  a.dev.api.erase = now; await a.use(); await cloud.prepare(); assert.equal(await cloud.remove(), ''); assert.deepEqual([s.docs, s.members, s.ranks, s.users], [{}, {}, {}, {}]);
});
test('自分の順位：上位の中、同点、上位の外、数える上限の外', async () => {
  const at = async (coins, ranks) => { const s = createServer({ ranks }); await phoneOf(s, { coins }).use(); await login(); const b = await cloud.rank.board('coins'); return { ...b, s }; };
  const far = crowd(60, (i) => ({ coins: 1000 - i })); // 1000〜941枚
  let b = await at(995.5 | 0, { ...far }); assert.equal(b.rows.length, TOP); assert.equal(b.mine.rank, 6); assert.deepEqual(b.rows.filter((r) => r.coins === 995).map((r) => r.rank), [6, 6]); assert.ok(b.rows.some((r) => r.me));
  b = await at(5000, { ...far }); assert.equal(b.mine.rank, 1); assert.equal(b.rows.length, TOP);
  b = await at(950, { ...far }); assert.equal(b.rows.length, TOP); assert.ok(!b.rows.some((r) => r.me)); assert.equal(b.mine.rank, 51); assert.equal(b.mine.over, false); assert.equal(b.s.log.filter((x) => x === 'rankAbove').length, 1);
  await cloud.rank.board('coins'); assert.equal(b.s.log.filter((x) => x === 'rankAbove').length, 1, 'もう一度数えた'); assert.equal(b.s.log.filter((x) => x === 'ranks').length, 1, '5分たっていないのに読み直した');
  b = await at(1, crowd(COUNT_MAX + 5, (i) => ({ coins: 5000 - i }))); assert.equal(b.mine.over, true);
  b = await at(0, { ...far }); assert.equal(b.mine, null, '0点の人には順位が無い');
  b = await at(3, {}); assert.equal(b.mine.rank, 1); assert.equal(b.rows.length, 1);
});
test('読めない・断られるとき：失敗を投げるだけで、つながれば読める。記録の保存は止まらない', async () => {
  const s = createServer(), a = phoneOf(s, { coins: 4 }); await a.use(); a.dev.api.writeRank = async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); };
  await login(); assert.equal(cloud.note, ''); assert.equal(cloud.rank.note, 'denied'); assert.equal(JSON.parse(s.docs['user-a'].data).coins, 4);
  s.down = 'unavailable'; await assert.rejects(cloud.rank.board('coins')); s.down = ''; assert.equal((await cloud.rank.board('coins')).mine.rank, 1);
});
test('ほかの人の行がこわれていても、落ちない', async () => {
  const s = createServer({ ranks: { 5: { coins: 9, lv: { oto: 'x' } }, 6: { coins: 'x', name: 3 }, abc: { coins: 8 }, ...crowd(1, () => ({ coins: 7, name: '運営' })) } }); await phoneOf(s).use(); await login();
  assert.deepEqual((await cloud.rank.board('coins')).rows.map((r) => r.no), [5, 1000]);
});
for (const more of [[], ['--touch']]) test(`画面：本物のゲームで、見る・ログインする・名前を決める・載らないにする${more.length ? '（タッチ）' : ''}`, async () => {
  const { execFile } = await import('node:child_process'), { fileURLToPath } = await import('node:url');
  const out = await new Promise((done) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/rank-play.mjs', ...more], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }, (e, a, b) => done(e ? `${a}\n${b}` : a)); });
  assert.equal((out.match(/^ok /gm) || []).length, 8, out);
});
