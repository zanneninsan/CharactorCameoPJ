// 動画の上に重ねる、黒い半透明の幕（明滅が多い所だけ、明暗の差を縮める。動画のファイルは変えない）。2026-12-30 追加（ユーザー指定「再生のときに弱める」）。
// 効く所：登場のムービー（src/entry.js）・コレクションでの再生（src/gallery-movie.js）・対バンのMV（src/erise-live.js）・ガチャの演出（src/gacha-video.js）。動画のファイルごとに、ここへ足すだけで、流れる所の全部に効く。
//   from・to …… 幕を重ねる秒（入りと抜けの fade 秒を含む）。a …… いちばん濃い所の濃さ（0〜1）。fade …… 入りと抜けの秒数（短くすると、幕そのものが光の変わり目になる）
// 濃さは、測って決める：python tools/flash-scan.py assets/entry/<動画> --veil 1.0-2.8:0.3:0.3。書いたあとは python tools/flash-scan.py --check（README「動画の明滅」）
import { W, H } from './level.js';

export const VEILS = {
  // エリセ・ヴーガの登場のムービー：光の筋・ペンライト・カメラの動きで、画面の25%以上が1秒に5.5回明滅していた（めやすは3回まで）。幕を重ねて2.5回（途中のコマが落ちても3回まで）
  'assets/entry/erise-short.mp4': [{ from: 1.0, to: 2.8, a: 0.28, fade: 0.3 }, { from: 3.6, to: 5.4, a: 0.22, fade: 0.3 }],
  // ガチャの演出の、いちばん上の段：虹と稲妻で5回 → 2.5回。抜けは、カプセルが開く白い光の中（7.5〜7.8秒）。景品の画面へ替わる 7.833 秒には、幕が残らない
  'assets/gacha/gacha-r4.mp4': [{ from: 1.2, to: 3.0, a: 0.04, fade: 0.3 }, { from: 5.9, to: 7.8, a: 0.28, fade: 0.3 }],
  // 対バンのMV：速い切り替わりで4.5回 → 3回。近い区間は、幕の出入りが増えないように1つにつないだ（全体の約4分の1）
  'assets/erise-live/encore.mp4': [
    [11, 13.9, 0.1], [29.2, 34.2, 0.3], [58.8, 66.6, 0.28], [87.3, 91, 0.22], [111, 122, 0.26], [124.7, 127, 0.2], [137.2, 141.5, 0.28],
    [151.8, 160.6, 0.44], [162.4, 174.6, 0.46], [179.2, 189.6, 0.48], [201, 203.3, 0.1], [207.1, 209.9, 0.1], [224.9, 227.2, 0.14], [239.4, 242.9, 0.26],
  ].map(([from, to, a]) => ({ from, to, a, fade: 0.5 })),
};

const smooth = (k) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };
// 時刻 t（秒）での濃さ。区間が重なる所は、濃いほう
export const veilAt = (spans, t) => (spans || []).reduce((m, s) => Math.max(m, s.a * smooth(Math.min(t - s.from, s.to - t) / s.fade)), 0);
// 動画を描いた直後に呼ぶ。src：動画のファイル（VEILS の名前）、t：動画の時刻。
// 場所を省くと、画面いっぱい（縦の動画では、左右に敷いた同じ動画の上にも）。画面の一部に出す動画では、動画を描いた四角を渡す
export function drawVeil(g, src, t, x = 0, y = 0, w = W, h = H) {
  const a = veilAt(VEILS[src], t);
  if (a <= 0) return;
  g.fillStyle = `rgba(0,0,0,${a.toFixed(4)})`; g.fillRect(x, y, w, h);
}
