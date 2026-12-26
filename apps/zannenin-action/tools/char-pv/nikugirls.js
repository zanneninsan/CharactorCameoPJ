// 大鹿ニクの紹介PV・美少女キャラ入り（30秒）の台本。主役はニク。ところどころに、ほかのキャラの遊んでいる画面をはさむ（2026-12-26 ユーザー指定）。
// ニクの決まりは niku.js と同じ（docs/guests/niku.md）。ほかのキャラと比べて笑い者にしない。言うのは「ひとりだけ実写」という事実まで。
// 出すのは、残念院さん・魔法少女・エリセ・はなび・静見おと。ほかのキャラが映る画面（キャラ選びなど）は使わない。
import { INK, YE, BL, GO, lv, drop, row, tap, calm, end } from './niku.js';

const u = (n) => [`oto/${n}`, `assets/ui/oto/${n}.webp`];
const PK = ['#ffffff', '#ffd3e6', '#ff6fae'], INKP = '#4a1035';
const POP = ['#ff6fae', '#ffb7d5', '#ffffff', '#6ff0ea', '#ffe95a', '#ff6fae'];
const NAMES = { zannenin: ['残念院さん', ['#ffffff', '#ffe9a8', '#ffc21f']], mahou: ['魔法少女 残念院さん', ['#ffffff', '#e2d4ff', '#a98bff']], erise: ['エリセ・ヴーガ', ['#ffffff', '#c8fffb', '#2fd6cf']],
  hanabi: ['夜桜はなび', ['#ffffff', '#ffd0e4', '#ff6fae']], oto: ['静見おと（ぬい＆いるか）', ['#ffffff', '#a8f1ff', '#35bff5']] };
// 奥義・必殺技の見せ場だけを切り出す。k：押す時刻
const ult = (char, theme, k, foes, cam, o = {}) => ({ char, flash: 0.28, level: lv(theme), pre: -k + 0.4, keys: [[k, 'KeyB']], setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(16); }, step: drop(k - 0.15, foes), cam, ...o });
const spec = (char, theme, k, dir, foes, cam, o = {}) => ({ char, flash: 0.3, level: lv(theme), pre: -k + 0.5, keys: [...(dir ? [[k - 0.02, dir, 0.3]] : []), [k, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.put(15); }, step: drop(k - 0.15, foes), cam, ...o });
const crowd = [...row('slime', [150, 320, -220, 430], 60), ...row('octo', [240, -150, 390], 60), ...row('jelly', [130, 340, -300], 60, 170)];
const FULL = [[0, 1, 640, 360]], CUTS = { skip: [[0.6, 78]] }; // カットインの絵から、爆発まで飛ばす

export default {
  char: 'niku', bpm: 170, bars: 21.25,
  imgs: { logo: '/assets/ui/logo-title.png', kv: '/assets/ui/niku/title-kv.jpg', clear: '/assets/ui/niku/result-clear.jpg', hanabi: '/assets/ui/hanabi/result-clear.jpg', mahou: '/assets/ui/mahou/result-clear.jpg' },
  chat: {
    drop: ['毛穴まで見える', '圧がある', '全部おなじ顔', '合成かな？', '顔うごいてない', '昇天（本人が）'], // ニクの見た目をからかうように読める文と、ニクの場面まで残ると具合の悪い文は出さない
    lines: { 'zannenin:ultimate': ['大満足', 'うおおおおおおお', '満足した', '教祖さま〜！', '銀髪たすかる'], 'zannenin:special': ['満足波！', 'ありがたや', 'かわいい', '尊い'] },
    events: [[0, 'ultimate', 5, 1.2], [2.3, 'special', 6, 1.4], [3.95, 'pillar', 5, 1.2], [5.1, 'zannenin:ultimate', 3, 0.7], [5.8, 'mahou:special', 3, 0.7], [6.55, 'erise:ultimate', 3, 0.7], [7.3, 'hanabi:ultimate', 3, 0.7], [8, 'oto:ultimate', 2, 0.5],
      [8.65, 'idle', 3, 0.8], [9.6, 'combobig', 3, 1], [10.5, 'combobig', 3, 1], [11.3, 'kill', 2, 0.8], [12, 'mahou:pillar', 3, 0.6], [12.5, 'zannenin:special', 3, 0.6],
      [14.6, 'boss', 3, 0.7], [15.05, 'ultimate', 6, 1.3], [16.1, 'bosskill', 6, 1]],
    shouts: [[15.05, 'ｲｪ!!', '#f2e030']],
    hide: [[-2, 0.56], [1.42, 2.2], [3.42, 4.18], [12.92, 14.75], [16.95, 30]],
  },
  shots: [
    // 0〜5 つかみ：ニクだけで押す（奥義の絵 → 爆発 → 打撃 → 写真を配る → 会見）。美少女は、そのあとに出す（2026-12-26 ユーザー指定：先に、ニクだけで引きつける）
    { id: 'a1', at: 0, len: 1, game: { lead: 60, flash: 0.4, level: lv('harbor'), pre: 0.8, keys: [[-0.3, 'KeyB']], skip: [[0.7, 69]], // 顔の大きい奥義の絵から、爆発へ直につなぐ
      setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(18); },
      step: (t, G, i) => { drop(-0.5, [...row('slime', [150, 300, -260, 420], 60), ...row('octo', [230, -180, 380], 60), ...row('jelly', [120, 330, -330], 60, 170), ...row('squid', [240, -200], 60, 260)])(t, G, i);
        const c = G.W.cutin; if (c.active && c.opt.title) c.opt = { ...c.opt, title: '', sub: '' }; }, // 技名は、下の大きい名前と重なるので出さない
      cam: [[0, 1, 640, 360], [0.69, 1.08, 640, 350], [0.7, 1.4, 560, 395], [1.42, 1.15, 610, 378]] } },
    { id: 'a3', at: 1, len: 0.5, game: { lead: 60, level: lv('aquarium'), pre: 0.9, keys: tap(-0.62, 20, 0.1),
      setup: (G) => G.put(16), step: drop(-0.7, [['bigocto', 150, 0, 190], ['slime', 110, 0, 120], ['slime', 190, 0, 120]]), cam: [[0, 1.45, 680, 400], [0.7, 1.3, 700, 390]] } },
    { id: 'e3', at: 1.5, len: 2, game: { lead: 40, level: lv('shimokita'), pre: 0.5, keys: [[0, 'KeyV']], setup: (G) => { G.P.gauge = 100; G.put(15); },
      step: drop(-0.3, [...row('slime', [260, 380, 520], 60), ...row('jelly', [240, 420, 560], 60, 110), ...row('squid', [330, 500], 60, 200)]), cam: [[0, 1, 640, 360], [0.95, 1, 640, 360], [1.25, 1.3, 690, 380], [2.8, 1.15, 760, 360]] } },
    { id: 'e4', at: 3.5, len: 1.5, game: { lead: 40, flash: 0.45, level: lv('cathedral'), pre: 0.6, keys: [[-0.22, 'ArrowUp', 0.3], [-0.2, 'KeyV'], ...tap(1.3, 14, 0.1)], setup: (G) => { G.P.gauge = 100; G.put(15); },
      step: drop(-0.35, [...row('octo', [130, 230, -160], 170), ...row('slime', [180, 280, -110], 150)]), cam: [[0, 1, 640, 360], [0.75, 1, 640, 360], [1.05, 1.4, 740, 400], [2.1, 1.2, 780, 380]] } },
    // 5〜8.5 美少女キャラが、ぞくぞく
    { id: 'g1', at: 5, len: 0.75, game: ult('zannenin', 'cathedral', 0, crowd, FULL, { skip: [[0.6, 88]] }) },
    { id: 'g2', at: 5.75, len: 0.75, game: spec('mahou', 'shimokita', -1.15, null, [...row('slime', [260, 380, 500], 60), ...row('jelly', [300, 440], 60, 120)], [[0, 1.25, 700, 390], [1.06, 1.1, 700, 370]]) },
    { id: 'g3', at: 6.5, len: 0.75, game: ult('erise', 'livehouse', -0.15, crowd, FULL, CUTS) },
    { id: 'g4', at: 7.25, len: 0.75, game: ult('hanabi', 'harbor', -0.15, crowd, FULL, CUTS) },
    { id: 'g5', at: 8, len: 0.5, game: ult('oto', 'aquarium', -2.28, [...row('jelly', [150, 330, -240], 60, 150), ...row('puffer', [260, 420, -150], 60, 90), ...row('crab', [200, 380], 60)], FULL, { load: ['r0', 'r1', 'w2', 'bus', 'friends'].map(u) }) },
    // 8.5〜9.5 その中に、ひとりだけ実写（エリセとの対決の画面で、向かい合って立つ）
    { id: 'c1', at: 8.5, len: 1, game: { with: ['erise'], level: lv('livehouse', { w: 40 }), pre: 1.2, setup: (G) => G.put(16), step: (t, G, i) => { if (i === -60) G.foes([['boss5', 270, 0, 900]]); calm(G); }, cam: [[0, 1.55, 700, 378], [1.42, 1.7, 700, 384]] } },
    // 9.5〜12 ニクの遊びごこち
    { id: 'd1', at: 9.5, len: 0.75, game: { lead: 60, level: lv('harbor'), pre: 0.6, keys: tap(-0.06, 14, 0.1),
      setup: (G) => G.put(16), step: drop(-0.3, [['octo', 110, 0, 120], ['crab', 200, 0, 120], ['slime', 150, 0, 120], ['star', 90, 0, 120]]), cam: [[0, 1.5, 650, 420], [1.4, 1.3, 680, 400]] } },
    { id: 'd2', at: 10.25, len: 1, game: { level: lv('shimokita'), pre: 0.6, keys: [[0.0, 'ArrowUp', 0.2], [0.03, 'KeyX'], [0.32, 'KeyZ', 0.25], [0.44, 'KeyX'], [0.8, 'ArrowDown', 0.5], [0.88, 'KeyX', 0.03]],
      setup: (G) => G.put(16), step: drop(-0.3, [['octo', 100, 0, 110], ['slime', 170, 0, 110], ['slime', 330, 0, 20], ['octo', 420, 0, 20]]), cam: [[0, 1.4, 620, 420], [0.5, 1.15, 640, 330], [1.4, 1.2, 700, 400]] } },
    { id: 'd3', at: 11.25, len: 0.75, game: { level: lv('aquarium'), pre: 0.8, keys: tap(-0.5, 9, 0.24, 'KeyC'),
      setup: (G) => { G.P.ammo = 30; G.put(14); }, step: drop(-0.6, [...row('jelly', [330, 470], 16, 60), ...row('puffer', [420, 560], 16, 90), ...row('octo', [500, 610], 16)]), cam: [[0, 1.25, 640, 420], [1.4, 1.15, 700, 400]] } },
    // 12〜13 美少女も、つよい
    { id: 'g6', at: 12, len: 0.5, game: spec('mahou', 'aquarium', -1.0, 'ArrowUp', [...row('jelly', [160, 280, -150], 60, 60), ...row('puffer', [220, 360], 60, 90)], [[0, 1.2, 700, 390], [0.7, 1.05, 680, 370]]) },
    { id: 'g7', at: 12.5, len: 0.5, game: spec('zannenin', 'neosaitama', -0.95, null, [...row('slime', [260, 380, 500], 60), ...row('octo', [320, 450], 60)], [[0, 1.2, 700, 390], [0.7, 1.05, 700, 370]], { flash: 0.12 }) },
    // 13〜14 カットインを3人つづけて。3人目が、ニクの奥義
    { id: 'e1', at: 13, len: 0.5, game: spec('erise', 'livehouse', 0, null, row('slime', [260, 380, 500], 60), FULL) },
    { id: 'e2', at: 13.5, len: 0.5, game: spec('hanabi', 'cathedral', 0, null, row('octo', [260, 380, 500], 60), FULL) },
    // 14〜17 奥義で、ボスを倒す
    { id: 'h1', at: 14, len: 2, game: { flash: 0.6, level: lv('shimokita', { w: 40 }), pre: 1.2, keys: [[-0.67, 'KeyB']], setup: (G) => { G.C.fx.ultimateWord = ''; G.P.gauge = 300; G.put(16); },
      step: (t, G, i) => { if (i === -60) G.foes([['boss', 430, 0, 900]]); calm(G); }, cam: [[0, 1, 640, 360], [1.03, 1, 640, 360], [1.3, 1.2, 640, 380], [2.2, 1.02, 640, 360], [2.86, 1.1, 700, 370]] } },
    { id: 'h2', at: 16, len: 1, game: { flash: 0.4, level: lv('shimokita', { w: 40 }), pre: 1, keys: tap(-0.04, 4, 0.12), setup: (G) => { G.put(16); },
      step: (t, G, i) => { if (i === -40) G.foes([['boss', 215, 0, 20]]); calm(G); }, cam: [[0, 1.3, 700, 390], [1.43, 1.1, 700, 370]] } },
    // 17〜19 クリアの一枚絵。3人目が、ニク
    { id: 'i1', at: 17, len: 0.5, draw: (g, t, P) => still(P, 'hanabi', t, 'クリア！', PK, INKP) },
    { id: 'i2', at: 17.5, len: 0.5, draw: (g, t, P) => still(P, 'mahou', t, 'クリア！', NAMES.mahou[1], INKP) },
    { id: 'i3', at: 18, len: 1, draw: (g, t, P) => still(P, 'clear', t, '創った。', YE, INK) },
    { id: 'z1', at: 19, len: 2.25, draw: (g, t, P) => end(g, t, P, '0.22.6') },
  ],
  over(g, T, P) {
    const s = P.bar, at = (a) => (T - a) * s, on = (a, b) => T >= a && T < b;
    if (T < 1.5) {
      const t = at(0), sh = t < 0.5 ? Math.sin(t * 70) * 10 * (1 - t / 0.5) : 0, q = { edge: INK, rim: '#fff', rot: -0.03, k: 1 };
      P.text('参戦！', { ...q, x: 1560 - sh, y: 1005, size: 220, fill: BL, lw: 32, rimW: 10, scale: 1 + 0.12 * P.clamp(1 - t / 0.25) });
      P.text('大鹿ニク', { ...q, x: 670 + sh, y: 1030, size: 285, fill: YE, lw: 40, rimW: 12 });
    }
    // 美少女のカット：下に一言、その上に名前
    if (on(5, 8.5)) {
      P.text('美少女キャラが、', { x: 520, y: 1010, size: 112, fill: '#fff', edge: INKP, lw: 26, from: 'left', k: at(5) / 0.25 });
      P.text('ぞくぞく参戦中！', { x: 1390, y: 1010, size: 124, fill: PK, edge: INKP, lw: 28, rim: '#fff', rimW: 8, from: 'pop', k: at(5.5) / 0.35 });
    }
    const name = (id, a, b, y = 420) => { if (on(a, b)) P.text(NAMES[id][0], { x: 1860, y, size: 84, fill: NAMES[id][1], edge: INKP, lw: 22, align: 'right', from: 'right', stagger: 0.2, k: 0.15 + at(a) / 0.16 }); };
    name('zannenin', 5, 5.75); name('mahou', 5.75, 6.5); name('erise', 6.5, 7.25); name('hanabi', 7.25, 8); name('oto', 8, 8.5, 862);
    const cap = (str, a, b, o = {}) => { if (on(a, b)) P.text(str, { x: 960, y: 985, size: 124, fill: '#fff', edge: INK, lw: 26, from: 'left', k: at(a) / 0.28, ...o }); };
    cap('自分の写真を、配る！', 2.2, 3.5, { fill: YE });
    cap('フラッシュの嵐！', 4.1, 5, { size: 136, fill: YE });
    cap('ひとりだけ、実写。', 8.5, 9.5, { size: 150, fill: YE, y: 1015 });
    cap('額で、たたく。', 9.5, 10.25);
    cap('打ち上げて、', 10.25, 10.8, { x: 700 });
    cap('更に下り坂！', 10.8, 11.25, { x: 1430, y: 470, size: 150, fill: YE, from: 'pop' });
    cap('企画書を、投げる。', 11.25, 12);
    if (on(12, 13)) P.text('美少女も、つよい！', { x: 960, y: 985, size: 140, fill: PK, edge: INKP, lw: 28, rim: '#fff', rimW: 8, from: 'pop', k: at(12) / 0.3 });
    cap('美少女の、カットイン！', 13, 13.5, { fill: NAMES.erise[1], edge: INKP, k: 0.4 + at(13) / 0.2 });
    cap('美少女の、カットイン！', 13.5, 14, { fill: PK, edge: INKP, k: 0.4 + at(13.5) / 0.2 });
    cap('ニクの、カットイン！', 14, 14.7, { x: 740, y: 955, size: 126, fill: YE, from: 'pop' });
    cap('任せて、創る。', 15.1, 16, { size: 150, fill: YE, y: 915 });
    [5, 8.5].forEach((a, i) => P.wipe((at(a) + 0.24) / 0.52, i ? GO : POP, i % 2 ? -1 : 1));
    for (const a of [1.5, 3.5, 5.75, 6.5, 7.25, 8, 9.5, 10.25, 11.25, 12, 13.5, 14, 16, 17, 18, 19]) if (at(a) >= 0 && at(a) < 0.15) P.flash(0.4 * (1 - at(a) / 0.15));
  },
  se: [{ at: 0, name: 'ultimate', vol: 0.9 }, { at: 3.5, name: 'special_start', vol: 0.8 }, { at: 5, name: 'slam', vol: 0.8 }, { at: 5.75, name: 'special_start', vol: 0.6 }, { at: 6.5, name: 'ultimate', vol: 0.7 }, { at: 7.25, name: 'ultimate', vol: 0.7 }, { at: 8.5, name: 'slam', vol: 0.8 }, { at: 14, name: 'ultimate', vol: 0.9 }, { at: 14, name: 'slam', vol: 0.6 }, { at: 17, name: 'rank', vol: 0.6 }, { at: 17.5, name: 'rank', vol: 0.6 }, { at: 18, name: 'rank', vol: 0.9 }, { at: 19, name: 'slam', vol: 0.9 }, { at: 20, name: 'special_hit', vol: 0.8 }],
};

// クリアの一枚絵（人物は右寄り。左のあきに字）
function still(P, k, t, str, fill, edge) {
  P.cover(P.imgs[k], { z: 1.02 + 0.09 * t, fx: 0.5, fy: 0.3 });
  P.motes(t, { cols: [fill[2], '#fff'], avoid: [900, 1920] });
  P.text(str, { x: 480, y: 610, size: 230, fill, edge, lw: 34, rim: '#fff', rimW: 10, rot: -0.05, k: 0.2 + t / 0.3 });
}
