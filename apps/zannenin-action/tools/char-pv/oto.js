// 静見おと（ぬい＆いるか）の紹介PV（30秒）の台本。ぬいは無言・無表情（台詞を付けない）。作者名・「非公式」は書かない（docs/guests/oto.md）。
// 演出はノーマル、コメントは配信風で撮る（2026-12-26 ユーザー指定）
import { flat } from './flat.js';

const INK = '#0b2350', AQ = ['#ffffff', '#a8f1ff', '#35bff5'], RD = ['#ffffff', '#ffc4d0', '#ff5a78'], VI = ['#ffffff', '#dccbff', '#9a7bff'];
const SEA = ['#0a4fb0', '#1a86e0', '#35bff5', '#8ff0ff', '#ffffff', '#ff5a78'];
const lv = (theme, o) => () => flat(theme, o);
const drop = (t, list) => (now, G, i) => { if (i === Math.round(t * 60)) G.foes(list); };
const row = (type, xs, hp, up = 0) => xs.map((x) => [type, x, up, hp]);
const u = (n) => [`oto/${n}`, `assets/ui/oto/${n}.webp`];
const RIDE = ['r0', 'r1', 'w2', 'bus', 'friends'].map(u);
const calm = (G) => { G.W.bossBanner = 0; G.W.msg = null; G.W.lvToast = 0; if (G.W.boss) G.W.boss.veilCd = 9; };

export default {
  char: 'oto', bpm: 148, bars: 18.5,
  imgs: { logo: '/assets/ui/logo-title.png', clear: '/assets/ui/oto/result-clear.jpg', kv: '/assets/ui/oto/title-kv.jpg' },
  chat: {
    drop: [],
    events: [[0, 'ultimate', 4, 1], [0.8, 'pillar', 3, 0.7], [1.6, 'idle', 3, 1.3], [2.5, 'combobig', 3, 1.2], [3.5, 'kill', 4, 1.3], [4.5, 'combobig', 4, 1.3],
      [5.9, 'special', 5, 1.4], [7.4, 'pillar', 5, 1.2], [8.6, 'tea', 5, 1.4], [10.9, 'ultimate', 5, 1.2], [11.5, 'boss', 4, 1], [12.4, 'bosskill', 6, 1.3], [13.6, 'idle', 3, 0.9], [14.3, 'combobig', 3, 1], [15, 'kill', 3, 0.9]],
    shouts: [[10.6, '出発！', '#67e3ff']],
    hide: [[-2, 0.62], [5.4, 6.05], [6.95, 7.6], [8.2, 8.75], [9.4, 11.15], [15.7, 30]],
  },
  shots: [
    // 0〜1.5 つかみ：くじらの奥義から
    { id: 'a1', at: 0, len: 0.75, game: { flash: 0.4, load: RIDE, level: lv('aquarium'), pre: 3.2, keys: [[-2.28, 'KeyB']],
      setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(18); },
      step: (t, G, i) => { // 白クジラバスの回にする（ふだんは、くじ引き）
        if (i === -140) { G.rnd = G.w.Math.random; G.w.Math.random = () => 0.01; } if (i === -133) G.w.Math.random = G.rnd;
        drop(-2.4, [...row('jelly', [150, 330, -240], 60, 150), ...row('puffer', [260, 420, -150], 60, 90), ...row('crab', [200, 380], 60)])(t, G, i); },
      cam: [[0, 1, 640, 360]] } },
    { id: 'a2', at: 0.75, len: 0.75, game: { flash: 0.4, level: lv('harbor'), pre: 2, keys: [[-1.35, 'ArrowUp', 0.3], [-1.32, 'KeyV']],
      setup: (G) => { G.P.gauge = 300; G.put(16); }, step: drop(-1.5, [...row('crab', [150, 300], 70), ...row('octo', [220, 380, -140], 70)]), cam: [[0, 1.2, 700, 400], [1.2, 1.05, 680, 370]] } },
    // 1.5〜5.5 どんな子か
    { id: 'b1', at: 1.5, len: 1, game: { level: lv('shimokita', { coins: [[16, 1, 4], [23, 3, 4]] }), pre: 1, keys: [[-0.9, 'ArrowRight', 4], [0.45, 'KeyZ', 0.3]], setup: (G) => G.put(10), cam: [[0, 1.7, 520, 450], [1.6, 1.3, 600, 420]] } },
    { id: 'b2', at: 2.5, len: 1, game: { level: lv('harbor'), pre: 0.6, keys: Array.from({ length: 16 }, (_, i) => [-0.04 + i * 0.1, 'KeyX', 0.04]),
      setup: (G) => G.put(15), step: drop(-0.3, [['octo', 170, 0, 110], ['crab', 240, 0, 110], ['slime', 130, 0, 110]]), cam: [[0, 1.55, 640, 420], [1.6, 1.3, 680, 400]] } },
    { id: 'b3', at: 3.5, len: 1, game: { level: lv('neosaitama'), pre: 0.6, keys: [[0, 'KeyZ', 0.3], [0.3, 'ArrowRight', 1.3], [0.3, 'ArrowUp', 1.3], [0.34, 'KeyX', 0.04], [0.66, 'KeyX', 0.04], [0.98, 'KeyX', 0.04], [1.25, 'KeyX', 0.04]],
      setup: (G) => G.put(14), step: drop(-0.4, [...row('squid', [220, 330, 440], 40, 250), ...row('jelly', [280, 400], 40, 330)]), lead: 90, cam: [[0, 1.2, 660, 380], [1.6, 1.15, 720, 330]] } },
    { id: 'b4', at: 4.5, len: 1, game: { level: lv('aquarium'), pre: 1.2, keys: Array.from({ length: 24 }, (_, i) => [-0.75 + i * 0.1, 'KeyX', 0.04]),
      setup: (G) => G.put(15), step: drop(-0.9, [['bigocto', 220, 0, 420], ['puffer', 180, 40, 160], ['eel', 300, 0, 120]]), cam: [[0, 1.5, 700, 400], [1.6, 1.25, 720, 385]] } },
    // 5.5〜 必殺技
    { id: 'c1', at: 5.5, len: 1.5, game: { flash: 0.6, load: ['beam', 'pillar', 'tea'].map(u), level: lv('neosaitama'), pre: 0.5, keys: [[0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.put(14); },
      step: drop(-0.2, [...row('slime', [260, 380, 500], 150), ...row('octo', [320, 450, 580], 190)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.25, 1.2, 720, 385], [2.5, 1.05, 700, 370]] } },
    { id: 'c2', at: 7, len: 1.25, game: { flash: 0.5, load: ['beam', 'pillar', 'tea'].map(u), level: lv('harbor'), pre: 0.5, keys: [[-0.02, 'ArrowUp', 0.3], [0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.put(16); },
      step: drop(-0.2, [...row('crab', [160, 300, -170], 60), ...row('star', [230, -240], 60), ...row('octo', [370], 60)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.2, 1.15, 700, 390], [1.8, 1.05, 680, 340], [2.5, 1, 640, 360]] } },
    { id: 'c3', at: 8.25, len: 1.25, game: { load: ['beam', 'pillar', 'tea'].map(u), level: lv('shimokita'), pre: 0.5, keys: [[-0.02, 'ArrowDown', 0.3], [0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.P.hp = G.P.maxHp * 0.5; G.put(15); },
      cam: [[0, 1, 640, 360], [0.8, 1, 640, 360], [0.92, 2.1, 520, 430], [1.7, 1.9, 520, 430]] } },
    // 9.5〜 奥義で、ボス
    { id: 'd1', at: 9.5, len: 2, game: { flash: 0.5, load: RIDE, level: lv('harbor', { w: 40 }), pre: 1.4, keys: [[-0.48, 'KeyB']], setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(16); },
      step: (t, G, i) => { if (i === -70) G.foes([['boss3', 430, 0, 900]]); calm(G); }, cam: [[0, 1, 640, 360], [3.1, 1, 640, 360], [4.8, 1.25, 720, 390]] } },
    { id: 'd2', at: 11.5, len: 2, game: { flash: 0.4, level: lv('harbor', { w: 40 }), pre: 1, keys: Array.from({ length: 30 }, (_, i) => [-0.05 + i * 0.1, 'KeyX', 0.04]), setup: (G) => G.put(16),
      step: (t, G, i) => { if (i === -40) G.foes([['boss3', 250, 0, 900]]); calm(G); if (i === 92 && G.W.boss) G.W.boss.hp = 5; }, cam: [[0, 1.35, 700, 400], [3.2, 1.05, 700, 370]] } },
    // 13.5〜 この子だけの物：ぬい・いるか・綺羅吠るか
    { id: 'e1', at: 13.5, len: 0.75, game: { level: lv('shimokita'), pre: 1, setup: (G) => G.put(15), cam: [[0, 2.3, 620, 420], [1.22, 2.6, 610, 420]] } },
    { id: 'e2', at: 14.25, len: 0.75, game: { level: lv('harbor'), pre: 0.6, keys: [[0, 'KeyX', 0.04], [0.5, 'KeyX', 0.04]], setup: (G) => G.put(15), step: drop(-0.3, [['crab', 200, 0, 200]]), cam: [[0, 1.9, 690, 420], [1.22, 1.75, 710, 415]] } },
    { id: 'e3', at: 15, len: 0.75, game: { level: lv('aquarium'), pre: 1.2, keys: Array.from({ length: 20 }, (_, i) => [-0.42 + i * 0.1, 'KeyX', 0.04]), setup: (G) => G.put(15), step: drop(-0.6, [['bigslime', 210, 0, 600]]), cam: [[0, 1.7, 720, 410], [1.22, 1.6, 740, 405]] } },
    { id: 'f1', at: 15.75, len: 0.75, draw: (g, t, P) => {
      P.cover(P.imgs.clear, { z: 1.02 + 0.09 * t, fx: 0.5, fy: 0.5 });
      P.motes(t, { cols: ['#8ff0ff', '#fff'], shape: 'bub', avoid: [1000, 1920] });
      P.text('ステージ', { x: 560, y: 470, size: 210, fill: AQ, edge: INK, lw: 30, rim: '#fff', rimW: 9, rot: -0.05, k: t / 0.35 });
      P.text('クリア！', { x: 600, y: 730, size: 240, fill: RD, edge: INK, lw: 34, rim: '#fff', rimW: 10, rot: -0.05, k: (t - 0.12) / 0.35 });
    } },
    { id: 'g1', at: 16.5, len: 2, draw: (g, t, P) => end(g, t, P) },
  ],
  over(g, T, P) {
    const s = P.bar, at = (a) => (T - a) * s;
    if (T < 1.5) {
      const t = at(0), sh = t < 0.5 ? Math.sin(t * 70) * 10 * (1 - t / 0.5) : 0, q = { edge: INK, rim: '#fff', rot: -0.03, k: 1 };
      P.text('参戦！', { ...q, x: 1560 - sh, y: 1005, size: 220, fill: RD, lw: 32, rimW: 10, scale: 1 + 0.12 * P.clamp(1 - t / 0.25) });
      P.text('静見おと', { ...q, x: 660 + sh, y: 1030, size: 285, fill: AQ, lw: 40, rimW: 12 });
      P.text('ぬい＆いるか', { ...q, x: 330, y: 745, size: 90, fill: '#fff', lw: 20, rimW: 0 });
    }
    const cap = (str, a, b, o = {}) => { if (T >= a && T < b) P.text(str, { x: 960, y: 985, size: 116, fill: '#fff', edge: INK, lw: 26, from: 'left', k: at(a) / 0.28, ...o }); };
    cap('ぬいから、', 1.5, 2.5);
    cap('いるかが飛び出す！', 2.5, 3.5, { from: 'right', size: 136, fill: AQ });
    cap('ななめに、貫く！', 3.5, 4.5);
    cap('シャチも、参戦！', 4.5, 5.5, { size: 130, fill: RD });
    cap('ざぶーん！', 6.1, 7, { size: 140, fill: AQ });
    cap('潮で、打ち上げ！', 7.6, 8.25, { fill: AQ });
    cap('ひと休みで、回復。', 8.8, 9.5, { fill: '#fff' });
    cap('くじらに乗って、出航！', 10.45, 11.5, { size: 130, fill: AQ });
    const tag = (n, sub, a, b, fill) => { if (T >= a && T < b) { P.text(n, { x: 1880, y: 915, align: 'right', size: n.length > 4 ? 200 : 270, fill, edge: INK, lw: 38, rim: '#fff', rimW: 11, rot: -0.03, k: at(a) / 0.3 }); P.text(sub, { x: 1870, y: 1045, align: 'right', size: 84, fill: '#fff', edge: INK, lw: 20, from: 'right', stagger: 0.2, k: (at(a) - 0.12) / 0.25 }); } };
    tag('ぬい', 'いつも、この顔。', 13.5, 14.25, VI);
    tag('いるか', '着ぐるみの相棒。', 14.25, 15, AQ);
    tag('綺羅吠るか', 'シャチの助っ人。', 15, 15.75, RD);
    [1.5, 5.5, 9.5, 13.5].forEach((a, i) => P.wipe((at(a) + 0.24) / 0.52, SEA, i % 2 ? -1 : 1));
    for (const a of [2.5, 3.5, 4.5, 7, 8.25, 11.5, 14.25, 15, 15.75, 16.5]) if (at(a) >= 0 && at(a) < 0.17) P.flash(0.5 * (1 - at(a) / 0.17));
  },
  se: [{ at: 15.75, name: 'rank', vol: 0.9 }, { at: 16.5, name: 'slam', vol: 0.9 }, { at: 17.5, name: 'special_hit', vol: 0.8 }],
};

function end(g, t, P) {
  P.cover(P.imgs.kv, { z: 1.02 + 0.03 * t, fx: 0.6, fy: 0.45 });
  const gr = g.createLinearGradient(0, 0, 1920, 0); gr.addColorStop(0, 'rgba(8,20,60,0.82)'); gr.addColorStop(0.55, 'rgba(8,20,60,0.55)'); gr.addColorStop(0.72, 'rgba(8,20,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080);
  P.motes(t, { cols: ['#8ff0ff', '#fff'], shape: 'bub', avoid: [1120, 1920] });
  const l = P.imgs.logo, k = P.ease(t / 0.3), hit = t > P.bar ? Math.max(0, 1 - (t - P.bar) / 0.3) : 0, w = 1060 * (1.25 - 0.25 * k) * (1 + hit * 0.06), h = w * l.height / l.width, X = 610;
  P.alpha(k, () => g.drawImage(l, X - w / 2, 310 - h / 2, w, h));
  P.text('ブラウザですぐ遊べる', { x: X, y: 735, size: 102, fill: '#fff', edge: INK, lw: 24, k: (t - 0.15) / 0.3 });
  P.text('無料', { x: 1315, y: 770, size: 180, fill: RD, edge: INK, lw: 30, rim: '#fff', rimW: 9, rot: -0.08, scale: 1 + hit * 0.25, k: (t - 0.35) / 0.3 });
  const q = { x: X, font: P.F.body, fill: '#d9f7ff', edge: INK, lw: 14, from: 'up', stagger: 0, k: (t - 0.4) / 0.3 };
  P.text('zanneninsan.github.io/', { ...q, y: 865, size: 66 });
  P.text('CharactorCameoPJ/zannenin/action/', { ...q, y: 955, size: 66 });
  P.text('ver 0.21.0', { x: 1880, y: 1050, size: 30, font: P.F.body, fill: '#fff', edge: INK, lw: 7, align: 'right', stagger: 0, k: (t - 0.45) / 0.3 });
}
