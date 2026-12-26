// バニラの紹介PV（30秒）の台本。画面に出す名前は「バニラ」だけ。作者名・原作の題名・リンクは出さない（docs/guests/vanilla.md）。
// 演出はノーマル、コメントは配信風で撮る（2026-12-26 ユーザー指定）
import { flat } from './flat.js';

const INK = '#3a1a2c', OR = ['#fff3cf', '#ffb347', '#ff7a1a'], PK = ['#ffffff', '#ffd9e6', '#ff9fc0'];
const RB = ['#ff5a6e', '#ff9a3c', '#ffd84a', '#6fdc7a', '#5cc8ff', '#b48cff'];
const FR = '/imagegen/char-pv-out/work/fr-vanilla';
const roof = (o) => () => flat('neosaitama', o), eve = (o) => () => flat('shimokita', o), sea = (o) => () => flat('harbor', o), hall = (o) => () => flat('cathedral', o);
// 決めた時刻（秒）に、敵を置く
const drop = (t, list) => (now, G, i) => { if (i === Math.round(t * 60)) G.foes(list); };
const row = (type, xs, hp, up = 0) => xs.map((x) => [type, x, up, hp]);

export default {
  char: 'vanilla', bpm: 168, bars: 21,
  imgs: { logo: '/assets/ui/logo-title.png', clear: '/assets/ui/vanilla/result-clear.jpg', kv: '/assets/ui/vanilla/title-kv.jpg' },
  frames: { mv: { dir: FR, n: 528, fps: 24 } },
  chat: {
    drop: ['長靴のうさぎも見て'], // 原作を思わせるので、PVには出さない
    events: [[0, 'ultimate', 4, 0.9], [0.9, 'pillar', 2, 0.6], [1.5, 'combobig', 3, 0.7], [2.1, 'idle', 3, 1.2], [3, 'combo', 4, 1.1], [4, 'combobig', 3, 1.1], [5, 'kill', 3, 1.1],
      [6.4, 'special', 6, 1.6], [8.4, 'pillar', 6, 1.6], [10.3, 'tea', 6, 1.5], [11.3, 'special', 3, 0.7], [12.6, 'boss', 3, 0.6], [13, 'ultimate', 6, 1.2], [14.1, 'bosskill', 6, 0.9]],
    shouts: [[13.05, 'お届け!!', '#ff9a3c']],
    hide: [[5.9, 6.68], [7.95, 8.68], [9.95, 10.58], [11.9, 12.75], [14.9, 30]],
  },
  shots: [
    // 0〜1 つかみ：奥義の爆発から始める
    { id: 'a1', at: 0, len: 0.75, game: { lead: 110, flash: 0.45, level: roof(), pre: 3.2, keys: [[-2.52, 'KeyB']],
      setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(18); },
      step: drop(-2.6, [...row('slime', [150, 300, -260, 420], 60), ...row('octo', [230, -180, 380], 60), ...row('jelly', [120, 330, -330], 60, 170), ...row('squid', [240, -200], 60, 260)]),
      cam: [[0, 1.45, 540, 400], [0.45, 1.15, 600, 385], [1.8, 1.05, 620, 372]] } },
    { id: 'a2', at: 0.75, len: 0.75, game: { level: eve(), pre: 2, keys: [[-1.5, 'ArrowUp', 0.3], [-1.45, 'KeyV']],
      setup: (G) => { G.P.gauge = 300; G.put(16); }, step: drop(-1.6, [...row('slime', [220, 330, 450], 30), ...row('octo', [280, 390], 30)]), cam: [[0, 1.25, 760, 420], [1.1, 1.1, 720, 400]] } },
    { id: 'a3', at: 1.5, len: 0.5, game: { lead: 110, level: hall(), pre: 0.9, keys: Array.from({ length: 16 }, (_, i) => [-0.62 + i * 0.1, 'KeyX', 0.04]),
      setup: (G) => G.put(16), step: drop(-0.7, [['bigocto', 130, 0, 150], ['slime', 90, 0, 90], ['slime', 170, 0, 90]]), cam: [[0, 1.5, 680, 400], [0.7, 1.3, 700, 390]] } },
    // 2〜5 どんな子か
    { id: 'b1', at: 2, len: 1, game: { level: () => flat('aquarium', { plats: [[22, 3, 4], [28, 5, 5]], coins: [[19, 1, 3], [22, 4, 4], [28, 6, 5]] }), pre: 1,
      keys: [[-0.9, 'ArrowRight', 4], [0.1, 'KeyZ', 0.3], [0.62, 'KeyZ', 0.3], [1.15, 'ShiftLeft']], setup: (G) => G.put(12), cam: [[0, 1.45, 520, 430], [1.4, 1.2, 600, 380]] } },
    { id: 'b2', at: 3, len: 1, game: { lead: 110, level: eve(), pre: 0.6, keys: Array.from({ length: 14 }, (_, i) => [-0.06 + i * 0.1, 'KeyX', 0.04]),
      setup: (G) => G.put(16), step: drop(-0.3, [['octo', 100, 0, 110], ['octo', 190, 0, 110], ['slime', 140, 0, 110], ['slime', 80, 0, 110]]), cam: [[0, 1.6, 650, 420], [1.4, 1.35, 680, 400]] } },
    { id: 'b3', at: 4, len: 1, game: { level: sea(), pre: 0.6, keys: [[0.0, 'ArrowUp', 0.2], [0.03, 'KeyX'], [0.3, 'KeyZ', 0.25], [0.42, 'KeyX'], [0.78, 'ArrowDown', 0.5], [0.86, 'KeyX', 0.03]],
      setup: (G) => G.put(16), step: drop(-0.3, [['crab', 80, 0, 90], ['crab', 170, 0, 90], ['star', 330, 0, 20], ['crab', 420, 0, 20]]), cam: [[0, 1.45, 620, 420], [0.5, 1.2, 640, 330], [1.4, 1.25, 700, 400]] } },
    { id: 'b4', at: 5, len: 1, game: { level: roof(), pre: 0.8, keys: Array.from({ length: 9 }, (_, i) => [-0.5 + i * 0.27, 'KeyC']),
      setup: (G) => G.put(14), step: drop(-0.6, [...row('jelly', [330, 470], 16, 60), ...row('squid', [420, 560], 16, 90), ...row('octo', [500, 610], 16)]), cam: [[0, 1.2, 640, 420], [1.4, 1.1, 700, 400]] } },
    // 6〜11 必殺技3つ
    { id: 'c1', at: 6, len: 2, game: { lead: 110, level: hall(), pre: 0.5, keys: [[0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.put(15); },
      step: drop(-0.2, [...row('slime', [260, 380, 520], 40), ...row('jelly', [240, 420, 560], 40, 110), ...row('squid', [330, 500], 40, 200)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.25, 1.3, 690, 380], [2.8, 1.15, 760, 360]] } },
    { id: 'c2', at: 8, len: 2, game: { lead: 110, level: eve(), pre: 0.5, keys: [[-0.02, 'ArrowUp', 0.3], [0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.put(15); },
      step: drop(-0.2, [...row('octo', [250, 360, 470, 580], 40), ...row('slime', [300, 420, 540], 40)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.25, 1.35, 740, 390], [2.8, 1.15, 780, 360]] } },
    { id: 'c3', at: 10, len: 2, game: { level: sea(), pre: 0.5, keys: [[-0.02, 'ArrowDown', 0.3], [0, 'KeyV'], ...Array.from({ length: 6 }, (_, i) => [1.5 + i * 0.22, 'KeyC'])], setup: (G) => { G.P.gauge = 100; G.P.hp = G.P.maxHp * 0.6; G.put(15); },
      step: drop(1.0, [...row('crab', [420, 560], 40), ...row('flyfish', [430, 560], 20, 150), ...row('puffer', [500], 20, 60)]), cam: [[0, 1, 640, 360], [0.8, 1, 640, 360], [0.95, 2.1, 520, 430], [1.6, 2.0, 530, 430], [1.8, 1.15, 700, 390], [2.8, 1.1, 720, 390]] } },
    // 12〜14 奥義で、ボスを倒す
    { id: 'd1', at: 12, len: 2, game: { flash: 0.7, level: roof({ w: 40 }), pre: 1.2, keys: [[-0.67, 'KeyB']], setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(16); },
      step: (t, G, i) => { if (i === -60) G.foes([['boss', 430, 0, 900]]); G.W.bossBanner = 0; G.W.msg = null; if (G.W.boss) G.W.boss.veilCd = 9; }, cam: [[0, 1, 640, 360], [1.03, 1, 640, 360], [1.3, 1.2, 640, 380], [2.2, 1.02, 640, 360], [2.86, 1.1, 700, 370]] } },
    { id: 'd2', at: 14, len: 1, game: { flash: 0.4, level: roof({ w: 40 }), pre: 1, keys: [[-0.02, 'KeyX']], setup: (G) => { G.put(16); },
      step: (t, G, i) => { if (i === -40) G.foes([['boss', 230, 0, 20]]); G.W.bossBanner = 0; G.W.msg = null; if (G.W.boss) G.W.boss.veilCd = 9; }, cam: [[0, 1.35, 700, 390], [1.43, 1.1, 700, 370]] } },
    // 15〜17 登場ムービー
    { id: 'e1', at: 15, len: 1.5, uses: ['mv'], draw: (g, t, P) => movie(g, t, P, 5.6) },
    { id: 'e2', at: 16.5, len: 1.5, uses: ['mv'], draw: (g, t, P) => three(g, t, P) },
    // 18 クリアの絵
    { id: 'f1', at: 18, len: 1, draw: (g, t, P) => {
      P.cover(P.imgs.clear, { z: 1.02 + 0.09 * t, fx: 0.5, fy: 0.35 });
      P.motes(t, { cols: RB, avoid: [930, 1720] });
      P.text('配達完了！', { x: 590, y: 560, size: 192, font: P.F.pop, fill: OR, edge: INK, lw: 30, rim: '#fff', rimW: 9, rot: -0.06, k: t / 0.4 });
    } },
    // 19〜20 しめ
    { id: 'g1', at: 19, len: 2, draw: (g, t, P) => end(g, t, P) },
  ],
  over(g, T, P) {
    const s = P.bar, at = (a) => (T - a) * s; // 小節 a からの秒
    // つかみの名前
    if (T < 2) {
      const t = at(0), k = 1, sh = t < 0.5 ? Math.sin(t * 70) * 10 * (1 - t / 0.5) : 0;
      const q = { y: 1010, edge: INK, rim: '#fff', rot: -0.03, stagger: 0.25 };
      P.text('参戦！', { ...q, x: 1440 - sh, size: 250, fill: PK, lw: 36, rimW: 11, k: 1, scale: 1 + 0.12 * P.clamp(1 - t / 0.25) });
      P.text('バニラ', { ...q, x: 640 + sh, y: 1030, size: 330, fill: OR, lw: 44, rimW: 13, k });
    }
    const cap = (str, a, b, o = {}) => { if (T >= a && T < b) P.text(str, { x: 960, y: 985, size: 116, fill: '#fff', edge: INK, lw: 26, from: 'left', k: at(a) / 0.28, ...o }); };
    cap('小柄で身軽な配達屋。', 2, 3);
    cap('人参バットと', 3, 4.0);
    cap('ミサイルで戦う。', 5, 6);
    cap('打ち上げて、', 4, 4.55, { x: 700 });
    cap('急降下！', 4.55, 5, { x: 1490, y: 470, size: 170, fill: OR, from: 'pop' });
    cap('追いかけるミサイル！', 6.75, 8, { fill: OR });
    cap('空からの爆撃！', 8.75, 10, { fill: OR });
    cap('ミサイルが3方向に！', 11.15, 12, { fill: OR });
    cap('空いっぱい、お届け！', 13.1, 14, { fill: OR, y: 915 });
    // 切り替え
    for (const a of [2, 6, 12, 15]) P.wipe((T - a + 0.16) / 0.36, RB, a % 4 ? 1 : -1);
    for (const a of [3, 4, 5, 8, 10, 18, 19]) if (T >= a && T < a + 0.12) P.flash(0.55 * (1 - (T - a) / 0.12));
  },
  se: [{ at: 18, name: 'rank', vol: 0.9 }, { at: 19, name: 'slam', vol: 0.9 }, { at: 20, name: 'special_hit', vol: 0.8 }],
};

function movie(g, t, P, from) {
  const im = P.video('mv', from + t);
  g.save(); g.filter = 'blur(26px) brightness(0.8)'; P.cover(im, { z: 1.15 }); g.restore();
  P.cover(im, { box: [555, 0, 810, 1080] });
  P.text('登場', { x: 290, y: 520, size: 190, fill: OR, edge: INK, lw: 30, rim: '#fff', rimW: 8, k: t / 0.3 });
  P.text('ムービー', { x: 1635, y: 640, size: 126, fill: PK, edge: INK, lw: 24, rim: '#fff', rimW: 7, k: (t - 0.12) / 0.3 });
}
function three(g, t, P) {
  const cuts = [8.2, 11.5, 14.5], w = 640, beat = P.bar / 4;
  g.save(); g.filter = 'blur(26px) brightness(0.8)'; P.cover(P.video('mv', 7.6 + t), { z: 1.15 }); g.restore();
  cuts.forEach((c, i) => { const u = P.ease((t + 0.12 - i * beat / 2) / 0.2); if (u <= 0) return;
    const y = (1 - u) * (i % 2 ? -1080 : 1080);
    P.cover(P.video('mv', c + t), { box: [i * w + 5, y, w - 10, 1080], z: 1.02 }); });
}
function end(g, t, P) {
  const im = P.imgs.kv; P.cover(im, { z: 1.03 + 0.04 * t, fx: 0.7, fy: 0.2 });
  const gr = g.createLinearGradient(0, 0, 1920, 0); gr.addColorStop(0, 'rgba(30,10,40,0.82)'); gr.addColorStop(0.6, 'rgba(30,10,40,0.6)'); gr.addColorStop(0.78, 'rgba(30,10,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080);
  P.motes(t, { cols: RB, avoid: [1190, 1860] });
  const l = P.imgs.logo, k = P.ease(t / 0.3), hit = t > P.bar ? Math.max(0, 1 - (t - P.bar) / 0.3) : 0, w = 1120 * (1.25 - 0.25 * k) * (1 + hit * 0.06), h = w * l.height / l.width, X = 640;
  P.alpha(k, () => g.drawImage(l, X - w / 2, 320 - h / 2, w, h));
  P.text('ブラウザですぐ遊べる', { x: X, y: 735, size: 102, fill: '#fff', edge: INK, lw: 24, k: (t - 0.15) / 0.3 });
  P.text('無料', { x: 1345, y: 770, size: 180, fill: OR, edge: INK, lw: 30, rim: '#fff', rimW: 9, rot: -0.08, scale: 1 + hit * 0.25, k: (t - 0.35) / 0.3 });
  const u = { x: X, font: P.F.body, fill: '#ffe9a8', edge: INK, lw: 14, from: 'up', stagger: 0, k: (t - 0.4) / 0.3 };
  P.text('zanneninsan.github.io/', { ...u, y: 865, size: 66 });
  P.text('CharactorCameoPJ/zannenin/action/', { ...u, y: 955, size: 66 });
  P.text('ver 0.21.0', { x: 1880, y: 1050, size: 30, font: P.F.body, fill: '#fff', edge: INK, lw: 7, align: 'right', stagger: 0, k: (t - 0.45) / 0.3 });
}
