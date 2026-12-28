// 制作者クレジットの点検（src/credits.js・src/credits-list.js・src/credits-scene.js・tools/credits-export.mjs）。使い方：node --test tools/credits.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { MAKERS, PLACES, creditOf, byline, safeUrl } = await import('../src/credits.js');
const { creditSections, workCredit, workName } = await import('../src/credits-list.js');
const { lintMakers } = await import('./credits-lint.mjs');
const { exportOne, exportText, heldCount } = await import('./credits-export.mjs');
const { CHARACTERS, HIDDEN_CHARS } = await import('../src/characters.js');

const root = fileURLToPath(new URL('..', import.meta.url)), places = Object.keys(PLACES), chars = [...CHARACTERS, ...HIDDEN_CHARS];
// 見本の制作者を足して試し、終わったら戻す
const maker = (o = {}) => ({ id: 'sample', name: { text: 'みほん', on: [] }, links: [{ kind: 'x', label: 'X', url: 'https://x.com/sample', on: [] }], roles: [{ role: 'character', of: ['vanilla'] }, { role: 'stage', of: ['t1'] }], consent: { state: 'ok', date: '2026-12-26', at: '見本' }, ...o });
const withMaker = (m, fn) => { MAKERS.push(m); try { return fn(); } finally { MAKERS.splice(MAKERS.indexOf(m), 1); } };
const run = (...args) => new Promise((done, fail) => { execFile(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 120000 }, (e, out, err) => (e ? fail(new Error(`${out}\n${err}`)) : done({ out, err }))); });

test('今日の画面に出ている物だけが、そのまま出る（名前・リンクが増えていない）', () => {
  const erise = 'https://zanneninsan.github.io/CharactorCameoPJ/erise-vooga/', oto = 'https://zanneninsan.github.io/CharactorCameoPJ/shizumi-oto/';
  // 出す場所を変えたら（返事をもらったら）、ここも直す
  const want = { 'erise credits': erise, 'erise dex': erise, 'oto credits': oto, 'oto card': oto };
  // フィオ：受け取ったリンク4つを、クレジットの画面とキャラ選びの札にだけ（docs/guests/fio.md）
  want['fio credits'] = want['fio card'] = ['https://x.com/Ludi_uni', 'https://x.com/Fio_DOLL', 'https://doll-project.com/', 'https://www.youtube.com/@fio_doll'].join(' ');
  const non = ['https://x.com/is_r05', 'https://non-diary.pages.dev/', 'https://non-diary.pages.dev/about/'].join(' ');
  for (const p of ['credits', 'card', 'dex', 'pv', 'post', 'ogp']) want[`non ${p}`] = non;
  const got = {};
  for (const c of chars) for (const p of places) {
    const k = creditOf('character', c.id, p);
    assert.deepEqual(k.names, c.id === 'non' ? ['is/Non'] : [], `${c.name} の活動名が ${p} に出る`); // 名前を出してよいのは、ノンの作者だけ
    if (k.links.length) got[`${c.id} ${p}`] = k.links.map((l) => l.url).join(' ');
  }
  assert.deepEqual(got, want);
  for (const s of creditSections('credits')) for (const r of s.rows) assert.equal(r.role, 'character');
  for (const t of ['t1', 't2', 't3', 's1', 's19']) { assert.equal(byline('stage', t), ''); assert.equal(byline('story', t), ''); }
  assert.equal(workCredit('character', 'oto', 'card').links[0].label, 'キャラページ');
});

test('はじめは出ない：出す印・場所・了承のどれかが欠けたら、どこにも出ない', () => {
  const seen = (m) => withMaker(m, () => places.filter((p) => { const a = creditOf('character', 'vanilla', p), t = exportText(exportOne('character', 'vanilla', p)); return a.names.length || a.links.length || /みほん|x\.com\/sample/.test(t + JSON.stringify(creditSections(p))); }));
  assert.deepEqual(seen(maker()), []);
  assert.deepEqual(seen(maker({ name: { text: 'みほん' }, links: [{ kind: 'x', label: 'X', url: 'https://x.com/sample' }] })), []); // on を書き忘れた
  const on = { name: { text: 'みほん', on: ['pv'] } };
  assert.deepEqual(seen(maker(on)), ['pv']);
  for (const state of ['open', 'none', '', undefined]) assert.deepEqual(seen(maker({ ...on, consent: { state } })), []);
  assert.deepEqual(seen(maker({ ...on, consent: undefined })), []);
  withMaker(maker({ name: { text: 'みほん', on: ['toString', 'xx'] } }), () => { for (const p of ['toString', 'xx', '', undefined]) assert.deepEqual(creditOf('character', 'vanilla', p), { names: [], links: [] }); });
  // 項目ごとに分かれる：名前だけ出して、リンクは出さない
  withMaker(maker(on), () => { assert.deepEqual(creditOf('character', 'vanilla', 'pv'), { names: ['みほん'], links: [] }); assert.equal(heldCount('character', 'vanilla', 'pv'), 1); });
  withMaker(maker({ name: { text: 'みほん', on: ['work'] } }), () => { assert.equal(byline('stage', 't1'), '作：みほん'); assert.equal(byline('stage', 't2'), ''); });
});

test('リンクは https だけ', () => {
  assert.equal(safeUrl('https://example.com/a?b=1#c'), 'https://example.com/a?b=1#c');
  for (const u of ['http://example.com/', 'javascript:alert(1)', 'JavaScript:alert(1)', ' https://example.com/', 'https://exa mple.com/', 'java\nscript:alert(1)', 'https:example.com', 'https:///example.com', 'https://a:b@example.com/', 'https://a@example.com/', 'https://example.com\\@evil.example/', 'data:text/html,x', '//example.com/', 'https://localhost/', '', null, undefined, 3, {}]) assert.equal(safeUrl(u), '', String(u));
  withMaker(maker({ links: [{ kind: 'site', label: 'わるい', url: 'javascript:alert(1)', on: ['credits', 'pv'] }] }), () => {
    assert.deepEqual(creditOf('character', 'vanilla', 'credits').links, []);
    assert.ok(lintMakers(MAKERS, workName).some((s) => /https/.test(s)));
  });
});

test('データの形。わざとこわした物は、点検で止まる', () => {
  assert.deepEqual(lintMakers(MAKERS, workName), []);
  const ok = maker({ name: { text: 'みほん', on: ['credits'] }, links: [{ kind: 'x', label: 'X', url: 'https://x.com/sample', on: ['credits'] }] });
  assert.deepEqual(lintMakers([ok], workName), []);
  const bad = (o, re) => assert.ok(lintMakers([{ ...ok, ...o }], workName).some((s) => re.test(s)), String(re));
  bad({ name: { text: 'みほん', on: [] } }, /出さない名前は書かない/);
  bad({ name: { text: 'みほん', on: ['tv'] } }, /知らない場所/);
  bad({ consent: { ...ok.consent, state: 'open', todo: 'x' } }, /了承が ok でない/);
  bad({ consent: { state: 'ok' } }, /了承の記録/);
  bad({ consent: { ...ok.consent, state: 'open' } }, /何を決めるか/);
  bad({ links: [{ kind: 'x', label: 'X', url: 'https://x.com/sample', on: [] }] }, /出す場所が無い/);
  const label = (s) => [{ kind: 'x', label: s, url: 'https://x.com/sample', on: ['credits'] }];
  assert.deepEqual(lintMakers([{ ...ok, links: label('あ'.repeat(10)) }, { ...ok, id: 'b', links: label('a'.repeat(20)) }], workName), []); // 全角10字ぶんまで
  bad({ links: label('あ'.repeat(11)) }, /全角10字ぶん/); bad({ links: label('a'.repeat(21)) }, /全角10字ぶん/);
  bad({ links: [{ kind: 'x', label: 'X', url: 'https://x.com/sample/status/1', on: ['pv'] }] }, /アカウントのページでない/);
  bad({ roles: [{ role: 'character', of: ['nobody'] }] }, /ゲームに無い/);
  bad({ roles: [] }, /役割/);
});

test('AIニケちゃんの「非公式ファンメイド」は、どの出し方でも残る', () => {
  const c = CHARACTERS.find((x) => x.id === 'nike'), must = 'AIニケちゃんの非公式ファンメイド作品';
  assert.equal(c.fanwork, must); assert.equal(c.notice, '非公式ファンメイド（原作・公式とは関係ありません）');
  for (const p of places) {
    assert.ok(exportText(exportOne('character', 'nike', p)).includes(must), p);
    assert.equal(exportOne('character', 'nike', p).must, must);
    assert.ok(creditSections(p).flatMap((s) => s.rows).some((r) => r.id === 'nike' && r.note === must), p);
  }
  withMaker(maker({ name: { text: 'みほん', on: places }, roles: [{ role: 'character', of: ['nike'] }] }), () => { for (const p of places) assert.ok(exportText(exportOne('character', 'nike', p)).includes(must), p); });
});

test('同じ人の話・ステージは、1行にまとまる', () => withMaker(maker({ name: { text: 'みほん', on: ['credits'] }, roles: [{ role: 'stage', of: ['t1', 't2', 't3'] }, { role: 'music', of: ['曲の見本'] }] }), () => {
  const s = creditSections('credits').filter((x) => x.title !== 'キャラクター');
  assert.deepEqual(s.map((x) => [x.title, x.rows.map((r) => r.work)]), [['ステージ', [`${workName('stage', 't1')} ほか2`]], ['音', ['曲の見本']]]);
}));

test('書き出しの道具：文と JSON。出していない物は、数だけを標準エラーへ', { concurrency: true }, async () => {
  const [a, b, all] = await Promise.all([run('tools/credits-export.mjs', '--char', 'niku'), run('tools/credits-export.mjs', '--char', 'erise', '--for', 'credits', '--json'), run('tools/credits-export.mjs', '--all')]);
  assert.ok(!/https?:/.test(a.out + a.err)); assert.match(a.err, /1つ（出していない）/);
  assert.deepEqual(JSON.parse(b.out).credits[0].links, [{ label: 'キャラページ', url: 'https://zanneninsan.github.io/CharactorCameoPJ/erise-vooga/' }]);
  // PV にリンクを出してよいのは、ノンの作者だけ（docs/guests/non.md）
  assert.deepEqual([...new Set(all.out.match(/https?:[^\s"]+/g))], ['https://x.com/is_r05', 'https://non-diary.pages.dev/', 'https://non-diary.pages.dev/about/'], 'PV に、返事をもらっていないリンクが出る');
  await assert.rejects(run('tools/credits-export.mjs', '--char', 'nobody'), /見つからない/);
  await assert.rejects(run('tools/credits-export.mjs', '--char', 'oto', '--for', 'tv'), /場所の名前でない/);
});

test('本物のゲームを通す', { concurrency: true }, async (t) => {
  // 重いので、2本ずつ：制作者クレジットの表示の全部（credits-play）と、クレジットの画面のカード（credits-cards-play）を、PC とタッチで
  for (const file of ['credits-play', 'credits-cards-play']) {
    const play = (...more) => run('tools/headless-duel.mjs', '--run', `tools/${file}.mjs`, ...more);
    await Promise.all([t.test(`${file}：PC`, async () => assert.match((await play()).out, /ぜんぶ ok/)), t.test(`${file}：タッチ`, async () => assert.match((await play('--touch')).out, /ぜんぶ ok/))]);
  }
});
