// キャラ別の実績。2026-12-23 追加（ユーザー指定：プレイキャラごとに実績を別で用意し、ある程度たまったら色ちがいを解放する）。
// 名前・条件・数は、すべて仮。
//
// 称号（records.js の MEDALS）は記録ぜんたいのもの。こちらは、どのキャラで遊んだかを分けて数える。
// 中身はどのキャラも同じ一覧で、数え方だけがキャラ別。全体の達成率（records.js の completion）には入れない。そのキャラの達成率（charCompletion）には入れる。
// 数えるのは、ステージを終えたとき（records.js の recordClear・recordSurvival）。自作ステージは数えない。
//
// 記録の形：save.data.feats[キャラのID] = { st: { 終えた話のID: true }, kills, combo, boss, s, nd, hard, sp }
//   st 終えた話　kills 倒した敵の合計　combo 連撃の最高　boss 倒したボスの数
//   s ランクSを取った　nd 傷なしで話を終えた　hard 「むずかしい」以上で話を終えた　sp スペシャルステージで勝った
import { save } from './save.js';

// ものがたりの話のID。records.js が、読み込まれたときに setStories で渡す。first：第一章の話（「全話めぐり」）、all：全部の章の話。
// （ここで levels.js を読むと、level.js → characters.js → feats.js → levels.js → seals.js → level.js と輪になって、起動で落ちる。）
let FIRST = [], ALL = null; // ALL が届く前（この部品だけを読んだとき）は、ID の形で見分ける
export function setStories(first, all) { FIRST = [...first]; ALL = [...all]; }
const blank = () => ({ st: {}, kills: 0, combo: 0, boss: 0 });
const isStory = (id) => (ALL ? ALL.includes(id) : /^(c\d+)?s\d+$/.test(id));
const stories = (f, of = isStory) => Object.keys(f.st || {}).filter(of).length, inFirst = (id) => FIRST.includes(id);

// prog：進み [名前, いまの数, 要る数]。数で進む物だけに書く（真偽だけの物は、書かない）
export const FEATS = [
  { id: 'clear1', name: 'はじめの一話', desc: '話を1つ終える', prog: (f) => ['話', stories(f), 1], test: (f) => stories(f) >= 1 },
  { id: 'clear3', name: '三話めぐり', desc: 'ちがう話を3つ終える', prog: (f) => ['話', stories(f), 3], test: (f) => stories(f) >= 3 },
  { id: 'clear9', name: '九話めぐり', desc: 'ちがう話を9つ終える', prog: (f) => ['話', stories(f), 9], test: (f) => stories(f) >= 9 },
  { id: 'clearAll', name: '全話めぐり', desc: '第一章のすべての話を終える', prog: (f) => ['話', stories(f, inFirst), FIRST.length], test: (f) => f.all === true || (FIRST.length > 0 && stories(f, inFirst) >= FIRST.length) }, // all：いちど取ったら、話が増えても取れたまま
  { id: 'boss', name: '大物しとめ', desc: 'ボスを1体倒す', prog: (f) => ['ボス', f.boss || 0, 1], test: (f) => (f.boss || 0) >= 1 },
  { id: 'kills100', name: '百体', desc: '敵を合わせて100体倒す', prog: (f) => ['敵', f.kills || 0, 100], test: (f) => (f.kills || 0) >= 100 },
  { id: 'kills300', name: '三百体', desc: '敵を合わせて300体倒す', prog: (f) => ['敵', f.kills || 0, 300], test: (f) => (f.kills || 0) >= 300 },
  { id: 'combo30', name: '三十連', desc: '連撃を30までつなぐ', prog: (f) => ['連撃の最高', f.combo || 0, 30], test: (f) => (f.combo || 0) >= 30 },
  { id: 'rankS', name: '会心の出来', desc: 'どれかの話でランクS', test: (f) => f.s === true },
  { id: 'nodamage', name: '無傷', desc: '一度も傷を受けずに話を終える', test: (f) => f.nd === true },
  { id: 'hard', name: '苦行ごえ', desc: '「むずかしい」以上で話を終える', test: (f) => f.hard === true },
  { id: 'special', name: '対バン勝ち', desc: 'スペシャルステージで勝つ', test: (f) => f.sp === true },
];

// そのキャラの、実績の元になる数（まだ遊んでいなければ、空の形）
export function featData(charId, d = save.data) { return (d.feats && d.feats[charId]) || blank(); }
// 進み { name, now, max }（要る数で止める。取れた物は、いつも満ちている）。無ければ null
function progOf(x, f, have) {
  const [name, now, max] = x.prog ? x.prog(f) : [];
  return max ? { name, now: have ? max : Math.min(now, max), max } : null;
}
// 一覧（取れているかどうかと、進みつき）
export function featsOf(charId, d = save.data) {
  const f = featData(charId, d);
  return FEATS.map((x) => { const have = !!x.test(f); return { id: x.id, name: x.name, desc: x.desc, have, prog: progOf(x, f, have) }; });
}
export function featCount(charId, d = save.data) {
  const f = featData(charId, d);
  return FEATS.filter((x) => x.test(f)).length;
}
export const storiesDone = (charId, d = save.data) => stories(featData(charId, d));

// ステージを終えたときに呼ぶ。数を足し、新しく取れた実績を返す（保存は呼ぶ側）。
// stats：play/outcome.js の finish・finishSurvival が作るもの（kills・maxCombo・bosses・dmg・deaths・diff）。rank：その回のランク。
export function recordFeats(charId, stageId, stats, rank) {
  const d = save.data;
  if (!charId || !stats) return [];
  if (!d.feats) d.feats = {};
  const f = d.feats[charId] || (d.feats[charId] = blank());
  const before = new Set(FEATS.filter((x) => x.test(f)).map((x) => x.id));
  f.kills = (f.kills || 0) + Math.max(0, stats.kills | 0);
  f.combo = Math.max(f.combo || 0, stats.maxCombo | 0);
  f.boss = (f.boss || 0) + (Array.isArray(stats.bosses) ? stats.bosses.length : 0);
  if (isStory(stageId)) {
    f.st[stageId] = true;
    if (FIRST.length && stories(f, inFirst) >= FIRST.length) f.all = true;
    if (rank === 'S') f.s = true;
    if (stats.dmg <= 0 && stats.deaths <= 0) f.nd = true;
    if (stats.diff === 'hard' || stats.diff === 'lunatic') f.hard = true;
  }
  if (stageId === 'special1' || stageId === 'special2') f.sp = true;
  return FEATS.filter((x) => !before.has(x.id) && x.test(f)).map((x) => ({ id: x.id, name: x.name, desc: x.desc }));
}
