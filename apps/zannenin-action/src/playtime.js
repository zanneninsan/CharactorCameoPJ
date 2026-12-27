// プレイ時間（遊んだ時間の合計）。2026-12-27 ユーザー指定：「総プレイ時間も結構自分のトロフィーになる。称号とかの条件にもしたい」。README「プレイ時間」。
//
// 数える物：ゲームの画面が見えている間（題名・メニューも入れる。描く回ごとに、本当の時計で足す）。
//   AWAY_SEC のあいだ何も操作が無ければ、触るまで止める（開けっぱなしで増えないように。仮）。裏のタブは、描く回が来ないので数えない。
//   キャラごとの時間は、ステージを遊んでいる間だけ（ポーズ中は数えない）。だから、足しても合計にはならない。
// 記録の形：save.data.time = { all: 秒, by: { キャラのID: 秒 } }（src/save.js）。端数は、ここで持つ。
// 置く所：いつもの保存（save.store）のほかに、KEEP_SEC ごとと、画面が隠れるときに、時間だけの置き場へ書く（save.keepTime）。
//   store を呼ばないのは、遊んでいる途中の記録を書かないためと、1分ごとにクラウドへ送らないため。
import { save } from './save.js';

export const AWAY_SEC = 180, KEEP_SEC = 60; // どちらも仮
const JUMP = 1; // 1回に足す時間の上限（秒）。裏から戻った直後や、止まっていた間は数えない

let all = 0, by = 0, kept = 0;
export const playtime = {
  // 描く回ごとに。sec：前の回からの本当の時間、away：最後に触ってからの秒数、char：ステージを遊んでいるキャラのID（遊んでいなければ ''）
  step(sec, away, char = '') {
    if (!(sec > 0) || away >= AWAY_SEC) return;
    const s = Math.min(JUMP, sec), t = save.data.time;
    all += s; kept += s;
    if (all >= 1) { const n = Math.floor(all); t.all += n; all -= n; }
    if (char) { by += s; if (by >= 1) { const n = Math.floor(by); t.by[char] = (t.by[char] || 0) + n; by -= n; } }
    if (kept >= KEEP_SEC) this.keep();
  },
  // 前に書いてから増えていれば、書く
  keep() { if (kept < 1) return; kept = 0; save.keepTime(); },
};

export const HOUR = 3600;
// 画面に出す形：「12時間5分」。1時間までは「5分」
export function fmtPlay(sec) {
  const m = Math.floor(sec / 60), h = Math.floor(m / 60);
  return h ? `${h}時間${m % 60}分` : `${m}分`;
}
// 1回の記録の時間を画面に出す形：「1:05」（分:秒）
export function fmtTime(sec) { const s = Math.floor(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
