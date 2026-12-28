// プレイヤーのアイコン。2026-12-27 追加（ユーザー指定：「アイコン方式にしたくて、とりあえず今ある素材からアイコンをいくつか用意してほしい」「そこから更にアイコンを増やして、ガチャ景品にする」）。
//
// 1行：{ id, name, img, get, need?, note? }
//   id   …… 英小文字・数字・ハイフンで、26字まで（景品の id が icon-<id> になり、記録には32字までしか入らないため）。いちど出したら変えない（選んだ人の記録に入る）
//   name …… 画面に出す名前
//   img  …… assets/icons/<id>.webp（256×256）。丸く切り抜いて出すので、大事な所は内側の円に。はじめからの顔は tools/make-icons.py、ガチャの分は tools/icons/make-icon-art.py が作る
//   get  …… 'base'＝はじめから全員が持つ、'gacha'＝ガチャの景品 icon-<id> を引いた人が持つ
//   need …… 先に見せない条件（src/gacha-prizes.js の need と同じ書き方）。満たしていない人には、名前も絵も出さない（ほかの人が選んでいても「？」）
//   note …… 公式の決まりで要る明記（キャラの定義の fanwork）。そのキャラの絵なら、必ず付ける。アイコンを出す画面の下に出る
// 足すとき：ガチャの景品にするなら src/icons-gacha.js に1行（ここには書かない）。はじめから全員が持つ物は、tools/make-icons.py の表に1行 → ここに1行。どちらも、そのあと node --test tools/profile.test.mjs
import { assets } from './assets.js';
import { CHARACTERS, charById } from './characters.js';
import { save, whole } from './save.js';
import { DISP } from './fonts.js';
import { GACHA_ICONS } from './icons-gacha.js';

const face = (c) => ({ id: `face-${c.id}`, name: c.name, img: `assets/icons/face-${c.id}.webp`, get: 'base', ...(c.fanwork && { note: c.fanwork }) });
export const ICONS = [
  // 自機の、ふだんの顔（はじめから全員）
  ...CHARACTERS.map(face),
  // ガチャの景品
  ...GACHA_ICONS,
];
// プレイヤーの顔として使わせないアイコン。ここに id を書くだけで外れる（ICONS の行と絵は、そのままでよい）。例：['face-nike']
// 外すと：選べない・持っていない扱い。もう選んでいた人・そのキャラで遊んでいて何も選んでいない人は、既定の顔（iconOf）。ほかの人の板でも既定の顔（DEFAULT）で出る。
// キャラを選ぶ段の顔（drawFace）は、プレイヤーの顔ではないので、変わらない
export const OFF_ICONS = [];
const DEFAULT = `face-${CHARACTERS[0].id}`, off = (id) => OFF_ICONS.includes(id), shown = (id) => (off(id) ? DEFAULT : id);
const BY = new Map(ICONS.map((i) => [i.id, i]));
const rowOf = (id) => BY.get(id) || null;
export const validIcon = (id) => BY.has(id) && !off(id);
const noteOf = (id) => (seen(rowOf(id)) && rowOf(id).note) || '';
export const iconNote = (id) => noteOf(shown(id));
export const faceNote = (charId) => noteOf(`face-${charId}`);
export const iconName = (id) => (seen(rowOf(shown(id))) ? rowOf(shown(id)).name : '？');

// need の見かた。景品の表（gacha-prizes.js）をここで読むと、景品の表がこの一覧を読んだときに輪になって起動で落ちるので、main.js が渡す。渡されるまでは、need つきは見せない
let needOk = () => false;
export function setIconNeed(fn) { needOk = fn; }
// その記録の人に、見せてよいアイコンか
const seen = (r, d = save.data) => !!r && (!r.need || needOk(r.need, whole(d)));

const owns = (r, d) => !off(r.id) && (r.get === 'base' || (r.get === 'gacha' && d.gacha.got[`icon-${r.id}`] > 0));
// 持っているアイコン（表の並びのまま）
export const ownedIcons = (d = save.data) => ICONS.filter((r) => owns(r, d) && seen(r, d));
// 選んでいるアイコンの id。選んでいない・持っていない・知らない・外した物なら、いま選んでいるキャラの顔（それも外してあれば DEFAULT）
export function iconOf(d = save.data) {
  const r = rowOf(d.profile.icon);
  return r && owns(r, d) && seen(r, d) ? r.id : shown(`face-${charById(d.char).id}`);
}

// 丸いアイコンを描く。(x, y) はまん中、size は直径。まだ読めていない・知らない・先に見せない物は、色の丸で出す（場面は止めない）
const key = (r) => `icon/${r.id}`, tried = new Map();
function load(r) { // 読めなかったら、3秒あけてから、もう一度
  const now = Date.now();
  if (assets.lazy[key(r)] || now - (tried.get(r.id) || 0) < 3000) return;
  tried.set(r.id, now); assets.loadLazy(key(r), r.img);
}
export const drawIcon = (g, id, x, y, size, o) => draw(g, shown(id), x, y, size, o);
// キャラそのものの顔（キャラを選ぶ段など。プレイヤーの顔として外してあっても出す）
export const drawFace = (g, charId, x, y, size, o) => draw(g, `face-${charId}`, x, y, size, o);
// 同じ顔を、四角いタイルで描く（キャラクターの画面の格子）。(x, y) は左上
export function drawFaceTile(g, charId, x, y, size) {
  const r = rowOf(`face-${charId}`), im = r && assets.img(key(r));
  g.save(); g.beginPath(); g.roundRect(x, y, size, size, 8); g.fillStyle = '#3a2f4a'; g.fill();
  if (im) { g.clip(); g.drawImage(im, x, y, size, size); } else if (r) load(r);
  g.restore();
}
function draw(g, id, x, y, size, { ring = '#d4a72c' } = {}) {
  const r = seen(rowOf(id)) ? rowOf(id) : null, im = r && assets.img(key(r)), R = size / 2;
  g.save();
  g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fillStyle = '#3a2f4a'; g.fill();
  if (im) { g.save(); g.clip(); g.drawImage(im, x - R, y - R, size, size); g.restore(); }
  else {
    if (r) load(r);
    g.fillStyle = 'rgba(255,243,196,0.55)'; g.font = `800 ${Math.round(size * 0.5)}px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(r ? '…' : '？', x, y + size * 0.03);
  }
  if (ring) { g.strokeStyle = ring; g.lineWidth = Math.max(1.5, size * 0.04); g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.stroke(); }
  g.restore();
}
