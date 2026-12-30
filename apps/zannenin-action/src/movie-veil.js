// 動画の上に重ねる、黒い半透明の幕（明滅が多い所だけ、明暗の差を縮める。動画のファイルは変えない）。2026-12-30 追加（ユーザー指定「再生のときに弱める」）。
// 効く所：登場のムービー（src/entry.js）と、コレクションでの再生（src/gallery-movie.js）。動画のファイルごとに、ここへ1行足すだけで両方に効く。
//   from・to …… 幕を重ねる秒（入りと抜けの fade 秒を含む）。a …… いちばん濃い所の濃さ（0〜1）。fade …… 入りと抜けの秒数（短くすると、幕そのものが光の変わり目になる）
// 濃さは、測って決める：python tools/flash-scan.py assets/entry/<動画> --veil 1.0-2.8:0.3:0.3。書いたあとは python tools/flash-scan.py --check（README「動画の明滅」）
import { W, H } from './level.js';

export const VEILS = {
  // エリセ・ヴーガの登場のムービー：光の筋・ペンライト・カメラの動きで、画面の25%以上が1秒に5.5回明滅していた（めやすは3回まで）。幕を重ねて2.5回（途中のコマが落ちても3回まで）
  'assets/entry/erise-short.mp4': [{ from: 1.0, to: 2.8, a: 0.28, fade: 0.3 }, { from: 3.6, to: 5.4, a: 0.22, fade: 0.3 }],
};

const smooth = (k) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };
// 時刻 t（秒）での濃さ。区間が重なる所は、濃いほう
export const veilAt = (spans, t) => (spans || []).reduce((m, s) => Math.max(m, s.a * smooth(Math.min(t - s.from, s.to - t) / s.fade)), 0);
// 動画を描いた直後に呼ぶ。画面いっぱいに重ねる（縦の動画では、左右に敷いた同じ動画の上にも）。src：動画のファイル（VEILS の名前）、t：動画の時刻
export function drawVeil(g, src, t) {
  const a = veilAt(VEILS[src], t);
  if (a <= 0) return;
  g.fillStyle = `rgba(0,0,0,${a.toFixed(4)})`; g.fillRect(0, 0, W, H);
}
