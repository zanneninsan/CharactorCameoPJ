// ものがたりの章（src/chapters.js・src/chapter2.js）の点検。ブラウザなしで動く。
//   伏せている間 …… 第二章の名前・数・入口が、どこにも出ない。達成率・称号・ホームの数字が動かない（第二章の記録がまぎれこんだ記録でも）
//   出したとき …… 数え方・開く条件・つぎの話（出すのは4本目の PR。ここでは印だけを切りかえて見る）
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
const { completion, charCompletion, nextGoal, storiesOf, storiesWhole, storyTotal, sealTotal, sealCount, SEAL_TOTAL, MEDALS, DEX, checkMedals } = await import('../src/records.js');
const { FEATS } = await import('../src/feats.js');
const { CHARACTERS } = await import('../src/characters.js');
const { normalizeLevel, tileAt, THEMES } = await import('../src/level.js');
const { lintRaw, lintLevel } = await import('../src/stage-check.js');
const { nextStage } = await import('../src/home.js');
const { noteOf } = await import('../src/story-notes.js');

const S = STAGES.map((s) => s.id), N = CHAPTER2.map((s) => s.id), src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const best = { time: 60, maxCombo: 30, rank: 'S', hard: true, luna: true };
const run = (ids, n = 7) => ({ cleared: Object.fromEntries(ids.map((i) => [i, true])), best: Object.fromEntries(ids.map((i) => [i, { ...best }])), seals: Object.fromEntries(ids.map((i) => [i, n])), ending: ids.includes('s19') });
const load = (by, char = '') => { save.data = cleanRecord({ char, by }); };
// 遊ぶ人に見える数字ぜんぶ
const face = () => { checkMedals(); return JSON.stringify({ all: completion(), each: CHARACTERS.map((c) => charCompletion(c.id)), of: CHARACTERS.map((c) => storiesOf(c.id)), whole: storiesWhole(), total: [storyTotal(), sealTotal()], seals: [sealCount(), sealCount(whole(save.data))], goal: nextGoal(), next: nextStage()?.id || null, medals: Object.keys(save.data.medals).sort() }); };

test('いまは伏せてある（出すのは、9話がそろった4本目の PR）', () => { assert.equal(C.chapter2Shown(), false); assert.match(src('chapters.js'), /^const SHOW = false;$/m); });

test('伏せている間：第二章の記録がまぎれこんでも、達成率・称号・ホームの数字は1つも動かない', () => {
  for (const [name, a] of [['はじめて', []], ['第三話まで', S.slice(0, 3)], ['第十八話まで', S.slice(0, 18)], ['第一章を終えた', S]]) {
    load({ zannenin: run(a) }); const was = face();
    load({ zannenin: run([...a, ...N]), erise: run(N) }); assert.equal(face(), was, name);
  }
  load({ zannenin: run(S) });
  assert.equal(completion().all, 19 + 57 + DEX.length + MEDALS.length); assert.equal(charCompletion('zannenin').all, 19 + 57 + FEATS.length);
  assert.equal(completion().all, 136); assert.equal(charCompletion('zannenin').all, 88);
  assert.deepEqual(C.chapters().map((c) => c.id), [1]); assert.deepEqual(C.counted().map((s) => s.id), S); assert.equal(C.nextStory(save.data), null);
  assert.equal(C.chapterOpen(C.CHAPTERS[1], save.data), false); assert.ok(!MEDALS.some((m) => /第二章/.test(m.name + m.desc)));
});

test('入口は1か所：第二章のデータを読むのは、決まったファイルだけ。URL・ガチャの条件・ランキングからは届かない', () => {
  const files = fs.readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.js'));
  assert.deepEqual(files.filter((f) => /\bCHAPTER2\b/.test(src(f))).sort(), ['chapter2.js', 'chapters.js', 'levels.js']);
  assert.deepEqual(files.filter((f) => /\bCHAPTERS\b/.test(src(f))).sort(), ['chapters.js', 'debug-menu.js']); // 伏せた章も並べるのは、デバッグの行き先だけ
  assert.deepEqual(files.filter((f) => /showChapter2/.test(src(f))), ['chapters.js']);
  assert.deepEqual(files.filter((f) => /c2s/.test(src(f))).sort(), ['chapter2.js', 'credits.js']);
  assert.ok(!/第二章/.test(src('version.js')), '更新履歴に書いてある');
});

test('出したとき：開く条件・つぎの話・数え方。称号「すべての話」は第一章のまま', () => {
  C.showChapter2(true);
  try {
    const two = C.CHAPTERS[1];
    load({ zannenin: run(S.slice(0, 18)) }); assert.equal(C.chapterOpen(two, save.data), false); assert.equal(C.nextStory(save.data).id, 's19'); assert.equal(C.currentChapter(save.data).id, 1);
    load({ zannenin: run(S) }); assert.ok(C.chapterOpen(two, save.data)); assert.equal(C.nextStory(save.data).id, 'c2s1'); assert.equal(C.currentChapter(save.data).id, 2);
    assert.match(nextGoal(), /第二章 第一話/);
    load({ zannenin: run(S) }, 'erise'); assert.ok(C.chapterOpen(two, save.data), 'キャラを替えると閉じた'); assert.equal(C.nextStory(save.data).id, 's1');
    load({ erise: run(['c2s1']) }); assert.ok(C.chapterOpen(two, save.data), '第二章の記録があるのに閉じた');
    load({ zannenin: run([...S, ...N]) }); assert.equal(C.nextStory(save.data), null); assert.equal(C.currentChapter(save.data).id, 2); assert.equal(C.doneIn(two, save.data), N.length);
    assert.equal(storyTotal(), 19 + N.length); assert.equal(sealTotal(), 3 * (19 + N.length)); assert.equal(storiesOf('zannenin'), 19 + N.length);
    const all = MEDALS.find((m) => m.id === 'all'), seal = MEDALS.find((m) => m.id === 'sealAll'), a = MEDALS.find((m) => m.id === 'allA');
    load({ zannenin: run(S) }); for (const m of [all, seal, a]) assert.ok(m.test(whole(save.data), {}), m.id);
    load({ zannenin: run([...S.slice(1), ...N]) }); for (const m of [all, seal, a]) assert.ok(!m.test(whole(save.data), {}), `${m.id}：第二章の分で取れた`);
    assert.equal(SEAL_TOTAL, 57);
  } finally { C.showChapter2(false); }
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
