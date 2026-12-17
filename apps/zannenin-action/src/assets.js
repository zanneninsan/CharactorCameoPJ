// 画像とスプライトシートの読み込み。ファイルが無いものは null のまま進む（仮の図形で描く）。
// スプライトシートは tools/slice-sheet.py が作る「等間隔のコマ」＋ JSON。
//   JSON: { cw, ch, cols, n, ax, ay, bbox:[{x,y,w,h}...] }
//   コマ i は (i%cols*cw, floor(i/cols)*ch, cw, ch)。各コマの基準点（足もと中央）は (ax, ay)。

const SHEETS = [
  'p-run', 'p-move', 'p-attack', 'p-attack2', 'p-attack3', 'p-special',
  'e-slime', 'e-octo', 'e-squid', 'e-snail', 'e-jelly', 'boss-kraken', 'boss-squid', 'items',
  'tiles-shimokita', 'tiles-neosaitama', 'tiles-cathedral',
];
const IMAGES = {
  'bg-shimokita': 'assets/bg/bg-shimokita.jpg',
  'bg-neosaitama': 'assets/bg/bg-neosaitama.jpg',
  'bg-cathedral': 'assets/bg/bg-cathedral.jpg',
  'cutin-special': 'assets/ui/cutin-special.jpg',
  'cutin-ultimate': 'assets/ui/cutin-ultimate.jpg',
  'cutin-pillar': 'assets/ui/cutin-pillar.jpg',
  'cutin-tea': 'assets/ui/cutin-tea.jpg',
  'result-clear': 'assets/ui/result-clear.jpg',
  'title-kv': 'assets/ui/title-kv.jpg',
  'logo-title': 'assets/ui/logo-title.png',
  'logo-words': 'assets/ui/logo-words.png',
  'fx-kanji': 'assets/ui/fx-kanji.jpg',
  'fx-anime': 'assets/ui/fx-anime.jpg',
  'hud-face': 'assets/ui/hud-face.jpg',
};
// 絵の中の位置を書いた JSON（画像で持っている文字の切り出し位置）
const DATA = {
  'logo-words': 'assets/ui/logo-words.json',
  'fx-kanji': 'assets/ui/fx-kanji.json',
  'fx-anime': 'assets/ui/fx-anime.json',
};

// 絵を差し替えたら、この文字を変える（ブラウザに古い絵が残らないようにするため）
const ASSET_VER = '20261217h';

function loadImageOnce(url) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = url;
  });
}
// 回線の調子で1回失敗しても、もう1回だけ試す
async function loadImage(url) {
  return (await loadImageOnce(url)) || loadImageOnce(`${url}&r=1`);
}
async function loadJsonOnce(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}
async function loadJson(url) {
  return (await loadJsonOnce(url)) || loadJsonOnce(`${url}&r=1`);
}

export const assets = {
  images: {},
  sheets: {},
  datas: {},
  ready: false,
  async loadAll(onProgress) {
    const v = `?v=${ASSET_VER}`;
    const jobs = [];
    let done = 0;
    const total = SHEETS.length + Object.keys(IMAGES).length + Object.keys(DATA).length;
    const tick = () => { done += 1; if (onProgress) onProgress(done / total); };
    for (const name of SHEETS) {
      jobs.push((async () => {
        const meta = await loadJson(`assets/sprites/${name}.json${v}`);
        if (meta) {
          const img = await loadImage(`assets/sprites/${name}.png${v}`);
          if (img) this.sheets[name] = { img, ...meta };
        }
        tick();
      })());
    }
    for (const [name, url] of Object.entries(IMAGES)) {
      jobs.push((async () => {
        const img = await loadImage(url + v);
        if (img) this.images[name] = img;
        tick();
      })());
    }
    for (const [name, url] of Object.entries(DATA)) {
      jobs.push((async () => {
        const d = await loadJson(url + v);
        if (d) this.datas[name] = d;
        tick();
      })());
    }
    await Promise.all(jobs);
    this.ready = true;
  },
  img(name) { return this.images[name] || null; },
  data(name) { return this.datas[name] || null; },
  sheet(name) { return this.sheets[name] || null; },
};

// コマを描く。(x, y) は足もと中央。scale は拡大率、flip で左右反転。描けたら true。
export function drawFrame(g, sheetName, i, x, y, scale = 1, flip = false, alpha = 1) {
  const s = assets.sheets[sheetName];
  if (!s) return false;
  const idx = Math.max(0, Math.min(s.n - 1, i | 0));
  const sx = (idx % s.cols) * s.cw;
  const sy = Math.floor(idx / s.cols) * s.ch;
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (flip) g.scale(-1, 1);
  if (alpha !== 1) g.globalAlpha *= alpha;
  g.drawImage(s.img, sx, sy, s.cw, s.ch, -s.ax * scale, -s.ay * scale, s.cw * scale, s.ch * scale);
  g.restore();
  return true;
}
