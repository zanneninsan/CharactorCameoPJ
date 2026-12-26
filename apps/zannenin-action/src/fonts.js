// 文字まわり。書体の使い分けと、画像で持っている文字（題名ロゴ・技名の筆文字・光る漢字）の描画。
// 書体はすべて SIL Open Font License（assets/fonts/ に woff2 とライセンス文）。
//   DISP  見出し・メニュー・ステージ名 …… Kaisei Tokumin ExtraBold（古風で太い明朝。教団の荘厳さ）
//   POP   掛け声・合いの手・弾幕 …………… Reggae One（少年漫画の描き文字。勢い）
//   BODY  説明・操作・看板 ………………… Zen Kaku Gothic New Bold / Black（小さくても読める角ゴシック）
//   NUM   金貨・時間・レベルなどの数字 … Cinzel Black（碑文の大文字。金の数字に合う）
//   HIT   ダメージ・連撃の数字 …………… Racing Sans One（前のめりの斜体。速さ）
import { assets } from './assets.js';

export const DISP = '"Kaisei Tokumin", "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", serif';
export const POP = '"Reggae One", "Kaisei Tokumin", "Yu Gothic UI", sans-serif';
export const BODY = '"Zen Kaku Gothic New", "Yu Gothic UI", "Hiragino Sans", "Noto Sans JP", sans-serif';
export const NUM = '"Cinzel", "Kaisei Tokumin", serif';
export const HIT = '"Racing Sans One", "Reggae One", sans-serif';

export const FACES = ['800 20px "Kaisei Tokumin"', '400 20px "Reggae One"', '700 20px "Zen Kaku Gothic New"', '900 20px "Zen Kaku Gothic New"', '900 20px "Cinzel"', '400 20px "Racing Sans One"'];

// 書体を先に読み込む（canvas は、読み込み前に描くと端末の書体で描いてしまうため）。失敗しても進む。
// onEach：1つ済むたびに呼ぶ（読めなかったときも）
export async function loadFonts(timeoutMs = 8000, onEach = () => {}) {
  if (!document.fonts || !document.fonts.load) return;
  const all = Promise.all(FACES.map((f) => document.fonts.load(f, '満足Aa1').catch(() => null).then(() => onEach(f))));
  await Promise.race([all, new Promise((r) => setTimeout(r, timeoutMs))]);
}

// 字間を指定する（対応していないブラウザでは何もしない）
export function tracking(g, px) { if ('letterSpacing' in g) g.letterSpacing = `${px}px`; }

// 縁取りつきの文字
export function outlined(g, text, x, y, fill, lw = 5, stroke = '#151217') {
  g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = stroke; g.strokeText(text, x, y);
  g.fillStyle = fill; g.fillText(text, x, y);
}

// 画像で持っている筆文字（logo-words）。(x, y) は align に応じた下端の位置。高さ h に合わせて描く。描けたら幅を返す。
export function wordSize(name, h) {
  const m = assets.data('logo-words'); const r = m && m[name];
  return r ? { w: (r.w / r.h) * h, h } : null;
}
export function drawWord(g, name, x, y, h, align = 'left', alpha = 1) {
  const img = assets.img('logo-words'); const m = assets.data('logo-words');
  const r = img && m && m[name];
  if (!r) return 0;
  const w = (r.w / r.h) * h;
  const dx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  g.save(); g.globalAlpha *= alpha;
  g.drawImage(img, r.x, r.y, r.w, r.h, dx, y - h, w, h);
  g.restore();
  return w;
}

// 光る筆文字（fx-kanji。黒地の絵を、光として足し合わせる）。(cx, cy) は字の中心、size は字の高さ。描けたら true。
export function hasGlow(ch) { const m = assets.data('fx-kanji'); return !!(m && m[ch] && assets.img('fx-kanji')); }
export function drawGlow(g, ch, cx, cy, size, alpha = 1) {
  const img = assets.img('fx-kanji'); const m = assets.data('fx-kanji');
  const r = img && m && m[ch];
  if (!r) return false;
  const s = size / r.bh;
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha *= alpha;
  g.drawImage(img, r.x, r.y, r.w, r.h, cx - (r.bx + r.bw / 2) * s, cy - (r.by + r.bh / 2) * s, r.w * s, r.h * s);
  g.restore();
  return true;
}
