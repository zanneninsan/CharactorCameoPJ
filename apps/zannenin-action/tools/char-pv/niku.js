// 大鹿ニクの紹介PV（30秒）の台本。実在の作り手ご本人の姿なので、おとしめる見せ方・文をしない（docs/guests/niku.md）。
// 演出はノーマル、コメントは配信風で撮る（2026-12-26 ユーザー指定）
import { flat } from './flat.js';

export const INK = '#17122e', YE = ['#fffef0', '#ffe95a', '#f5b400'], BL = ['#ffffff', '#d3dbff', '#8099ff'];
export const GO = ['#17122e', '#3a3f86', '#6f8cff', '#ffffff', '#f2e030', '#f5b400'];
export const lv = (theme, o) => () => flat(theme, o);
export const drop = (t, list) => (now, G, i) => { if (i === Math.round(t * 60)) G.foes(list); };
export const row = (type, xs, hp, up = 0) => xs.map((x) => [type, x, up, hp]);
export const tap = (from, n, gap, c = 'KeyX') => Array.from({ length: n }, (_, i) => [from + i * gap, c, 0.04]);
export const calm = (G) => { G.W.bossBanner = 0; G.W.msg = null; G.W.lvToast = 0; if (G.W.boss) G.W.boss.veilCd = 9; };

export default {
  char: 'niku', bpm: 170, bars: 21.25,
  imgs: { logo: '/assets/ui/logo-title.png', clear: '/assets/ui/niku/result-clear.jpg', kv: '/assets/ui/niku/title-kv.jpg',
    c1: '/assets/ui/niku/cutin-special.jpg', c2: '/assets/ui/niku/cutin-ultimate.jpg', c3: '/assets/ui/niku/ending.jpg' },
  chat: {
    drop: ['毛穴まで見える', '圧がある', '全部おなじ顔', '合成かな？', '顔うごいてない'], // 見た目をからかうように読める文は、PVには出さない
    events: [[0, 'ultimate', 4, 0.9], [0.6, 'pillar', 2, 0.6], [1.3, 'combobig', 3, 0.8], [2.1, 'idle', 3, 1.2], [3, 'combo', 3, 1.1], [4, 'combobig', 3, 1.1], [5, 'kill', 3, 1.1],
      [6.4, 'special', 6, 1.7], [8.4, 'pillar', 6, 1.7], [10.4, 'tea', 6, 1.7], [12.6, 'boss', 3, 0.7], [13, 'ultimate', 6, 1.3], [14.1, 'bosskill', 6, 1], [15.2, 'idle', 4, 1.6], [16.4, 'combobig', 3, 1]],
    shouts: [[13.05, 'ｲｪ!!', '#f2e030']],
    hide: [[5.9, 6.68], [7.95, 8.68], [9.95, 10.68], [11.9, 12.75], [16.95, 30]],
  },
  shots: [
    // 0〜2 つかみ：奥義の爆発から始める
    { id: 'a1', at: 0, len: 0.5, game: { lead: 60, flash: 0.4, level: lv('harbor'), pre: 3.2, keys: [[-2.76, 'KeyB']],
      setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(18); },
      step: drop(-2.6, [...row('slime', [150, 300, -260, 420], 60), ...row('octo', [230, -180, 380], 60), ...row('jelly', [120, 330, -330], 60, 170), ...row('squid', [240, -200], 60, 260)]),
      cam: [[0, 1.45, 540, 400], [0.45, 1.2, 600, 385], [1.8, 1.1, 620, 372]] } },
    { id: 'a2', at: 0.5, len: 0.75, game: { lead: 60, flash: 0.45, level: lv('cathedral'), pre: 2.2, keys: [[-1.6, 'ArrowUp', 0.3], [-1.55, 'KeyV']],
      setup: (G) => { G.P.gauge = 300; G.put(16); }, step: drop(-1.7, [...row('slime', [120, 210, -130], 90), ...row('octo', [170, 250, -190], 90)]), cam: [[0, 1.3, 760, 420], [1.1, 1.15, 720, 400]] } },
    { id: 'a3', at: 1.25, len: 0.75, game: { lead: 60, level: lv('aquarium'), pre: 0.9, keys: tap(-0.62, 20, 0.1),
      setup: (G) => G.put(16), step: drop(-0.7, [['bigocto', 150, 0, 190], ['slime', 110, 0, 120], ['slime', 190, 0, 120]]), cam: [[0, 1.45, 680, 400], [0.7, 1.3, 700, 390]] } },
    // 2〜6 どんな人か
    { id: 'b1', at: 2, len: 1, game: { level: lv('shimokita', { coins: [[17, 1, 4], [22, 3, 4]] }), pre: 1, keys: [[-0.9, 'ArrowRight', 4], [0.55, 'KeyZ', 0.3]], setup: (G) => G.put(11), cam: [[0, 1.55, 520, 440], [1.4, 1.25, 600, 400]] } },
    { id: 'b2', at: 3, len: 1, game: { lead: 60, level: lv('harbor'), pre: 0.6, keys: tap(-0.06, 14, 0.1),
      setup: (G) => G.put(16), step: drop(-0.3, [['octo', 110, 0, 120], ['crab', 200, 0, 120], ['slime', 150, 0, 120], ['star', 90, 0, 120]]), cam: [[0, 1.5, 650, 420], [1.4, 1.3, 680, 400]] } },
    { id: 'b3', at: 4, len: 1, game: { level: lv('shimokita'), pre: 0.6, keys: [[0.0, 'ArrowUp', 0.2], [0.03, 'KeyX'], [0.32, 'KeyZ', 0.25], [0.44, 'KeyX'], [0.8, 'ArrowDown', 0.5], [0.88, 'KeyX', 0.03]],
      setup: (G) => G.put(16), step: drop(-0.3, [['octo', 100, 0, 110], ['slime', 170, 0, 110], ['slime', 330, 0, 20], ['octo', 420, 0, 20]]), cam: [[0, 1.4, 620, 420], [0.5, 1.15, 640, 330], [1.4, 1.2, 700, 400]] } },
    { id: 'b4', at: 5, len: 1, game: { level: lv('aquarium'), pre: 0.8, keys: tap(-0.5, 9, 0.24, 'KeyC'),
      setup: (G) => { G.P.ammo = 30; G.put(14); }, step: drop(-0.6, [...row('jelly', [330, 470], 16, 60), ...row('puffer', [420, 560], 16, 90), ...row('octo', [500, 610], 16)]), cam: [[0, 1.25, 640, 420], [1.4, 1.15, 700, 400]] } },
    // 6〜12 必殺技3つ
    { id: 'c1', at: 6, len: 2, game: { lead: 40, level: lv('shimokita'), pre: 0.5, keys: [[0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.put(15); },
      step: drop(-0.2, [...row('slime', [260, 380, 520], 60), ...row('jelly', [240, 420, 560], 60, 110), ...row('squid', [330, 500], 60, 200)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.25, 1.3, 690, 380], [2.8, 1.15, 760, 360]] } },
    { id: 'c2', at: 8, len: 2, game: { lead: 40, flash: 0.45, level: lv('cathedral'), pre: 0.5, keys: [[-0.02, 'ArrowUp', 0.3], [0, 'KeyV'], ...tap(1.5, 14, 0.1)], setup: (G) => { G.P.gauge = 100; G.put(15); },
      step: drop(-0.2, [...row('octo', [130, 230, -160], 170), ...row('slime', [180, 280, -110], 150)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.25, 1.4, 740, 400], [2.8, 1.2, 780, 380]] } },
    { id: 'c3', at: 10, len: 2, game: { level: lv('harbor'), pre: 0.5, keys: [[-0.02, 'ArrowDown', 0.3], [0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.P.hp = G.P.maxHp * 0.6; G.put(15); },
      step: drop(1.0, [...row('crab', [300, 420, 540], 26), ...row('flyfish', [330, 460], 20, 150), ...row('puffer', [400], 20, 60)]), cam: [[0, 1, 640, 360], [0.8, 1, 640, 360], [0.95, 1.9, 520, 420], [1.6, 1.8, 530, 420], [1.8, 1.15, 700, 390], [2.8, 1.1, 720, 390]] } },
    // 12〜15 奥義で、ボスを倒す
    { id: 'd1', at: 12, len: 2, game: { flash: 0.6, level: lv('shimokita', { w: 40 }), pre: 1.2, keys: [[-0.67, 'KeyB']], setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(16); },
      step: (t, G, i) => { if (i === -60) G.foes([['boss', 430, 0, 900]]); calm(G); }, cam: [[0, 1, 640, 360], [1.03, 1, 640, 360], [1.3, 1.2, 640, 380], [2.2, 1.02, 640, 360], [2.86, 1.1, 700, 370]] } },
    { id: 'd2', at: 14, len: 1, game: { flash: 0.4, level: lv('shimokita', { w: 40 }), pre: 1, keys: tap(-0.04, 4, 0.12), setup: (G) => { G.put(16); },
      step: (t, G, i) => { if (i === -40) G.foes([['boss', 215, 0, 20]]); calm(G); }, cam: [[0, 1.3, 700, 390], [1.43, 1.1, 700, 370]] } },
    // 15〜18 この人だけの物：絵のまん中で、ひとりだけ実写
    { id: 'e1', at: 15, len: 1, game: { level: lv('aquarium'), pre: 1.2, setup: (G) => G.put(15), step: drop(-0.9, [['slime', 210, 0, 300], ['puffer', 260, 150, 300]]), cam: [[0, 2.0, 620, 410], [1.42, 2.25, 610, 405]] } },
    { id: 'e2', at: 16, len: 1, game: { level: lv('harbor', { coins: [[17, 1, 6]] }), pre: 0.9, keys: [[-0.8, 'ArrowRight', 4], [0.7, 'KeyZ', 0.3]], setup: (G) => G.put(10), cam: [[0, 1.8, 690, 415], [1.42, 1.5, 710, 390]] } },
    { id: 'e3', at: 17, len: 1, draw: (g, t, P) => panels(g, t, P) },
    { id: 'f1', at: 18, len: 1, draw: (g, t, P) => {
      P.cover(P.imgs.clear, { z: 1.02 + 0.09 * t, fx: 0.5, fy: 0.3 });
      P.motes(t, { cols: ['#f2e030', '#fff'], avoid: [900, 1920] });
      P.text('創った。', { x: 480, y: 610, size: 230, font: P.F.pop, fill: YE, edge: INK, lw: 34, rim: '#fff', rimW: 10, rot: -0.05, k: t / 0.4 });
    } },
    { id: 'g1', at: 19, len: 2.25, draw: (g, t, P) => end(g, t, P) },
  ],
  over(g, T, P) {
    const s = P.bar, at = (a) => (T - a) * s;
    if (T < 2) {
      const t = at(0), sh = t < 0.5 ? Math.sin(t * 70) * 10 * (1 - t / 0.5) : 0, q = { edge: INK, rim: '#fff', rot: -0.03, k: 1 };
      P.text('参戦！', { ...q, x: 1560 - sh, y: 1005, size: 220, fill: BL, lw: 32, rimW: 10, scale: 1 + 0.12 * P.clamp(1 - t / 0.25) });
      P.text('大鹿ニク', { ...q, x: 670 + sh, y: 1030, size: 285, fill: YE, lw: 40, rimW: 12 });
    }
    const cap = (str, a, b, o = {}) => { if (T >= a && T < b) P.text(str, { x: 960, y: 985, size: 124, fill: '#fff', edge: INK, lw: 26, from: 'left', k: at(a) / 0.28, ...o }); };
    cap('ひとりだけ、実写。', 2, 3, { size: 140, fill: YE });
    cap('額で、たたく。', 3, 4);
    cap('打ち上げて、', 4, 4.55, { x: 700 });
    cap('更に下り坂！', 4.55, 5, { x: 1430, y: 470, size: 150, fill: YE, from: 'pop' });
    cap('企画書を、投げる。', 5, 6);
    cap('自分の写真を、配る！', 6.75, 8, { fill: YE });
    cap('フラッシュの嵐！', 8.75, 10, { size: 136, fill: YE });
    cap('おともが、代わりに働く。', 11.15, 12, { fill: YE });
    cap('任せて、創る。', 13.1, 14, { size: 150, fill: YE, y: 915 });
    cap('まわりは、イラスト。', 15.1, 16);
    cap('本人は、実写。', 16, 17, { size: 150, fill: YE, from: 'right' });
    [2, 6, 12, 15].forEach((a, i) => P.wipe((at(a) + 0.24) / 0.52, GO, i % 2 ? -1 : 1));
    for (const a of [3, 4, 5, 8, 10, 14, 16, 17, 18, 19]) if (at(a) >= 0 && at(a) < 0.17) P.flash(0.5 * (1 - at(a) / 0.17));
  },
  se: [{ at: 17, name: 'slam', vol: 0.6 }, { at: 18, name: 'rank', vol: 0.9 }, { at: 19, name: 'slam', vol: 0.9 }, { at: 20, name: 'special_hit', vol: 0.8 }],
};

// 配る・掲げる・手をふる、の絵を3枚、拍に合わせて並べる
function panels(g, t, P) {
  const w = 640, beat = P.bar / 4;
  g.fillStyle = INK; g.fillRect(0, 0, P.W, P.H);
  [['c1', 0.92], ['c2', 0.2], ['c3', 0.94]].forEach(([k, fx], i) => { const u = P.ease((t + 0.12 - i * beat / 2) / 0.2); if (u <= 0) return;
    P.cover(P.imgs[k], { box: [i * w + 5, (1 - u) * (i % 2 ? -1080 : 1080), w - 10, 1080], z: 1.02 + 0.06 * t, fx, fy: 0.3 }); });
}
export function end(g, t, P, ver = '0.21.1') {
  P.cover(P.imgs.kv, { z: 1.02 + 0.03 * t, fx: 0.8, fy: 0.1 });
  const gr = g.createLinearGradient(0, 0, 1920, 0); gr.addColorStop(0, 'rgba(16,10,40,0.82)'); gr.addColorStop(0.5, 'rgba(16,10,40,0.5)'); gr.addColorStop(0.64, 'rgba(16,10,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080);
  P.motes(t, { cols: ['#f2e030', '#8099ff', '#fff'], avoid: [1080, 1920] });
  const l = P.imgs.logo, k = P.ease(t / 0.3), hit = t > P.bar ? Math.max(0, 1 - (t - P.bar) / 0.3) : 0, w = 1060 * (1.25 - 0.25 * k) * (1 + hit * 0.06), h = w * l.height / l.width, X = 610;
  P.alpha(k, () => g.drawImage(l, X - w / 2, 310 - h / 2, w, h));
  P.text('ブラウザですぐ遊べる', { x: 475, y: 735, size: 84, fill: '#fff', edge: INK, lw: 24, k: (t - 0.15) / 0.3 });
  P.text('無料', { x: 1110, y: 757, size: 150, fill: YE, edge: INK, lw: 30, rim: '#fff', rimW: 9, rot: -0.08, scale: 1 + hit * 0.25, k: (t - 0.35) / 0.3 });
  const q = { x: X, font: P.F.body, fill: '#ffeeb0', edge: INK, lw: 14, from: 'up', stagger: 0, k: (t - 0.4) / 0.3 };
  P.text('zanneninsan.github.io/', { ...q, y: 865, size: 66 });
  P.text('CharactorCameoPJ/zannenin/action/', { ...q, y: 955, size: 66 });
  P.text(`ver ${ver}`, { x: 1880, y: 1050, size: 30, font: P.F.body, fill: '#fff', edge: INK, lw: 7, align: 'right', stagger: 0, k: (t - 0.45) / 0.3 });
}
