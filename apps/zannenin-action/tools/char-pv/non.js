// ノンの紹介PV（30秒）の台本。はじめに docs/guests/non.md を読む。
// 小話・ひとことの文は作者の訂正待ちなので、PVには出さない。画面の字は、ゲームの中で見える事（持ち物・技の名前・技の効き目・表情）だけで書き、設定を足さない。
// ほかのキャラ・うーぱは映さない。クレジットは credits.js の creditOf（PVに出してよいと返事のあった項目だけ）から引く。
// 演出はノーマル、コメントは配信風で撮る（2026-12-26 ユーザー指定）
import { lv, drop, row, tap, calm } from './niku.js';
import { creditOf } from '../../src/credits.js';

const INK = '#071a33', AQ = ['#ffffff', '#c9f7ff', '#5fdcf2'], WH = ['#ffffff', '#eef4ff', '#b9c6e6'], GD = ['#fffbe6', '#ffe08a', '#f0b43c'];
const NIGHT = ['#071a33', '#12406e', '#1f8fb5', '#8fe6f5', '#ffffff', '#8fe6f5'];
const FULL = [[0, 1, 640, 360]];
// 音の輪（画面の効果。絵の上に、うすく広がる）
const rings = (P, t, x, y, { n = 4, gap = 0.2, v = 1500, a = 0.75 } = {}) => { const { g } = P; g.save(); g.strokeStyle = '#8fe6f5';
  for (let i = 0; i < n; i += 1) { const u = t - i * gap; if (u <= 0) continue; const r = 60 + u * v, k = P.clamp(1 - r / 1700); if (k <= 0) continue; g.globalAlpha = a * k; g.lineWidth = 5 + 12 * k; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); } g.restore(); };

// どのショットでも：連撃のことばは出さない（速い連打では2つ重なって読めないため）
const bare = (shots) => shots.map((s) => (s.game ? { ...s, game: { ...s.game, setup: (G) => { G.C.fx.comboWords = []; s.game.setup(G); } } } : s));

export default {
  char: 'non', bpm: 150, bars: 18.75,
  imgs: { logo: '/assets/ui/logo-title.png', kv: '/assets/ui/non/title-kv.jpg', clear: '/assets/ui/non/result-clear.jpg', hush: '/assets/ui/non/cutin-pillar.jpg', sing: '/assets/ui/non/cutin-special.jpg' },
  chat: {
    drop: ['街ごと歌った', 'ラーメンさがして', '画面まっしろ', '曲かわった'],
    events: [[0.2, 'ultimate', 4, 1], [1.2, 'combobig', 3, 0.8], [2.1, 'idle', 3, 1.2], [3, 'combo', 3, 1.1], [4, 'combobig', 3, 1.1], [5, 'kill', 3, 1],
      [6.4, 'pillar', 6, 1.3], [7.8, 'special', 6, 1.2], [8.8, 'tea', 5, 1.2], [10.4, 'boss', 3, 0.8], [11.1, 'ultimate', 6, 1.5], [11.9, 'combobig', 3, 0.6], [12.45, 'bosskill', 5, 0.8], [15.1, 'clear', 4, 0.6]],
    shouts: [],
    hide: [[-2, 0.72], [5.95, 6.6], [7.2, 7.88], [8.45, 8.95], [9.95, 11.1], [13.2, 15.2], [15.95, 30]],
  },
  shots: bare([
    // 0〜2 つかみ：歌う顔と名前 → 奥義の爆発 → 連打
    { id: 'a1', at: 0, len: 0.75, draw: (g, t, P) => { P.cover(P.imgs.sing, { z: 1.1 - 0.1 * P.ease(t / 0.4) + 0.04 * t, fx: 0.52, fy: 1 }); rings(P, t + 0.25, 1010, 640); } },
    { id: 'a2', at: 0.75, len: 0.75, game: { flash: 0.4, level: lv('neosaitama'), pre: 3.2, keys: [[-2.5, 'KeyB']],
      setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(18); },
      step: drop(-2.6, [...row('slime', [150, 300, -260, 420], 60), ...row('octo', [230, -180, 380], 60), ...row('jelly', [120, 330, -330], 60, 170), ...row('squid', [240, -200], 60, 260)]),
      cam: [[0, 1.3, 540, 400], [0.5, 1.12, 600, 385], [1.3, 1.05, 620, 372]] } },
    { id: 'a3', at: 1.5, len: 0.5, game: { lead: 60, level: lv('livehouse'), pre: 0.9, keys: tap(-0.62, 20, 0.1),
      setup: (G) => G.put(16), step: drop(-0.7, [['bigocto', 170, 0, 190], ['slime', 130, 0, 120], ['slime', 210, 0, 120]]), cam: [[0, 1.5, 680, 400], [0.8, 1.35, 700, 390]] } },
    // 2〜6 どう戦う子か
    { id: 'b1', at: 2, len: 1, game: { level: lv('neosaitama', { coins: [[17, 1, 4], [22, 3, 4]] }), pre: 0.8, keys: [[0.62, 'ArrowRight', 4], [1.15, 'KeyZ', 0.3]], setup: (G) => G.put(15), cam: [[0, 2.35, 520, 400], [0.6, 2.2, 520, 405], [1.6, 1.4, 600, 400]] } },
    { id: 'b2', at: 3, len: 1, game: { lead: 60, level: lv('harbor'), pre: 0.6, keys: tap(-0.06, 16, 0.1),
      setup: (G) => G.put(16), step: drop(-0.3, [['octo', 130, 0, 110], ['crab', 220, 0, 110], ['slime', 170, 0, 110], ['star', 110, 0, 110]]), cam: [[0, 1.55, 650, 420], [1.6, 1.3, 680, 400]] } },
    { id: 'b3', at: 4, len: 1, game: { level: lv('shimokita'), pre: 0.6, keys: [[0.0, 'ArrowUp', 0.2], [0.03, 'KeyX'], [0.32, 'KeyZ', 0.25], [0.44, 'KeyX'], [0.82, 'ArrowDown', 0.5], [0.9, 'KeyX', 0.03]],
      setup: (G) => G.put(16), step: drop(-0.3, [['octo', 110, 0, 110], ['slime', 180, 0, 110], ['slime', 330, 0, 20], ['octo', 420, 0, 20]]), cam: [[0, 1.4, 620, 420], [0.5, 1.15, 640, 330], [1.6, 1.2, 700, 400]] } },
    { id: 'b4', at: 5, len: 1, game: { level: lv('aquarium'), pre: 0.8, keys: tap(-0.5, 10, 0.24, 'KeyC'),
      setup: (G) => { G.P.ammo = 0; G.put(14); }, step: drop(-0.6, [...row('jelly', [300, 440], 16, 40), ...row('puffer', [370, 510], 16, 70), ...row('jelly', [580], 16, 40)]), cam: [[0, 1.3, 640, 420], [1.6, 1.15, 700, 400]] } },
    // 6〜10 必殺技3つ。無音の場のあいだは、曲もこもる（bgm.py の6つ目の指定）。光線で、曲がもどる
    { id: 'c1', at: 6, len: 1.25, game: { lead: 40, flash: 0.3, level: lv('neosaitama'), pre: 0.5, keys: [[-0.02, 'ArrowUp', 0.3], [0, 'KeyV'], ...tap(1.15, 12, 0.09)], setup: (G) => { G.P.gauge = 100; G.put(15); },
      step: drop(-0.2, [...row('octo', [120, 210, -170], 150), ...row('slime', [160, 260, -120], 150)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.2, 1.5, 740, 405], [2.0, 1.4, 780, 400]] } },
    { id: 'c2', at: 7.25, len: 1.25, game: { lead: 40, flash: 0.45, level: lv('livehouse'), pre: 0.5, keys: [[0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.put(15); },
      step: drop(-0.2, [...row('slime', [280, 400, 540], 60), ...row('jelly', [260, 440, 580], 60, 60), ...row('squid', [350, 520], 60, 110)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.25, 1.3, 690, 380], [2.4, 1.15, 760, 360]] } },
    { id: 'c3', at: 8.5, len: 1.5, game: { lead: 110, skip: [[1.3, 38]], level: lv('shimokita'), pre: 0.5, keys: [[-0.02, 'ArrowDown', 0.3], [0, 'KeyV'], ...tap(1.36, 5, 0.22, 'KeyC')], setup: (G) => { G.P.gauge = 100; G.P.hp = G.P.maxHp * 0.6; G.P.ammo = 0; G.put(15); },
      step: drop(0.8, [...row('octo', [330, 450], 16), ...row('jelly', [300, 420, 540], 16, 110), ...row('squid', [360, 480], 16, 200)]), cam: [[0, 1, 640, 360], [0.75, 1, 640, 360], [0.88, 1.9, 520, 420], [1.15, 1.8, 530, 420], [1.38, 1.25, 700, 385], [2.4, 1.15, 720, 375]] } },
    // 10〜13.25 奥義と、とどめ
    { id: 'd1', at: 10, len: 1.75, game: { flash: 0.5, level: lv('neosaitama', { w: 40 }), pre: 1.2, keys: [[-0.5, 'KeyB']], setup: (G) => { G.P.gauge = 300; G.put(16); },
      step: (t, G, i) => { if (i === -60) G.foes([['boss', 430, 0, 900]]); calm(G); }, cam: [[0, 1, 640, 360], [1.3, 1, 640, 360], [1.6, 1.2, 640, 380], [2.6, 1.02, 640, 360], [3.6, 1.1, 700, 370]] } },
    { id: 'd2', at: 11.75, len: 1.5, game: { flash: 0.4, level: lv('neosaitama', { w: 40 }), pre: 1, keys: tap(-0.05, 26, 0.1), setup: (G) => G.put(16),
      step: (t, G, i) => { if (i === -40) G.foes([['boss', 250, 0, 900]]); calm(G); if (i === 58 && G.W.boss) G.W.boss.hp = 5; }, cam: [[0, 1.4, 700, 400], [1.2, 1.2, 700, 385], [2.8, 1.05, 700, 370]] } },
    // 13.25〜16 静かな顔から、笑った顔へ（どちらもゲームに入っている絵）。そのあと、走る
    { id: 'e1', at: 13.25, len: 0.75, draw: (g, t, P) => { P.cover(P.imgs.hush, { z: 1.02 + 0.05 * t, fx: 0.5, fy: 0.3 }); } },
    { id: 'f1', at: 14, len: 1.25, draw: (g, t, P) => { P.cover(P.imgs.clear, { z: 1.03 + 0.07 * t, fx: 0.8, fy: 0.22 }); P.motes(t, { cols: ['#8fe6f5', '#fff'], avoid: [900, 1920] }); } },
    { id: 'g1', at: 15.25, len: 0.75, game: { level: lv('shimokita', { coins: [[18, 1, 12]] }), pre: 0.9, keys: [[-0.8, 'ArrowRight', 4], [0.35, 'ShiftLeft'], ...tap(0.75, 5, 0.1)], setup: (G) => G.put(10),
      step: drop(-0.6, row('slime', [760, 840], 20)), cam: [[0, 1.6, 690, 415], [1.2, 1.35, 710, 395]] } },
    { id: 'z1', at: 16, len: 2.75, draw: (g, t, P) => end(g, t, P) },
  ]),
  over(g, T, P) {
    const s = P.bar, at = (a) => (T - a) * s, F = P.F.disp;
    if (T < 2) {
      const t = at(0), sh = t < 0.5 ? Math.sin(t * 70) * 10 * (1 - t / 0.5) : 0, q = { font: F, edge: INK, rim: '#fff', rot: -0.03, k: 1 };
      P.text('参戦！', { ...q, x: 1290 - sh, y: 1010, size: 215, fill: WH, lw: 34, rimW: 10, scale: 1 + 0.12 * P.clamp(1 - t / 0.25) });
      P.text('ノン', { ...q, x: 620 + sh, y: 1030, size: 330, fill: AQ, lw: 42, rimW: 12 });
    }
    const cap = (str, a, b, o = {}) => { if (T >= a && T < b) P.text(str, { x: 960, y: 985, size: 122, font: F, fill: '#fff', edge: INK, lw: 28, from: 'left', k: at(a) / 0.28, ...o }); };
    cap('マイクと、音叉ロッド。', 2, 3, { size: 128, fill: AQ });
    cap('音叉で、たたく。', 3, 4);
    cap('打ち上げて、', 4, 4.5, { x: 700 });
    cap('たたき落とす！', 4.5, 5, { x: 1330, fill: AQ, from: 'pop', size: 140 });
    cap('一音ずつ、遠くまで。', 5, 6, { fill: AQ });
    cap('敵は鈍る。自分は速い。', 6.68, 7.25);
    cap('響け！', 7.9, 8.5, { size: 190, fill: AQ, from: 'pop' });
    cap('缶コーヒーで、ひと息。', 8.95, 9.33, { size: 116 });
    cap('弾が、3方向に！', 9.33, 10, { size: 136, fill: AQ, from: 'right' });
    cap('まとめて、響かせる！', 11.1, 11.75, { y: 915, size: 136, fill: AQ });
    cap('ふだんは、この顔。', 13.35, 14, { fill: WH, size: 136 });
    cap('走って、響かせよう。', 15.25, 16, { fill: AQ });
    if (T >= 14 && T < 15.25) { const q = { font: F, edge: INK, rim: '#fff', rot: -0.04, x: 470 };
      P.text('クリアすると、', { ...q, y: 480, size: 116, fill: WH, lw: 26, rimW: 7, k: at(14) / 0.3 });
      P.text('笑った！', { ...q, x: 475, y: 720, size: 210, fill: GD, lw: 36, rimW: 11, k: (at(14) - 0.35) / 0.3 }); }
    [2, 6, 10, 13.25].forEach((a, i) => P.wipe((at(a) + 0.24) / 0.52, NIGHT, i % 2 ? -1 : 1));
    for (const a of [0.75, 1.5, 3, 4, 5, 8.5, 11.75, 14, 15.25, 16]) if (at(a) >= 0 && at(a) < 0.17) P.flash(0.45 * (1 - at(a) / 0.17));
  },
  se: [{ at: 0, name: 'slam', vol: 0.7 }, { at: 0, name: 'special_start', vol: 0.6 }, { at: 14, name: 'rank', vol: 0.9 }, { at: 16, name: 'slam', vol: 0.9 }, { at: 18, name: 'special_hit', vol: 0.8 }],
};

function end(g, t, P) {
  P.cover(P.imgs.kv, { z: 1.02 + 0.02 * t, fx: 0.9, fy: 0.22 });
  const gr = g.createLinearGradient(0, 0, 1920, 0); gr.addColorStop(0, 'rgba(5,14,36,0.86)'); gr.addColorStop(0.5, 'rgba(5,14,36,0.6)'); gr.addColorStop(0.66, 'rgba(5,14,36,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080);
  P.motes(t, { n: 20, size: 11, cols: ['#8fe6f5', '#fff'], avoid: [1080, 1920] });
  const l = P.imgs.logo, k = P.ease(t / 0.3), hit = t > P.bar * 2 ? Math.max(0, 1 - (t - P.bar * 2) / 0.3) : 0, w = 900 * (1.25 - 0.25 * k) * (1 + hit * 0.06), h = w * l.height / l.width, X = 590;
  P.alpha(k, () => g.drawImage(l, X - w / 2, 245 - h / 2, w, h));
  P.text('ブラウザですぐ遊べる', { x: 455, y: 575, size: 80, font: P.F.pop, fill: '#fff', edge: INK, lw: 22, k: (t - 0.15) / 0.3 });
  P.text('無料', { x: 1055, y: 595, size: 140, font: P.F.pop, fill: AQ, edge: INK, lw: 28, rim: '#fff', rimW: 8, rot: -0.08, scale: 1 + hit * 0.25, k: (t - 0.35) / 0.3 });
  const q = { x: X, font: P.F.body, fill: '#d9f7ff', edge: INK, lw: 13, from: 'up', stagger: 0, k: (t - 0.4) / 0.3 };
  P.text('zanneninsan.github.io/', { ...q, y: 690, size: 60 });
  P.text('CharactorCameoPJ/zannenin/action/', { ...q, y: 768, size: 60 });
  // クレジット：返事のあった項目だけが返る（credits-export と同じ元）
  const c = creditOf('character', 'non', 'pv'), lines = [`ノン　制作：${c.names.join('・')}`, ...c.links.map((x) => `${x.label}：${x.url}`)];
  if (c.names.length) lines.forEach((s, i) => P.text(s, { ...q, x: 90, align: 'left', y: 860 + i * 52, size: i ? 36 : 42, fill: i ? '#eaf6ff' : '#fff', lw: 9, k: (t - 0.55) / 0.3 }));
  P.text('ver 0.23.5', { ...q, x: 1880, y: 1050, size: 30, fill: '#fff', lw: 7, align: 'right' });
}
