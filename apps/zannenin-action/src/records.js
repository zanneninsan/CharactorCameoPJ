// 評価（ランク）と称号。名前・条件・点の配分はすべて仮。
import { save, SKILLS } from './save.js';
import { STAGES } from './levels.js';
import { ENT_DEFS } from './level.js';

export const RANK_ORDER = ['C', 'B', 'A', 'S'];
export const RANK_COLOR = { S: '#ffd84a', A: '#ff7a6b', B: '#7ecbff', C: '#c9c2b0' };
export const rankValue = (r) => RANK_ORDER.indexOf(r);
export const betterRank = (a, b) => (rankValue(a) >= rankValue(b) ? a : b);

// めやすの時間（秒）。ステージの横幅と、ボスの数から決める。
export function parTime(level, bossCount = 0) {
  return Math.round(30 + level.w * 0.6 + bossCount * 45);
}

// 100点満点の内訳：受けた傷 40、やられた回数 20、最大連撃 20、時間 20。
export function rankOf(stats, maxHp) {
  const hurt = Math.max(0, Math.min(1, 1 - (stats.dmg / Math.max(1, maxHp)) / 1.2)) * 40;
  const lives = stats.deaths <= 0 ? 20 : (stats.deaths === 1 ? 8 : 0);
  const combo = Math.min(1, stats.maxCombo / 25) * 20;
  const par = Math.max(1, stats.par || 1);
  const time = Math.max(0, Math.min(1, 1 - (stats.time - par) / (par * 1.2))) * 20;
  const score = Math.round(hurt + lives + combo + time);
  const rank = score >= 88 ? 'S' : (score >= 70 ? 'A' : (score >= 50 ? 'B' : 'C'));
  return { rank, score, parts: { hurt: Math.round(hurt), lives, combo: Math.round(combo), time: Math.round(time) } };
}

const isStory = (id) => STAGES.some((s) => s.id === id); // うでだめし（rush など）は、話に数えない
const clearedCount = (d) => STAGES.filter((s) => d.cleared[s.id]).length;
const allStages = (d, f) => STAGES.every((s) => d.best[s.id] && f(d.best[s.id]));

// 金の印（かくし収集物）。話ごとに3つ、取った印はビットで持つ。
const bits3 = (v) => (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1);
export const SEAL_TOTAL = STAGES.length * 3;
export const sealsOf = (stageId, d = save.data) => bits3(d.seals[stageId] || 0);
export const sealCount = (d = save.data) => STAGES.reduce((n, s) => n + bits3(d.seals[s.id] || 0), 0);
// 図鑑に載せる敵（エディタの敵の一覧と同じ並び）。名前は、頭の「ボス：」と、うしろの説明を外して出す。
export const DEX = Object.keys(ENT_DEFS).filter((k) => ENT_DEFS[k].group === 'enemy').map((k) => ({
  id: k, name: ENT_DEFS[k].name.replace(/^ボス：/, '').replace(/（.*）$/, ''), sheet: ENT_DEFS[k].sheet, frame: ENT_DEFS[k].frame, boss: k.startsWith('boss'), big: k.startsWith('big'),
}));
export const dexCount = (d = save.data) => DEX.filter((e) => d.dex[e.id] > 0).length;

// 称号。test(d, c)：d は保存の中身、c は今回の結果（{ stats, rank, diff, char }。結果画面以外からは空）。
export const MEDALS = [
  { id: 'first', name: 'はじめの説法', desc: '話を1つ終える', test: (d) => clearedCount(d) >= 1 },
  { id: 'half', name: '道なかば', desc: '話を5つ終える', test: (d) => clearedCount(d) >= 5 },
  { id: 'all', name: '全話踏破', desc: 'すべての話を終える', test: (d) => clearedCount(d) >= STAGES.length },
  { id: 'boss', name: 'ぬるぬる鎮め', desc: '「大ぬるぬる」を倒す', test: (d, c) => !!(c.stats && c.stats.bosses.includes('boss')) },
  { id: 'boss2', name: 'ぬめぬめ鎮め', desc: '「大ぬめぬめ」を倒す', test: (d, c) => !!(c.stats && c.stats.bosses.includes('boss2')) },
  { id: 'boss3', name: 'はさみ鎮め', desc: '「大はさみ」を倒す', test: (d, c) => !!(c.stats && c.stats.bosses.includes('boss3')) },
  { id: 'boss4', name: '提灯鎮め', desc: '「大あんこう」を倒す', test: (d, c) => !!(c.stats && c.stats.bosses.includes('boss4')) },
  { id: 'rush', name: '連戦鎮め', desc: 'うでだめし「ボス連戦」を終える', test: (d) => !!d.best.rush },
  { id: 'daily', name: '日々の修行', desc: 'うでだめし「日替わりの道」を終える', test: (d) => !!d.best.daily },
  { id: 'wave10', name: '十波しのぎ', desc: '「生き残り戦」で第10波まで進む', test: (d) => !!(d.best.survival && d.best.survival.wave >= 10) },
  { id: 'wave20', name: '二十波しのぎ', desc: '「生き残り戦」で第20波まで進む', test: (d) => !!(d.best.survival && d.best.survival.wave >= 20) },
  { id: 'seal9', name: '印あつめ', desc: '金の印を9つ見つける', test: (d) => sealCount(d) >= 9 },
  { id: 'sealAll', name: '印の守り人', desc: 'すべての話で金の印をそろえる', test: (d) => sealCount(d) >= SEAL_TOTAL },
  { id: 'dexAll', name: '海のいきもの通', desc: '図鑑の敵をすべて倒す', test: (d) => dexCount(d) >= DEX.length },
  { id: 'rankS', name: '満足の極み', desc: 'どれかの話でランクS', test: (d) => STAGES.some((s) => d.best[s.id] && d.best[s.id].rank === 'S') },
  { id: 'allA', name: 'ゆるぎなき教え', desc: 'すべての話でランクA以上', test: (d) => allStages(d, (b) => rankValue(b.rank) >= rankValue('A')) },
  { id: 'allS', name: '満足教の開祖', desc: 'すべての話でランクS', test: (d) => allStages(d, (b) => b.rank === 'S') },
  { id: 'nodamage', name: '無傷の説法', desc: '一度も傷を受けずに話を終える', test: (d, c) => !!(c.stats && isStory(c.stageId) && c.stats.dmg <= 0 && c.stats.deaths <= 0) },
  { id: 'speed', name: '韋駄天', desc: 'めやすの時間の6割以内で話を終える', test: (d, c) => !!(c.stats && isStory(c.stageId) && c.stats.time <= c.stats.par * 0.6) },
  { id: 'combo30', name: '連撃三十', desc: '連撃を30までつなぐ', test: (d, c) => !!(c.stats && c.stats.maxCombo >= 30) },
  { id: 'combo60', name: '連撃六十', desc: '連撃を60までつなぐ', test: (d, c) => !!(c.stats && c.stats.maxCombo >= 60) },
  { id: 'kills100', name: '百体供養', desc: '敵を合わせて100体倒す', test: (d) => d.total.kills >= 100 },
  { id: 'kills500', name: '五百体供養', desc: '敵を合わせて500体倒す', test: (d) => d.total.kills >= 500 },
  { id: 'coins500', name: 'お布施あつめ', desc: '金貨を合わせて500枚ひろう', test: (d) => d.total.coins >= 500 },
  { id: 'skills', name: '免許皆伝', desc: '布教所の技と強化をすべて授かる', test: (d) => SKILLS.every((sk) => (d.skills[sk.id] || 0) >= sk.max) },
  { id: 'lv10', name: '修行の成果', desc: 'レベル10になる', test: (d) => d.lv >= 10 },
  { id: 'hard', name: '苦行', desc: '「むずかしい」で話を終える', test: (d) => STAGES.some((s) => d.best[s.id] && d.best[s.id].hard) },
  { id: 'hardAll', name: '大苦行', desc: '「むずかしい」ですべての話を終える', test: (d) => allStages(d, (b) => !!b.hard) },
];

// いまの記録で取れている称号を数え直し、新しく取れたものを返す。
export function checkMedals(ctx = {}) {
  const d = save.data, got = [];
  for (const m of MEDALS) {
    if (d.medals[m.id]) continue;
    let ok = false;
    try { ok = !!m.test(d, ctx); } catch { ok = false; }
    if (ok) { d.medals[m.id] = true; got.push(m); }
  }
  return got;
}
export const medalCount = () => MEDALS.filter((m) => save.data.medals[m.id]).length;

// ステージを終えたときの記録。ランクを決め、最高記録・合計・称号を更新する。結果画面へ渡す中身を返す。
export function recordClear(stageId, stats) {
  const d = save.data;
  const r = rankOf(stats, save.maxHp());
  const out = { rank: r.rank, score: r.score, parts: r.parts, newBest: false, newRank: false, medals: [] };
  // 自作ステージなどは、その場のランクだけ出して、記録・合計・称号には数えない
  if (!stageId) return out;
  d.total.kills += stats.kills; d.total.coins += stats.coins;
  {
    d.cleared[stageId] = true; d.total.clears += 1;
    // 日替わりの道：日付（種）が変わったら、前の日の記録は消して数え直す。終えた日数は合計に残す。
    const dailySeed = stageId === 'daily' && Number.isFinite(stats.seed) ? Math.floor(stats.seed) : null;
    if (dailySeed != null && !(d.best.daily && d.best.daily.seed === dailySeed)) { delete d.best.daily; d.total.daily = (d.total.daily || 0) + 1; }
    const b = d.best[stageId];
    const hard = stats.diff === 'hard';
    if (!b) { d.best[stageId] = { time: stats.time, maxCombo: stats.maxCombo, rank: r.rank, ...(hard ? { hard: true } : {}) }; out.newBest = true; out.newRank = true; }
    else {
      if (stats.time < b.time) { b.time = stats.time; out.newBest = true; }
      b.maxCombo = Math.max(b.maxCombo || 0, stats.maxCombo);
      if (!b.rank || rankValue(r.rank) > rankValue(b.rank)) { b.rank = r.rank; out.newRank = true; }
      if (hard) b.hard = true;
    }
    if (dailySeed != null) d.best.daily.seed = dailySeed;
  }
  out.medals = checkMedals({ stats, stageId, rank: r.rank }).map((m) => ({ id: m.id, name: m.name, desc: m.desc }));
  save.store();
  return out;
}

// 生き残り戦の記録。ランクは、進んだ波の数で決める（S：20、A：12、B：6）。
export function recordSurvival(stats) {
  const d = save.data, wv = stats.wave;
  const rank = wv >= 20 ? 'S' : (wv >= 12 ? 'A' : (wv >= 6 ? 'B' : 'C'));
  const out = { rank, score: wv, label: `第 ${wv} 波まで`, newBest: false, newRank: false, medals: [] };
  d.total.kills += stats.kills; d.total.coins += stats.coins;
  const b = d.best.survival;
  if (!b || wv > (b.wave || 0)) {
    out.newBest = true;
    d.best.survival = { time: stats.time, maxCombo: Math.max(stats.maxCombo, (b && b.maxCombo) || 0), rank, wave: wv };
  } else b.maxCombo = Math.max(b.maxCombo || 0, stats.maxCombo);
  out.medals = checkMedals({ stats }).map((m) => ({ id: m.id, name: m.name, desc: m.desc }));
  save.store();
  return out;
}
