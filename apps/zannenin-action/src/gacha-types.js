// ガチャの景品の、種類ごとの受け持ち。景品の表（src/gacha-prizes.js）の type と、名前で結びつく。
// 種類を足すとき（動画・金貨・技など）は、TYPES に1つ書く。書くもの：
//   label            …… 種類の名前（「出るもの」に出る）
//   grant(prize, save) … もらったときにすること（はじめての1回だけ。持っている印は gacha.js が付けるので、無ければ書かなくてよい）。
//                        金貨なら save.data.coins += prize.data.n、技なら save.learn(prize.data.skill)。保存は呼ぶ側がする
//   repeat           …… true なら、2回め以降も grant する（かぶりの金貨に替えない。金貨のような、何度もらってもよい種類）
//   load(prize)      …… 大きく見せるのに要る物を読みはじめる
//   ready(prize)     …… 読めたか（演出は、これを少し待つ）
//   loadThumb・thumbReady …… 小さい絵についての、同じ2つ
//   size(prize)      …… 大きく見せるときの、縦横の比に使う大きさ { w, h }
//   draw(g, prize, box, t) …… 大きく見せる（ガチャの結果と、コレクションの大きい表示）。box は size の比に合わせた枠
//   thumb(g, prize, box, known) …… 小さく見せる（一覧・結果の画面・10回まとめて）。known=false は、影だけ
// TYPES に無い種類（新しい版の記録が残っていたときなど）は、UNKNOWN が受け持つ（落とさず「？」で出す）。
import { assets } from './assets.js';
import { DISP, BODY } from './fonts.js';

// 絵を、枠いっぱいに切り出して置く（比が違うぶんは、上寄りの中央を使う）
export function coverImg(g, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.3, sw, sh, x, y, w, h);
}
function blank(g, { x, y, w, h }, text) {
  g.fillStyle = '#17131d'; g.fillRect(x, y, w, h);
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,243,196,0.6)';
  g.font = text === '？' ? `800 ${Math.round(h * 0.4)}px ${DISP}` : `700 ${Math.max(12, Math.min(20, Math.round(h * 0.12)))}px ${BODY}`;
  g.fillText(text, x + w / 2, y + h / 2, w - 8);
  g.restore();
}
const thumbName = (p) => `gacha-th/${p.id}`;

// 小さい絵を読む。読めなかったとき（回線が切れたなど）は、3秒あけてから、もう一度試す（描くたびに読みにいかない）
const tried = new Map();
function loadThumb(p) {
  const n = thumbName(p), now = Date.now();
  if (assets.img(n)) return Promise.resolve(true);
  if (!assets.lazy[n] && now - (tried.get(n) || 0) < 3000) return Promise.resolve(false);
  tried.set(n, now);
  return assets.loadLazy(n, `assets/gacha/th/${p.id}.jpg`);
}

export const TYPES = {
  // 一枚絵。小さい絵は assets/gacha/th/<id>.jpg（tools/make-gacha-art.py が作る）
  still: {
    label: '一枚絵',
    load: (p) => assets.loadLazy(p.data.img, p.data.url),
    ready: (p) => !!assets.img(p.data.img),
    size: (p) => { const im = assets.img(p.data.img); return im ? { w: im.width, h: im.height } : { w: 3, h: 2 }; },
    draw(g, p, box) {
      const im = assets.img(p.data.img);
      if (im) coverImg(g, im, box.x, box.y, box.w, box.h); else blank(g, box, 'よみこみ中');
    },
    loadThumb,
    thumbReady: (p) => !!assets.img(thumbName(p)),
    thumb(g, p, box, known) {
      const im = assets.img(thumbName(p));
      if (!im) { loadThumb(p); blank(g, box, known ? 'よみこみ中' : ''); } else coverImg(g, im, box.x, box.y, box.w, box.h);
      if (!known) { g.fillStyle = 'rgba(10,8,14,0.9)'; g.fillRect(box.x, box.y, box.w, box.h); }
    },
  },
};
const UNKNOWN = { label: '？', load: () => Promise.resolve(true), ready: () => true, size: () => ({ w: 3, h: 2 }), draw: (g, p, box) => blank(g, box, '？'), loadThumb: () => Promise.resolve(true), thumbReady: () => true, thumb: (g, p, box) => blank(g, box, '？') };
export const typeOf = (p) => (p && Object.prototype.hasOwnProperty.call(TYPES, p.type) && TYPES[p.type]) || UNKNOWN;
