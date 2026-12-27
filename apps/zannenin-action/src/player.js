// 自機。技は「技表」のデータで動く（あとで格闘ゲームへ広げるときも同じ表を使える形）。
// 技名・数値はすべて仮。
import { createEncore, concertBlade, bladeRects, drawConcertBlade } from './erise-encore.js';
import { drawFrame, assets } from './assets.js';
import { save } from './save.js';
import { TILE } from './level.js';
import { BODY } from './fonts.js';
import { currentChar, charById, charStats, BASE_STAND_H } from './characters.js';
import { say } from './voice.js';
import { createSpecials } from './specials.js';
import { debug } from './debug.js';
import { slideStep } from './slopes.js';
import { rainbowRain } from './vanilla/art.js';

const RUN = 380, ACC_G = 4200, ACC_A = 2600, ACC_SLIP = 640, GRAV = 2700, JUMP = 930, DJUMP = 820, MAXFALL = 1300;
// ふわり降下でブレーキが掛かる強さ（落下の加速より強く、すぐ遅くなる）
const GLIDE_BRAKE = 6400;
// すべる坂で、下へ引かれる強さ（急な坂。ゆるい坂は半分）と、すべる速さの上限
const SLIDE_ACC = 1000, SLIDE_MAX = 640;
export const GAUGE_MAX = 300;
// 走りの1周期（2歩）で進む距離(px)と、走り始めに入るコマ番号。
let RUN_CYCLE = 200, RUN_START = 1;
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
// つなぎのコマを出す長さ（秒）。短い（2〜6コマぶん）。数字は仮
const TR = { start: 0.09, turn: 0.1, skid: 0.07, recover: 0.15, takeoff: 0.05, apexV: 130, tuck: 0.12, land: 0.1, crouch: 0.06, runMin: 0.22 };

// 演出の色（キャラごと）。金のキャラは絵のエフェクトをそのまま使う。
const tint = (p, o = {}) => (p.char.color ? { ...o, color: p.char.color } : o);

// 技表。seq: [開始秒, コマ番号, シート名（省略時は技の sheet）]。構え → 当たり → 振り抜いた後、の順に絵が替わる。
// hits: 当たり判定（box は [前方へのずれ, 足もとからの上端, 幅, 高さ]）。
// kb は吹き飛ばし（前方向, 上方向が負）。cancel 秒以降は次の技・ジャンプへつなげる。
// box と演出の位置は、基準の背丈（残念院さん）での値。背の違うキャラでは p.k（背丈の比）を掛けて使う。
// 横の届く距離は、さらにキャラの reach を掛ける（p.fk ＝ 背丈の比 × reach。箱の横と、斬撃の演出の横・半径に使う）。
const MOVES = {
  a1: { sheet: 'p-attack', seq: [[0, 0], [0.05, 1], [0.17, 0, 'p-attack2']], dur: 0.3, cancel: 0.13, next: 'a2', lunge: 250, sfx: 'swing1',
    hits: [{ t0: 0.05, t1: 0.15, box: [-10, -160, 170, 130], dmg: 9, kb: [150, -90], stun: 0.4 }],
    fxAt: 0.05, fx: (p, fx) => fx.slash(p.x + p.facing * 36 * p.fk, p.y - 100 * p.k, p.facing, tint(p, { a0: -1.3, a1: 1.1, r: 112 * p.fk })) },
  a2: { sheet: 'p-attack', seq: [[0, 1, 'p-attack2'], [0.05, 2], [0.18, 2, 'p-attack2']], dur: 0.3, cancel: 0.14, next: 'a3', lunge: 230, sfx: 'swing2',
    hits: [{ t0: 0.05, t1: 0.15, box: [-10, -210, 170, 190], dmg: 10, kb: [110, -260], stun: 0.45 }],
    fxAt: 0.05, fx: (p, fx) => fx.slash(p.x + p.facing * 30 * p.fk, p.y - 110 * p.k, p.facing, tint(p, { a0: 1.3, a1: -1.5, r: 122 * p.fk, squash: 0.9 })) },
  a3: { sheet: 'p-attack', seq: [[0, 3, 'p-attack2'], [0.05, 7], [0.2, 4, 'p-attack2']], dur: 0.36, cancel: 0.18, next: 'a4', needNext: 'combo4', lunge: 300, sfx: 'swing3',
    hits: [{ t0: 0.05, t1: 0.18, box: [0, -150, 190, 100], dmg: 14, kb: [460, -200], stun: 0.5 }],
    fxAt: 0.05, fx: (p, fx) => fx.slash(p.x + p.facing * 40 * p.fk, p.y - 100 * p.k, p.facing, tint(p, { a0: -0.9, a1: 0.7, r: 140 * p.fk, width: 34, squash: 0.4 })) },
  a4: { sheet: 'p-attack', seq: [[0, 5, 'p-attack2'], [0.09, 3]], dur: 0.5, cancel: 0.36, lungeAt: 0.09, lunge: 420, sfx: 'swing3',
    hits: [{ t0: 0.1, t1: 0.22, box: [10, -160, 210, 130], dmg: 26, kb: [860, -280], stun: 0.7, heavy: true }],
    fxAt: 0.1, fx: (p, fx) => {
      fx.ring(p.x + p.facing * 120 * p.fk, p.y - 100 * p.k, tint(p, { r1: 170 * p.fk, width: 16 }));
      // 強い一撃の飾り。字を持つキャラは字、持たないキャラは音符を散らす。
      if (p.char.fx.heavy) fx.kanji(p.x + p.facing * 150 * p.fk, p.y - 110 * p.k, p.char.fx.heavy, { size: 120, life: 0.45 });
      else if (p.char.fx.motif === 'gem') fx.gems(p.x + p.facing * 150 * p.fk, p.y - 110 * p.k, 7, p.char.fx.shot1Color, p.facing);
      else if (p.char.fx.motif === 'window') fx.windows(p.x + p.facing * 150 * p.fk, p.y - 110 * p.k, 5, p.char.fx.shot1Color, p.facing);
      else if (p.char.fx.motif === 'photo') fx.photos(p.x + p.facing * 150 * p.fk, p.y - 110 * p.k, 5, p.facing);
      else if (p.char.fx.motif === 'carrot') fx.carrots(p.x + p.facing * 150 * p.fk, p.y - 110 * p.k, 5, p.facing);
      else if (p.char.fx.motif === 'card') fx.cards(p.x + p.facing * 150 * p.fk, p.y - 110 * p.k, 6, p.char.fx.cardColor || p.char.fx.shot1Color, p.facing);
      else fx.notes(p.x + p.facing * 150 * p.fk, p.y - 110 * p.k, 6, p.char.color, p.facing);
      fx.shake(8, 0.2);
    } },
  up: { sheet: 'p-attack', seq: [[0, 6, 'p-attack2'], [0.04, 4]], dur: 0.36, cancel: 0.12, sfx: 'swing2', need: 'launcher',
    hits: [{ t0: 0.04, t1: 0.16, box: [-30, -260, 150, 260], dmg: 11, kb: [20, -980], stun: 0.9, launcher: true }],
    fxAt: 0.04, fx: (p, fx) => fx.slash(p.x + p.facing * 20 * p.fk, p.y - 110 * p.k, p.facing, tint(p, { a0: 1.5, a1: -1.6, r: 135 * p.fk, squash: 1.2, width: 30 })) },
  air: { sheet: 'p-attack', seq: [[0, 7, 'p-attack2'], [0.04, 5]], dur: 0.28, cancel: 0.15, next: 'air', sfx: 'swing1', air: true,
    hits: [{ t0: 0.04, t1: 0.15, box: [-20, -170, 170, 200], dmg: 9, kb: [150, -330], stun: 0.5, hop: true }],
    fxAt: 0.04, fx: (p, fx) => fx.slash(p.x + p.facing * 30 * p.fk, p.y - 80 * p.k, p.facing, tint(p, { a0: -1.5, a1: 1.4, r: 115 * p.fk, squash: 0.95 })) },
  // ななめ上への突き上げ（地上）。上＋左右＋攻撃。飛んでいる相手に届く。当ててからジャンプで追える。
  dup: { sheet: 'p-attack3', seq: [[0, 0], [0.06, 1], [0.2, 2]], dur: 0.36, cancel: 0.16, lunge: 280, sfx: 'swing2',
    hits: [{ t0: 0.06, t1: 0.18, box: [10, -310, 200, 230], dmg: 12, kb: [300, -520], stun: 0.55 }],
    fxAt: 0.06, fx: (p, fx) => { fx.slash(p.x + p.facing * 50 * p.fk, p.y - 150 * p.k, p.facing, tint(p, { a0: 0.5, a1: -1.5, r: 130 * p.fk, width: 28, squash: 0.7 })); fx.ring(p.x + p.facing * 130 * p.fk, p.y - 250 * p.k, tint(p, { r1: 80, life: 0.18, width: 8 })); } },
  // ななめ上への突き上げ（空中）。
  adup: { sheet: 'p-attack3', seq: [[0, 4], [0.05, 5]], dur: 0.3, cancel: 0.16, next: 'air', sfx: 'swing2', air: true,
    hits: [{ t0: 0.05, t1: 0.17, box: [0, -300, 200, 240], dmg: 11, kb: [260, -480], stun: 0.5, hop: true }],
    fxAt: 0.05, fx: (p, fx) => fx.ring(p.x + p.facing * 120 * p.fk, p.y - 240 * p.k, tint(p, { r1: 80, life: 0.18, width: 8 })) },
  // ななめ下への飛び蹴り（空中）。下＋左右＋攻撃。着地するか当たるまで、決まった向きへ進む（fixed）。
  akick: { sheet: 'p-attack3', seq: [[0, 6], [0.07, 7]], dur: 9, air: true, fixed: true, sfx: 'swing3',
    hits: [{ t0: 0.07, t1: 9, box: [0, -100, 150, 120], dmg: 13, kb: [420, -180], stun: 0.5, bounce: true }] },
  // 飛び蹴りの着地（すぐ次の動作へ移れる）
  kland: { sheet: 'p-attack3', seq: [[0, 3]], dur: 0.2, cancel: 0.07 },
  dive: { sheet: 'p-attack', seq: [[0, 6]], dur: 9, air: true, fixed: true, sfx: 'swing3', need: 'dive',
    hits: [{ t0: 0.03, t1: 9, box: [-20, -70, 120, 100], dmg: 16, kb: [260, 500], stun: 0.6, heavy: true, bounce: true }] },
  shot: { sheet: 'p-special', seq: [[0, 0]], dur: 0.26, cancel: 0.2, fireAt: 0.05, fire: 'nen' },
  tshot: { sheet: 'p-special', seq: [[0, 1]], dur: 0.26, cancel: 0.2, fireAt: 0.05, fire: 'tarako' },
  // しゃがみ撃ち。しゃがんだ姿のまま、低い所から撃つ（背の低い相手に届く）。crouch: 出している間はしゃがみ扱い。
  cshot: { sheet: 'p-move', seq: [[0, 4]], dur: 0.26, cancel: 0.2, fireAt: 0.05, fire: 'nen', crouch: true },
  ctshot: { sheet: 'p-move', seq: [[0, 4]], dur: 0.26, cancel: 0.2, fireAt: 0.05, fire: 'tarako', crouch: true },
  // 足払い（しゃがみ＋攻撃。2026-12-23 追加）。しゃがんだまま、両手で低く払う。前にも後ろにも届き、当たった相手は小さく浮く（2段目へつながる）。
  // 絵は、突き上げの構え（p-attack3 の 0）と、飛び蹴りの着地（同 3。ひざをついて両手を広げた姿）を使う。
  csweep: { sheet: 'p-attack3', seq: [[0, 0], [0.05, 3]], dur: 0.34, cancel: 0.16, next: 'a2', sfx: 'swing2', crouch: true,
    hits: [{ t0: 0.05, t1: 0.17, box: [-150, -84, 300, 84], dmg: 9, kb: [70, -400], stun: 0.6 }],
    fxAt: 0.05, fx: (p, fx) => {
      fx.slash(p.x + p.facing * 24 * p.fk, p.y - 34 * p.k, p.facing, tint(p, { a0: -0.6, a1: 0.5, r: 138 * p.fk, width: 26, squash: 0.32 }));
      fx.slash(p.x - p.facing * 24 * p.fk, p.y - 34 * p.k, -p.facing, tint(p, { a0: -0.6, a1: 0.5, r: 138 * p.fk, width: 26, squash: 0.32 }));
    } },
  // すべりこみ蹴り（ダッシュ中に攻撃。2026-12-23 追加）。低い姿勢のまま、すべって蹴る。出している間は、しゃがみ扱い（高い弾の下をくぐれる）。
  // 当たった相手は浮く（跳んで追える）。絵は、飛び蹴り（p-attack3 の 7）を地面で使う。slide：踏み込みの勢いが、ゆっくり落ちる。
  dslide: { sheet: 'p-attack3', seq: [[0, 7]], dur: 0.36, cancel: 0.22, lunge: 780, slide: true, crouch: true, sfx: 'swing3',
    hits: [{ t0: 0.02, t1: 0.26, box: [10, -92, 170, 92], dmg: 12, kb: [200, -470], stun: 0.6 }],
    fxAt: 0, fx: (p, fx) => fx.debris(p.x - p.facing * 24, p.y, '#c9b28a', 5) },
};

// キャラごとの技表を作る。もとの技表（MOVES）に、キャラの moves（技ごとの上書き）、melee（威力）、tempo（速さ）を重ねる。
// 速さを変えるのは打撃の技だけ（弾を撃つ動作と、着地まで続く技は変えない）。
export function buildMoves(C, S) {
  const out = {};
  for (const [id, m] of Object.entries(MOVES)) {
    let o = (C.moves && C.moves[id]) || {};
    // 技の絵を追加の絵へ差し替えているのに、その絵が読めていないとき（回線が切れたときなど）は、共通の絵のまま出す（当たり・威力の上書きは残す）
    if (o.seq && [o.sheet || m.sheet, ...o.seq.map((s) => s[2])].some((n) => n && !assets.sheet(C.skey + n))) {
      o = { ...o }; delete o.seq; delete o.sheet;
    }
    const mv = { ...m, ...o };
    if (m.hits) mv.hits = m.hits.map((h, i) => ({ ...h, ...((o.hits && o.hits[i]) || {}) }));
    if (mv.hits && !mv.fixed && S.tempo !== 1) {
      const q = 1 / S.tempo;
      mv.seq = mv.seq.map(([t, ...rest]) => [t * q, ...rest]);
      mv.dur *= q; mv.cancel *= q;
      if (mv.fxAt != null) mv.fxAt *= q;
      if (mv.lungeAt != null) mv.lungeAt *= q;
      mv.hits = mv.hits.map((h) => ({ ...h, t0: h.t0 * q, t1: h.t1 * q }));
    }
    if (mv.hits && S.melee !== 1) mv.hits = mv.hits.map((h) => ({ ...h, dmg: Math.round(h.dmg * S.melee * 10) / 10 }));
    out[id] = mv;
  }
  C.extendMoves?.(out);
  return out;
}

export function createPlayer(world, x, y) {
  // 使うキャラは、作った時点で決める（途中で選び直しても、このステージの間は変わらない）
  const C = currentChar(assets);
  if (C.id !== charById(save.data.char).id) console.error(`選んでいるキャラの絵が無いまま、遊びが始まった：${save.data.char} → ${C.id}`); // 検査が見つけるため（characters.js の currentChar）
  const K = C.standH / BASE_STAND_H;
  // 性能と技表は、キャラごと（characters.js の stats・moves）
  const S = charStats(C);
  const MV = buildMoves(C, S);
  // 技が速くなる効果（アンコール・自分の舞台の中）の間に使う技表
  const MVF = buildMoves(C, { ...S, tempo: S.tempo * 1.35 });
  const RUN_C = RUN * S.run, JUMP_C = JUMP * S.jump, DJUMP_C = DJUMP * S.jump;
  // しゃがんだときの、攻撃を受ける範囲の高さ。絵の「しゃがんだ姿 ÷ 立ち姿」の比から出す（キャラごとの絵に合う）。body.crouchH を書いたキャラは、その値。
  const mvSheet = assets.sheet(`${C.skey}p-move`), bb = mvSheet && mvSheet.bbox;
  const crouchRatio = bb && bb[0] && bb[4] ? Math.min(0.8, Math.max(0.5, bb[4].h / bb[0].h)) : 0.66;
  const p = {
    char: C, k: K, fk: K * S.reach, stats: S,
    // atkRects：このコマに出ていた攻撃の当たり（当たりの表示用）
    atkRects: [],
    x, y, vx: 0, vy: 0, w: C.body.w, h: C.body.h, facing: 1, onGround: false, dropT: 0,
    // ride: 乗っている動く床（play.js が入れる）。springT: ばねで跳ねた直後（ジャンプを離しても上昇を切らない間）。
    ride: null, springT: 0,
    // slid: 坂をすべったいきおいの向き（-1・0・1。slopes.js の slideStep が決める）。sliding: しゃがんですべっている最中か。tilt: すべっている間の体の傾き（見た目だけ）
    slid: 0, sliding: false, tilt: 0,
    // crouch: しゃがんでいるか。地形との当たり（h）は立ちのまま変えず、攻撃を受ける高さだけ crouchH に下げる。
    hurtW: C.body.hurtW ?? C.body.w,
    crouch: false, crouchH: C.body.crouchH ?? Math.round(C.body.h * crouchRatio),
    state: 'idle', st: 0, animT: 0,
    // idleT・glideT：待機・ふわり降下が始まってからの秒数（追加の動きの絵のコマ送りに使う）
    idleT: 0, glideT: 0,
    pinchSaid: false, // 体力が残り少ないときの声を、もう言ったか
    hp: save.maxHp(), maxHp: save.maxHp(), gauge: 0, ammo: 0, inv: 0,
    move: null, moveId: '', moveT: 0, hitSets: null, fired: false, shotAim: null, fxDone: false, lunged: false, hitConfirm: false,
    bufJump: 0, bufAtk: 0, coyote: 0, jumps: 0, airDashUsed: false, dashCd: 0, dashT: 0, shotCd: 0, airAtk: 0,
    spec: null, specT: 0, specTick: 0,
    sheet: 'p-move', frame: 0, squash: 1,
    // つなぎのコマ用の時計（秒）。turnT は残り、ほかは起きてからの経過。flipInv：振り向きのコマは、向きと逆に反転して描く
    turnT: 0, runT: 0, stopT: 9, landT: 9, jumpT: 9, djT: 9, crT: 9, flipInv: false,
    glowT: 0, glowMax: 0.5, // ゲージが1本たまった瞬間に、光っている残り秒
    hurtT: 0, // 傷を受けてからの秒数（頭の上の体力の棒を、しばらく出す）
    dead: false,
  };

  // キャラごとの必殺技の中身と、しばらく続く効果（specials.js）
  const sp = createSpecials(p, world, C, S, K);
  const encore = C.id === 'erise' ? createEncore(p, world) : null;
  let noteBoost = null, blade = null;
  p.sp = sp;
  const partner = p.partner = C.createPartner?.(p, world, save);

  function setState(s) { p.state = s; p.st = 0; p.idleT = 0; }
  function startMove(id) {
    const m = (sp.fast() ? MVF : MV)[id];
    p.move = m; p.moveId = id; p.moveT = 0; p.state = 'attack'; p.st = 0;
    p.hitSets = m.hits ? m.hits.map(() => new Set()) : [];
    p.fired = false; p.fxDone = false; p.lunged = false; p.hitConfirm = false; p.chased = false;
    partner?.start(id, m);
    if (m.sfx) world.app.audio.sfx(m.sfx);
    // 声：打撃の掛け声（ときどき）。連撃のしめは、その声を持つキャラだけ専用の声
    if (m.hits) { if (id !== 'a4' || !say(C, 'heavy')) say(C, 'atk'); }
    if (m.lunge && !m.lungeAt && p.onGround) { p.vx = p.facing * m.lunge; p.lunged = true; }
    if (id === 'dive') { p.vx = p.facing * 560; p.vy = 1250; }
    if (id === 'akick') { p.vx = p.facing * 720; p.vy = 500; }
  }
  // 向きを入れた攻撃。ななめ上＝突き上げ、空中のななめ下＝飛び蹴り、しゃがみ＝足払い（どれも最初から出せる）。
  // 真上・真下（左右を入れない）は、覚えた技の打ち上げ・急降下。
  function directional(input, ax) {
    const up = input.down('up'), down = input.down('down');
    if (p.onGround) {
      if (up && ax) return 'dup';
      if (up && save.skill('launcher')) return 'up';
      if (down && !up && !ax) return 'csweep'; // しゃがみ（下だけ）＋攻撃＝足払い
      return null;
    }
    if (down && ax) return 'akick';
    if (down && save.skill('dive')) return 'dive';
    if (up && ax) return 'adup';
    return null;
  }
  function endMove() { p.move = null; p.moveId = ''; setState(p.onGround ? 'idle' : 'fall'); }

  p.heal = (n) => { p.hp = Math.min(p.maxHp, p.hp + n); if (p.hp / p.maxHp >= 0.5) p.pinchSaid = false; };
  p.addGauge = (n) => {
    const before = p.gauge;
    p.gauge = Math.min(GAUGE_MAX, p.gauge + n * save.gaugeRate() * S.gauge);
    // たまった本数が増えたら、自機のまわりで知らせる（左上のゲージを見なくても分かるように。2026-12-23）。
    // 1本・2本：青い輪と「ゲージ n本」。3本（満タン）：金の輪と「ゲージ満タン！」。どちらも、自機が光る（glowT）。
    const b0 = Math.floor(before / 100), b1 = Math.floor(p.gauge / 100);
    if (b1 > b0) {
      const full = p.gauge >= GAUGE_MAX, cy = p.y - 100 * K;
      p.glowT = full ? 0.9 : 0.5; p.glowMax = p.glowT;
      if (full) {
        world.app.audio.sfx('gauge_full'); world.fx.text(p.x, p.y - 200 * K, 'ゲージ満タン！', { color: '#ffd84a', size: 24 });
        world.fx.ring(p.x, cy, { r0: 30, r1: 210 * K, life: 0.45, width: 12, color: '#ffd84a' }); world.fx.ring(p.x, cy, { r0: 200 * K, r1: 40, life: 0.3, width: 6, color: '#fff3c4' });
        world.fx.spark(p.x, cy, '#ffd84a', 14, 420);
      } else {
        world.app.audio.sfx('gauge_one', { rate: b1 === 2 ? 1.18 : 1 }); world.fx.text(p.x, p.y - 200 * K, `ゲージ ${b1}本`, { color: '#9fd6ff', size: 22 });
        world.fx.ring(p.x, cy, { r0: 160 * K, r1: 36, life: 0.28, width: 7, color: '#6fb7ff' });
        world.fx.spark(p.x, cy, '#bfe9ff', 6 + b1 * 2, 300);
      }
    }
  };
  // ばねで跳ね上がる（v は上向きの速さ）。空中で使える回数（二段ジャンプ・空中ダッシュ・空中攻撃）も戻る。
  p.spring = (v) => {
    p.vy = -v; p.onGround = false; p.coyote = 0; p.bufJump = 0; p.springT = 0.5; p.squash = 1.22;
    p.jumps = 0; p.airDashUsed = false; p.airAtk = 0;
    if (p.move) { p.move = null; p.moveId = ''; }
    setState('jump');
  };
  p.locked = () => p.state === 'hurt' || p.state === 'down' || p.state === 'special' || p.state === 'win' || p.state === 'tea';

  p.damage = (dmg, fromX) => {
    if (p.inv > 0 || p.dead || p.state === 'win' || p.state === 'special' || p.state === 'tea') return false;
    if (debug.invincible) return false;
    // 「満足の境地」の間は、傷が半分で、ひるまない（技も連撃も切れない）。体力が尽きる一撃だけは、ふつうにやられる。
    const gd = sp.guard();
    if (gd) dmg = Math.max(1, Math.ceil(dmg * gd.mul));
    dmg = debug.take(dmg);
    p.lastDmg = dmg;
    sp.onHurt();
    // バックアップがある間は、体力が尽きる一撃を受けても、1回だけその場で復元する
    if (p.hp - dmg <= 0 && sp.restore()) {
      p.move = null; p.moveId = ''; world.comboBreak(); world.app.audio.sfx('hurt'); world.fx.shake(7, 0.2);
      p.vx = -p.facing * 200; p.vy = -420; p.onGround = false; setState('hurt');
      return true;
    }
    p.hurtT = 2.4;
    if (gd && gd.armor && p.hp - dmg > 0) {
      p.hp -= dmg; p.inv = 0.6;
      world.app.audio.sfx('guard'); world.fx.shake(3, 0.12);
      world.fx.ring(p.x, p.y - 100 * K, { r1: 120, life: 0.25, width: 8 });
      world.fx.text(p.x, p.y - 150 * K, `-${Math.round(dmg)}`, { color: '#ffd84a', size: 24 });
      if (p.hp / p.maxHp < 0.3 && !p.pinchSaid) { p.pinchSaid = true; say(C, 'pinch'); }
      return true;
    }
    p.hp -= dmg;
    p.inv = 1.1;
    p.move = null; p.moveId = '';
    partner?.clear();
    world.comboBreak();
    world.app.audio.sfx('hurt');
    world.fx.shake(7, 0.2); world.fx.flash('#ff3b3b', 0.18, 0.2);
    world.fx.text(p.x, p.y - 150 * K, `-${Math.round(dmg)}`, { color: '#ff6b6b', size: 28 });
    const dir = fromX != null ? Math.sign(p.x - fromX) || -p.facing : -p.facing;
    p.vx = dir * 320; p.vy = -420; p.onGround = false; p.slid = 0;
    // 声：やられた／体力が残り少なくなった（1回だけ。回復すると、また言う）／ふつうの被弾
    // （最後の残機でやられたときは、ここでは言わない。ゲームオーバーの見出しの声 over が続くので）
    if (p.hp <= 0) { if (!(world.lastLife && world.lastLife())) say(C, 'down'); }
    else if (p.hp / p.maxHp < 0.3 && !p.pinchSaid) { p.pinchSaid = true; if (!say(C, 'pinch')) say(C, 'hurt'); }
    else say(C, 'hurt');
    if (p.hp <= 0) { p.hp = 0; p.dead = true; setState('down'); world.app.audio.sfx(world.lastLife && !world.lastLife() ? 'miss' : 'gameover'); world.say('dead', 6); } else { setState('hurt'); world.say(p.hp / p.maxHp < 0.3 ? 'low' : 'hurt', 2); }
    return true;
  };

  // 必殺技の開始。kind: 'beam' | 'pillar' | 'tea' | 'ultimate'
  function startSpecial(kind) {
    p.move = null; p.moveId = '';
    p.spec = kind; p.specT = 0; p.specTick = 0; p.specPhase = 0;
    partner?.special(kind);
    sp.begin();
    setState(kind === 'tea' ? 'tea' : 'special');
    p.inv = Math.max(p.inv, 3);
    p.vx = 0; if (kind !== 'tea') p.vy = Math.min(p.vy, 0);
    const a = world.app.audio;
    world.say(kind === 'beam' ? 'special' : kind, kind === 'ultimate' ? 9 : 4);
    // カットインの絵・技名・帯の位置はキャラごと（characters.js）。動画への差し替え（cutins.json）は、キャラごとの名前で引く。
    const ci = C.cutin[kind] || {};
    const cut = (o) => world.cutin.play({ ...ci, ...o });
    if (kind === 'ultimate') world.shout(C.fx.shout);
    if (kind === 'beam') { a.sfx('special_start'); cut({ kind: 'band', image: `${C.key}cutin-special`, videoKey: `${C.key}special` }); }
    if (kind === 'pillar') { a.sfx('special_start'); cut({ kind: 'band', image: `${C.key}cutin-pillar`, alt: `${C.key}cutin-special`, videoKey: `${C.key}pillar` }); }
    if (kind === 'ultimate') { a.sfx('ultimate'); cut({ kind: 'full', image: `${C.key}cutin-ultimate`, videoKey: `${C.key}ultimate` }); }
    if (kind === 'tea') { a.sfx('heal'); cut({ kind: 'band', image: `${C.key}cutin-tea`, videoKey: `${C.key}tea`, dur: 0.8 }); }
    say(C, kind); // 声：技名
  }

  function updateSpecial(dt, input) {
    const fx = world.fx, a = world.app.audio;
    p.specT += dt;
    const t = p.specT;
    p.vx = 0;
    if (p.spec === 'tea') {
      p.sheet = 'p-special'; p.frame = 6;
      // 回復する割合と、飲んだあとに付く効果は、キャラごと（characters.js の special.tea）
      const tc = sp.cfg('tea');
      p.heal(p.maxHp * (tc.heal == null ? 0.45 : tc.heal) * dt / 1.0);
      if (Math.random() < 0.5) fx.mote(p.x + (Math.random() - 0.5) * 80, p.y - Math.random() * 150 * K, '#9dffb0');
      // 効果を並びで書いたキャラは、その中からどれか1つ（引くまで分からない）
      if (t >= 1.0) { p.spec = null; p.inv = 0.4; setState('idle'); const b = Array.isArray(tc.buff) ? tc.buff[Math.floor(Math.random() * tc.buff.length)] : tc.buff; if (b) sp.add(b, tc.sec || 10); }
      return;
    }
    p.vy = 0; // 空中で止まる
    // キャラごとの技（specials.js）。書いていない枠は、下のもとの技（光線・光の柱）。
    const ty = p.spec === 'ultimate' ? '' : sp.type(p.spec);
    if (ty && ty !== p.spec && sp.cast[ty]) {
      if (sp.cast[ty](dt, t, input)) { p.spec = null; p.inv = 0.3; setState(p.onGround ? 'idle' : 'fall'); }
      return;
    }
    if (p.spec === 'beam') {
      p.sheet = 'p-special';
      if (t < 0.18) { p.frame = 2; return; }
      p.frame = 0;
      const by = p.y - 118 * K; // 光線の高さ（胸のあたり）
      const vy = p.y - ((C.shotH && C.shotH.beam) || 118) * K; // 光と飾りの高さ（当たりは by のまま）
      if (p.specPhase === 0) {
        p.specPhase = 1; a.sfx('special_hit');
        (partner?.effects || fx).beam(p.x + p.facing * (C.fx.beamX || 70) * K, vy, p.facing, { life: 0.75, rgb: C.rgb, h: S.beam.h - 20 });
        fx.shake(10, 0.7); fx.flash('#fff3c4', 0.5, 0.25);
      }
      p.specTick -= dt;
      if (p.specTick <= 0 && t < 0.85) {
        p.specTick = 0.07;
        const bx = p.facing > 0 ? p.x + 40 : p.x - 40 - 1400;
        const bh = S.beam.h; // 当たりの高さはキャラごと
        // 浴びた相手は、しばらく動きが鈍る（special.beam.slow 秒。書いていなければ、鈍らない）
        const got = new Set();
        world.hitEnemies({ x: bx, y: by - bh * 0.48, w: 1400, h: bh }, { dmg: S.beam.dmg, kb: [220, -60], stun: 0.4, special: true, heavy: true, dir: p.facing }, got);
        const slow = sp.cfg('beam').slow;
        if (slow) for (const e of got) sp.slow(e, slow, C.fx.clear || '♪');
        world.clearEnemyShots({ x: bx, y: by - bh * 0.48, w: 1400, h: bh });
        world.breakTiles({ x: p.facing > 0 ? p.x + 40 : p.x - 40 - 900, y: by - 62, w: 900, h: 120 });
        // 光線に乗って流れる飾り。字を持つキャラは字、'notes' のキャラは音符。
        const fxX = p.x + p.facing * (120 + Math.random() * 300), fxY = vy + (Math.random() - 0.5) * 50;
        const step = Math.floor(t / 0.07);
        if (C.fx.beamRings) fx.ring(p.x + p.facing * ((C.fx.beamX || 70) * K + (step - 2) * 105), vy, { r0: 14, r1: 64 + (step - 2) * 11, life: 0.34, color: step % 2 ? '#ffffff' : C.color, width: 9 });
        if (partner?.effects) partner.effects.pulse();
        else if (C.fx.beam === 'gems') fx.add({ kind: 'gem', x: fxX, y: fxY, vx: p.facing * 1500, vy: 0, life: 0.4, size: 44, color: step % 2 ? '#ffffff' : C.fx.shot1Color, rot: Math.PI / 2 + (Math.random() - 0.5) * 0.5, spin: 0 });
        else if (C.fx.beam === 'notes') fx.add({ kind: 'note', x: fxX, y: fxY, vx: p.facing * 1500, vy: 0, life: 0.4, size: 52, color: step % 2 ? C.fx.shot2Color : C.fx.shot1Color, variant: step % 3, rot: (Math.random() - 0.5) * 0.5 });
        else fx.add({ kind: 'kanji', x: fxX, y: fxY, vx: p.facing * 1500, vy: 0, ch: C.fx.beam[step % C.fx.beam.length], life: 0.4, size: 70, color: '#ffd84a', grow: 0.2 });
      }
      if (t >= 0.95) { p.spec = null; p.inv = 0.3; setState(p.onGround ? 'idle' : 'fall'); }
      return;
    }
    if (p.spec === 'pillar') {
      p.sheet = 'p-special'; p.frame = 4;
      if (p.specPhase === 0 && t >= 0.12) {
        p.specPhase = 1; a.sfx('special_hit'); fx.shake(12, 0.5); fx.flash('#fff3c4', 0.45, 0.25);
        const targets = world.enemies.filter((e) => !e.dead && Math.abs(e.x - p.x) < S.pillar.reach && Math.abs(e.y - p.y) < 420)
          .sort((u, v) => Math.abs(u.x - p.x) - Math.abs(v.x - p.x)).slice(0, S.pillar.max);
        const xs = targets.map((e) => e.x);
        for (const off of [-240, -120, 120, 240]) if (xs.length < 5) xs.push(p.x + off);
        for (const x of xs) {
          (partner?.effects || fx).pillar(x, p.y + 40, { rgb: C.rgb, core: C.core, cross: C.fx.pillarCross });
          world.hitEnemies({ x: x - 70, y: p.y - 600, w: 140, h: 700 }, { dmg: S.pillar.dmg, kb: [0, -1050], stun: 1.1, special: true, heavy: true, launcher: true, dir: p.facing }, null);
        }
      }
      if (t >= 0.7) { p.spec = null; p.inv = 0.3; setState(p.onGround ? 'idle' : 'fall'); }
      return;
    }
    if (p.spec === 'ultimate') {
      p.sheet = 'p-special';
      if (t < 0.4) { p.frame = 5; if (p.specPhase === 0) { p.specPhase = 1; a.sfx('ui_ok'); fx.ring(p.x + p.facing * 20, p.y - 150 * K, { r1: 60, life: 0.2, color: '#fff' }); } return; }
      p.frame = 3;
      if (p.specPhase === 1) {
        p.specPhase = 2; a.sfx('explode'); a.sfx('special_hit');
        sp.startConcert();
        fx.flash('#ffffff', 1, 0.6); fx.shake(22, 1.0);
        const cx = world.camX + world.viewW / 2, cy = world.camY + world.viewH * 0.46;
        fx.word(640, 330, C.fx.ultimateWord, { h: 250, life: 1.5, color: C.color });
        for (let i = 0; i < 6; i += 1) fx.ring(cx + (Math.random() - 0.5) * world.viewW * 0.7, cy + (Math.random() - 0.5) * world.viewH * 0.55, tint(p, { r1: 260, life: 0.5 + Math.random() * 0.4, width: 18 }));
        world.hitEnemies({ x: world.camX - 120, y: world.camY - 200, w: 1520, h: 1200 }, { dmg: partner?.ride.damage ?? 160, kb: [300, -900], stun: 1.5, special: true, heavy: true, launcher: true, dir: p.facing, ultimate: true }, null);
        world.clearEnemyShots(null);
        world.breakTiles({ x: world.camX, y: world.camY, w: 1280, h: 720 });
      }
      partner?.ride.update(t);
      if (C.fx.ultimate === 'missiles' && t < 1.1) rainbowRain(fx, world, p.facing, dt); // 虹色のミサイル（バニラ）
      if (Math.random() < 0.6) fx.mote(world.camX + Math.random() * world.viewW, world.camY + Math.random() * world.viewH);
      if (t >= 1.5) { p.spec = null; p.inv = 0.6; setState(p.onGround ? 'idle' : 'fall'); }
    }
  }

  p.update = (dt, input) => {
    const fx = world.fx, audio = world.app.audio;
    p.st += dt; p.animT += dt;
    p.stopT += dt; p.landT += dt; p.jumpT += dt; p.djT += dt; p.crT += dt; if (p.turnT > 0) p.turnT -= dt;
    p.flipInv = false;
    const facing0 = p.facing;
    p.atkRects.length = 0;
    blade = null;
    if (p.inv > 0) p.inv -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.shotCd > 0) p.shotCd -= dt;
    if (p.dropT > 0) p.dropT -= dt;
    if (p.springT > 0) p.springT -= dt;
    if (p.glowT > 0) p.glowT -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    p.bufJump -= dt; p.bufAtk -= dt;
    p.squash += (1 - p.squash) * Math.min(1, dt * 14);
    // しばらく続く効果・必殺技の弾（やられ・必殺技の最中も進む）
    if (p.dead) p.clearEffects(); else sp.update(dt, !!p.flying && !p.locked());
    encore?.update(dt, input, sp.fast());
    const wasCrouch = p.crouch;
    p.sliding = false;
    if (p.dead || p.state === 'special' || p.state === 'tea' || p.state === 'win' || p.state === 'hurt' || p.state === 'down' || p.state === 'dash') p.tilt = 0;
    p.crouch = false; // しゃがみは、下の「しゃがみ」の段まで進んだコマでだけ立てる（やられ・必殺技・ダッシュの間は立ち扱い）

    // --- 操作できない状態 ---
    if (p.state === 'special' || p.state === 'tea') {
      updateSpecial(dt, input);
      if (p.state === 'tea') { p.vy = Math.min(MAXFALL, p.vy + GRAV * dt); world.moveBody(p, dt); }
      return;
    }
    if (p.state === 'win') {
      p.vx *= 0.85; p.vy = Math.min(MAXFALL, p.vy + GRAV * dt); world.moveBody(p, dt);
      p.sheet = 'p-special'; p.frame = 7;
      return;
    }
    if (p.state === 'hurt' || p.state === 'down') {
      p.vy = Math.min(MAXFALL, p.vy + GRAV * dt);
      if (p.onGround) p.vx *= 0.86;
      world.moveBody(p, dt);
      p.sheet = 'p-move'; p.frame = p.state === 'down' && p.onGround ? 7 : 6;
      if (p.state === 'hurt' && p.st > 0.32) setState(p.onGround ? 'idle' : 'fall');
      return;
    }

    const ax = input.axisX();
    // しゃがみの入力：下だけ（左右も上も入れていない）。ななめ下は走る。
    const downOnly = input.down('down') && !input.down('up') && !ax;
    if (input.pressed('jump')) p.bufJump = 0.12;
    if (input.pressed('attack')) {
      p.bufAtk = 0.16;
      if (!input.carry?.attack) partner?.queue(input);
    }
    const wasGround = p.onGround;
    if (p.onGround) { p.coyote = 0.09; p.jumps = 0; p.airDashUsed = false; p.airAtk = 0; } else p.coyote -= dt;
    // 効果で変わる性能：走る速さ、空中で攻撃できる回数
    const RUN_N = RUN_C * sp.runMul();
    const AIR_N = sp.freeAir() ? 99 : S.airAtk + (partner?.bonusAir || 0);

    // --- 必殺技 ---
    if (input.pressed('ultimate') && p.state !== 'dash') {
      if (p.gauge >= GAUGE_MAX) { p.gauge = 0; startSpecial('ultimate'); return; }
      audio.sfx('ui_cancel'); fx.text(p.x, p.y - 200 * K, 'ゲージが足りない', { size: 18, color: '#bbb' });
    }
    if (input.pressed('special') && p.state !== 'dash') {
      let kind = 'beam';
      if (input.down('up') && save.skill('pillar')) kind = 'pillar';
      else if (input.down('down') && save.skill('tea') && p.onGround) kind = 'tea';
      if (p.gauge >= 100) { p.gauge -= 100; startSpecial(kind); return; }
      audio.sfx('ui_cancel'); fx.text(p.x, p.y - 200 * K, 'ゲージが足りない', { size: 18, color: '#bbb' });
    }

    // --- ダッシュ ---
    if (input.pressed('dash') && p.dashCd <= 0 && p.state !== 'dash' && (p.onGround || (save.skill('airDash') && !p.airDashUsed))) {
      if (ax) p.facing = ax;
      if (!p.onGround) p.airDashUsed = true;
      p.move = null; p.moveId = ''; p.slid = 0;
      partner?.clear();
      setState('dash'); p.dashT = 0.2; p.dashCd = sp.has('encore') ? 0.26 : 0.42; p.inv = Math.max(p.inv, 0.24);
      p.vx = p.facing * 900; p.vy = 0;
      audio.sfx('dash');
    }
    if (p.state === 'dash') {
      p.dashT -= dt; p.vy = 0; p.vx = p.facing * 900;
      if (Math.floor(p.st * 60) % 2 === 0) fx.ghost(`${C.skey}p-move`, 5, p.x, p.y, playerScale('p-move', C, 5), p.facing < 0, C.ghost);
      world.moveBody(p, dt);
      p.sheet = 'p-move'; p.frame = 5;
      // ダッシュは攻撃・ジャンプで中断できる。地上のダッシュ中に攻撃を押すと、勢いのまま「すべりこみ蹴り」になる。
      if (p.bufAtk > 0 && p.st > 0.08 && p.onGround) { p.bufAtk = 0; startMove('dslide'); }
      else if (p.dashT <= 0 || (p.bufAtk > 0 && p.st > 0.08) || (p.bufJump > 0 && p.st > 0.06)) { p.vx = p.facing * RUN_N; setState(p.onGround ? 'idle' : 'fall'); }
      else return;
    }

    // --- 攻撃の入力 ---
    const m = p.move;
    // マウスで出した攻撃・弾は、カーソルの側を向く（上下のキーを入れている間は、キーの向きが勝つ）
    const keyV = input.down('up') || input.down('down');
    const mAtk = !keyV && input.byMouse('attack') ? input.mouseAim : null;
    const atkX = mAtk && mAtk.side ? mAtk.side : ax;
    if (partner && p.bufAtk > 0) {
      if (partner.attack(AIR_N, startMove)) p.bufAtk = 0;
    } else if (p.bufAtk > 0) {
      const dir = mAtk ? null : directional(input, ax);
      const diag = dir === 'dup' || dir === 'adup' || dir === 'akick'; // 連撃の途中からでも出せるのは、ななめの技だけ
      if (m && m.next && p.moveT >= m.cancel && (diag || !m.needNext || save.skill(m.needNext)) && !(m.air && (p.onGround || (p.airAtk >= AIR_N && dir !== 'akick')))) {
        if (atkX) p.facing = atkX;
        if (m.air && dir !== 'akick') p.airAtk += 1;
        startMove(diag ? dir : m.next); p.bufAtk = 0;
      } else if (!m) {
        if (atkX) p.facing = atkX;
        if (p.onGround) startMove(dir || 'a1');
        else if (dir === 'akick' || dir === 'dive') startMove(dir);
        else if (p.airAtk < AIR_N) { p.airAtk += 1; startMove(dir || 'air'); }
        p.bufAtk = 0;
      }
    }
    // --- 飛び道具 ---
    if ((encore?.ready || input.pressed('shot')) && p.shotCd <= 0 && (!p.move || p.moveT >= p.move.cancel)) {
      // マウスで撃った弾は、カーソルの向きへ飛ぶ（8方向）。地上でカーソルが腰より下なら、低い弾（背の低い敵に当たる）。
      const mShot = !keyV && (encore?.ready ? encore.mouse : input.byMouse('shot')) ? input.mouseAim : null;
      const shotX = mShot ? mShot.x : ax;
      if (shotX) p.facing = shotX;
      // 地上で下だけを入れていれば、しゃがみ撃ち
      const low = p.onGround && (mShot ? mShot.low : downOnly);
      noteBoost = encore?.ready ? encore.take() : null;
      const chord = p.ammo > 0 && !noteBoost;
      startMove(low ? (chord ? 'ctshot' : 'cshot') : (chord ? 'tshot' : 'shot'));
      // 上下を入れながら撃つと、その向きへ飛ぶ（左右も入っていればななめ、上下だけなら真上・真下）。
      // 地上での「下」は床に当たるだけなので、ねらいには使わない。
      const aimY = mShot ? (mShot.y < 0 ? -1 : (mShot.y > 0 && !p.onGround ? 1 : 0)) : (input.down('up') ? -1 : (input.down('down') && !p.onGround ? 1 : 0));
      p.shotAim = aimY ? { y: aimY, diag: !!shotX } : null;
      p.shotCd = (p.move && p.move.fire === 'tarako' ? S.tarako.cd : S.nen.cd) * sp.shotCdMul();
    }

    // --- 横移動 ---
    // ぬるぬる床の上では、加速も減速も鈍い（すべる）
    const slip = p.onGround && !!world.slipAt && world.slipAt(p);
    // 坂のすべり（坂のあるステージだけ。決まりと数字は slopes.js の SLIDE）。技の最中は、しゃがみ撃ちと空中の技の間だけ続く
    let slideMode = '';
    if (p.flying || (p.move && (p.move.fixed || (p.onGround && !p.move.fire)))) p.slid = 0;
    else if (world.terrain) {
      const onSlope = p.onGround && !p.ride && world.terrain.cellAt(p);
      slideMode = slideStep(p, { dt, ground: p.onGround, grade: onSlope ? world.terrain.gradeAt(p) : 0, slip, ax, run: RUN_N, busy: !!p.move,
        duck: input.down('down') && !input.down('up') && (!p.move || !!p.move.crouch), lower: (d) => world.terrain.lower(p, d) });
    }
    p.sliding = slideMode === 'slide' && Math.abs(p.vx) > 0;
    if (slideMode) {
      if (p.move || slideMode === 'drift') { /* 向きは変えない */ } else if (p.sliding && Math.abs(p.vx) > 60) p.facing = Math.sign(p.vx); else if (ax) p.facing = ax;
    } else if (p.move && !p.move.air && p.onGround && !p.move.fire) {
      p.vx *= slip ? 0.985 : (p.move.slide ? 0.955 : 0.86); // 地上の攻撃中は踏み込みの勢いだけ（すべりこみ蹴りは、長くすべる）
    } else if (!(p.move && p.move.fixed)) {
      const acc = p.onGround ? (slip ? ACC_SLIP : ACC_G) : ACC_A;
      const target = ax * RUN_N * (p.move && p.move.crouch ? 0 : p.move && p.move.fire && p.onGround ? 0.35 : 1);
      if (p.vx < target) p.vx = Math.min(target, p.vx + acc * dt); else if (p.vx > target) p.vx = Math.max(target, p.vx - acc * dt);
      if (ax && !p.move) p.facing = ax;
    }
    // すべる坂：下へ引かれる。ゆるい坂は、がんばれば登れる。急な坂は、登れない（勢いか、ジャンプが要る）
    const slide = slip && world.slideAt ? world.slideAt(p) : 0;
    const slideTop = Math.max(SLIDE_MAX, Math.abs(p.vx) - SLIDE_ACC * dt); // しゃがんで上限より速くなっていた分は、立っても急には落とさない
    if (slide && !slideMode) p.vx = Math.max(-slideTop, Math.min(slideTop, p.vx + slide * SLIDE_ACC * dt + (ax || p.move ? 0 : Math.sign(p.vx) * Math.min(ACC_SLIP * dt, Math.abs(p.vx)))));

    // --- ジャンプ ---
    const canCancel = !p.move || p.moveT >= p.move.cancel || (p.hitConfirm && p.moveId === 'up');
    if (p.bufJump > 0 && canCancel && !(p.move && p.move.fixed)) {
      if (input.down('down') && p.onGround && world.onOneWay(p)) { p.dropT = 0.22; p.bufJump = 0; p.onGround = false; }
      else if (p.onGround || p.coyote > 0) {
        p.vy = -JUMP_C * sp.jumpMul(); p.onGround = false; p.coyote = 0; p.bufJump = 0; p.squash = 1.18; p.jumpT = 0;
        if (p.move) { p.move = null; p.moveId = ''; }
        setState('jump'); audio.sfx('jump');
      } else if (p.jumps < (save.skill('doubleJump') ? 1 : 0) + (sp.has('concert') ? 1 : 0)) {
        p.jumps += 1; p.vy = -DJUMP_C * sp.jumpMul(); p.bufJump = 0; p.squash = 1.15; p.djT = 0;
        if (p.move) { p.move = null; p.moveId = ''; }
        setState('jump'); audio.sfx('doublejump'); fx.ring(p.x, p.y, tint(p, { r1: 70, life: 0.25, width: 6 }));
      }
    }
    if (input.released('jump') && p.vy < -340 && !(p.move && p.move.fixed) && !(p.springT > 0)) p.vy = -340;

    // --- 重力と移動 ---
    // 「きらめき浮遊」の間は、空中で落ちない。上（またはジャンプ長押し）で上がり、下で下がる。入れなければ、その場に浮く。
    // 着地している間はふつうに動き、跳べばまた飛べる。着地まで続く技（急降下・飛び蹴り）は、そのまま落ちる。
    const wasFlying = p.flying;
    p.flying = sp.has('fly') && !p.onGround && !(p.move && p.move.fixed) && p.dropT <= 0 && p.state !== 'hurt' && p.state !== 'down'; // 吹き飛ばされている間は、ふつうに落ちる
    if (p.flying) {
      const want = (input.down('down') ? 1 : 0) - (input.down('up') || input.down('jump') ? 1 : 0);
      const tv = want * 380 + Math.sin(p.animT * 3.2) * 14;
      if (p.vy > -400) p.vy += Math.max(-3000 * dt, Math.min(3000 * dt, tv - p.vy)); // ジャンプの出だしの勢いは、そのまま
      else p.vy = Math.min(0, p.vy + GRAV * dt);
      p.airAtk = 0; p.airDashUsed = false;
      // 画面の上へは出ない
      if (p.y - p.h < 8 && p.vy < 0) p.vy = 0;
    } else if (!(p.move && p.move.fixed)) p.vy = Math.min(MAXFALL, p.vy + GRAV * dt);
    // ふわり降下（stats.glide を持つキャラだけ）：落ちている間、ジャンプを押しっぱなしにすると、落ちる速さが glide までに抑えられる。
    // 技・ダッシュの最中と、すり抜け床を降りている間は効かない。
    const wasGlide = p.glide;
    p.glide = !!(S.glide && !p.flying && !p.onGround && !p.move && p.state !== 'dash' && p.dropT <= 0 && input.down('jump') && p.vy > S.glide * 0.6);
    if (p.glide) {
      p.vy = Math.max(S.glide, p.vy - GLIDE_BRAKE * dt);
      if (!wasGlide) { audio.sfx('doublejump', { vol: 0.35 }); fx.ring(p.x, p.y - 40 * K, tint(p, { r1: 60, life: 0.22, width: 4 })); }
      p.glideFx = (p.glideFx || 0) - dt;
      if (p.glideFx <= 0) { p.glideFx = 0.09; fx.spark(p.x + (Math.random() - 0.5) * 70 * K, p.y - (20 + Math.random() * 60) * K, C.fx.shot1Color, 1, 90); }
    }
    // 飛んでいる間の絵は、ふわり降下の絵（持っていれば）を送る
    p.glideT = p.flying ? (wasFlying ? p.glideT + dt : 0) : p.glide ? (wasGlide ? p.glideT + dt : 0) : 0;
    partner?.fall(input);
    world.moveBody(p, dt);
    if (!wasGround && p.onGround) {
      partner?.land();
      p.squash = 0.84; p.landT = 0;
      if (p.moveId === 'dive') {
        audio.sfx('hit_heavy'); fx.ring(p.x, p.y, tint(p, { r1: 190 * K, width: 14 })); fx.shake(10, 0.25); fx.debris(p.x, p.y, C.color || '#d4a72c', 8);
        world.hitEnemies({ x: p.x - 170, y: p.y - 90, w: 340, h: 110 }, { dmg: 14, kb: [240, -560], stun: 0.7, heavy: true, launcher: true, radial: p.x }, new Set());
        world.breakTiles({ x: p.x - 60, y: p.y - 10, w: 120, h: 40 });
        p.move = null; p.moveId = ''; setState('idle');
      } else if (p.moveId === 'akick') {
        audio.sfx('land'); fx.debris(p.x + p.facing * 30, p.y, '#c9b28a', 5);
        startMove('kland');
      } else { audio.sfx('land'); if (p.move && p.move.air) { p.move = null; p.moveId = ''; } }
    }

    // --- 技の進行 ---
    if (p.move) {
      const mv = p.move;
      p.moveT += dt;
      if (mv.lungeAt != null && !p.lunged && p.moveT >= mv.lungeAt) { p.lunged = true; if (p.onGround) p.vx = p.facing * mv.lunge; }
      if (mv.fx && !p.fxDone && p.moveT >= (mv.fxAt || 0)) { p.fxDone = true; mv.fx(p, fx); }
      if (mv.fire && !p.fired && p.moveT >= mv.fireAt) {
        p.fired = true;
        // ねらいに合わせて、弾の出る位置を体の前から頭の上（または足もと）へ寄せる
        const am = p.shotAim;
        const sx = (!am ? 1 : am.diag ? 0.8 : 0.25) * K, sy = (!am ? 0 : am.y * (am.diag ? 44 : 78)) * K;
        // 弾の出る高さ（足もとから）。しゃがみ撃ちは、ひざのあたり。
        const sh = C.shotH || {};
        const hT = (mv.crouch ? sh.crouch || 50 : sh.tarako || 104) * K, hN = (mv.crouch ? sh.crouch || 54 : sh.nen || 124) * K;
        if (mv.fire === 'tarako') { if (Math.random() < 0.25 && C.fx.shot2 === 'tarako') world.say('tarako', 1); p.ammo -= 1; world.firePlayerShot('tarako', p.x + p.facing * 60 * sx, p.y - hT + sy, p.facing, p.shotAim, sp.shotBoost()); audio.sfx('tarako'); }
        else { world.firePlayerShot('nen', p.x + p.facing * 70 * sx, p.y - hN + sy, p.facing, p.shotAim, noteBoost || sp.shotBoost()); noteBoost = null; audio.sfx('shot'); }
      }
      if (mv.hits) {
        mv.hits.forEach((h, i) => {
          if (p.moveT < h.t0 || p.moveT > h.t1) return;
          // 当たりの箱は、背丈の比で伸び縮みする（背の高いキャラは届く範囲も広い）。横は、キャラの届く距離（reach）も掛かる。
          const b0 = h.box[0] * p.fk, b1 = h.box[1] * K, b2 = h.box[2] * p.fk, b3 = h.box[3] * K;
          const bx = p.facing > 0 ? p.x + b0 : p.x - b0 - b2;
          const rect = { x: bx, y: p.y + b1, w: b2, h: b3 };
          p.atkRects.push(rect);
          let n = world.hitEnemies(rect, { ...h, dir: p.facing }, p.hitSets[i]);
          if (sp.has('concert')) {
            blade = concertBlade(p, rect);
            if (blade) {
              for (const part of bladeRects(p, blade)) {
                p.atkRects.push(part);
                n += world.hitEnemies(part, { ...h, dir: p.facing, enemiesOnly: true }, p.hitSets[i]);
                world.hitShots(part);
              }
            }
          }
          world.hitShots(rect);
          world.breakTiles(rect);
          if (n > 0) {
            p.hitConfirm = true;
            // アンコール中：当たった技ごとに1回、音符が追い撃ちする
            if (!p.chased) { p.chased = true; sp.onMeleeHit(); }
            if (h.hop && p.vy > -260) p.vy = -260;
            if (h.bounce) { partner?.bounce(); p.vy = -620; p.vx = -p.facing * 120; p.move = null; p.moveId = ''; setState('jump'); p.airAtk = 0; p.jumps = 0; }
          }
        });
      }
      if (p.move && p.moveT >= mv.dur) endMove();
    }

    partner?.update(dt);

    // --- しゃがみ ---
    // 地上で下だけ（左右なし）を入れている間。ななめ下は走る。技の最中は、しゃがみ撃ちの間だけ。
    // ジャンプ・攻撃・ダッシュ・左右のどれかを入れると、そのまま立って動く。
    // 坂では、坂下（すべっている向き）へ左右を入れたままでも、しゃがんですべる（slopes.js）
    p.crouch = p.onGround && (p.move ? !!p.move.crouch : downOnly || p.sliding);
    // すべっている間の見た目：足もとの土ぼこり・すべり出しの音・体の傾き
    if (p.sliding && p.onGround && Math.abs(p.vx) > 180) {
      if (!p.slideHot) { p.slideHot = true; audio.sfx('dash', { vol: 0.35 }); }
      p.slideFx = (p.slideFx || 0) - dt;
      if (p.slideFx <= 0) { p.slideFx = 0.07; fx.debris(p.x - Math.sign(p.vx) * 26 * K, p.y - 4, '#c9b28a', 1, 150); }
    } else if (!p.sliding && p.onGround) p.slideHot = false;
    const lean = p.sliding && p.onGround && world.terrain ? Math.atan(world.terrain.cellAt(p) ? world.terrain.gradeAt(p) : 0) * 0.6 : 0;
    p.tilt += (lean - p.tilt) * Math.min(1, dt * 16);
    if (Math.abs(p.tilt) < 0.003 && !lean) p.tilt = 0;
    if (p.crouch && !wasCrouch) p.squash = Math.min(p.squash, 0.93);
    if (p.crouch !== wasCrouch) p.crT = 0;
    // 地上で向きを変えた（技の最中は除く）：しばらく、振り向きのコマ
    if (p.facing !== facing0 && p.onGround && !p.move) p.turnT = TR.turn;

    // --- 見た目のコマ ---
    const idleT = p.idleT;
    p.idleT = 0;
    const wasRun = p.state === 'run' ? p.runT : 0;
    let tf = null; // つなぎのコマ（選べたら、下で決めた絵をこれで上書きする）
    if (p.move) {
      let f = p.move.seq[0];
      for (const s of p.move.seq) if (p.moveT >= s[0]) f = s;
      p.frame = f[1]; p.sheet = f[2] || p.move.sheet;
    } else if (!p.onGround) {
      p.state = p.vy < 0 ? 'jump' : 'fall';
      // ふわり降下の絵を持つキャラは、降下の間その絵を送る（コマ数は絵しだい）
      const ga = p.glide || p.flying ? animFrame(C, C.anim && C.anim.glide, p.glideT) : null;
      if (ga) { p.sheet = ga.sheet; p.frame = ga.frame; } else {
        p.sheet = 'p-move'; p.frame = p.vy < 80 ? 2 : 3;
        // 二段跳びの直後は体をたたむ → 踏み切った直後は伸びる → 頂点の前後は、上昇と落下の間の姿
        tf = p.djT < TR.tuck ? transFrame(C, 'tuck') : p.jumpT < TR.takeoff && p.vy < 0 ? transFrame(C, 'takeoff') : Math.abs(p.vy) < TR.apexV ? transFrame(C, 'apex') : null;
      }
    } else if (p.crouch) {
      p.state = 'crouch'; p.sheet = 'p-move'; p.frame = 4; // 着地と同じ、深くしゃがんだコマ
      if (p.crT < TR.crouch) tf = transFrame(C, 'rise'); // しゃがみはじめは、中腰から
    } else if (Math.abs(p.vx) > 40 && slideMode !== 'drift') {
      // 走りのコマは、時間でなく進んだ距離で送る（速さとコマ送りが合い、足がすべって見えない）。
      // 走り始めは蹴り出しのコマから入る。
      const rs = assets.sheet(`${C.skey}p-run`), rn = rs ? rs.n : 6;
      if (p.state !== 'run') { p.runD = RUN_CYCLE * (RUN_START / rn); p.runT = 0; }
      p.runD = (p.runD || 0) + Math.abs(p.vx) * dt;
      p.runT += dt;
      p.state = 'run'; p.sheet = 'p-run'; p.frame = Math.floor(p.runD / RUN_CYCLE * rn) % rn;
      // 振り向き → 手を離して止まりかけ（ブレーキ）→ 走りだしの一歩、の順に見る
      tf = p.turnT > 0 ? transFrame(C, 'turn') : !ax && p.runT > TR.runMin ? transFrame(C, 'skid') : p.runT < TR.start ? transFrame(C, 'start') : null;
      if (tf && p.turnT > 0) p.flipInv = true;
    } else {
      // 走ってきて止まった：ブレーキ → 立ち直り、と1コマずつ見せてから、待機へ
      if (wasRun > TR.runMin) p.stopT = 0;
      p.state = 'idle';
      if (p.st < 0.09 && p.squash < 0.95) { p.sheet = 'p-move'; p.frame = 4; } // 着地した直後の、しゃがんだコマ
      else {
        // 待機の絵を持つキャラは、止まってからの時間で送る（毎回、はじめのコマから）。持たないキャラは、今までどおり2コマを交互に。
        p.idleT = idleT + dt;
        const ia = animFrame(C, C.anim && C.anim.idle, idleT);
        if (ia) { p.sheet = ia.sheet; p.frame = ia.frame; } else { p.sheet = 'p-move'; p.frame = Math.floor(p.animT * 1.6) % 2; }
        tf = p.turnT > 0 ? transFrame(C, 'turn')
          : p.stopT < TR.skid ? transFrame(C, 'skid') : p.stopT < TR.recover ? transFrame(C, 'recover')
            : p.landT < TR.land || p.crT < TR.crouch ? transFrame(C, 'rise') : null; // 着地した直後・しゃがみから立つ途中は、中腰
        if (tf && p.turnT > 0) p.flipInv = true;
        if (tf) p.idleT = 0; // 待機の動きは、つなぎが終わってから、はじめのコマで始める
      }
    }
    if (tf) { p.sheet = tf.sheet; p.frame = tf.frame; }
  };

  p.draw = (g) => {
    // 無敵の間の点滅（消えているコマ）。クリアの姿勢の間は点滅させない（無敵が99秒続き、メニューで止まると消えたまま見える）
    const blink = p.inv > 0 && p.state !== 'win' && p.state !== 'special' && p.state !== 'tea' && p.state !== 'dash' && Math.floor(p.inv * 24) % 2 === 0 && !p.dead;
    // 光らせる濃さ：ゲージが1本たまった瞬間（glowT）と、満タンの間のゆっくりした明滅（奥義が出せる合図）
    const glow = p.glowT > 0 ? Math.min(0.85, (p.glowT / (p.glowMax || 0.5)) * 0.9) : p.gauge >= GAUGE_MAX && !p.dead ? 0.16 + 0.14 * Math.sin(world.time * 7) : 0;
    // 坂をすべっている間は、足もとを中心に、体を坂へ少し傾ける
    if (p.tilt && !p.leaning) {
      p.leaning = true;
      g.save(); g.translate(p.x, p.y); g.rotate(p.tilt); g.translate(-p.x, -p.y);
      p.draw(g);
      g.restore(); p.leaning = false;
      return;
    }
    if (partner?.draw(g, blink, glow) || blink) return;
    const sc = playerScale(p.sheet, C, p.frame);
    g.save();
    g.translate(p.x, p.y); g.scale(1 / p.squash, p.squash); g.translate(-p.x, -p.y);
    // 振り向きのコマは「右向きから左向きへ回る途中」の絵なので、向いた先と逆に反転して描く
    const flip = (p.facing < 0) !== !!p.flipInv;
    const ok = drawFrame(g, C.skey + p.sheet, p.frame, p.x, p.y + 2, sc, flip);
    // 絵を明るく重ねて、自機を光らせる
    if (ok && glow > 0) {
      g.globalCompositeOperation = 'lighter';
      drawFrame(g, C.skey + p.sheet, p.frame, p.x, p.y + 2, sc, flip, glow);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    if (!ok) {
      // 画像が無いときの仮の姿
      g.fillStyle = '#151217'; g.fillRect(p.x - 20, p.y - 150, 40, 150);
      g.fillStyle = '#e8e8f0'; g.fillRect(p.x - 18, p.y - 186, 36, 40);
      g.fillStyle = '#d4a72c'; g.fillRect(p.x - 4 + p.facing * 8, p.y - 130, 8, 30);
      g.fillStyle = '#fff'; g.font = `700 12px ${BODY}`; g.textAlign = 'center'; g.fillText(p.moveId || p.state, p.x, p.y - 196);
    }
  };

  // 続く効果と必殺技の弾（自機の後ろ・手前。play.js が呼ぶ）
  p.drawBack = (g) => { sp.drawBack(g); partner?.effects.back(g); };
  p.drawFront = (g) => {
    sp.drawFront(g);
    if (blade && p.move && sp.has('concert')) drawConcertBlade(g, p, blade);
    encore?.draw(g);
  };
  // 続く効果をすべて消す（おけいこの段が替わるとき）
  p.clearEffects = () => { sp.clear(); encore?.reset(); partner?.clear(); };

  p.setWin = () => { p.move = null; p.moveId = ''; p.spec = null; p.flying = false; p.clearEffects(); setState('win'); p.inv = 99; };
  // 勝ちの姿勢から、また戦う（生き残り戦の延長戦）
  p.resume = () => { p.inv = 2; setState(p.onGround ? 'idle' : 'fall'); };
  p.respawn = (x, y) => {
    partner?.clear();
    p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.slid = 0; p.sliding = false; p.tilt = 0; p.hp = p.maxHp; p.dead = false; p.inv = 2; p.move = null; p.moveId = ''; p.spec = null; p.ride = null; p.flying = false; sp.clear(); encore?.reset();
    p.pinchSaid = false;
    setState('idle');
    say(C, 'retry');
  };
  return p;
}

export { TILE };
