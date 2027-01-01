// 自機の見た目：絵のコマ選びと、大きさ合わせ。遊ぶ画面のほか、メニュー・ホーム・エンディングなど、キャラを出す画面が使う。
// 動き・技・当たりは player.js。ここから player.js と、画面のファイルは読みこまない（互いに読みこむ輪になる）。
import { assets, drawFrame } from './assets.js';
import { currentChar, BASE_STAND_H } from './characters.js';

// 走りの1周期（2歩）で進む距離(px)と、走り始めに入るコマ番号。
export let RUN_CYCLE = 200, RUN_START = 1;
export function setRunAnim(cycle, start) { if (cycle) RUN_CYCLE = cycle; if (start != null) RUN_START = start; }
// 走りのコマ。進んだ距離（px）から選ぶ（プレイ画面と同じ送り方。エンディングの帰り道で使う）
export function runFrame(c, dist) {
  const rs = assets.sheet(`${c.skey}p-run`), rn = rs ? rs.n : 6;
  return { sheet: 'p-run', frame: Math.floor((dist + RUN_CYCLE * (RUN_START / rn)) / RUN_CYCLE * rn) % rn };
}

// 見た目の大きさ。立ち姿（p-move の 0 コマ目）の高さをキャラの背丈（standH）に合わせ、ほかのシートは頭の大きさが合う比率（rel）を掛ける。
// 背丈と比率はキャラごとに src/characters.js で持つ。1枚のシートの中で大きさがずれたコマは、frameRel（シート → コマ番号 → 倍率。任意）で直す。
// 見た目だけの倍率で、当たり・速さ・技の届く所は変わらない。足もとを中心に伸び縮みする。
export function playerScale(sheet, c = currentChar(assets), frame = 0) {
  const base = assets.cut(`${c.skey}p-move`); // 要るのは大きさだけなので、絵が無くても、切り出しの表があれば決まる
  const s0 = base && base.bbox && base.bbox[0] ? c.standH / base.bbox[0].h : 0.45;
  return s0 * sheetScale(sheet, c, frame);
}
// そのうちの、シートごと・コマごとの倍率だけ（背丈を自分で決める画面＝ホームも、ここを通す）
export const sheetScale = (sheet, c, frame = 0) => (c.rel[sheet] || 1) * (c.frameRel?.[sheet]?.[frame] || 1);
export function setSheetRel(rel) { Object.assign(currentChar(assets).rel, rel); }

// 追加の動き（キャラの anim。characters.js）のコマを選ぶ。a = { sheet, fps, loopFrom, from, n }、t は動きが始まってからの秒数。
// コマ数は絵の JSON（n）から取るので、何コマの絵でも良い。loopFrom より前のコマは、はじめの1回だけ出る（入りの動き）。
// from・n は、1枚のシートの一部だけを使うとき。絵を持っていないキャラでは null を返す（呼ぶ側が、基本のコマで描く）。
export function animFrame(c, a, t) {
  const sh = a && assets.sheet(c.skey + a.sheet);
  if (!sh) return null;
  const from = Math.min(a.from || 0, sh.n - 1);
  const n = Math.max(1, Math.min(a.n || sh.n, sh.n - from));
  const lf = Math.min(a.loopFrom || 0, n - 1);
  let i = Math.floor(Math.max(0, t) * (a.fps || 8));
  if (i >= n) i = lf + ((i - lf) % (n - lf));
  return { sheet: a.sheet, frame: from + i };
}
// 立って待っている姿（キャラを選ぶ画面でも使う）。待機の絵を持つキャラはその絵、持たないキャラは p-move の 1・2 コマ目を交互に。
export function idleFrame(c, t) {
  return animFrame(c, c.anim && c.anim.idle, t) || { sheet: 'p-move', frame: Math.floor(t * 1.6) % 2 };
}

// 立ち姿を「見せるだけ」に要る物：待機の絵1枚と、背丈の倍率を決める p-move の切り出しの表。選ぶ前のキャラ（キャラクターの画面・実績の板・クレジット）は、
// これだけを読む。遊べるか（assets.charReady）とは別の状態。key：色ちがいを見せるときは、その接頭辞
const lookSheet = (c) => (c.anim && c.anim.idle && c.anim.idle.sheet) || 'p-move';
export const lookReady = (c, key = c.key) => !!assets.sheet(key + lookSheet(c)) && !!assets.cut(`${c.key}p-move`);
export const loadLook = (c, key = c.key) => Promise.all([assets.loadSheet(key + lookSheet(c)), assets.loadCut(`${c.key}p-move`)]).then((r) => r.every(Boolean));

// 動きのつなぎのコマ（キャラの anim.trans。2026-12-24 追加）。立ち・走り・跳び・しゃがみの絵の間に、1コマだけはさむ。
// コマの並びは全キャラ共通（tools/build-prompts-trans.mjs）：走りだし・ブレーキ・立ち直り・振り向き（正面）・踏み切り・頂点・二段跳び・立ち上がり（中腰）。
// 絵を持っていないキャラ・色ちがいでは null を返す（呼ぶ側が、今までどおりの絵で描く）。見た目だけで、動き・当たり・操作の受け付けは変えない。
const TRANS = { start: 0, skid: 1, recover: 2, turn: 3, takeoff: 4, apex: 5, tuck: 6, rise: 7 };
export function transFrame(c, name) {
  const a = c.anim && c.anim.trans;
  const sh = a && assets.sheet(c.skey + a.sheet);
  const i = sh ? (a.frames || TRANS)[name] : null;
  return i == null || i >= sh.n ? null : { sheet: a.sheet, frame: i };
}

// メニューに大きく出す立ち絵の倍率。背の高いキャラが見出しにかからないよう、少しだけ詰める。
// これも絵の大きさ合わせなので、playerScale と同じ、ここに置く（掛けて使う）。
export const menuFit = (c) => Math.sqrt(BASE_STAND_H / c.standH);
// メニューに大きく出す立ち絵の、置き方（足もとの位置 x・y と倍率 k）。札・印・字に体が掛からない範囲（box の left・top・right。画面の座標）を渡すと、
// 絵の外わくが収まるように、先に大きさを詰め、それから横へずらす。足もとの高さは変えない。上げた手や広がった髪は、キャラごと・絵ごとにちがうので、
// 画面の側で数字を足さずに、ここを通す（2027-01-02、0.28.9。点検：tools/stand.test.mjs）。
export function menuStand(c, sheet, frame, { x, y, zoom, left = -Infinity, top = -Infinity, right = Infinity }) {
  const sh = assets.sheet(c.skey + sheet), b = sh && sh.bbox && sh.bbox[frame];
  let k = playerScale(sheet, c, frame) * zoom * menuFit(c);
  if (!b) return { x, y, k };
  if (sh.ay > b.y) k = Math.min(k, (y - top) / (sh.ay - b.y));
  k = Math.min(k, (right - left) / b.w);
  const l = (b.x - sh.ax) * k, r = l + b.w * k;
  return { x: Math.max(left - l, Math.min(right - r, x)), y, k };
}
export function drawMenuStand(g, c, sheet, frame, at) {
  const p = menuStand(c, sheet, frame, at);
  return drawFrame(g, c.skey + sheet, frame, p.x, p.y, p.k);
}
