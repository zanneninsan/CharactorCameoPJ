// 記録（localStorage の zanact.save.v1）の見本。記録の形を変えるときの点検に使う（人の記録ではなく、作り物）。
// ここにあるのは、0.22.9 までの形だけ。どれも JSON にできる、ただの入れ物を返す（呼ぶたびに、新しい入れ物）。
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
  // 成長だけがキャラ別になった直後（0.11.1 のころ。実績・ガチャ・会った印などの欄が無い）
  growOnly: () => ({ lv: 12, exp: 40, skills: { dive: 1 }, coins: 300, cleared: flags(['s1', 's2']), best: bests(['s1', 's2']), char: 'hanabi', diff: 'normal', grow: { zannenin: grow(12), erise: grow(12), hanabi: grow(14, { dive: 1 }) } }),
  // もっと古い（成長も1つ。第十八話が最後だったころ）
  oldest: () => ({ lv: 30, exp: 5, skills: { doubleJump: 1, hpUp: 3 }, coins: 640, cleared: flags(STORY_IDS.slice(0, 18)), best: { ...bests(STORY_IDS.slice(0, 18), 'B'), special1: { time: 90, maxCombo: 20 } }, char: 'erise', medals: { all: true } }),
  // こわれた欄
  broken: () => ({ lv: 'x', coins: -5, cleared: 'yes', best: [1, 2], char: 42, grow: 'こわれた', seals: null, gacha: 7, feats: { erise: 5 } }),
};
