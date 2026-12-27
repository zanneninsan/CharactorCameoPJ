// 記録（localStorage の zanact.save.v1）の見本。記録の形を変えるときの点検に使う（人の記録ではなく、作り物）。
// SAMPLES は 0.23.1 までの形（キャラごとに分ける前）、split は 0.23.2 の形（分けたあと）、raised は 0.23.3 の形（済の印を起こしたあと。ガチャの種 seed は、まだ無い）、swapped は 0.23.4 の形（引きつぎ先を選びなおしたあと）、dealt は 0.23.2〜0.23.5 の形で金貨を3人が別々に持つ記録、kept は 0.23.6 の形（金貨は共通、金の印がキャラごと）、timed は 0.23.8 の形（プレイ時間が付いた）、carried は 0.24.0 の形（ガチャの種 seed と、引きつぎ先を替えた順 heirs を足した物）、named は 0.25.0 の形（プロフィールつき）。どれも JSON にできる、ただの入れ物を返す（呼ぶたびに、新しい入れ物）。
import { STAGES } from '../src/levels.js';

const flags = (ids) => Object.fromEntries(ids.map((id) => [id, true]));
const bests = (ids, rank = 'A') => Object.fromEntries(ids.map((id, i) => [id, { time: 60 + i, maxCombo: 10 + i, rank }]));
export const STORY_IDS = STAGES.map((s) => s.id);
// 話のほかに、成績の残るステージ（うでだめし）
export const OTHER_IDS = ['rush', 'daily', 'survival', 'special1', 'special2', 't1', 't2', 't3'];
const other = () => ({
  ...bests(['rush', 'special1', 'special2', 't1', 't2', 't3'], 'B'),
  daily: { time: 80, maxCombo: 5, rank: 'A', seed: 20261227 }, survival: { time: 300, maxCombo: 40, rank: 'A', wave: 14 },
});
const grow = (lv, skills = {}) => ({ lv, exp: 10, skills });

export const SAMPLES = {
  // まだ何もしていない（1度保存しただけ）
  blank: () => ({ lv: 1, exp: 0, skills: {}, coins: 0, cleared: {}, best: {}, char: '', grow: {} }),
  // 第三話まで（残念院さん）
  upTo3: () => ({ coins: 85, cleared: flags(['s1', 's2', 's3']), best: bests(['s1', 's2', 's3']), char: '', diff: 'normal', grow: { zannenin: grow(6, { doubleJump: 1 }) },
    seals: { s1: 3 }, dex: { slime: 12 }, medals: { first: true }, total: { kills: 60, coins: 115, clears: 4, daily: 0 }, doctor: true, met: {}, ending: false,
    feats: { zannenin: { st: flags(['s1', 's2', 's3']), kills: 60, combo: 18, boss: 1 } } }),
  // 全部終えた（エリセを選んでいる。はなびでも、第一話・第二話を遊んだ）
  all: () => ({ coins: 1234, cleared: flags([...STORY_IDS, 'rush', 'daily', 'special1', 'special2', 't1', 't2', 't3']), best: { ...bests(STORY_IDS, 'S'), ...other() }, char: 'erise', diff: 'hard',
    grow: { zannenin: grow(9), erise: grow(41, { doubleJump: 1, hpUp: 5, atkUp: 5 }), hanabi: grow(8) }, seals: Object.fromEntries(STORY_IDS.map((id) => [id, 7])),
    medals: { first: true, half: true, all: true, allS: true }, total: { kills: 2100, coins: 3900, clears: 48, daily: 6 }, dex: { slime: 300, boss5: 2, boss6: 1, boss7: 1 }, met: { boss5: true, boss6: true, boss7: true },
    gacha: { tickets: 12, got: { 'zannenin-title-kv': 2 }, mode: 'stock', fast: true }, colors: { erise: '2p' }, entry: { mahou: true }, doctor: true, ending: true,
    feats: { erise: { st: flags(STORY_IDS), kills: 1900, combo: 66, boss: 12, s: true, hard: true, all: true }, hanabi: { st: flags(['s1', 's2']), kills: 200, combo: 20, boss: 0 } } }),
  // 3人で遊んだ（はなびを選んでいる）。残念院さんは第一話〜第五話、エリセは第二話を終えた。魔法少女は遊んだが、まだ1話も終えていない
  // エリセの第七話は、だれの済にも無い（デバッグで消した後の形）
  team: () => ({ coins: 210, cleared: flags(['s1', 's2', 's3', 's4', 's5', 's6', 'rush']), best: { ...bests(['s1', 's2', 's3', 's4', 's5', 's6']), rush: { time: 90, maxCombo: 8, rank: 'B' } }, char: 'hanabi', diff: 'normal',
    grow: { zannenin: grow(9, { doubleJump: 1 }), erise: grow(4), hanabi: grow(6), mahou: grow(2) }, seals: { s1: 7, s2: 1 }, dex: { slime: 40 }, medals: { first: true, half: true }, total: { kills: 300, coins: 700, clears: 14, daily: 0 }, doctor: true, met: {}, ending: false,
    feats: { zannenin: { st: flags(['s1', 's2', 's3', 's4', 's5']), kills: 150, combo: 25, boss: 2, s: true }, erise: { st: flags(['s2', 's7']), kills: 40, combo: 12, boss: 0 }, hanabi: { st: flags(['s1', 's6']), kills: 80, combo: 15, boss: 1 }, mahou: { st: {}, kills: 9, combo: 4, boss: 0 } } }),
  // 成長だけがキャラ別になった直後（0.11.1 のころ。実績・ガチャ・会った印などの欄が無い）
  growOnly: () => ({ lv: 12, exp: 40, skills: { dive: 1 }, coins: 300, cleared: flags(['s1', 's2']), best: bests(['s1', 's2']), char: 'hanabi', diff: 'normal', grow: { zannenin: grow(12), erise: grow(12), hanabi: grow(14, { dive: 1 }) } }),
  // もっと古い（成長も1つ。第十八話が最後だったころ）
  oldest: () => ({ lv: 30, exp: 5, skills: { doubleJump: 1, hpUp: 3 }, coins: 640, cleared: flags(STORY_IDS.slice(0, 18)), best: { ...bests(STORY_IDS.slice(0, 18), 'B'), special1: { time: 90, maxCombo: 20 } }, char: 'erise', medals: { all: true } }),
  // こわれた欄
  broken: () => ({ lv: 'x', coins: -5, cleared: 'yes', best: [1, 2], char: 42, grow: 'こわれた', seals: null, gacha: 7, feats: { erise: 5 } }),
};
// 0.23.2 で、もう分けた記録（選んでいなかったキャラの済は、まだ起こしていない）。team を引きついだあと、はなびが第七話を終え、残念院さんに替えた
export const split = () => {
  const { coins, cleared, best, ending, ...o } = SAMPLES.team(), zero = { coins: 0, cleared: {}, best: {}, ending: false };
  o.feats.hanabi.st.s7 = true;
  return { lv: 9, exp: 10, skills: { doubleJump: 1 }, ...o, ...zero, char: 'zannenin', told: '', prologue: { 'by:zannenin': true }, by: { hanabi: { coins: coins + 20, cleared: { ...cleared, s7: true }, best: { ...best, s7: { time: 66, maxCombo: 16, rank: 'A' } }, ending }, zannenin: { ...zero, coins: 12 } } };
};
// 0.23.4 で、引きつぎ先を、はなびから残念院さんへ替えた記録（印は prologue の heir:いま#入れかえた回数）。中身は split と同じ人
export const swapped = () => {
  const o = split(), { hanabi, zannenin } = o.by, st = (id) => flags(Object.keys(o.feats[id].st)), { coins, cleared, best, ending } = hanabi;
  return { ...o, coins, cleared, best, ending, prologue: { 'by:zannenin': true, 'raised:st': true, 'heir:zannenin#1': true }, by: { hanabi: { ...zannenin, cleared: st('hanabi') }, zannenin: hanabi, erise: { coins: 0, cleared: st('erise'), best: {}, ending: false } } };
};
// 0.23.3 で、済の印を起こし終えた記録。split を読んだあと、残念院さんの第三話の済だけを消した（実績には残っている。読み直しても戻らないのが正しい）
export const raised = () => {
  const o = split();
  o.prologue['raised:st'] = true; o.by.zannenin.cleared = flags(['s1', 's2', 's4', 's5']); o.by.erise = { coins: 0, cleared: flags(['s2', 's7']), best: {}, ending: false };
  return { ...o, cleared: o.by.zannenin.cleared, gacha: { tickets: 3, got: {}, mode: 'stock', fast: false } };
};
// 0.23.2〜0.23.5 の形：金貨がキャラごと（230・12・40＝282枚）、金の印が共通。split の人に、エリセの分を足した物
export const dealt = () => {
  const s = split(); s.by.erise = { coins: 40, cleared: { s2: true }, best: { s2: { time: 33, maxCombo: 9, rank: 'S' } }, ending: true }; s.seals = { s1: 7, s2: 1, s5: 6 };
  return s;
};
// 0.23.6 の形：金貨は頭の coins（by の coins は、開いたままの古い版のための写し）、金の印は by[キャラ].seals（頭の seals は、全員の合わせ）
export const kept = () => {
  const s = dealt(); s.coins = 282; s.moved = ''; s.prologue = { 'by:zannenin': true, 'raised:st': true, 'coins:zannenin': true, 'heir:hanabi#0': true };
  for (const id of Object.keys(s.by)) s.by[id] = { ...s.by[id], coins: id === 'zannenin' ? 282 : 0, seals: {} };
  s.by.hanabi.seals = { s1: 7, s2: 1 }; s.by.erise.seals = { s2: 1, s5: 6 };
  return s;
};
// 0.23.8 の形：プレイ時間（all はゲームを開いていた時間、by はそのキャラでステージの中にいた時間）と、prologue の印 time:1 が付いた。中身は kept と同じ人
export const timed = () => { const s = kept(); s.prologue['time:1'] = true; s.time = { all: 7300, by: { hanabi: 4000, erise: 900 } }; return s; };
// 0.24.0 の形：timed の人が、引きつぎ先を、はなび → 残念院さん → エリセ と替えたことがある。順（heirs）は記録の中にも持つ。ガチャの種（seed）は、いちど決まったら変わらない
export const carried = () => {
  const s = timed(); s.prologue = { 'by:zannenin': true, 'raised:st': true, 'coins:zannenin': true, 'time:1': true, 'heir:erise#2': true };
  s.heirs = { n: 2, path: ['hanabi', 'zannenin', 'erise'] }; s.gacha = { tickets: 2, got: {}, mode: 'stock', fast: false, seed: 1234567 };
  return s;
};
// 0.25.0 の形：プロフィール（名前・アイコン・ランキングに載らない印）が付いた。中身は carried と同じ人
export const named = () => ({ ...carried(), profile: { name: 'ためし', icon: 'face-hanabi', hide: true } });
