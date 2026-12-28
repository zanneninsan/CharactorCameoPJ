// 評価（ランク）と称号。名前・条件・点の配分はすべて仮。
import { save, SKILLS, growAll, skillIn, whole } from './save.js';
import { STAGES, stageLevel, dailySeed } from './levels.js';
import { ALL_STAGES, nextStory } from './chapters.js';
import { CHAPTER2 } from './chapter2.js';
import { ENT_DEFS } from './level.js';
import { recordFeats, featCount, setStories, FEATS } from './feats.js';
import { charById, colorsOf } from './characters.js';
import { HOUR } from './playtime.js';
import { goalDone } from './survival.js';

export const RANK_ORDER = ['C', 'B', 'A', 'S'];
export const RANK_COLOR = { S: '#ffd84a', A: '#ff7a6b', B: '#7ecbff', C: '#c9c2b0' };
export const rankValue = (r) => RANK_ORDER.indexOf(r);
export const betterRank = (a, b) => (rankValue(a) >= rankValue(b) ? a : b);

// めやすの時間（秒）。ステージの横幅と、ボスの数から決める。
export function parTime(level, bossCount = 0) {
  return Math.round(30 + level.w * 0.6 + bossCount * 45);
}

// ステージに置かれた敵の数（ボスが呼ぶ手下など、あとから出る敵は数えない）。
export const foeCount = (level) => level.ents.filter((e) => ENT_DEFS[e.t] && ENT_DEFS[e.t].group === 'enemy').length;

// 各項目の満点。
export const RANK_FULL = { hurt: 40, lives: 20, fight: 20, time: 20 };
export const COMBO_FULL = 25;
// 100点満点の内訳：受けた傷 40、やられた回数 20、戦い 20、時間 20。
// 戦い：最大連撃（25で満点）と、置かれた敵を倒した割合（すべて倒すと満点）の、高いほう。
//   連撃だけで決めていたころは、敵が少ない話や、強くなって敵が1〜2発で倒れる育ち方だと、連撃10（Sに要る点）に届く並びが無くて、
//   傷なし・やられなし・時間内でも S が取れなかった（2026-12-21、第八話で報告）。倒した割合は、育ち方や敵の並びに左右されない。
//   stats.foes が無い（古い呼び方）ときは、連撃だけで決める。敵が1体も置かれていないステージは満点。
export function rankOf(stats, maxHp) {
  const hurt = Math.max(0, Math.min(1, 1 - (stats.dmg / Math.max(1, maxHp)) / 1.2)) * RANK_FULL.hurt;
  const lives = stats.deaths <= 0 ? 20 : (stats.deaths === 1 ? 8 : 0);
  const comboK = Math.min(1, (stats.maxCombo || 0) / COMBO_FULL);
  const killK = !Number.isFinite(stats.foes) ? 0 : (stats.foes <= 0 ? 1 : Math.min(1, (stats.foeKills || 0) / stats.foes));
  const fight = Math.max(comboK, killK) * RANK_FULL.fight;
  const par = Math.max(1, stats.par || 1);
  const time = Math.max(0, Math.min(1, 1 - (stats.time - par) / (par * 1.2))) * RANK_FULL.time;
  const score = Math.round(hurt + lives + fight + time);
  const rank = score >= 88 ? 'S' : (score >= 70 ? 'A' : (score >= 50 ? 'B' : 'C'));
  return { rank, score, parts: { hurt: Math.round(hurt), lives, fight: Math.round(fight), time: Math.round(time) } };
}

// 「どれかの話で」「話を1つ・5つ」の称号と、画面に出す数は、全部の章の話（ALL_STAGES。chapters.js）。「すべての話」の称号は、章ごと（章を足しても、前の章の称号の条件は変えない）
const isStory = (id) => ALL_STAGES.some((s) => s.id === id); // うでだめし（rush など）は、話に数えない
const someStage = (d, f) => ALL_STAGES.some((s) => d.best[s.id] && f(d.best[s.id]));
const clearedCount = (d, list = ALL_STAGES) => list.filter((s) => d.cleared[s.id]).length;
const allStages = (d, f) => STAGES.every((s) => d.best[s.id] && f(d.best[s.id]));

// 金の印（かくし収集物）。話ごとに3つ、取った印はビットで持つ。キャラごとの物なので、d に記録そのものを渡すと、いま選んでいるキャラの数。全員の合わせは whole(記録) を渡す。
const bits3 = (v) => (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1);
export const SEAL_TOTAL = STAGES.length * 3; // 第一章の分（称号「印の守り人」と、第一章のエンディング）
export const storyTotal = () => ALL_STAGES.length, sealTotal = () => ALL_STAGES.length * 3; // 画面に出す分母
export const sealsOf = (stageId, d = save.data) => bits3(d.seals[stageId] || 0);
export const sealCount = (d = save.data, list = ALL_STAGES) => list.reduce((n, s) => n + bits3(d.seals[s.id] || 0), 0);
// 図鑑に載せる敵（エディタの敵の一覧と同じ並び）。名前は、頭の「ボス：」と、うしろの説明を外して出す。
export const DEX = Object.keys(ENT_DEFS).filter((k) => ENT_DEFS[k].group === 'enemy' && !ENT_DEFS[k].hidden).map((k) => ({
  id: k, name: ENT_DEFS[k].name.replace(/^ボス：/, '').replace(/（.*）$/, ''), sheet: ENT_DEFS[k].sheet, frame: ENT_DEFS[k].frame, boss: k.startsWith('boss'), big: k.startsWith('big'),
}));
export const dexCount = (d = save.data) => DEX.filter((e) => d.dex[e.id] > 0).length;
// 図鑑の説明（[動き, 対処]）。いまのゲームの中での動きを、そのまま書いたもの（設定ではない）。
export const DEX_NOTE = {
  slime: ['はねて近づく。近いと、低く速く飛びかかる。', 'はねたあとの着地をたたく。'],
  octo: ['歩いて近づき、ためてから前をなぐる。', 'ためを見たら下がるか、後ろへ回る。'],
  squid: ['離れて浮き、ねらってから墨を1発うつ。', '墨をよけて、跳んでたたくか、弾で落とす。'],
  snail: ['ゆっくりはう。殻にこもると軽い攻撃と弾をはじき、近いとトゲを出す。', '殻から出ている間をねらう。重い一撃と必殺技は通る。'],
  jelly: ['ふわふわ行き来する。近づくと光ってから、まわりへ放電する。', '光ったら離れる。放電が終わってからたたく。'],
  crab: ['正面からの軽い攻撃を、はさみで防ぐ。近づくと、ためてからはさむ。', '後ろへ回る。重い一撃と必殺技は防げない。'],
  puffer: ['近づくとふくらんで、8方向へトゲを飛ばす。ふくらんでいる間は攻撃が通らない。', 'トゲをよけて（たたいて落とせる）、しぼんだ所をねらう。'],
  eel: ['つぼの中にいる間は攻撃が通らない。近づくと伸びて、頭の高さをかむ。', 'しゃがめば当たらない。伸びきった所をねらう。'],
  flyfish: ['赤い線でねらってから、頭の高さをまっすぐ突っこむ。', 'しゃがむか、跳んでよける。'],
  turret: ['動かない。口を閉じている間は攻撃が通らない。開いて墨の弾を3発うつ。', '弾はたたいて落とせる。うったあと、口が開いている間をねらう。'],
  star: ['天井の裏で眠り、真下を通ると落ちてきて、転がって追う。', '転がりをよける。目を回してへたった所をたたく。'],
  urchin: ['とげを立ててはう間は、じかにたたくと、たたいた側が傷を受ける。', '弾か重い一撃で。とげを寝かせたひと休みは、何でも通る。'],
  seahorse: ['離れて浮き、頭の高さの水でっぽうと、三方向のしぶきを、かわるがわる撃つ。', '赤い線が出たら、しゃがむか跳ぶ。近づくと後ろへ逃げる。'],
  clione: ['こちらが見ている間は、顔をかくして固まる。背を向けると追ってくる。', 'ふりむけば、また固まる。'],
  bigslime: ['ぬるぬるスライムの大型。動きは同じで、体と体力が大きい。', 'はねたあとの着地をたたく。'],
  bigocto: ['タコ歩兵の大型。動きは同じで、体と体力が大きい。', 'ためを見たら下がるか、後ろへ回る。'],
  bigsnail: ['よろい貝の大型。動きは同じで、体と体力が大きい。', '殻から出ている間をねらう。重い一撃と必殺技は通る。'],
  boss: ['腕のたたきつけ、墨の連射、スライム呼びを使い分ける。', '体力が半分を切ると、間が短くなる。'],
  boss2: ['宙に浮いて、墨の弾をばらまく。', '体力が半分を切ると、間が短くなる。'],
  boss3: ['横歩きで間合いを取り、はさみのたたきつけ・泡・突進を順に使う。', 'たたきつけの間は向きを変えないので、後ろへ回れる。'],
  boss4: ['かみつき突進、提灯からの光の玉、明かりを消す、を順に使う。', '暗い間は、提灯と光の玉を目印によける。'],
};
// その敵が出る「ものがたり」の話（何話めか。1から）。はじめて聞かれたときに、全部の話を調べて覚える。
// list：章の話の並び（渡さなければ第一章）
const dexStages = new Map();
export function dexStagesOf(id, list = STAGES) {
  if (!dexStages.has(list)) {
    const at = {};
    list.forEach((s, i) => {
      const seen = new Set(stageLevel(s.id).ents.map((e) => e.t));
      for (const t of seen) (at[t] ??= []).push(i + 1);
    });
    dexStages.set(list, at);
  }
  return dexStages.get(list)[id] || [];
}

// 称号。test(d, c)：d は保存の中身（終えた話・成績は、全キャラを合わせた物。save.js の whole）、c は今回の結果（{ stats, rank, diff, char }。結果画面以外からは空）。
export const MEDALS = [
  { id: 'first', name: 'はじめの説法', desc: '話を1つ終える', test: (d) => clearedCount(d) >= 1 },
  { id: 'half', name: '道なかば', desc: '話を5つ終える', test: (d) => clearedCount(d) >= 5 },
  { id: 'all', name: '全話踏破', desc: '第一章のすべての話を終える', test: (d) => clearedCount(d, STAGES) >= STAGES.length },
  { id: 'boss', name: 'ぬるぬる鎮め', desc: '「大ぬるぬる」を倒す', test: (d, c) => !!(c.stats && c.stats.bosses.includes('boss')) },
  { id: 'boss2', name: 'ぬめぬめ鎮め', desc: '「大ぬめぬめ」を倒す', test: (d, c) => !!(c.stats && c.stats.bosses.includes('boss2')) },
  { id: 'boss3', name: 'はさみ鎮め', desc: '「大はさみ」を倒す', test: (d, c) => !!(c.stats && c.stats.bosses.includes('boss3')) },
  { id: 'boss4', name: '提灯鎮め', desc: '「大あんこう」を倒す', test: (d, c) => !!(c.stats && c.stats.bosses.includes('boss4')) },
  { id: 'boss7', name: '具にはしない', desc: '第十九話で「うーぱ」に勝つ', test: (d) => !!d.cleared.s19 },
  { id: 'special1', name: '対バン成立', desc: 'スペシャルステージで「エリセ・ヴーガ」に勝つ', test: (d) => !!d.best.special1 },
  { id: 'special2', name: '対あり', desc: 'スペシャルステージで「夜桜はなび」に勝つ', test: (d) => !!d.best.special2 },
  { id: 't1', name: '止まらない人', desc: 'からくりステージ「止まると落ちる」を終える', test: (d) => !!d.best.t1 },
  { id: 't2', name: '上へ下へ', desc: 'からくりステージ「上へ下への大さわぎ」を終える', test: (d) => !!d.best.t2 },
  { id: 't3', name: '帰れました', desc: 'からくりステージ「玉をあてるまで帰れません」を終える', test: (d) => !!d.best.t3 },
  { id: 'rush', name: '連戦鎮め', desc: 'うでだめし「ボス連戦」を終える', test: (d) => !!d.best.rush },
  { id: 'daily', name: '日々の修行', desc: 'うでだめし「日替わりの道」を終える', test: (d) => !!d.best.daily },
  { id: 'wave10', name: '十波しのぎ', desc: '「生き残り戦」で第10波まで進む', test: (d) => !!(d.best.survival && d.best.survival.wave >= 10) },
  { id: 'survive', name: '生き残り', desc: '「生き残り戦」でゴールする', test: (d) => goalDone(d) },
  { id: 'wave20', name: '二十波しのぎ', desc: '「生き残り戦」で第20波まで進む', test: (d) => !!(d.best.survival && d.best.survival.wave >= 20) },
  { id: 'seal9', name: '印あつめ', desc: '金の印を9つ見つける', test: (d) => sealCount(d) >= 9 },
  { id: 'sealAll', name: '印の守り人', desc: '第一章のすべての話で金の印をそろえる', test: (d) => sealCount(d, STAGES) >= SEAL_TOTAL },
  { id: 'dexAll', name: '海のいきもの通', desc: '図鑑の敵をすべて倒す', test: (d) => dexCount(d) >= DEX.length },
  { id: 'rankS', name: '満足の極み', desc: 'どれかの話でランクS', test: (d) => someStage(d, (b) => b.rank === 'S') },
  { id: 'allA', name: 'ゆるぎなき教え', desc: '第一章のすべての話でランクA以上', test: (d) => allStages(d, (b) => rankValue(b.rank) >= rankValue('A')) },
  { id: 'allS', name: '満足教の開祖', desc: '第一章のすべての話でランクS', test: (d) => allStages(d, (b) => b.rank === 'S') },
  { id: 'nodamage', name: '無傷の説法', desc: '一度も傷を受けずに話を終える', test: (d, c) => !!(c.stats && isStory(c.stageId) && c.stats.dmg <= 0 && c.stats.deaths <= 0) },
  { id: 'speed', name: '韋駄天', desc: 'めやすの時間の6割以内で話を終える', test: (d, c) => !!(c.stats && isStory(c.stageId) && c.stats.time <= c.stats.par * 0.6) },
  { id: 'combo30', name: '連撃三十', desc: '連撃を30までつなぐ', test: (d, c) => !!(c.stats && c.stats.maxCombo >= 30) },
  { id: 'combo60', name: '連撃六十', desc: '連撃を60までつなぐ', test: (d, c) => !!(c.stats && c.stats.maxCombo >= 60) },
  { id: 'kills100', name: '百体供養', desc: '敵を合わせて100体倒す', test: (d) => d.total.kills >= 100 },
  { id: 'kills500', name: '五百体供養', desc: '敵を合わせて500体倒す', test: (d) => d.total.kills >= 500 },
  { id: 'coins500', name: 'お布施あつめ', desc: '金貨を合わせて500枚ひろう', test: (d) => d.total.coins >= 500 },
  { id: 'skills', name: '免許皆伝', desc: '布教所の技と強化をすべて授かる', test: (d) => growAll(d).some((g) => SKILLS.every((sk) => skillIn(d, g, sk.id) >= sk.max)) },
  { id: 'lv10', name: '修行の成果', desc: 'レベル10になる', test: (d) => growAll(d).some((g) => g.lv >= 10) },
  // プレイ時間（全員で1つ。src/playtime.js）。名前と時間は仮。足し算で届くのは、つぎに称号を数えるとき（ステージを終えた・称号の画面を開いた など）
  { id: 'time1', name: '腰をすえて', desc: 'プレイ時間が、合わせて1時間になる', test: (d) => d.time.all >= HOUR },
  { id: 'time5', name: '入りびたり', desc: 'プレイ時間が、合わせて5時間になる', test: (d) => d.time.all >= 5 * HOUR },
  { id: 'time20', name: '住みこみ信者', desc: 'プレイ時間が、合わせて20時間になる', test: (d) => d.time.all >= 20 * HOUR },
  { id: 'hard', name: '苦行', desc: '「むずかしい」で話を終える', test: (d) => someStage(d, (b) => !!b.hard) },
  { id: 'hardAll', name: '大苦行', desc: '「むずかしい」で第一章のすべての話を終える', test: (d) => allStages(d, (b) => !!b.hard) },
  { id: 'luna', name: '荒行', desc: '「ルナティック」で話を終える', test: (d) => someStage(d, (b) => !!b.luna) },
  // 第二章（2026-12-28 追加。名前は仮）
  { id: 'c2all', name: '第二章踏破', desc: '第二章のすべての話を終える', test: (d) => clearedCount(d, CHAPTER2) >= CHAPTER2.length },
  { id: 'c2seal', name: '第二章の守り人', desc: '第二章のすべての話で金の印をそろえる', test: (d) => sealCount(d, CHAPTER2) >= CHAPTER2.length * 3 },
];

// いまの記録で取れている称号を数え直し、新しく取れたものを返す。
export function checkMedals(ctx = {}) {
  const d = save.data, all = whole(d), got = [];
  for (const m of MEDALS) {
    if (d.medals[m.id]) continue;
    let ok = false;
    try { ok = !!m.test(all, ctx); } catch { ok = false; }
    if (ok) { d.medals[m.id] = true; got.push(m); }
  }
  return got;
}
export const medalCount = () => MEDALS.filter((m) => save.data.medals[m.id]).length;

// 達成率（全体）。終えた話と金の印は、だれか1人でも終えて（取って）いれば数える。キャラを替えても変わらない。
// 終えた話・金の印・図鑑・称号を、どれも「1個」として数える（重みは仮）。pct は切り捨て（全部そろうまで 100 にならない）。
export function completion(d = save.data) {
  const any = whole(d);
  const got = clearedCount(any) + sealCount(any) + dexCount(d) + MEDALS.filter((m) => d.medals[m.id]).length;
  const all = storyTotal() + sealTotal() + DEX.length + MEDALS.length;
  return { got, all, pct: Math.floor((got / all) * 100) };
}
// 終えた話の数：全体（だれか1人でも）／そのキャラ
export const storiesWhole = (d = save.data) => clearedCount(whole(d));
export const storiesOf = (charId) => clearedCount(save.runOf(charId));
// そのキャラの達成率。キャラごとに数える物だけ（終えた話・金の印・実績）。どれも「1個」として数え、切り捨て（仮）
export function charCompletion(charId) {
  const got = storiesOf(charId) + sealCount(save.runOf(charId)) + featCount(charId), all = storyTotal() + sealTotal() + FEATS.length;
  return { got, all, pct: Math.floor((got / all) * 100) };
}
// うでだめしの一覧に添える文：いま選んでいるキャラの成績。無ければ、ほかのキャラのいちばん良い成績。どちらも無ければ ''
// make(b)：成績を文にする。ok(b)：数えてよい成績か（日替わりは、きょうの分だけ）
export function bestNote(id, make, ok = (b) => !!b) {
  const mine = save.data.best[id], all = whole(save.data).best[id];
  return ok(mine) ? make(mine) : (ok(all) ? `ほかのキャラで　${make(all)}` : '');
}
// 上の文が行に入りきらないときの、短い文（ほかのキャラの成績のときだけ。src/ui.js の subShort）
export const shortNote = (note) => (note.startsWith('ほかのキャラで') ? 'ほかで済' : '');
// つぎの目標（ホームに1つだけ出す文）。話は、いま選んでいるキャラでまだの物。そのあとは、全体でまだの物。上から順に、まだのものを1つ返す。today は、きょうの日替わりの種。
export function nextGoal(d = save.data, today = dailySeed()) {
  const s = nextStory(d);
  if (s) return `「${stageLevel(s.id).name}」を終える`;
  const all = whole(d);
  if (!(all.best.daily && all.best.daily.seed === today)) return 'きょうの「日替わりの道」を終える';
  if (sealCount(all) < sealTotal()) return `金の印を集める（あと${sealTotal() - sealCount(all)}個）`;
  if (dexCount(d) < DEX.length) return `図鑑をうめる（あと${DEX.length - dexCount(d)}種）`;
  if (!all.best.rush) return 'うでだめし「ボス連戦」を終える';
  if (!goalDone(all)) return 'うでだめし「生き残り戦」でゴールする';
  const left = MEDALS.filter((m) => !d.medals[m.id]).length;
  if (left) return `称号を集める（あと${left}個）`;
  return 'すべて達成！';
}

setStories(STAGES.map((s) => s.id), ALL_STAGES.map((s) => s.id));

// キャラ別の実績（src/feats.js）を数え、新しく取れた実績と、それで解放された色ちがいを out へ入れる。
function addFeats(out, stageId, stats, rank) {
  const c = charById(stats.char || save.data.char);
  const n0 = featCount(c.id);
  out.feats = recordFeats(c.id, stageId, stats, rank);
  const n1 = featCount(c.id);
  out.colors = colorsOf(c).filter((col) => n0 < col.need && n1 >= col.need).map((col) => ({ id: col.id, label: col.label, name: col.name }));
}

// ステージを終えたときの記録。ランクを決め、最高記録・合計・称号・キャラ別の実績を更新する。結果画面へ渡す中身を返す。
export function recordClear(stageId, stats) {
  const d = save.data;
  const r = rankOf(stats, save.maxHp());
  const out = { rank: r.rank, score: r.score, parts: r.parts, newBest: false, newRank: false, medals: [], feats: [], colors: [] };
  // 自作ステージなどは、その場のランクだけ出して、記録・合計・称号には数えない
  if (!stageId) return out;
  d.total.kills += stats.kills; d.total.coins += stats.coins;
  {
    d.cleared[stageId] = true; d.total.clears += 1;
    // 日替わりの道：日付（種）が変わったら、前の日の記録は消して数え直す。終えた日数は合計に残す。
    const dailySeed = stageId === 'daily' && Number.isFinite(stats.seed) ? Math.floor(stats.seed) : null;
    // （記録はキャラごと。日数は、同じ日に何人で終えても1日）
    if (dailySeed != null && !(d.best.daily && d.best.daily.seed === dailySeed)) {
      const today = whole(d).best.daily;
      delete d.best.daily;
      if (!(today && today.seed === dailySeed)) d.total.daily = (d.total.daily || 0) + 1;
    }
    const b = d.best[stageId];
    // ルナティックで終えた話は、「むずかしい」で終えた扱いにもする（上の難しさなので）
    const luna = stats.diff === 'lunatic';
    const hard = stats.diff === 'hard' || luna;
    if (!b) { d.best[stageId] = { time: stats.time, maxCombo: stats.maxCombo, rank: r.rank, ...(hard ? { hard: true } : {}), ...(luna ? { luna: true } : {}) }; out.newBest = true; out.newRank = true; }
    else {
      if (stats.time < b.time) { b.time = stats.time; out.newBest = true; }
      b.maxCombo = Math.max(b.maxCombo || 0, stats.maxCombo);
      if (!b.rank || rankValue(r.rank) > rankValue(b.rank)) { b.rank = r.rank; out.newRank = true; }
      if (hard) b.hard = true;
      if (luna) b.luna = true;
    }
    if (dailySeed != null) d.best.daily.seed = dailySeed;
  }
  out.medals = checkMedals({ stats, stageId, rank: r.rank }).map((m) => ({ id: m.id, name: m.name, desc: m.desc }));
  addFeats(out, stageId, stats, r.rank);
  save.store();
  return out;
}

// keep=false：その場のランクだけ出して、記録に残さない（デバッグ）。
// 生き残り戦の記録。ランクは、進んだ波の数で決める（S：20、A：12、B：6）。
// 呼ぶのは、やられたとき（1回）か、ゴールしたとき＋延長戦の終わり（2回）。kept：ゴールのときに残した分 { stats, rec }。
// 2回目は、増えた分だけを合計に足し、ゴールのときに取れた称号・実績も一緒に返す（結果の画面は1回なので）。
// ゴールの印は、終えた話と同じ cleared に入れる（記録の形は変わらない。古い版も、知らない名前の済を残す）。
export function recordSurvival(stats, keep = true, kept = null) {
  const d = save.data, wv = stats.wave;
  const rank = wv >= 20 ? 'S' : (wv >= 12 ? 'A' : (wv >= 6 ? 'B' : 'C'));
  const was = kept ? kept.rec : { newBest: false, newGoal: false, medals: [], feats: [], colors: [] };
  const out = { ...was, rank, score: wv, label: `第 ${wv} 波まで`, newRank: false };
  if (!keep) return out;
  const more = { ...stats, kills: stats.kills - (kept ? kept.stats.kills : 0), coins: stats.coins - (kept ? kept.stats.coins : 0) };
  d.total.kills += more.kills; d.total.coins += more.coins;
  if (stats.goal && !kept) { out.newGoal = !goalDone(d); d.cleared.survival = true; d.total.clears += 1; }
  const b = d.best.survival;
  if (!b || wv > (b.wave || 0)) {
    out.newBest = true;
    d.best.survival = { time: stats.time, maxCombo: Math.max(stats.maxCombo, (b && b.maxCombo) || 0), rank, wave: wv };
  } else b.maxCombo = Math.max(b.maxCombo || 0, stats.maxCombo);
  out.medals = [...was.medals, ...checkMedals({ stats }).map((m) => ({ id: m.id, name: m.name, desc: m.desc }))];
  addFeats(out, 'survival', more, rank);
  out.feats = [...was.feats, ...out.feats]; out.colors = [...was.colors, ...out.colors];
  save.store();
  return out;
}
