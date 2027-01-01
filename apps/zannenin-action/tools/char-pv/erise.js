// エリセ・ヴーガの紹介PV（30秒）の台本。絵・声・曲は作者から届いた物だけを使い、声は作らない。作者名は出さない（クレジットは credits-export が何も出さないので、入れない）。
// 出だしはエリセだけ。ほかのキャラは、対決の1カットの夜桜はなびだけ。キャラ選びの画面は使わない。
// 演出はノーマル、コメントは配信風で撮る（2026-12-26 ユーザー指定）
// 曲：薄明Refrain（bgm.py assets/erise-live/refrain.mp3 176 1.3333 138-155,163-168）。小節2でサビに入り、14.25〜15 でドラムが止まり、21 で終わる
import { lv, drop, row, tap, calm } from './niku.js';
import { VEILS, veilAt } from '../../src/movie-veil.js';

const INK = '#1d1038', MI = ['#ffffff', '#c8fffb', '#2fd6cf'], PK = ['#ffffff', '#ffd3ec', '#ff6fc0'], WH = '#fff';
// 声の輪：輪が重なる拍に合わせて攻撃を押す（ゲームの技の見せ場。4拍とも PERFECT）
const BEATS = [0, 1, 2, 3].map((i) => 0.55 + i * 0.42); // src/specials.js の beatTime と同じ
const onBeat = (G, i) => { const t = G.P.spec === 'beam' ? G.P.specT : -1, hit = BEATS.some((b) => t >= b - 0.02 && t < b + 0.014); if (hit) G.kd('KeyX'); else G.ku('KeyX'); };
const LIVE = ['#1d1038', '#2fd6cf', '#8ffff2', '#ffffff', '#ff9fd6', '#ff6fc0'];
const MV = 'assets/entry/erise-short.mp4';
const FULL = [[0, 1, 640, 360]];
// 登場のムービー（1280×720・30コマ）。ゲームと同じ幕を重ねて、明滅を弱める（動画は変えない）
const movie = (g, P, sec, o = {}) => { P.cover(P.video('mv', sec), o); const a = veilAt(VEILS[MV], sec); if (a > 0) { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, 0, P.W, P.H); } };
// PVの幕（動画の秒）：コマ落ちをまねて測ると1秒に3回を超えた所（声の輪のあいだ・奥義がボスへ当たる所）へ重ねる。字より下、コメント欄より上。濃さは flash-scan.py --drop で決めた
const DIM = [{ from: 11.2, to: 12.25, a: 0.2, fade: 0.25 }, { from: 20.3, to: 21.4, a: 0.28, fade: 0.3 }];
// どのショットでも：連撃のことばは出さない（下の字と重なって読めないため）
const bare = (shots) => shots.map((s) => (s.game ? { ...s, game: { ...s.game, setup: (G) => { G.C.fx.comboWords = []; s.game.setup(G); } } } : s));

export default {
  char: 'erise', bpm: 176, bars: 22,
  imgs: { logo: '/assets/ui/logo-title.png', kv: '/assets/ui/erise/title-kv.jpg', clear: '/assets/ui/erise/result-clear.jpg', face: '/assets/ui/erise/cutin-pillar.jpg' },
  frames: { mv: { dir: '/imagegen/char-pv-out/work/fr-erise', n: 177, fps: 30 } },
  chat: {
    drop: ['画面まっしろ', '全部消えたｗ', 'ラーメンさがして', 'ぬるぬるしてきた', '曲かわった'],
    events: [[2, 'ultimate', 5, 1.1], [3.1, 'idle', 3, 1.1], [4, 'combobig', 3, 1.1], [5, 'kill', 3, 1], [6, 'combobig', 3, 1],
      [7.6, 'special', 7, 1.7], [9.6, 'pillar', 6, 1.2], [10.6, 'idle', 2, 0.6], [11.1, 'combobig', 3, 0.9], [15, 'ultimate', 7, 1.4], [16, 'bosskill', 6, 0.9], [18.1, 'clear', 4, 0.8]],
    shouts: [],
    hide: [[-2, 2.1], [6.95, 7.55], [8.95, 9.6], [11.95, 15], [16.95, 18.1], [18.95, 30]],
  },
  shots: bare([
    // 0〜2 つかみ：顔と名前 → 登場のムービー（客席へ耳をすまし、跳んで、着地）
    { id: 'a1', at: 0, len: 0.75, draw: (g, t, P) => { P.cover(P.imgs.face, { z: 1.12 - 0.1 * P.ease(t / 0.35) + 0.04 * t, fx: 0.5, fy: 0.12 }); } },
    { id: 'a2', at: 0.75, len: 1.25, uses: ['mv'], draw: (g, t, P) => movie(g, P, 4.17 + t, { z: 1.01 }) },
    // 2〜3 サビの頭で、奥義の爆発
    { id: 'b0', at: 2, len: 1, game: { flash: 0.4, level: lv('livehouse'), pre: 3.2, keys: [[-2.5, 'KeyB'], ...tap(0.35, 10, 0.1)],
      setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(18); },
      step: drop(-2.6, [...row('slime', [150, 300, -260, 420], 60), ...row('octo', [230, -180, 380], 60), ...row('jelly', [120, 330, -330], 60, 170), ...row('squid', [240, -200], 60, 260)]),
      cam: [[0, 1.3, 560, 395], [0.5, 1.12, 600, 380], [1.4, 1.05, 620, 370]] } },
    // 3〜7 どう戦う子か（文は、キャラ選びの紹介文から）
    { id: 'b1', at: 3, len: 1, game: { level: lv('livehouse'), pre: 1, setup: (G) => G.put(15), cam: [[0, 1.76, 520, 436], [1.37, 1.66, 520, 440]] } },
    { id: 'b2', at: 4, len: 1, game: { lead: 60, level: lv('shimokita'), pre: 0.6, keys: tap(-0.06, 15, 0.1),
      setup: (G) => G.put(16), step: drop(-0.3, [['octo', 130, 0, 130], ['slime', 220, 0, 130], ['slime', 170, 0, 130], ['octo', 250, 0, 130]]), cam: [[0, 1.5, 650, 424], [1.37, 1.28, 680, 404]] } },
    { id: 'b3', at: 5, len: 1, game: { level: lv('neosaitama'), pre: 0.6, keys: [[0.0, 'ArrowUp', 0.2], [0.03, 'KeyX'], [0.3, 'KeyZ', 0.25], [0.4, 'KeyX'], [0.6, 'KeyX'], [0.82, 'ArrowDown', 0.5], [0.92, 'KeyX', 0.03]],
      setup: (G) => G.put(16), step: drop(-0.3, [['octo', 110, 0, 130], ['slime', 180, 0, 130], ['slime', 330, 0, 20], ['octo', 420, 0, 20]]), cam: [[0, 1.35, 620, 410], [0.5, 1.12, 640, 352], [0.95, 1.16, 700, 398], [1.37, 1.18, 700, 400]] } },
    { id: 'b4', at: 6, len: 1, game: { level: lv('aquarium'), pre: 1.5, keys: [[-1.0, 'KeyC', 1.1], [0.2, 'KeyC', 0.62], [1.0, 'KeyC', 0.05]],
      setup: (G) => G.put(14), step: drop(-0.5, [...row('jelly', [330, 470], 16, 60), ...row('puffer', [420, 560], 16, 100), ...row('jelly', [400, 540, 620], 16, 190)]), cam: [[0, 1.3, 640, 410], [1.37, 1.12, 700, 385]] } },
    // 7〜10 必殺技2つ
    { id: 'c1', at: 7, len: 2, game: { lead: 40, flash: 0.15, level: lv('cathedral'), pre: 0.5, keys: [[0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.put(16); },
      skip: [[0.55, 20]],
      step: (t, G, i) => { drop(-0.2, [...row('slime', [200, 330, -190, 460], 260), ...row('octo', [270, -130, 400], 260), ...row('jelly', [240, 420, -240], 200, 130)])(t, G, i); onBeat(G, i); if (G.P.spec) G.P.gauge = 300; }, cam: [[0, 1, 640, 360], [0.72, 1, 640, 360], [1.0, 1.2, 690, 380], [2.73, 1.06, 720, 368]] } },
    { id: 'c2', at: 9, len: 1.5, game: { lead: 40, flash: 0.35, level: lv('shimokita'), pre: 0.5, keys: [[-0.02, 'ArrowUp', 0.3], [0, 'KeyV'], ...tap(1.25, 8, 0.1)], setup: (G) => { G.P.gauge = 100; G.put(16); },
      step: drop(-0.2, [...row('octo', [130, 230, -160, 330], 170), ...row('slime', [180, 290, -110], 150)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.25, 1.25, 740, 385], [2.05, 1.1, 740, 370]] } },
    // 10〜12 夜桜はなびと、対決
    { id: 'd1', at: 10.5, len: 0.5, game: { with: ['hanabi'], level: lv('neosaitama', { w: 40 }), pre: 1.2, setup: (G) => G.put(16), step: (t, G, i) => { if (i === -60) G.foes([['boss6', 270, 0, 900]]); calm(G); }, cam: [[0, 1.55, 700, 402], [0.7, 1.7, 700, 412]] } },
    { id: 'd2', at: 11, len: 1, game: { with: ['hanabi'], flash: 0.35, level: lv('neosaitama', { w: 40 }), pre: 1.2, keys: [[-0.1, 'ArrowRight', 0.5], [0.05, 'ShiftLeft'], ...tap(0.3, 14, 0.1)], setup: (G) => G.put(15), step: (t, G, i) => { if (i === -60) G.foes([['boss6', 330, 0, 900]]); calm(G); }, cam: [[0, 1.3, 700, 405], [1.37, 1.18, 720, 392]] } },
    // 12〜14 登場のムービーの前半で、ためる
    { id: 'e1', at: 12, len: 1, uses: ['mv'], draw: (g, t, P) => movie(g, P, 0.1 + t, { z: 1.01 }) },
    { id: 'e2', at: 13, len: 1, uses: ['mv'], draw: (g, t, P) => movie(g, P, 1.46 + t, { z: 1.01 }) },
    // 14〜17 ドラムが止まる所に奥義のカットイン、もどる所で爆発。後ろがライブ会場になったまま、とどめ
    { id: 'f1', at: 14, len: 3, game: { flash: 0.4, level: lv('livehouse', { w: 40 }), pre: 1.2, keys: [[-0.5, 'KeyB'], ...tap(1.75, 24, 0.09)], skip: [[1.12, 22], [1.75, 34]], setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(16); },
      step: (t, G, i) => { if (i === -60) G.foes([['boss', 330, 0, 2400]]); calm(G); if (i === 184 && G.W.boss) G.W.boss.hp = 5; }, cam: [[0, 1, 640, 360], [1.2, 1, 640, 360], [1.55, 1.22, 660, 400], [2.9, 1.1, 690, 380], [4.1, 1.02, 690, 364]] } },
    { id: 'g1', at: 17, len: 1, draw: (g, t, P) => { P.cover(P.imgs.clear, { z: 1.02 + 0.07 * t, fx: 0.6, fy: 0.2 }); P.motes(t, { cols: ['#8ffff2', '#ff9fd6', '#fff'], avoid: [960, 1920] });
      P.text('ステージ', { font: P.F.disp, x: 500, y: 480, size: 190, fill: MI, edge: INK, lw: 30, rim: WH, rimW: 9, rot: -0.05, k: t / 0.3 });
      P.text('クリア！', { font: P.F.disp, x: 530, y: 730, size: 220, fill: PK, edge: INK, lw: 34, rim: WH, rimW: 10, rot: -0.05, k: (t - 0.12) / 0.3 }); } },
    { id: 'g2', at: 18, len: 1, game: { level: lv('livehouse', { coins: [[18, 1, 12]] }), pre: 0.9, keys: [[-0.8, 'ArrowRight', 4], [0.35, 'ShiftLeft'], ...tap(0.72, 6, 0.1)], setup: (G) => G.put(10), step: drop(-0.6, row('slime', [800, 880], 20)), cam: [[0, 1.5, 690, 424], [1.37, 1.25, 710, 394]] } },
    { id: 'z1', at: 19, len: 3, draw: (g, t, P) => end(g, t, P) },
  ]),
  over(g, T, P) {
    const s = P.bar, at = (a) => (T - a) * s, dim = veilAt(DIM, T * s);
    if (dim > 0) { g.fillStyle = `rgba(0,0,0,${dim.toFixed(4)})`; g.fillRect(0, 0, P.W, P.H); }
    if (T < 2) {
      const t = at(0), sh = t < 0.5 ? Math.sin(t * 70) * 10 * (1 - t / 0.5) : 0, q = { edge: INK, rim: WH, rot: -0.03, k: 1, font: P.F.disp };
      P.text('エリセ・ヴーガ', { ...q, x: 650 + sh, y: 1025, size: 178, fill: MI, lw: 32, rimW: 10 });
      P.text('参戦！', { ...q, x: 1625 - sh, y: 1012, size: 180, fill: PK, lw: 32, rimW: 11, scale: 1 + 0.12 * P.clamp(1 - t / 0.25) });
    }
    const cap = (str, a, b, o = {}) => { if (T >= a && T < b) P.text(str, { x: 960, y: 985, size: 122, font: P.F.disp, fill: WH, edge: INK, lw: 27, from: 'left', k: at(a) / 0.28, ...o }); };
    cap('ライブ、開演！', 2, 3, { size: 150, fill: PK, from: 'pop' });
    cap('左利きのアイドル。', 3, 4, { fill: MI });
    cap('蹴りと、', 4, 5);
    cap('マイクの光刃で戦う。', 5, 6);
    cap('ためて放つ、5つの音符！', 6, 7, { fill: MI });
    cap('声の輪が、広がる！', 7.55, 8.3, { size: 132, fill: MI });
    cap('拍に乗れば、威力2倍！', 8.3, 9, { size: 132, fill: PK, from: 'pop' });
    cap('ここが、ステージ！', 9.7, 10.5, { size: 132, fill: PK });
    cap('夜桜はなびと、対決！', 10.5, 12, { x: 1300, size: 116, fill: PK });
    cap('ここからが、本番。', 12.6, 14, { size: 140 });
    cap('オン・ステージ！', 15.05, 16, { x: 1200, size: 140, fill: PK, from: 'pop', y: 965 });
    cap('歌って、駆けぬけろ！', 18, 19, { fill: MI });
    [7, 12, 17].forEach((a, i) => P.wipe((at(a) + 0.24) / 0.52, LIVE, i % 2 ? -1 : 1));
    for (const a of [0.75, 2, 3, 4, 5, 6, 9, 10.5, 11, 14, 18, 19]) if (at(a) >= 0 && at(a) < 0.17) P.flash(0.4 * (1 - at(a) / 0.17));
  },
  // erise_ultimate：奥義を押した瞬間にゲームが鳴らす声。押すのが撮り始めより前（助走の中）で入らないので、カットインの頭で鳴らす
  se: [{ at: 0, name: 'slam', vol: 0.7 }, { at: 2, name: 'ultimate', vol: 0.7 }, { at: 14, name: 'ultimate', vol: 0.8 }, { at: 14.1, name: 'erise_ultimate', vol: 1 }, { at: 17, name: 'rank', vol: 0.9 }, { at: 19, name: 'slam', vol: 0.9 }, { at: 21, name: 'special_hit', vol: 0.8 }],
};

function end(g, t, P) {
  P.cover(P.imgs.kv, { z: 1.02 + 0.015 * t, fx: 0.8, fy: 0.3 });
  const gr = g.createLinearGradient(0, 0, 1920, 0); gr.addColorStop(0, 'rgba(20,10,48,0.84)'); gr.addColorStop(0.5, 'rgba(20,10,48,0.58)'); gr.addColorStop(0.66, 'rgba(20,10,48,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080);
  P.motes(t, { n: 24, size: 11, cols: ['#8ffff2', '#ff9fd6', '#fff'], avoid: [1060, 1920] });
  const l = P.imgs.logo, k = P.ease(t / 0.3), hit = t > P.bar * 2 ? Math.max(0, 1 - (t - P.bar * 2) / 0.3) : 0, w = 900 * (1.25 - 0.25 * k) * (1 + hit * 0.06), h = w * l.height / l.width, X = 560;
  P.alpha(k, () => g.drawImage(l, X - w / 2, 245 - h / 2, w, h));
  P.text('エリセ・ヴーガ 参戦！', { x: X, y: 600, size: 92, font: P.F.disp, fill: MI, edge: INK, lw: 24, rim: WH, rimW: 7, rot: -0.02, k: (t - 0.1) / 0.3 });
  P.text('ブラウザですぐ遊べる', { x: 430, y: 758, size: 76, fill: WH, edge: INK, lw: 22, k: (t - 0.2) / 0.3 });
  P.text('無料', { x: 985, y: 776, size: 126, fill: PK, edge: INK, lw: 28, rim: WH, rimW: 8, rot: -0.08, scale: 1 + hit * 0.25, k: (t - 0.4) / 0.3 });
  const q = { x: X, font: P.F.body, fill: '#d9fffb', edge: INK, lw: 13, from: 'up', stagger: 0, k: (t - 0.45) / 0.3 };
  P.text('zanneninsan.github.io/', { ...q, y: 880, size: 54 });
  P.text('CharactorCameoPJ/zannenin/action/', { ...q, y: 952, size: 54 });
  P.text('ver 0.28.8', { ...q, x: 1880, y: 1050, size: 30, fill: WH, lw: 7, align: 'right' });
}
