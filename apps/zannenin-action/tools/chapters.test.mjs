// ものがたりの章（src/chapters.js・src/chapter2.js）の点検。ブラウザなしで動く。
//   数え方・開く条件・つぎの話・称号と実績（足した章で、前の章の称号の条件が変わらないこと。取った物が減らないこと）
//   面のデータ …… 形・置き方・金の印・立て札・話の順
//   通し（tools/chapter-play.mjs）…… 本物のゲームで、画面に出る字と記録を見る
// 使い方：node --test apps/zannenin-action/tools/chapters.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

globalThis.window ??= globalThis; globalThis.location ??= { search: '', hash: '', href: 'http://localhost/' };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const C = await import('../src/chapters.js');
const { CHAPTER2 } = await import('../src/chapter2.js');
const { STAGES, stageLevel, stagePar, stagePower, stageTough, sealPlaces } = await import('../src/levels.js');
const { save, cleanRecord, whole } = await import('../src/save.js');
const { completion, charCompletion, nextGoal, storiesOf, storiesWhole, storyTotal, sealTotal, sealCount, SEAL_TOTAL, MEDALS, DEX, checkMedals, recordClear } = await import('../src/records.js');
const { FEATS } = await import('../src/feats.js');
const { CHARACTERS } = await import('../src/characters.js');
const { normalizeLevel, tileAt, THEMES } = await import('../src/level.js');
const { lintRaw, lintLevel } = await import('../src/stage-check.js');
const { nextStage } = await import('../src/home.js');
const { outline } = await import('../src/cloud.js');
const { noteOf } = await import('../src/story-notes.js');

const S = STAGES.map((s) => s.id), N = CHAPTER2.map((s) => s.id), src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const best = { time: 60, maxCombo: 30, rank: 'S', hard: true, luna: true };
const run = (ids, n = 7) => ({ cleared: Object.fromEntries(ids.map((i) => [i, true])), best: Object.fromEntries(ids.map((i) => [i, { ...best }])), seals: Object.fromEntries(ids.map((i) => [i, n])), ending: ids.includes('s19') });
const load = (by, char = '') => { save.data = cleanRecord({ char, by }); };

test('数え方：達成率の分母・金の印・ホームの数・クラウドのあらまし', () => {
  load({ zannenin: run(S) });
  assert.equal(completion().all, 28 + 84 + DEX.length + MEDALS.length); assert.equal(charCompletion('zannenin').all, 28 + 84 + FEATS.length);
  assert.equal(completion().all, 174); assert.equal(charCompletion('zannenin').all, 124); assert.deepEqual([storyTotal(), sealTotal(), SEAL_TOTAL], [28, 84, 57]);
  assert.equal(storiesOf('zannenin'), 19); assert.equal(outline(save.data).stages, 19); load({ zannenin: run(S), erise: run(N) }); assert.equal(storiesOf('erise'), 9); assert.equal(storiesWhole(), 28); assert.equal(outline(save.data).stages, 28); assert.equal(sealCount(whole(save.data)), 84);
  load({ zannenin: run([...S, 'user-1', 'rush', 't1']) }); assert.equal(outline(save.data).stages, 19, '話でない物を数えた');
});

test('入口は1か所：章のデータを読むのは、決まったファイルだけ', () => {
  const files = fs.readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.js'));
  assert.deepEqual(files.filter((f) => /\bCHAPTER2\b/.test(src(f))).sort(), ['chapter2.js', 'chapters.js', 'levels.js', 'records.js']);
  assert.deepEqual(files.filter((f) => /c2s(?!eal)/.test(src(f))).sort(), ['chapter2.js', 'credits.js']);
});

test('開く条件・つぎの話', () => {
  const two = C.CHAPTERS[1];
  load({}); assert.equal(C.chapterOpen(two, save.data), false); assert.equal(C.nextStory(save.data).id, 's1');
  load({ zannenin: run(S.slice(0, 18)) }); assert.equal(C.chapterOpen(two, save.data), false); assert.equal(C.nextStory(save.data).id, 's19'); assert.equal(C.currentChapter(save.data).id, 1);
  load({ zannenin: run(S) }); assert.ok(C.chapterOpen(two, save.data)); assert.equal(C.nextStory(save.data).id, 'c2s1'); assert.equal(C.currentChapter(save.data).id, 2); assert.equal(nextStage().id, 'c2s1');
  assert.match(nextGoal(), /第二章 第一話/);
  load({ zannenin: run(S) }, 'erise'); assert.ok(C.chapterOpen(two, save.data), 'キャラを替えると閉じた'); assert.equal(C.nextStory(save.data).id, 's1');
  load({ erise: run(['c2s1']) }); assert.ok(C.chapterOpen(two, save.data), '第二章の記録があるのに閉じた');
  load({ zannenin: run([...S, ...N]) }); assert.equal(C.nextStory(save.data), null); assert.equal(C.currentChapter(save.data).id, 2); assert.equal(C.doneIn(two, save.data), N.length);
  assert.equal(C.nextInChapter('s18').id, 's19'); assert.equal(C.nextInChapter('s19'), null); assert.equal(C.nextInChapter('c2s1').id, 'c2s2'); assert.equal(C.nextInChapter('c2s9'), null); assert.equal(C.nextInChapter('t1'), null);
});

test('称号と実績：「すべての話」は章ごと。第一章の分の条件は、章を足す前と同じ', () => {
  const m = (id) => MEDALS.find((x) => x.id === id), feat = (st) => FEATS.filter((f) => f.test({ st: Object.fromEntries(st.map((i) => [i, true])), kills: 0, combo: 0, boss: 0 })).map((f) => f.id);
  const first = ['all', 'sealAll', 'allA', 'allS', 'hardAll'], second = ['c2all', 'c2seal'], got = (ids) => [...first, ...second].filter((i) => ids.includes(i));
  const have = (l) => { load({ zannenin: run(l) }); checkMedals(); return got(Object.keys(save.data.medals)); };
  assert.deepEqual(have(S), first); assert.deepEqual(have(N), second); assert.deepEqual(have([...S.slice(1), ...N]), second, '第二章の分で、第一章の称号が取れた'); assert.deepEqual(have([...S, ...N.slice(1)]), first); assert.deepEqual(have([...S, ...N]), [...first, ...second]);
  for (const i of first) assert.match(m(i).desc, /第一章/); for (const i of second) assert.match(m(i).desc, /第二章/);
  load({ zannenin: run(N, 3) }); checkMedals(); assert.ok(save.data.medals.c2all && !save.data.medals.c2seal, '金の印が2つずつなのに取れた');
  assert.deepEqual(feat(S), ['clear1', 'clear3', 'clear9', 'clearAll']); assert.deepEqual(feat(N), ['clear1', 'clear3', 'clear9']); assert.deepEqual(feat([...S.slice(1), ...N]), ['clear1', 'clear3', 'clear9'], '第二章の分で、全話めぐりが取れた'); assert.deepEqual(feat([]), []);
  // 第二章の話を終えたら、実績にも残る（ランクS・無傷・むずかしい）
  load({ zannenin: run([]) }); const out = recordClear('c2s1', { time: 40, par: 60, kills: 3, coins: 1, foes: 3, maxCombo: 5, bosses: [], dmg: 0, deaths: 0, seals: 0, diff: 'hard', char: 'zannenin' });
  assert.ok(save.data.feats.zannenin.st.c2s1 && save.data.cleared.c2s1); for (const i of ['clear1', 'nodamage', 'hard']) assert.ok(out.feats.some((f) => f.id === i), i);
});

test('面のデータ：番号・名前・強さ・置き方・立て札・鐘・金の印', () => {
  assert.deepEqual(N, N.map((_, i) => `c2s${i + 1}`)); let before = 0;
  CHAPTER2.forEach((c, i) => {
    const raw = stageLevel(c.id), lv = normalizeLevel(raw), at = (e) => `${c.id}（${e.x},${e.y}）`;
    assert.deepEqual([...lintRaw(raw), ...lintLevel(lv)].filter((q) => q.lv !== 'info'), [], c.id);
    assert.ok(raw.name.startsWith(`第二章 第${'一二三四五六七八九'[i]}話　`), raw.name); assert.ok(THEMES[raw.theme]);
    assert.ok(stagePar(c.id) > 0 && stageTough(c.id) >= 1); assert.ok(stagePower(c.id) >= before, `${c.id}：前の話より弱い`); before = stagePower(c.id);
    assert.ok(c.design.主題 && c.design.区間.length >= 4, `${c.id}：区間の表`);
    assert.ok(noteOf(c).length >= 1 && noteOf(c).length <= 2 && noteOf(c).every((l) => l && [...l].length <= 22), `${c.id}：概要（1〜2行、1行22字まで）`); // 伏せている間は storyinfo-play が見ないので、ここで見る
    assert.equal(lv.ents.filter((e) => e.t === 'goal').length, 1); assert.ok(!lv.ents.some((e) => e.t.startsWith('boss')));
    for (const e of lv.ents.filter((q) => q.t === 'sign')) { const l = e.text.split('\n'); assert.ok(l.length <= 2 && l.every((x) => x.length <= 21), `${at(e)}：立て札が長い`); assert.ok(!/うーぱ|うぱ/.test(e.text)); }
    const seals = sealPlaces(c.id, lv); assert.equal(seals.length, 3);
    for (const p of seals) assert.equal(tileAt(lv, Math.floor(p.x / 64), Math.floor(p.y / 64)), '.', `${c.id}：金の印が、床や壁の中`);
    for (const e of lv.ents.filter((q) => q.t === 'checkpoint')) for (let x = e.x - 1; x <= e.x + 1; x += 1) assert.ok(!/[raytTC]/i.test(tileAt(lv, x, e.y + 1)), `${at(e)}：鐘の足もとが、消える床`);
  });
});

test('本物のゲームで通す', async () => {
  const here = (f) => fileURLToPath(new URL(f, import.meta.url));
  const { stdout } = await promisify(execFile)(process.execPath, [here('./headless-duel.mjs'), '--run', here('./chapter-play.mjs')], { maxBuffer: 1 << 24, timeout: 120000 });
  assert.match(stdout, /すべて通った/);
});
