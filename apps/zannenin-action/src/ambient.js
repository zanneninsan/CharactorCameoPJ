// 舞台ごとの空気（ほこり・雨・かもめ・泡）。遊びには関わらない飾りで、当たりも音も無い。
// 奥（back）は背景のすぐ上、手前（front）はキャラクターの上・明かり消しと画面表示の下に描く。
// 粒の位置は、番号と時刻とカメラの位置から毎コマ計算する（覚えておくものが無いので、巻き戻しても同じ絵になる）。
import { W, H } from './level.js';

const KEY = 'zanact.ambient';
let on = null; // 読んだ値を覚えておく（毎コマ読むので）
export const ambientOpt = {
  get on() {
    if (on == null) { try { on = localStorage.getItem(KEY) !== '0'; } catch { on = true; } }
    return on;
  },
  set on(v) { on = !!v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* 保存できなくても動かす */ } },
};

// 番号から決まる 0〜1 の数（毎コマ同じ値になる）
const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const wrap = (v, m) => ((v % m) + m) % m;

// ただよう粒。par：カメラについてくる割合（小さいほど遠く見える）、rise：上へのぼる速さ、drift：横へ流れる速さ。
function motes(g, t, cx, cy, o) {
  g.fillStyle = o.col;
  for (let i = 0; i < o.n; i += 1) {
    const sp = 0.5 + rnd(i, 3);
    const x = wrap(rnd(i, 1) * (W + 80) - cx * o.par * sp + t * o.drift * sp + Math.sin(t * 0.4 + i) * 18, W + 80) - 40;
    const y = wrap(rnd(i, 2) * (H + 80) - cy * o.par * 0.5 - t * o.rise * sp, H + 80) - 40;
    const tw = Math.sin(t * (1 + rnd(i, 4) * 2) + i * 1.7);
    g.globalAlpha = o.alpha * (0.4 + 0.6 * tw * tw);
    g.beginPath(); g.arc(x, y, o.size * (0.6 + rnd(i, 5)), 0, Math.PI * 2); g.fill();
  }
}

// 雨。少し左へ流れながら落ちる線。
function rain(g, t, cx, o) {
  const slant = 0.2;
  g.strokeStyle = o.col; g.lineWidth = o.width; g.globalAlpha = o.alpha; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < o.n; i += 1) {
    const sp = o.speed * (0.75 + rnd(i, 3) * 0.5), len = sp * 0.032;
    const x = wrap(rnd(i, 1) * (W + 200) - cx * o.par - t * sp * slant, W + 200) - 100;
    const y = wrap(rnd(i, 2) * (H + 100) + t * sp, H + 100) - 50;
    g.moveTo(x, y); g.lineTo(x + len * slant, y - len);
  }
  g.stroke();
}

// 泡。ゆれながらのぼる輪と、小さな照り。
function bubbles(g, t, cx, cy, o) {
  g.strokeStyle = o.col; g.fillStyle = o.col; g.lineWidth = o.width;
  for (let i = 0; i < o.n; i += 1) {
    const sp = 0.6 + rnd(i, 3) * 0.8, r = o.r0 + rnd(i, 5) * o.r1;
    const x = wrap(rnd(i, 1) * (W + 80) - cx * o.par * sp + Math.sin(t * 1.3 + i * 2.1) * 9, W + 80) - 40;
    const y = wrap(rnd(i, 2) * (H + 80) - cy * o.par * 0.5 - t * o.rise * sp, H + 80) - 40;
    g.globalAlpha = o.alpha;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = o.alpha * 1.2;
    g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, Math.max(0.8, r * 0.18), 0, Math.PI * 2); g.fill();
  }
}

// 遠くのかもめ（への字の影）。空の上のほうを、ゆっくり横切る。
function gulls(g, t, cx, o) {
  g.strokeStyle = o.col; g.lineWidth = 2; g.lineCap = 'round'; g.globalAlpha = o.alpha;
  for (let i = 0; i < o.n; i += 1) {
    const s = 8 + rnd(i, 5) * 6, dir = rnd(i, 6) < 0.5 ? -1 : 1;
    const x = wrap(rnd(i, 1) * (W + 240) + dir * t * (16 + rnd(i, 3) * 14) - cx * 0.12, W + 240) - 120;
    const y = 70 + rnd(i, 2) * 150 + Math.sin(t * 0.5 + i * 3) * 10;
    const flap = Math.sin(t * (4 + rnd(i, 4) * 2) + i * 2) * s * 0.45;
    g.beginPath();
    g.moveTo(x - s, y - flap); g.quadraticCurveTo(x - s * 0.5, y - s * 0.45 - flap * 0.3, x, y);
    g.quadraticCurveTo(x + s * 0.5, y - s * 0.45 - flap * 0.3, x + s, y - flap);
    g.stroke();
  }
}

// 舞台の照明：上から差す光の帯が、ゆっくり左右に振れる。
function spots(g, t, cx, o) {
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < o.n; i += 1) {
    const x0 = wrap((i + 0.5) * (W / o.n) * 1.25 - cx * o.par, W * 1.25) - W * 0.125;
    const a = Math.sin(t * (0.5 + rnd(i, 3) * 0.5) + i * 1.9) * 0.36;
    const x1 = x0 + Math.tan(a) * H, half = o.w * (0.8 + rnd(i, 4) * 0.5);
    const gr = g.createLinearGradient(x0, 0, x1, H);
    const c = o.cols[i % o.cols.length];
    gr.addColorStop(0, `rgba(${c},${o.alpha})`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x0 - 8, -10); g.lineTo(x0 + 8, -10); g.lineTo(x1 + half, H); g.lineTo(x1 - half, H); g.fill();
  }
}
// 客席のペンライト：画面のいちばん下で、光の点が左右に揺れる。
function penlights(g, t, cx, o) {
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (let i = 0; i < o.n; i += 1) {
    const x = wrap(rnd(i, 1) * (W + 60) - cx * o.par, W + 60) - 30;
    const y = H - 6 - rnd(i, 2) * 26;
    const sw = Math.sin(t * (3.2 + rnd(i, 3) * 1.4) + rnd(i, 4) * 6.28) * 0.5;
    const len = 20 + rnd(i, 5) * 10;
    g.strokeStyle = `rgba(${o.cols[i % o.cols.length]},${o.alpha})`; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(sw) * len, y - Math.cos(sw) * len); g.stroke();
  }
}

// 舞台ごとの中身。数・色・速さはすべて見た目の好みで決めたもの。
const DRAW = {
  // 下北沢の夕方：西日に光る、あたたかい色のほこり
  shimokita(g, t, cx, cy, front) {
    if (!front) motes(g, t, cx, cy, { n: 24, col: '#ffe2b0', par: 0.3, rise: 6, drift: 10, size: 2.2, alpha: 0.62 });
  },
  // ネオサイタマの夜：雨
  neosaitama(g, t, cx, cy, front) {
    if (!front) rain(g, t, cx, { n: 84, col: '#aac8ff', par: 0.45, speed: 820, width: 1.2, alpha: 0.3 });
    else rain(g, t, cx, { n: 12, col: '#cfe0ff', par: 1.1, speed: 1250, width: 2, alpha: 0.3 });
  },
  // 大聖堂：金色のほこりが、ゆっくりのぼる
  cathedral(g, t, cx, cy, front) {
    if (!front) motes(g, t, cx, cy, { n: 30, col: '#ffd98a', par: 0.25, rise: 9, drift: 3, size: 2, alpha: 0.66 });
    else motes(g, t, cx, cy, { n: 6, col: '#ffe9b8', par: 0.9, rise: 14, drift: 5, size: 4.5, alpha: 0.16 });
  },
  // 朝の港：遠くのかもめと、潮風に流れる白い粒
  harbor(g, t, cx, cy, front) {
    if (front) return;
    gulls(g, t, cx, { n: 4, col: '#3c3246', alpha: 0.5 });
    motes(g, t, cx, cy, { n: 14, col: '#ffffff', par: 0.3, rise: 3, drift: 22, size: 1.5, alpha: 0.5 });
  },
  // ライブハウス：振れる照明と光の粒。手前の下に、客席のペンライト
  livehouse(g, t, cx, cy, front) {
    if (!front) {
      spots(g, t, cx, { n: 5, par: 0.2, w: 90, alpha: 0.2, cols: ['111,240,234', '255,159,214', '190,170,255'] });
      g.globalCompositeOperation = 'source-over';
      motes(g, t, cx, cy, { n: 22, col: '#dff8ff', par: 0.3, rise: 8, drift: 6, size: 1.8, alpha: 0.6 });
    } else penlights(g, t, cx, { n: 34, par: 0.6, alpha: 0.7, cols: ['111,240,234', '255,159,214', '255,236,150'] });
  },
  // 夜の水族館：のぼる泡
  aquarium(g, t, cx, cy, front) {
    if (!front) bubbles(g, t, cx, cy, { n: 26, col: '#bfeaff', par: 0.3, rise: 34, r0: 2, r1: 4.5, width: 1.3, alpha: 0.42 });
    else bubbles(g, t, cx, cy, { n: 6, col: '#d9f4ff', par: 0.95, rise: 62, r0: 7, r1: 6, width: 1.6, alpha: 0.2 });
  },
  // ぬるぬるの地下水路：水から のぼる桃色の泡と、うっすら光る粒
  waterway(g, t, cx, cy, front) {
    if (!front) {
      motes(g, t, cx, cy, { n: 16, col: '#ffc4e0', par: 0.3, rise: 10, drift: 8, size: 1.8, alpha: 0.6 });
      bubbles(g, t, cx, cy, { n: 14, col: '#ffc9e2', par: 0.35, rise: 26, r0: 2, r1: 5, width: 1.3, alpha: 0.45 });
    } else bubbles(g, t, cx, cy, { n: 5, col: '#e3d4ff', par: 0.95, rise: 48, r0: 6, r1: 7, width: 1.6, alpha: 0.2 });
  },
};

// t：遊びの中の時刻（秒）。camX, camY：カメラの位置（画面の画素）。front：手前の層か。
export function drawAmbient(g, theme, t, camX, camY, front = false) {
  if (!ambientOpt.on) return;
  const f = DRAW[theme];
  if (!f) return;
  g.save();
  f(g, t, camX, camY, front);
  g.restore();
}
