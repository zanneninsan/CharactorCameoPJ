// firebase/firestore.rules を、手元のエミュレータで本当に動かす点検。使い方：node --test tools/rules.test.mjs
// 本物の Firebase には、つながない（tools/rules-emulator.mjs）。エミュレータか Java 21 が無い所（GitHub の見回りなど）では、飛ばす。
// ふつうの読み書きは、本物の src/cloud-firebase.js を通す。細工をした読み書きは、じかに送る。
// 前の版のルールで「前から」の分だけを見るとき：環境変数 ZA_RULES_FILE にルールのファイル、--test-name-pattern "^前から"
import test, { before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { find, start, NOW } from './rules-emulator.mjs';

const { none } = find(), skip = none ? `飛ばした：${none}` : false;
if (skip) console.log(skip);
const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
set('window', { addEventListener() {} }); set('document', { addEventListener() {}, visibilityState: 'visible' }); set('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
const { cleanRecord } = await import('../src/save.js');
const { outline, DATA_MAX } = await import('../src/cloud.js');
const { STAGE_LEN } = await import('../src/cloud-stages.js');
const { TOP, COUNT_MAX, OPEN_TO_ALL } = await import('../src/cloud-rank.js');
const { RANK_CAP, BOARDS, fieldOf, scoreOf } = await import('../src/rank-score.js');
const { CHARACTERS } = await import('../src/characters.js');
const { NAME_UNITS } = await import('../src/profile.js');
const { VERSION } = await import('../src/version.js');

let E, own;
before(async () => { if (!skip) { E = await start(readFileSync(process.env.ZA_RULES_FILE || new URL('../firebase/firestore.rules', import.meta.url), 'utf8')); own = E.as('owner'); } }, { timeout: 60000 });
beforeEach(async () => { if (!skip) await E.clear(); });
after(async () => { if (E) await E.stop(); });
const it = (name, fn) => test(name, { skip, timeout: 60000 }, fn);

// 「ルールに断られた」だけを合格にする（つながらない・形がまちがっている、などの失敗と分ける）
const no = (p, why) => assert.rejects(p, (e) => { assert.equal(e.code, 'permission-denied', `${why || ''}：${e.code} ${e.message}`); return true; }, why);
// limit を付けない問い合わせ：比べる相手が無く、ルールの式がエラーになって断られる。エミュレータは、これを unknown で返す（同じ問い合わせに limit を付ければ通るので、断ったのは limit の決まり）
const noLimit = (p, why) => assert.rejects(p, (e) => { assert.ok(['permission-denied', 'unknown'].includes(e.code), `${why}：${e.code} ${e.message}`); return true; }, why);
const ago = (ms) => new Date(Date.now() - ms);
const rec = cleanRecord(JSON.parse(readFileSync(new URL('./old-saves/0.25.0.json', import.meta.url), 'utf8')));
const body = () => ({ data: JSON.stringify(rec), v: VERSION, dbg: false, sum: outline(rec) });
const save = (o = {}) => ({ ...body(), rev: 1, at: NOW, ...o });
const score = (o = {}) => ({ name: 'たろう', icon: 'face-oto', ...scoreOf(rec), v: VERSION, ...o });
const rank = (o = {}) => ({ ...score(), at: NOW, ...o });
const without = (o, k) => { const c = { ...o }; delete c[k]; return c; };
// 登録ずみの人。本物の口（game）も持つ
async function join(uid) { const u = E.as(uid); u.api = await u.game(); u.no = await u.api.member(uid); return u; }

it('前から：記録（saves）は、本人だけ。形・番号・大きさ・5秒の間', async () => {
  const a = E.as('a'), b = E.as('b'), out = E.as(''), api = await a.game();
  assert.deepEqual(await api.write('a', body(), 0), { rev: 1 }); const d = await api.read('a'); assert.equal(d.rev, 1); assert.equal(d.data, JSON.stringify(rec)); assert.ok(Math.abs(d.at - Date.now()) < 60000);
  assert.equal((await api.write('a', body(), 0)).doc.rev, 1, '食い違いは、いまの中身を返す'); await no(api.write('a', body(), 1), '5秒たっていない');
  await own.patch('saves/a', { at: ago(4000) }); await no(api.write('a', body(), 1), '4秒'); await own.patch('saves/a', { at: ago(5100) }); assert.deepEqual(await api.write('a', body(), 1), { rev: 2 });
  for (const [u, n] of [[b, '別の人'], [out, 'ログインしていない人']]) { await no(u.get('saves/a'), n); await no(u.set('saves/a', save({ rev: 3 })), n); await no(u.del('saves/a'), n); await no(u.set('saves/x', save()), n); }
  await no(a.all('saves'), '一覧');
  const bad = { 欄が多い: save({ mail: 'x' }), 'はじめが2番': save({ rev: 2 }), '時刻が自分の時計': save({ at: new Date() }), 大きい: save({ data: 'x'.repeat(DATA_MAX + 1) }), 空: save({ data: '' }), 版の形: save({ v: '1' }), dbgの型: save({ dbg: 1 }), あらましの数: save({ sum: { ...outline(rec), coins: 1000000001 } }), あらましの欄: save({ sum: { ...outline(rec), x: 1 } }) };
  for (const k of ['data', 'rev', 'at', 'v', 'dbg', 'sum']) bad[`${k}が無い`] = without(save(), k);
  for (const [k, o] of Object.entries(bad)) await no(b.set('saves/b', o), k);
  await b.set('saves/b', save({ data: 'x'.repeat(DATA_MAX) })); await own.patch('saves/b', { at: ago(6000) }); await no(b.set('saves/b', save({ rev: 3 })), '番号を飛ばす'); await no(b.set('saves/b', save({ rev: 1 })), '番号を戻す');
  await b.del('saves/b'); assert.equal(await b.get('saves/b'), null);
});

it('前から：自作ステージ（stages）は、本人だけ。10本・1本の長さ', async () => {
  const a = E.as('a'), b = E.as('b'), api = await a.game(), many = (n, len = 5) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${i}`, 'x'.repeat(len)])), doc = (stages, o = {}) => ({ stages, v: VERSION, rev: 1, at: NOW, ...o });
  assert.deepEqual(await api.writeStages('a', { stages: many(10), v: VERSION }, 0), { rev: 1 }); assert.equal(Object.keys((await api.readStages('a')).stages).length, 10);
  await no(api.writeStages('a', { stages: many(1), v: VERSION }, 1), '5秒たっていない'); await own.patch('stages/a', { at: ago(6000) }); assert.deepEqual(await api.writeStages('a', { stages: {}, v: VERSION }, 1), { rev: 2 });
  for (const u of [b, E.as('')]) { await no(u.get('stages/a')); await no(u.del('stages/a')); await no(u.set('stages/a', doc({}, { rev: 3 }))); }
  await no(b.set('stages/b', doc(many(11))), '11本'); await no(b.set('stages/b', doc({ ...many(9), z: 'x'.repeat(STAGE_LEN + 1) })), '長い'); await no(b.set('stages/b', doc({ z: 1 })), '文字でない'); await no(b.set('stages/b', doc({}, { x: 1 })), '欄が多い'); await no(b.all('stages'), '一覧');
  await b.set('stages/b', doc({ z: 'x'.repeat(STAGE_LEN) })); await b.del('stages/b');
});

it('前から：番号（members）は、登録した順に1つずつ。付いた番号は変えられない', async () => {
  const a = E.as('a'), b = E.as('b'), c = E.as('c'), one = (uid, n, o = {}) => [['counters/members', { n }], [`members/${uid}`, { no: n, at: NOW, ...o }]];
  await no(a.batch(one('a', 2)), 'はじめが2番'); await no(E.as('').batch(one('a', 1)), 'ログインしていない');
  assert.equal(await (await a.game()).member('a'), 1); assert.equal(await (await a.game()).member('a'), 1, '2回目も同じ番号'); assert.equal(await (await b.game()).member('b'), 2);
  await no(c.batch(one('c', 2)), 'もう配った番号'); await no(c.batch(one('c', 4)), '飛ばした番号'); await no(c.set('members/c', { no: 3, at: NOW }), '番号だけ'); await no(c.set('counters/members', { n: 3 }), '数だけ'); await no(c.batch(one('d', 3)), '人の番号'); await no(c.batch(one('c', 3, { x: 1 })), '欄が多い'); await no(c.batch(one('c', 3, { at: new Date() })), '自分の時計');
  await no(a.batch(one('a', 3)), 'もう持っている人'); await no(a.patch('members/a', { no: 3 }), '書きかえ'); await no(b.get('members/a'), '人の番号を読む'); await no(b.del('members/a'), '人の番号を消す'); await no(a.all('members'), '一覧'); await no(a.del('counters/members'), '数を消す'); await no(E.as('').get('counters/members'), 'ログインしていない');
  // 同時に登録しても、番号は重ならない。先を越された人は、ルールに断られることがある（番号を読んだあとで、最後の番号が進むため）。もう一度頼めば、つぎの番号になる
  const trio = await Promise.all(['p', 'q', 'r'].map(async (u) => [u, await E.as(u).game()])), got = [];
  for (const [i, x] of (await Promise.allSettled(trio.map(([u, api]) => api.member(u)))).entries()) { if (x.status === 'rejected') assert.equal(x.reason.code, 'permission-denied', x.reason.message); got.push(x.status === 'fulfilled' ? x.value : await trio[i][1].member(trio[i][0])); }
  assert.deepEqual(got.sort(), [3, 4, 5]);
  // 0.24.0 のタブの消し方（記録・ステージ・番号の3つ）。ランキングに載っていなければ、いままでどおり消える
  await a.set('saves/a', save()); await a.batch([['saves/a'], ['stages/a'], ['members/a']]); assert.equal(await a.get('members/a'), null); assert.equal(await a.get('saves/a'), null);
  await a.batch([['saves/a'], ['stages/a'], ['members/a']]); // もう無い物を、もう一度消しても通る
  assert.equal(await (await a.game()).member('a'), 6, '消した番号は、配り直さない');
});

it('前から：書いていない場所は、だれも読み書きできない', async () => { for (const u of [E.as('a'), E.as('')]) for (const p of ['other/a', 'saves/a/more/x', 'counters/other']) { await no(u.get(p), p); await no(u.set(p, { x: 1 }), p); } });

it('ランキングに載る・6種とも読める・数えられる・消える（本物の口で）', async () => {
  const a = await join('a'), b = await join('b'), c = await join('c'), low = score({ coins: 1 }), top = score({ coins: 9, lvAll: 90, lv: { oto: 9 } });
  await a.api.writeRank(1, low); await b.api.writeRank(2, top);
  const rows = await c.api.ranks('coins', TOP); assert.deepEqual(rows.map((r) => [r.no, r.coins]), [[2, 9], [1, 1]]); assert.equal(rows[0].name, 'たろう'); assert.ok(!JSON.stringify(rows).includes('"a"'));
  for (const bd of BOARDS) for (const ch of bd.chars ? CHARACTERS : [{ id: '' }]) { const f = fieldOf(bd, ch.id); await c.api.ranks(f, TOP); assert.ok(Number.isInteger(await c.api.rankAbove(f, 0, COUNT_MAX)), f); }
  assert.deepEqual((await c.api.ranks('lv.oto', TOP)).map((r) => r.no)[0], 2); assert.equal(await a.api.rankAbove('coins', 1, COUNT_MAX), 1); assert.equal(await a.api.rankAbove('coins', 0, 1), 1, 'limit が数にも効く');
  await a.api.eraseRank(1); assert.deepEqual((await c.api.ranks('coins', TOP)).map((r) => r.no), [2]);
});

it('一覧は、ログインしていない人も読める。1件ずつは読めず、書けない。1回に読める数は、数える問い合わせも、上限まで', async () => {
  const a = await join('a'), out = E.as(''); await a.api.writeRank(1, score());
  const q = { order: 'coins', limit: TOP };
  if (OPEN_TO_ALL) {
    const guest = await out.game(); assert.equal((await out.list(q)).length, 1); await out.count({ over: ['coins', 0], limit: 1 });
    for (const bd of BOARDS) for (const ch of bd.chars ? CHARACTERS : [{ id: '' }]) await guest.ranks(fieldOf(bd, ch.id), TOP);
    assert.deepEqual((await guest.ranks('coins', TOP)).map((r) => r.no), [1]); await no(out.list({ ...q, limit: COUNT_MAX + 1 }), '上限の1つ上'); await noLimit(out.list({ order: 'coins' }), 'limit なし');
    await no(guest.writeRank(1, score()), '書く'); await no(guest.eraseRank(1), '消す'); for (const w of ['saves', 'stages', 'members']) await no(out.all(w), w);
  } else { await no(out.list(q), '一覧'); await no(out.count({ over: ['coins', 0], limit: 1 }), '数'); }
  await no(out.get('ranks/1'), '1件'); await no(a.get('ranks/1'), '1件（本人でも）');
  await a.list({ ...q, limit: COUNT_MAX }); await no(a.list({ ...q, limit: COUNT_MAX + 1 }), '上限の1つ上'); await noLimit(a.list({ order: 'coins' }), 'limit なし'); await noLimit(a.list(), '全部'); await noLimit(E.as('').list(), 'ログインしていない人が全部');
  assert.equal((await a.list({ limit: COUNT_MAX })).length, 1); await a.count({ over: ['coins', 0], limit: COUNT_MAX }); await no(a.count({ over: ['coins', 0], limit: COUNT_MAX + 1 }), '数の上限の1つ上'); await noLimit(a.count(), '数の limit なし');
});

it('書けるのは、自分の番号の文書だけ。5秒あける', async () => {
  const a = await join('a'), b = await join('b'); await a.api.writeRank(1, score());
  await no(b.set('ranks/1', rank()), '人の番号'); await no(b.del('ranks/1'), '人の物を消す'); await no(a.set('ranks/2', rank()), 'まだ載っていない人の番号'); await no(a.set('ranks/a', rank()), '番号でない名前'); await no(a.set('ranks/01', rank()), '頭に0');
  for (const u of [E.as(''), E.as('new')]) { await no(u.set('ranks/9', rank())); await no(u.del('ranks/1')); }
  await no(a.set('ranks/1', rank()), '5秒たっていない'); await own.patch('ranks/1', { at: ago(4000) }); await no(a.set('ranks/1', rank()), '4秒'); await own.patch('ranks/1', { at: ago(5100) }); await a.set('ranks/1', rank({ coins: 7 }));
  assert.equal((await own.get('ranks/1')).coins, 7); await a.del('ranks/1');
});

it('欄の形・型・上限。上限ちょうどは通り、1つ上は断る', async () => {
  const a = await join('a'), lv = (n, v = 2) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`c-${i}`, v]));
  const good = { 上限: { name: 'あ'.repeat(NAME_UNITS), icon: 'a'.repeat(32), lvAll: RANK_CAP.lvAll, lv: Object.fromEntries(Array.from({ length: RANK_CAP.chars }, (_, i) => [String(i).padStart(32, 'x'), RANK_CAP.lv])), coins: RANK_CAP.coins, clears: RANK_CAP.clears, feats: RANK_CAP.feats, coll: RANK_CAP.coll }, 下限: { name: '', lvAll: 0, lv: {}, coins: 0, clears: 0, feats: 0, coll: 0 } };
  for (const [k, o] of Object.entries(good)) { await a.set('ranks/1', rank(o)).catch((e) => assert.fail(`${k}：${e.message}`)); await own.del('ranks/1'); }
  const bad = { 名前が長い: { name: 'あ'.repeat(NAME_UNITS + 1) }, 名前の型: { name: 1 }, アイコンの字: { icon: '<b>' }, アイコンの長さ: { icon: 'a'.repeat(33) }, アイコンの改行: { icon: 'a\nb' }, 欄が多い: { uid: 'a' }, 自分の時計: { at: new Date() }, 版の形: { v: 'x' },
    キャラが多い: { lv: lv(RANK_CAP.chars + 1) }, レベルが高い: { lv: { oto: RANK_CAP.lv + 1 } }, レベル1: { lv: { oto: 1 } }, レベルの型: { lv: { oto: '9' } }, '16人目だけ高い': { lv: { ...lv(15), z: 51 } }, キャラの名前の字: { lv: { 'あ': 2 } }, キャラの名前が長い: { lv: { ['x'.repeat(33)]: 2 } }, キャラの名前に区切り: { lv: { 'a,b!': 2 } }, lvの型: { lv: [2] } };
  for (const k of ['lvAll', 'coins', 'clears', 'feats', 'coll']) Object.assign(bad, { [`${k}の上限`]: { [k]: RANK_CAP[k] + 1 }, [`${k}が負`]: { [k]: -1 }, [`${k}が小数`]: { [k]: 1.5 }, [`${k}の型`]: { [k]: '1' } });
  for (const [k, o] of Object.entries(bad)) await no(a.set('ranks/1', rank(o)), k);
  for (const k of Object.keys(rank())) await no(a.set('ranks/1', without(rank(), k)), `${k}が無い`);
  await a.set('ranks/1', rank());
});

it('mute（載せない印）：運営だけが付け外しできる。付いているあいだは載れず、記録の保存は動く', async () => {
  const a = await join('a'); await a.api.writeRank(1, score()); await own.patch('members/a', { mute: true }); await own.patch('ranks/1', { at: ago(6000) });
  await no(a.api.writeRank(1, score()), '載っている物の書きかえ'); await own.del('ranks/1'); await no(a.api.writeRank(1, score()), '載せ直し');
  await no(a.patch('members/a', { mute: false }), '外す'); await no(a.set('members/a', { no: 1, at: NOW }), '丸ごと置きかえて外す'); await no(a.batch([['members/a'], ['ranks/1', rank()]]), '消しながら載せる');
  assert.equal(await a.api.member('a'), 1); assert.deepEqual(await a.api.write('a', body(), 0), { rev: 1 });
  const b = await join('b'); await no(b.patch('members/b', { mute: true }), '自分で付ける'); await no(E.as('c').batch([['counters/members', { n: 3 }], ['members/c', { no: 3, at: NOW, mute: false }]]), 'はじめから付ける');
  await own.patch('members/a', { mute: false }); await a.api.writeRank(1, score());
});

it('番号を消せるのは、載っていないか、一緒に消すとき。0.24.0 のタブの消し方は、載っている人なら束ごと断られる', async () => {
  const a = await join('a'), b = await join('b'); await a.api.write('a', body(), 0); await a.api.writeRank(1, score()); await b.api.writeRank(2, score());
  await no(a.del('members/a'), '番号だけ'); await no(a.batch([['saves/a'], ['stages/a'], ['members/a']]), '0.24.0 の消し方'); assert.ok(await a.get('saves/a'), '片方だけ消えた'); assert.ok(await a.get('members/a'));
  await no(a.batch([['members/a'], ['ranks/2']]), '人の物と一緒に');
  await a.api.erase('a'); for (const p of ['saves/a', 'members/a', 'ranks/1']) assert.equal(await own.get(p), null, p); assert.ok(await own.get('ranks/2'));
  await a.api.erase('a'); // 消えたあとの、もう一度
  await b.api.eraseRank(2); await b.batch([['saves/b'], ['stages/b'], ['members/b']]); assert.equal(await own.get('members/b'), null);
});
