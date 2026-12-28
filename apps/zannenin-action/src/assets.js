// 画像とスプライトシートの読み込み。ファイルが無いものは null のまま進む（仮の図形で描く）。
// スプライトシートは tools/slice-sheet.py が作る「等間隔のコマ」＋ JSON。
//   JSON: { cw, ch, cols, n, ax, ay, bbox:[{x,y,w,h}...] }
//   コマ i は (i%cols*cw, floor(i/cols)*ch, cw, ch)。各コマの基準点（足もと中央）は (ax, ay)。
// 軽い写し（.webp。tools/make-webp.py が作る）がある絵は、webp-sheets.js の一覧に載っている。載っていない絵は .png を読む。
import { WEBP_SHEETS } from './webp-sheets.js';
import { ASSET_SUMS } from './asset-sums.js';
import { retry, QUICK } from './retry.js';

const SHEETS = [
  'p-run', 'p-move', 'p-attack', 'p-attack2', 'p-attack3', 'p-special',
  'e-slime', 'e-octo', 'e-squid', 'e-snail', 'e-jelly', 'boss-kraken', 'boss-squid', 'items',
  'e-crab', 'e-puffer', 'e-eel', 'e-flyfish', 'e-turret', 'gimmicks',
  'tiles-shimokita', 'tiles-neosaitama', 'tiles-cathedral',
  'tiles-harbor', 'e-star', 'e-urchin', 'boss-crab',
  'tiles-aquarium', 'e-seahorse', 'e-clione', 'boss-angler',
  'tiles-livehouse',
  'tiles-waterway',
  'parts', // からくり（色玉・色ブロック・鍵など。parts-draw.js）
];
const IMAGES = {
  'bg-shimokita': 'assets/bg/bg-shimokita.jpg',
  'bg-neosaitama': 'assets/bg/bg-neosaitama.jpg',
  'bg-cathedral': 'assets/bg/bg-cathedral.jpg',
  'bg-harbor': 'assets/bg/bg-harbor.jpg',
  'bg-aquarium': 'assets/bg/bg-aquarium.jpg',
  'bg-livehouse': 'assets/bg/bg-livehouse.jpg',
  'bg-waterway': 'assets/bg/bg-waterway.jpg',
  'cutin-special': 'assets/ui/cutin-special.jpg',
  'cutin-ultimate': 'assets/ui/cutin-ultimate.jpg',
  'cutin-pillar': 'assets/ui/cutin-pillar.jpg',
  'cutin-tea': 'assets/ui/cutin-tea.jpg',
  'result-clear': 'assets/ui/result-clear.jpg',
  'result-over': 'assets/ui/result-over.jpg',
  'cutin-defeat': 'assets/ui/cutin-defeat.jpg',
  'title-kv': 'assets/ui/title-kv.jpg',
  'logo-title': 'assets/ui/logo-title.png',
  'logo-words': 'assets/ui/logo-words.png',
  'fx-kanji': 'assets/ui/fx-kanji.jpg',
  'fx-anime': 'assets/ui/fx-anime.jpg',
  'hud-face': 'assets/ui/hud-face.jpg',
};
// 題名の画面に要る絵（IMAGES の名前）。これだけ読めたら題名を出す。題名の画面で新しい絵を使うようにしたら、ここへ足す。
export const FIRST = ['title-kv', 'logo-title'];
// 絵の中の位置を書いた JSON（画像で持っている文字の切り出し位置）
const DATA = {
  'logo-words': 'assets/ui/logo-words.json',
  'fx-kanji': 'assets/ui/fx-kanji.json',
  'fx-anime': 'assets/ui/fx-anime.json',
};

// 自機1体ぶんの絵の名前（どのキャラも同じ名前・同じコマの並びで持つ）
const CHAR_SHEETS = ['p-run', 'p-move', 'p-attack', 'p-attack2', 'p-attack3', 'p-special'];
// 追加の動きの絵（持っているキャラだけ。characters.js の sheets に名前を書く。main.js が charSheets へ写す）。
// 例：'p-idle'（待機）、'p-glide'（ふわり降下）。コマ数と並びは絵ごとに自由で、JSON の n と cols から読む。
const CHAR_IMAGES = ['hud-face', 'cutin-special', 'cutin-pillar', 'cutin-tea', 'cutin-ultimate', 'result-clear'];
// 持っているキャラだけが読む絵（characters.js の stills に名前を書く。main.js が charExtra へ写す）。
// 例：'result-over'（ゲームオーバーの画面の絵）。無いキャラは、ゲームの側で代わりの見せ方をする。

// 絵を差し替えたら、この文字を変える（ブラウザに古い絵が残らないようにするため。公開版では、下の kept が絵ごとの要約に置きかえる）
const ASSET_VER = '20261227-erise-step';

// 動きの絵の置き場所。key は絵の接頭辞（'' や 'niku/'）、n は絵の名前
const sheetUrl = (key, n) => `assets/sprites/${key}${n}.${WEBP_SHEETS[key] && WEBP_SHEETS[key][n] ? 'webp' : 'png'}`;

// 公開版では、絵ごとの中身の要約（asset-sums.js。tools/make-site.mjs が書く）を ?v= に付け、手元の控えを、期限が切れていても
// 確かめ直さずに使う（force-cache）。中身が変われば URL が変わるので、古い絵は残らない。GitHub Pages は、公開のたびに
// 全ファイルの日時が新しくなり、確かめ直すと、変わっていない絵まで落とし直しになるため（README「変わっていない絵を落とし直さない」）。
const sumOf = (url) => ASSET_SUMS[url.split('?')[0]] || '';
const kept = (url) => (sumOf(url) ? `${url.split('?')[0]}?v=${sumOf(url)}` : url);
const KEEP = { cache: 'force-cache' };
// この端末で読めたことのある絵と切り出しの要約（localStorage）。控えから読むのは、これに載っている物だけにする。はじめての絵まで fetch で
// 受け取ると、画面を描く合間にしか受け取れず、描くのが重い端末では、<img> の3倍の時間がかかった（2026-12-26 に測った）。
const SEEN_KEY = 'zanact.art';
let seen = null, seenSoon = 0;
function seenSet() {
  if (!seen) { try { seen = new Set((localStorage.getItem(SEEN_KEY) || '').split(' ').filter(Boolean)); } catch { seen = new Set(); } }
  return seen;
}
function markSeen(url) {
  const s = sumOf(url);
  if (!s || seenSet().has(s)) return;
  seen.add(s); storeSeen();
}
function forget(url) { if (seenSet().delete(sumOf(url))) storeSeen(); }
function storeSeen() {
  if (seenSoon) return;
  seenSoon = setTimeout(() => {
    seenSoon = 0;
    const now = new Set(Object.values(ASSET_SUMS)); // いまの版に無い絵は、忘れる
    try { localStorage.setItem(SEEN_KEY, [...seen].filter((x) => now.has(x)).join(' ')); } catch { /* 覚えられなくても、ふつうに読む */ }
  }, 500);
}

function loadImageOnce(url) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = url;
  });
}
// 前に読んだ絵を、控えから読む。<img> は控えの使い方を選べないので、fetch で受け取ってから絵にする
async function loadImageKept(url) {
  const r = await fetch(url, KEEP);
  if (!r.ok) return null;
  const own = URL.createObjectURL(await r.blob());
  try { return await loadImageOnce(own); } finally { URL.revokeObjectURL(own); }
}
const loadJsonOnce = async (url, opt) => { const r = await fetch(url, opt); return r.ok ? r.json() : null; };
// 回線や配信の調子で失敗したら、間をあけて数回やり直す（retry.js）。控えを使うのは、1回目だけ。
// ブラウザは「見つからない」の返事も控えに残し、force-cache は期限の切れた物も使うので、失敗の控えを使い回さないように、
//   - 覚える（markSeen）のは、1回目のアドレスのまま読めたときだけ（やり直しで読めた物は、元のアドレスに失敗が残っているかもしれない）
//   - 控えから読めなければ忘れて（forget）、やり直しからは、ふつうに読む
function load(url, waits, plain, fromKeep, again = plain) {
  let n = 0;
  return retry(async (u) => {
    if (n++) return again(u);
    if (!seenSet().has(sumOf(url))) { const got = await plain(u); if (got) markSeen(url); return got; }
    let got = null;
    try { got = await fromKeep(u); } finally { if (!got) forget(url); }
    return got;
  }, kept(url), waits);
}
const loadImage = (url, waits) => load(url, waits, loadImageOnce, loadImageKept);
const loadJson = (url, waits) => load(url, waits, loadJsonOnce, (u) => loadJsonOnce(u, KEEP), (u) => loadJsonOnce(u, { cache: 'reload' }));

export const assets = {
  images: {},
  sheets: {},
  datas: {},
  ready: false,
  // 残りの読み込みの進み具合（0〜1。待ちの画面の棒に使う）
  restK: 0,
  // 最初の読み込み（2026-12-24、0.13.3）：題名の画面に要る絵（FIRST）だけ。これが済んだら題名を出す。
  // 残り（動きの絵・敵・舞台・カットインなど）は loadRest が後ろで読みつづけ、全部そろうと ready が true になる。
  // 題名より先の画面は、残りと、選んであるキャラの絵がそろう（main.js の app.heavyReady）のを待ってから開く（main.js の app.go）。
  async loadFirst(onProgress) {
    const v = `?v=${ASSET_VER}`;
    let done = 0;
    await Promise.all(FIRST.map(async (name) => {
      // 早めにあきらめて題名を出す（無くても字の題名で出る）。読めなかったぶんは、loadRest がもう一度読む
      const img = await loadImage(IMAGES[name] + v, QUICK);
      if (img) this.images[name] = img;
      done += 1; if (onProgress) onProgress(done / FIRST.length);
    }));
  },
  // 全部を待つ読み方（道具・確認用。ゲームは loadFirst → loadRest の順に呼ぶ）
  async loadAll(onProgress) {
    await this.loadFirst();
    await this.loadRest(onProgress);
  },
  // 全部そろったら true。読めない物が残ったら false（もう一度呼ぶと、読めていない物だけを読みにいく）
  loadRest(onProgress) {
    if (!this.rest) this.rest = this.loadRestNow(onProgress).then((ok) => { if (!ok) this.rest = null; return ok; });
    return this.rest;
  },
  async loadRestNow(onProgress) {
    const v = `?v=${ASSET_VER}`;
    const jobs = [];
    let done = 0;
    this.restK = 0;
    // 残念院さん（接頭辞なし）の追加の動きの絵は、ここで一緒に読む
    const need = [...SHEETS, ...(this.charSheets[''] || [])];
    const sheetNames = [...need, ...(this.charOpt[''] || [])].filter((name) => !this.sheets[name]);
    const imageNames = Object.keys(IMAGES).filter((name) => !this.images[name]);
    const dataNames = Object.entries(DATA).filter(([name]) => !this.datas[name]);
    const total = sheetNames.length + imageNames.length + dataNames.length;
    const tick = () => { done += 1; this.restK = done / total; if (onProgress) onProgress(done / total); };
    for (const name of sheetNames) {
      jobs.push((async () => {
        await this.loadSheet(name); // ホームのために先に読んだ絵（loadHome）は、二度読まない
        tick();
      })());
    }
    for (const name of imageNames) {
      const url = IMAGES[name];
      jobs.push((async () => {
        const img = await loadImage(url + v);
        if (img) this.images[name] = img;
        tick();
      })());
    }
    for (const [name, url] of dataNames) {
      jobs.push((async () => {
        const d = await loadJson(url + v);
        if (d) this.datas[name] = d;
        tick();
      })());
    }
    await Promise.all(jobs);
    // 「あれば使う絵」（charOpt）は、欠けていてもそろったことにする
    this.ready = need.every((n) => this.sheets[n]) && Object.keys(IMAGES).every((n) => this.images[n]) && Object.keys(DATA).every((n) => this.datas[n]);
    return this.ready;
  },
  // 追加の自機（残念院さん以外）の絵。key は '<ID>/' のようなフォルダ名つきの接頭辞で、
  // スプライトは assets/sprites/<key>p-*.png、顔・カットイン・クリア絵は assets/ui/<key>*.jpg に置く。
  // 選ばれたときに読み込む（使わないキャラの絵で、最初の読み込みを重くしない）。
  charState: {},
  charExtra: {},
  charSheets: {},
  // 通常の絵とは別に、弾などで使う1枚絵。無いときは各描画側が図形で代える。
  charEffects: {},
  // あれば使う動きの絵（characters.js の optSheets。「動きのつなぎ」の p-trans など）。読めなくても、そのキャラ・色ちがいは選べる（その絵を使う動きが、元の絵で出るだけ）
  charOpt: {},
  // まだ無い一枚絵の名前（characters-hidden.js の lacks）。読みにいかない（無いファイルを読むと、コンソールにエラーが出るため）
  charLacks: {},
  // そのキャラの「遊ぶための絵」を、1つずつ読む手順の並び（動きの絵 → 一枚絵。読めている物は、呼んでもすぐ終わる）。
  // loadChar は全部を一度に呼び、キャラクターの画面の先読み（char-queue.js の createAhead）は、少しずつ呼ぶ。
  charJobs(key, opt = {}) {
    const names = [...CHAR_SHEETS, ...(opt.sheets || this.charSheets[key] || [])];
    const stills = opt.spritesOnly ? [] : [...CHAR_IMAGES, ...(this.charExtra[key] || [])].filter((x) => !(this.charLacks[key] || []).includes(x));
    const effects = opt.spritesOnly ? [] : this.charEffects[key] || [];
    return {
      names, // 追加の動きの絵も、技や待機で使うので、そろっていないと選べない
      run: [
        // あれば使う絵は、そろっているかの判定（names）に入れない
        ...[...names, ...(opt.optSheets || this.charOpt[key] || [])].map((n) => () => this.loadSheet(key + n)),
        ...stills.map((n) => () => this.loadLazy(key + n, `assets/ui/${key}${n}.jpg`)),
        ...effects.map((n) => () => this.loadLazy(key + n, `assets/sprites/${key}${n}.png`)),
      ],
    };
  },
  // opt.sheets：追加の動きの絵の名前（省くと、そのキャラのもの）。opt.spritesOnly：動きの絵だけ読む（色ちがい用）。
  loadChar(key, opt = {}) {
    if (!key) return Promise.resolve(true);
    if (this.charState[key]) return this.charState[key].promise;
    const st = { done: false, promise: null };
    this.charState[key] = st;
    const { names, run } = this.charJobs(key, opt);
    st.promise = Promise.all(run.map((f) => f())).then(() => {
      // 動きの絵が1枚でも読めなかったら失敗（回線が切れたときなど）。そのキャラは選べないままにして、
      // 次に選択画面を開いたときにもう一度読みにいけるようにする。
      const ok = names.every((n) => !!this.sheets[key + n]);
      st.done = ok;
      if (!ok && this.charState[key] === st) delete this.charState[key];
      return ok;
    });
    return st.promise;
  },
  // 色ちがいの絵。動きの絵だけを、assets/sprites/<key>p-*.png から読む（顔・カットイン・クリア絵は、元のキャラのものを使う）。
  // key は色ちがいの接頭辞、base は元のキャラの接頭辞（追加の動きの絵の名前を、元のキャラから引く）。
  skinOpt(base) { return { sheets: this.charSheets[base] || [], optSheets: this.charOpt[base] || [], spritesOnly: true }; },
  loadSkin(key, base) { return this.loadChar(key, this.skinOpt(base)); },
  // 動きの絵が全部そろっているときだけ、そのキャラを使える（＝遊べる）。立ち姿を見せられるだけの状態は、player-look.js の lookReady
  charReady(key) { return !key || !!(this.charState[key] && this.charState[key].done); },
  // あとから読む絵（その場面に入るときに読む。最初の読み込みを重くしない）。例：エンディングの一枚絵。
  // 読めたら images[name] に入る（読めなければ入らない。呼ぶ側が、代わりの絵で出す）。読めなかったときは、次に呼ばれたらもう一度試す。
  lazy: {},
  // waits：やり直しの間（省くと、ふつうの WAITS）
  loadLazy(name, url, waits) {
    if (this.images[name]) return Promise.resolve(true);
    if (!this.lazy[name]) {
      this.lazy[name] = loadImage(`${url}?v=${ASSET_VER}`, waits).then((img) => {
        if (img) this.images[name] = img; else delete this.lazy[name];
        return !!img;
      });
    }
    return this.lazy[name];
  },
  // 切り出しの表（JSON。0.4KBほど）だけを読む。絵を落とさずに、コマの大きさを知りたいとき（キャラ選びの、背丈の倍率。player-look.js の playerScale）
  cuts: {},
  loadCut(name, waits) {
    if (this.cut(name)) return Promise.resolve(true);
    const id = `cut:${name}`;
    if (!this.lazy[id]) {
      this.lazy[id] = loadJson(`assets/sprites/${name}.json?v=${ASSET_VER}`, waits).then((d) => {
        if (d) this.cuts[name] = d; else delete this.lazy[id];
        return !!d;
      });
    }
    return this.lazy[id];
  },
  cut(name) { return this.sheets[name] || this.cuts[name] || null; },
  // 動きの絵を1枚だけ、あとから読む（キャラの一式は要らないとき。例：小話の、うーぱの影）
  loadSheet(name, waits) {
    if (this.sheets[name]) return Promise.resolve(true);
    const id = `sheet:${name}`, v = `?v=${ASSET_VER}`;
    if (!this.lazy[id]) {
      this.lazy[id] = (async () => {
        const meta = await this.loadCut(name, waits) && this.cuts[name], cut = name.lastIndexOf('/') + 1, img = meta && await loadImage(`${sheetUrl(name.slice(0, cut), name.slice(cut))}${v}`, waits);
        if (!img) { delete this.lazy[id]; return false; }
        if (!this.sheets[name]) this.sheets[name] = { img, ...meta };
        return true;
      })();
    }
    return this.lazy[id];
  },
  // ホーム（src/home.js）に要る絵を、残りより先に読む：選んであるキャラの待機の絵と、うしろの舞台の絵（IMAGES の名前）
  // waits：やり直しの間（起動のときは []＝1回だけ。だめなら、残りの読み込みに任せて、そちらを待たせない）
  loadHome(sheet, bg, waits) { return Promise.all([sheet ? this.loadSheet(sheet, waits) : true, bg && IMAGES[bg] ? this.loadLazy(bg, IMAGES[bg], waits) : true]); },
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
