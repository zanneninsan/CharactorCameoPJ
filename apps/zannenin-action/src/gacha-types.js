// ガチャの景品の、種類ごとの受け持ち。景品の表（src/gacha-prizes.js）の type と、名前で結びつく。
// 種類を足すとき（動画・金貨・技など）は、TYPES に1つ書く。書くもの：
//   label            …… 種類の名前（「出るもの」に出る）
//   genre            …… コレクションの、どのジャンルに入るか（下の GENRES の id）。書き忘れは tools/check-gacha.mjs が止める
//   grant(prize, save) … もらったときにすること（はじめての1回だけ。持っている印は gacha.js が付けるので、無ければ書かなくてよい）。
//                        金貨なら save.data.coins += prize.data.n、技なら save.learn(prize.data.skill)。保存は呼ぶ側がする
//   repeat           …… true なら、2回め以降も grant する（かぶりの金貨に替えない。金貨のような、何度もらってもよい種類）
//   load(prize)      …… 大きく見せるのに要る物を読みはじめる
//   ready(prize)     …… 読めたか（演出は、これを少し待つ）
//   loadThumb・thumbReady …… 小さい絵についての、同じ2つ
//   size(prize)      …… 大きく見せるときの、縦横の比に使う大きさ { w, h }
//   draw(g, prize, box, t) …… 大きく見せる（ガチャの結果と、コレクションの大きい表示）。box は size の比に合わせた枠
//   card(g, prize, box) …… シェアのカードに大きく載せるとき（src/share.js。省くと draw。ゲームの中だけの案内が入る種類で書く）
//   thumb(g, prize, box, known) …… 小さく見せる（一覧・結果の画面・10回まとめて）。known=false は、影だけ
//   play             …… true なら、コレクションで選ぶと全画面で流れる（src/gallery-movie.js。中身は prize.data）。
//                        流す物をゲームの中に置いていない景品（YouTube にだけある物）は、流さずに、大きな札を出す。見分けるのは下の canPlay
//   note(prize)      …… 引いたときに、名前の右に添えるひとこと（省いてよい）
// TYPES に無い種類（新しい版の記録が残っていたときなど）は、UNKNOWN が受け持つ（落とさず「？」で出す。ジャンルは無く、「全部」と「未所持」にだけ出る）。
import { assets } from './assets.js';
import { DISP, BODY } from './fonts.js';
import { extMark } from './ui.js';
import { drawIcon } from './icons.js';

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
// 錠の印（暗い丸と、金の南京錠）。r は丸の半径
export function padlock(g, x, y, r) {
  g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = 'rgba(12,8,14,0.78)'; g.fill(); g.lineWidth = Math.max(1.5, r * 0.08); g.strokeStyle = '#ffd84a'; g.stroke();
  g.lineWidth = r * 0.17; g.beginPath(); g.moveTo(x - r * 0.27, y - r * 0.02); g.lineTo(x - r * 0.27, y - r * 0.26); g.arc(x, y - r * 0.26, r * 0.27, Math.PI, 0); g.lineTo(x + r * 0.27, y - r * 0.02); g.stroke();
  g.fillStyle = '#ffd84a'; g.beginPath(); g.roundRect(x - r * 0.45, y - r * 0.08, r * 0.9, r * 0.62, r * 0.1); g.fill();
  g.fillStyle = '#17131d'; g.beginPath(); g.arc(x, y + r * 0.15, r * 0.1, 0, Math.PI * 2); g.fill(); g.fillRect(x - r * 0.045, y + r * 0.15, r * 0.09, r * 0.22);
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

// コレクションのジャンル（2026-12-27 ユーザー指定：イラスト・映像・音楽・全部・未所持）。並びは、札の左から。
// all（全部）と rest（未所持）は、種類によらない。ほかは、TYPES の genre が同じ種類が入る
export const GENRES = [
  { id: 'all', name: '全部' },
  { id: 'art', name: 'イラスト' },
  { id: 'movie', name: '映像' },
  { id: 'music', name: '音楽' },
  { id: 'rest', name: '未所持' },
];

export const TYPES = {
  // 一枚絵。小さい絵は assets/gacha/th/<id>.jpg（tools/make-gacha-art.py が作る）
  still: {
    label: '一枚絵',
    genre: 'art',
    load: (p) => assets.loadLazy(p.data.img, p.data.url),
    ready: (p) => !!assets.img(p.data.img),
    size: (p) => { const im = assets.img(p.data.img); return im ? { w: im.width, h: im.height } : { w: 3, h: 2 }; },
    draw(g, p, box) {
      const im = assets.img(p.data.img);
      if (im) coverImg(g, im, box.x, box.y, box.w, box.h); else blank(g, box, assets.lazy[p.data.img] ? 'よみこみ中' : '絵を読みこめなかった'); // 開きなおすと、もう一度読む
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
// ムービーと曲：絵（動画の1コマか、キャラの絵）に、印（▶・♪）を重ねる。まだ持っていない物は、影だけで、印も出さない（種類が先に知れるため）
function mark(g, b, text, r) {
  const x = b.x + b.w / 2, y = b.y + b.h / 2;
  g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = 'rgba(12,8,14,0.72)'; g.fill(); g.lineWidth = Math.max(2, r * 0.09); g.strokeStyle = '#ffd84a'; g.stroke();
  g.fillStyle = '#ffd84a';
  if (text === '▶') { g.beginPath(); g.moveTo(x - r * 0.32, y - r * 0.48); g.lineTo(x + r * 0.54, y); g.lineTo(x - r * 0.32, y + r * 0.48); g.closePath(); g.fill(); } else { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${Math.round(r * 1.3)}px ${BODY}`; g.fillText(text, x, y + r * 0.05); }
  g.restore();
}
// ゲームの中で流せるか。流す物（動画・曲）を置いていない、YouTube にだけある景品は false（2026-12-27 ユーザー指定：ゲームの中には置かず、YouTube がよいという人にも対応する）
export const canPlay = (p) => !!typeOf(p).play && !!(p.data.video || p.data.audio);
// 外のページで見る物の印（src/ui.js の extMark。四角だけ）を、枠の右下のすみに（左下は星、左上は「はじめて」、右上は「大満足」の字が出る）
function away(g, b, r) {
  const x = b.x + b.w - r - 7, y = b.y + b.h - r - 7, s = r * 1.05;
  g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = 'rgba(12,8,14,0.86)'; g.fill(); g.lineWidth = Math.max(2, r * 0.11); g.strokeStyle = '#fff3c4'; g.stroke(); g.restore();
  extMark(g, x - s / 2, y, { size: s, word: false });
}
// 絵が届いていない物の、題名だけの札
function titleCard(g, p, { x, y, w, h }) {
  const bg = g.createLinearGradient(x, y, x + w, y + h); bg.addColorStop(0, '#4a1a2c'); bg.addColorStop(1, '#170b12');
  g.save(); g.fillStyle = bg; g.fillRect(x, y, w, h);
  const m = h * 0.07; g.strokeStyle = 'rgba(255,216,74,0.55)'; g.lineWidth = Math.max(1, h * 0.006); g.strokeRect(x + m, y + m, w - m * 2, h - m * 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const line = (text, size, font, cy, color) => { g.font = `${font[0]} ${size}px ${font[1]}`; const full = g.measureText(text).width, room = w - m * 4; if (full > room) g.font = `${font[0]} ${Math.max(size * 0.6, size * room / full)}px ${font[1]}`; g.fillStyle = color; g.fillText(text, x + w / 2, cy, room); };
  line(p.name, h * 0.15, [800, DISP], y + h * 0.44, '#ffd84a'); line(p.who, h * 0.085, [700, BODY], y + h * 0.63, '#fff3c4');
  g.restore();
}
const playable = (label, genre, sign) => ({
  ...TYPES.still, label, genre, play: true,
  note: (p) => (canPlay(p) ? 'コレクションで、いつでも流せる' : 'コレクションから、YouTube で見られる'),
  // 絵の無い物（YouTube にだけあって、絵が届いていない）は、読む物が無い
  load: (p) => (p.data.img ? TYPES.still.load(p) : Promise.resolve(true)),
  ready: (p) => !p.data.img || TYPES.still.ready(p),
  size: (p) => (p.data.img ? TYPES.still.size(p) : { w: 16, h: 9 }),
  loadThumb: (p) => (p.data.img ? loadThumb(p) : Promise.resolve(true)),
  thumbReady: (p) => !p.data.img || TYPES.still.thumbReady(p),
  draw(g, p, box, t) { if (p.data.img) TYPES.still.draw(g, p, box, t); else titleCard(g, p, box); if (p.lock) return; if (canPlay(p)) mark(g, box, sign, 46); else away(g, box, 26); },
  thumb(g, p, box, known) {
    if (p.data.img) TYPES.still.thumb(g, p, box, known); else if (known) titleCard(g, p, box); else blank(g, box, '');
    if (known && !p.lock) { if (canPlay(p)) mark(g, box, sign, Math.min(24, box.h * 0.22)); else away(g, box, Math.min(17, box.h * 0.16)); }
  },
});
// プレイヤーのアイコン。絵は1枚（assets/icons/<id>.webp）だけで、一覧用の小さい絵は作らない。持っていれば、プロフィールで選べる（src/icons.js の ownedIcons）
const loadIcon = (p) => assets.loadLazy(`icon/${p.data.icon}`, p.data.img), iconReady = (p) => !!assets.img(`icon/${p.data.icon}`);
function iconBack(g, { x, y, w, h }) {
  const bg = g.createRadialGradient(x + w / 2, y + h * 0.44, h * 0.1, x + w / 2, y + h * 0.44, w * 0.62); bg.addColorStop(0, '#4a3a5c'); bg.addColorStop(1, '#17111f');
  g.fillStyle = bg; g.fillRect(x, y, w, h);
}
TYPES.icon = {
  label: 'アイコン',
  genre: 'art', // 仮。札はユーザー指定の5つのままにして、イラストに入れる
  load: loadIcon, ready: iconReady, loadThumb: loadIcon, thumbReady: iconReady,
  size: () => ({ w: 3, h: 2 }),
  draw(g, p, box) {
    const { x, y, w, h } = box, cx = x + w / 2;
    const R = h * 0.32;
    iconBack(g, box); drawIcon(g, p.data.icon, cx, y + h * 0.43, R * 2, { ring: '' });
    g.save(); g.strokeStyle = '#d4a72c'; g.lineWidth = Math.max(2, h * 0.011); g.beginPath(); g.arc(cx, y + h * 0.43, R, 0, Math.PI * 2); g.stroke(); // 大きい丸では、icons.js の輪（直径の4%）は太すぎる
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `800 ${Math.round(h * 0.046)}px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText('ホームの「プロフィール」で、アイコンに選べる', cx, y + h * 0.87, w - 32);
    if (p.data.note) { g.font = `700 ${Math.round(h * 0.034)}px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(p.data.note, cx, y + h * 0.94, w - 32); } // 公式の決まりで要る明記。消さない
    g.restore();
  },
  thumb(g, p, box, known) {
    if (!known) { blank(g, box, ''); return; }
    iconBack(g, box); drawIcon(g, p.data.icon, box.x + box.w / 2, box.y + box.h / 2, box.h * 0.86);
  },
};
TYPES.icon.card = (g, p, box) => TYPES.icon.thumb(g, p, box, true); // 「ホームのプロフィールで選べる」の案内は、カードには要らない
TYPES.movie = playable('ムービー', 'movie', '▶');
TYPES.song = playable('曲', 'music', '♪');
const UNKNOWN = { label: '？', load: () => Promise.resolve(true), ready: () => true, size: () => ({ w: 3, h: 2 }), draw: (g, p, box) => blank(g, box, '？'), loadThumb: () => Promise.resolve(true), thumbReady: () => true, thumb: (g, p, box) => blank(g, box, '？') };
// 錠つきの写し（src/gacha-lock.js の viewOf。lock が 'show' か 'hide'）の描き方。もとの種類の上に重ねるので、種類を足しても、ここは直さなくてよい。
//   show …… もとの絵に暗い幕と錠を重ねる（▶・♪ は出さない）。hide …… 絵を読まず、「？」の札と錠だけ。どちらも、流せない・シェアのカードには使わない
const veil = (g, b, a) => { g.save(); g.fillStyle = `rgba(10,8,14,${a})`; g.fillRect(b.x, b.y, b.w, b.h); g.restore(); };
function sealCard(g, b) { // 伏せる物の札。錠は、字に重ねず、下に置く
  const bg = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h); bg.addColorStop(0, '#2c2436'); bg.addColorStop(1, '#120d17');
  g.save(); g.fillStyle = bg; g.fillRect(b.x, b.y, b.w, b.h);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(b.h * 0.4)}px ${DISP}`; g.fillStyle = 'rgba(255,243,196,0.5)'; g.fillText('？', b.x + b.w / 2, b.y + b.h * 0.32);
  g.restore(); padlock(g, b.x + b.w / 2, b.y + b.h * 0.72, b.h * 0.18);
}
const SEALED = new Map();
function sealed(ty, lock) {
  const key = SEALED.get(ty) || {}; SEALED.set(ty, key);
  const base = { label: ty.label, genre: ty.genre, play: false, note: (p) => p.hint };
  return (key[lock] ||= lock === 'show' ? {
    ...ty, ...base, card: undefined,
    draw(g, p, b, t) { ty.draw(g, p, b, t); veil(g, b, 0.62); padlock(g, b.x + b.w / 2, b.y + b.h / 2, Math.min(64, b.h * 0.2)); },
    thumb(g, p, b, known) { ty.thumb(g, p, b, known); if (known) { veil(g, b, 0.5); padlock(g, b.x + b.w / 2, b.y + b.h / 2, Math.min(26, b.h * 0.24)); } },
  } : {
    ...base, load: () => Promise.resolve(true), ready: () => true, loadThumb: () => Promise.resolve(true), thumbReady: () => true, size: () => ({ w: 3, h: 2 }),
    draw: (g, p, b) => sealCard(g, b), thumb: (g, p, b, known) => { if (known) sealCard(g, b); else blank(g, b, ''); },
  });
}
export const typeOf = (p) => { const ty = (p && Object.prototype.hasOwnProperty.call(TYPES, p.type) && TYPES[p.type]) || UNKNOWN; return p && p.lock ? sealed(ty, p.lock) : ty; };
