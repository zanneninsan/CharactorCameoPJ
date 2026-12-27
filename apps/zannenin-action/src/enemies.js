// 敵。名前・見た目・強さはすべて仮（公式設定ではない）。
// 残念院さんの「苦手なもの：ぬるぬる、軟体生物」から、ぬるぬるした生き物を敵にしている。
import { drawFrame, assets } from './assets.js';
import { TILE } from './level.js';
import { foeHp } from './balance.js';
import { debug } from './debug.js';
import { setupRival } from './rival.js';
import { setupHanabiRival } from './rival-hanabi.js';
import { setupUpaBoss } from './boss-upa.js';

const GRAV = 2400;

// type ごとの基本値。th は見た目の高さ（コマ ref の外接矩形の高さをこの画素数に合わせる）。
const DEFS = {
  slime: { sheet: 'e-slime', ref: 0, th: 74, w: 60, h: 50, hp: 22, contact: 8, exp: 6, coins: [1, 2], color: '#a05be0' },
  octo: { sheet: 'e-octo', ref: 0, th: 116, w: 58, h: 94, hp: 44, contact: 8, exp: 12, coins: [2, 3], color: '#e0503a' },
  squid: { sheet: 'e-squid', ref: 0, th: 116, w: 56, h: 84, hp: 30, contact: 8, exp: 12, coins: [2, 3], color: '#9fd6f0', fly: true },
  snail: { sheet: 'e-snail', ref: 0, th: 100, w: 104, h: 70, hp: 80, contact: 10, exp: 20, coins: [3, 5], color: '#3c5fb0' },
  jelly: { sheet: 'e-jelly', ref: 0, th: 120, w: 70, h: 90, hp: 36, contact: 6, exp: 14, coins: [2, 4], color: '#f2a6c8', fly: true },
  // 追加の敵（名前・動き・数値は仮）。
  // hurtF / deadF：やられ・ダウンのコマ。fixed：その場から動かない（吹き飛ばない）。
  // mid：絵の中心を当たりの中心に合わせる（ふくらむ敵）。
  // line：コマごとの「体の線」の高さ（絵の下端から、元の絵の画素）。羽ばたいても体が上下しないように、この線を当たりの中心へ合わせる。
  crab: { sheet: 'e-crab', ref: 0, th: 92, w: 96, h: 62, hp: 60, contact: 8, exp: 18, coins: [3, 4], color: '#d9552b', hurtF: 6, deadF: 7 },
  puffer: { sheet: 'e-puffer', ref: 0, th: 50, w: 92, h: 46, hp: 40, contact: 6, exp: 16, coins: [2, 4], color: '#f2c84a', fly: true, hurtF: 6, deadF: 7, mid: true },
  eel: { sheet: 'e-eel', ref: 0, th: 84, w: 84, h: 78, hp: 54, contact: 0, exp: 18, coins: [3, 4], color: '#9a5a3c', fixed: true, hurtF: 6, deadF: 7 },
  flyfish: { sheet: 'e-flyfish', ref: 3, th: 44, w: 120, h: 46, hp: 30, contact: 6, exp: 14, coins: [2, 3], color: '#a9c8ee', fly: true, hurtF: 6, deadF: 7, line: [88, 105, 117, 63, 63, 150, 154, 179] },
  turret: { sheet: 'e-turret', ref: 0, th: 90, w: 104, h: 82, hp: 70, contact: 0, exp: 20, coins: [3, 5], color: '#b0486a', fixed: true, hurtF: 6, deadF: 7 },
  // 2026-12-21 追加（港の敵。名前・動き・数値は仮）
  star: { sheet: 'e-star', ref: 0, th: 86, w: 74, h: 70, hp: 46, contact: 10, exp: 16, coins: [2, 4], color: '#d9546e', hurtF: 6, deadF: 7 },
  urchin: { sheet: 'e-urchin', ref: 0, th: 80, w: 78, h: 60, hp: 52, contact: 10, exp: 18, coins: [3, 4], color: '#5a4a8c', hurtF: 6, deadF: 7 },
  // 2026-12-21 追加（夜の水族館。名前・動き・数値は仮）
  seahorse: { sheet: 'e-seahorse', ref: 0, th: 112, w: 50, h: 100, hp: 40, contact: 6, exp: 18, coins: [3, 4], color: '#f0a040', fly: true, hurtF: 5, deadF: 6 },
  clione: { sheet: 'e-clione', ref: 0, th: 96, w: 62, h: 84, hp: 34, contact: 10, exp: 16, coins: [2, 4], color: '#dff4ff', fly: true, hurtF: 6, deadF: 7 },
  // 大型版：動きは base と同じで、体と体力が大きい
  bigslime: { base: 'slime', sheet: 'e-slime', ref: 0, th: 150, w: 120, h: 100, hp: 170, contact: 14, exp: 30, coins: [6, 9], color: '#a05be0' },
  bigocto: { base: 'octo', sheet: 'e-octo', ref: 0, th: 200, w: 100, h: 164, hp: 280, contact: 14, exp: 50, coins: [8, 12], color: '#e0503a' },
  bigsnail: { base: 'snail', sheet: 'e-snail', ref: 0, th: 170, w: 176, h: 120, hp: 440, contact: 16, exp: 80, coins: [10, 15], color: '#3c5fb0' },
  boss: { sheet: 'boss-kraken', ref: 0, th: 430, w: 300, h: 320, hp: 1400, contact: 14, exp: 300, coins: [30, 30], color: '#7a3bd0', boss: true, title: '大ぬるぬる' },
  // 2体目のボス：宙に浮いて、墨の弾をばらまく（名前は仮）
  boss2: { sheet: 'boss-squid', ref: 0, th: 400, w: 210, h: 300, hp: 1900, contact: 12, exp: 500, coins: [40, 40], color: '#4a5cc0', boss: true, fly: true, title: '大ぬめぬめ' },
  // 3体目のボス：横歩きで間合いを取り、はさみ・泡・突進を使い分ける（名前は仮）
  boss3: { sheet: 'boss-crab', ref: 0, th: 240, w: 300, h: 190, hp: 2400, contact: 14, exp: 700, coins: [50, 50], color: '#b02a2a', boss: true, title: '大はさみ' },
  boss4: { sheet: 'boss-angler', ref: 0, th: 300, w: 280, h: 240, hp: 2800, contact: 14, exp: 900, coins: [60, 60], color: '#3a2f6a', boss: true, fly: true, title: '大あんこう' },
  // スペシャルステージのライバル（ゲストのエリセ・ヴーガ）。自機と同じ体・同じ技で動く。中身は rival.js。
  // char：動かすキャラ（characters.js）。rival：rival.js の作りで動かす。dizzyAt：目を回すまでにたたく量（体力に対する割合）。
  // foeMin：体力の下限（自機の攻撃力に対する割合。balance.js の foeHp）。どの難しさでも掛かる。
  // arena：動ける範囲（置いた所から左・右へのマス数）。体当たりの傷は無い。倒しても消えない（ひざをついて、立ち上がる）。
  boss5: { char: 'erise', sheet: 'erise/p-move', ref: 0, th: 240, w: 46, h: 168, hp: 4000, foeMin: 0.9, contact: 0, exp: 1200, coins: [70, 70], color: '#6ff0ea', boss: true, rival: true, title: 'エリセ・ヴーガ', dizzyAt: 0.2, arena: [16, 5] },
  // 2人目のライバル（夜桜はなび。2026-12-24 追加）。中身は rival-hanabi.js（rival に、動かし方の名前を書く）。間合いを取るので、広間が少し広い。
  boss6: { char: 'hanabi', sheet: 'hanabi/p-move', ref: 0, th: 226, w: 44, h: 158, hp: 3400, foeMin: 0.9, contact: 0, exp: 1200, coins: [70, 70], color: '#ffb7d5', boss: true, rival: 'hanabi', title: '夜桜はなび', dizzyAt: 0.2, arena: [18, 5] },
  // 第一章のラスボス（うーぱ。2026-12-25 追加）。中身は boss-upa.js。名前・役・数字は仮。lastBoss：出てくるときの帯と、倒したときの字を、ライバルと分ける。
  boss7: { char: 'upa', sheet: 'upa/p-move', ref: 0, th: 214, w: 44, h: 150, hp: 3500, foeMin: 0.9, contact: 0, exp: 1500, coins: [90, 90], color: '#ff9fc6', boss: true, rival: 'upa', lastBoss: true, title: 'うーぱ', dizzyAt: 0.2, arena: [20, 5] },
};

function scaleOf(def) {
  const s = assets.sheet(def.sheet);
  if (!s || !s.bbox || !s.bbox[def.ref]) return 1;
  return def.th / s.bbox[def.ref].h;
}

export function createEnemy(world, type, x, y) {
  const def = DEFS[type];
  if (!def) return null;
  // 体力：難しさ × 話ごとの強さ。「むずかしい」以上は、自機の攻撃力に合わせた下限つき（balance.js）
  const hp0 = foeHp(def.hp, { diff: world.diff, tough: world.tough, atk: world.atk, min: def.foeMin });
  const e = {
    type: def.base || type, variant: type, def, x, y, vx: 0, vy: 0, w: def.w, h: def.h, facing: -1, onGround: false,
    hp: hp0, maxHp: hp0, state: 'idle', st: 0, animT: Math.random() * 3,
    stun: 0, flash: 0, dead: false, deadT: 0, guard: false, frame: 0, t0: Math.random() * 2,
    homeX: x, homeY: y, timer: 0.5 + Math.random(), pattern: 0, dizzy: 0, hitstunAcc: 0,
    isBoss: !!def.boss, fly: !!def.fly, fixed: !!def.fixed, scale: scaleOf(def), squash: 1,
    // guardFront：正面からの軽い攻撃だけをはじく。hb：攻撃を受ける範囲を、体の箱とは別にするとき（{ ahead, top, w, h }。向きに合わせて前後が入れ替わる）。
    guardFront: false, hb: null, jx: 0,
    // ぬるぬるの膜（ボス。下の raiseVeil）。veil：膜の残り（打撃であと何回ぶんか）、veilCd：次に張るまでの秒、veilLife：ほうっておいてもはがれるまでの秒
    veil: 0, veilMax: 0, veilCd: 0, veilLife: 0, veilT: 0, veilFlash: 0,
  };
  if (e.fly) { e.homeY = y - (e.isBoss ? 50 : 150); e.y = e.homeY; e.floorY = y; }

  function set(s) { e.state = s; e.st = 0; }
  const P = () => world.player;

  // 攻撃を受ける範囲
  e.box = () => {
    const b = e.hb;
    if (!b) return { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h };
    return { x: e.facing > 0 ? e.x + b.ahead : e.x - b.ahead - b.w, y: e.y + b.top, w: b.w, h: b.h };
  };

  // ---- ぬるぬるの膜（2026-12-23。「離れて弾だけで勝てる」への手当て） ----
  // ボス（ライバルを除く）は、体力が半分を切ると膜を張る。膜の間は、自機の弾をはじく。
  // 打撃は通り、当てるたびに膜が減って割れる（重い一撃は2回ぶん）。必殺技・奥義は膜を貫く。
  // 割れると、しばらく弾が通る。届かない相手で詰まらないよう、膜は時間でもはがれる。数字はすべて仮。
  const VEIL_HITS = { easy: 2, normal: 3, hard: 4, lunatic: 5 };
  const VEIL_OPEN = { easy: 8, normal: 6.5, hard: 5.5, lunatic: 4.5 };
  const veilBoss = !!def.boss && !def.rival;
  function raiseVeil() {
    const fx = world.fx;
    e.veilMax = VEIL_HITS[world.diff.id] || 3; e.veil = e.veilMax; e.veilLife = 11; e.veilFlash = 0.5;
    world.app.audio.sfx('veil_up');
    fx.ring(e.x, e.y - e.h / 2, { r0: e.w * 1.3, r1: e.w * 0.6, life: 0.4, color: '#9ff0d8', width: 10 });
    fx.text(e.x, e.y - e.h - 44, 'ぬるぬるの膜！', { size: 30, color: '#9ff0d8', life: 1.1 });
    if (!world.veilTold) { world.veilTold = true; world.msg = { text: '膜は弾をはじく。近づいて、打撃で割ろう', t: 4 }; }
  }
  function dropVeil(broken) {
    const fx = world.fx;
    e.veil = 0; e.veilCd = VEIL_OPEN[world.diff.id] || 6.5;
    if (broken) {
      world.app.audio.sfx('veil_break'); fx.shake(6, 0.25);
      fx.ring(e.x, e.y - e.h / 2, { r0: e.w * 0.5, r1: e.w * 1.5, life: 0.45, color: '#dffff5', width: 12 });
      fx.spark(e.x, e.y - e.h / 2, '#9ff0d8', 22, 520);
      fx.text(e.x, e.y - e.h - 44, '膜が割れた！', { size: 32, color: '#ffd84a', life: 1.1 });
    } else fx.text(e.x, e.y - e.h - 44, '膜がはがれた', { size: 24, color: '#9ff0d8', life: 1.0 });
  }

  // 攻撃を受ける。当たったら true。
  e.takeHit = (spec, dir) => {
    if (e.dead) return false;
    const fx = world.fx, audio = world.app.audio;
    const cx = e.x, cy = e.y - e.h * 0.55;
    // よけている間・演出の間は当たらない（ライバル）。ゲージを使う必殺技は、よけでは抜けられない。
    if (e.inv > 0 && (!spec.special || e.invAll)) { if (e.onDodge) e.onDodge(cx, cy); return false; }
    // 攻撃の進む向き（放射状の技は、中心から外へ）。正面から来た攻撃＝敵の向きと逆へ進む攻撃。
    const adir = spec.radial != null ? (Math.sign(e.x - spec.radial) || dir) : dir;
    // とげを立てている間は、じかにたたくと、たたいた側が痛い（弾・重い一撃・必殺は通る）
    if (e.spiky && !spec.shot && !spec.heavy && !spec.special) {
      audio.sfx('prick'); fx.spark(cx, cy, '#e6dcff', 8, 320); fx.text(cx, cy - 46, 'とげ！', { size: 20, color: '#e6dcff' });
      world.prick(6, e.x);
      return false;
    }
    if ((e.guard || (e.guardFront && adir === -e.facing)) && !spec.heavy) {
      // 勝手に当たり続ける小さな当たり（specials.js の chip）は、音も字も出さずに防がれる
      if (spec.chip) return false;
      audio.sfx('guard'); fx.spark(cx, cy, '#cfe6ff', 6, 300); fx.text(cx, cy - 40, e.onGuard ? 'ガード' : 'かたい！', { size: 18, color: '#cfe6ff' });
      if (e.onGuard) e.onGuard(spec);
      return false;
    }
    if (e.veil > 0 && !spec.special) {
      if (spec.shot) {
        // 弾ははじく（play/combat.js が spec.bounced を見て、弾を消す）
        spec.bounced = true; e.veilFlash = 0.25;
        audio.sfx('guard', { rate: 1.35 }); fx.spark(cx, cy, '#9ff0d8', 8, 340); fx.text(cx, cy - 46, 'はじいた！', { size: 22, color: '#9ff0d8' });
        return false;
      }
      // 打撃：傷は通る。膜が減る。
      if (!spec.chip) { e.veil -= spec.heavy ? 2 : 1; e.veilFlash = 0.2; if (e.veil <= 0) dropVeil(true); }
    }
    // dmgMul：受ける傷の倍率（ライバルの「まもりの札」。ふだんは無い）
    const dmg = Math.max(1, Math.round(spec.dmg * world.atk * (e.dmgMul || 1) * (0.9 + Math.random() * 0.2) * debug.hitMul()));
    e.hp -= dmg;
    // 対バンは残りのHPを次の曲に引き継ぐ。大ダメージで演出を飛び越えない。
    if (world.live && e.variant === 'boss5' && world.live.phase < 3) {
      e.hp = Math.max(e.hp, Math.floor(e.maxHp * (world.live.phase < 2 ? 0.5 : 0.25)));
    }
    // うーぱは、段階の境・再生・大技を飛びこえない（下限は boss-upa.js が毎コマ決める）
    if (e.hpFloor && e.hp < e.hpFloor) e.hp = e.hpFloor;
    e.flash = 0.12; e.guard = false; e.guardFront = false; e.squash = 0.8;
    fx.hit(cx + (Math.random() - 0.5) * 20, cy + (Math.random() - 0.5) * 20, !!spec.heavy);
    if (!world.dopa?.number(cx, cy, dmg, spec)) fx.text(cx + (Math.random() - 0.5) * 30, cy - 30, dmg, { color: spec.heavy ? '#ffd84a' : '#fff', size: spec.heavy ? 34 : 24 });
    audio.sfx(spec.heavy ? 'hit_heavy' : (Math.random() < 0.5 ? 'hit1' : 'hit2'));
    if (e.isBoss) {
      // ボスは吹き飛ばない。一定量たたくと目を回す。
      e.hitstunAcc += dmg;
      if (e.hitstunAcc > (def.dizzyAt ? e.maxHp * def.dizzyAt : 260) && e.dizzy <= 0 && e.hp > 0 && !e.noDizzy) { e.hitstunAcc = 0; e.dizzy = 2.2; set('dizzy'); fx.text(e.x, e.y - e.h - 40, 'ふらふら！', { size: 30, color: '#ffd84a' }); }
      if (e.onHit && e.hp > 0) e.onHit(dmg, spec, adir);
    } else if (e.fixed) {
      // 動かない敵は、その場でひるむだけ
      e.vx = 0; e.vy = 0; e.stun = Math.min(spec.stun || 0.4, 0.3);
      set('hurt');
    } else {
      const kdir = adir;
      // 舞台の中心に近いほど引き寄せを弱め、中心を通り過ぎないようにする。
      e.vx = spec.pullTo == null ? kdir * spec.kb[0] : Math.max(-650, Math.min(650, (spec.pullTo - e.x) * 4));
      e.vy = spec.kb[1]; e.onGround = false;
      e.stun = spec.stun || 0.4; e.facing = -kdir || e.facing;
      set('hurt');
    }
    if (e.hp <= 0) {
      e.dead = true; e.deadT = e.isBoss ? (def.rival ? 2.6 : 2.4) : 0.55;
      if (!e.isBoss && !e.fixed) { e.vy = Math.min(e.vy, -420); e.vx = (e.vx || dir * 200) * 1.2; }
      world.onEnemyKilled(e);
    }
    return true;
  };

  function faceP() { const p = P(); e.facing = p.x < e.x ? -1 : 1; }
  function distX() { return Math.abs(P().x - e.x); }
  function seesP(range, dy = 160) { const p = P(); return !p.dead && Math.abs(p.x - e.x) < range && Math.abs(p.y - e.y) < dy; }
  // 進行方向の足もとに床があるか
  function groundAhead() {
    if (world.terrain) return world.terrain.ahead(e, e.facing);
    const tx = Math.floor((e.x + e.facing * (e.w / 2 + 6)) / TILE), ty = Math.floor((e.y + 4) / TILE);
    return world.solidOrPlat(tx, ty);
  }
  function attackRect(ahead, top, w, h, dmg) {
    const x = e.facing > 0 ? e.x + ahead : e.x - ahead - w;
    world.hitPlayer({ x, y: e.y + top, w, h }, dmg, e.x);
  }

  const AI = {
    slime(dt) {
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 3) % 2; e.vx *= 0.8;
        if (e.st > e.timer && e.onGround) { set('prep'); if (seesP(700, 300)) faceP(); else if (Math.random() < 0.3) e.facing *= -1; }
      } else if (e.state === 'prep') {
        e.frame = 2; e.vx = 0;
        if (e.st > 0.25) { set('hop'); const lunge = seesP(260, 120); e.vy = lunge ? -430 : -620; e.vx = e.facing * (lunge ? 420 : 200); e.onGround = false; world.app.audio.sfx('slime', { vol: 0.5 }); e.lunge = lunge; }
      } else if (e.state === 'hop') {
        e.frame = e.lunge ? 4 : 3;
        if (e.onGround && e.st > 0.1) { set('idle'); e.timer = 0.4 + Math.random() * 0.8; e.squash = 0.75; }
      } else set('idle');
    },
    octo(dt) {
      if (e.state === 'idle' || e.state === 'walk') {
        e.frame = Math.floor(e.animT * 6) % 4;
        if (e.onGround) {
          if (seesP(520, 140)) faceP();
          else if (e.hitWall || !groundAhead()) e.facing *= -1;
          e.vx = e.facing * (seesP(520, 140) ? 110 : 60);
          if (!groundAhead()) e.vx = 0;
          if (seesP(170, 110) && e.st > 0.5) { set('windup'); e.vx = 0; }
        }
      } else if (e.state === 'windup') {
        e.frame = 4; e.vx = 0;
        if (e.st > 0.45) { set('strike'); world.app.audio.sfx('swing3', { vol: 0.6 }); }
      } else if (e.state === 'strike') {
        e.frame = 5;
        if (e.st < 0.16) attackRect(0, -80, 190, 70, 14);
        if (e.st > 0.4) set('idle');
      } else set('idle');
    },
    squid(dt) {
      const p = P();
      // ふわふわ浮く。自機から少し離れた位置を保つ。
      const wantX = p.x + (e.x < p.x ? -360 : 360);
      const near = seesP(800, 500);
      if (near) e.vx += Math.sign(wantX - e.x) * 300 * dt; else e.vx += Math.sign(e.homeX - e.x) * 120 * dt;
      e.vx = Math.max(-150, Math.min(150, e.vx)) * 0.985;
      const wantY = (near ? Math.min(e.homeY, p.y - 170) : e.homeY) + Math.sin(e.animT * 2.2) * 26;
      e.vy = (wantY - e.y) * 2.5;
      if (near) faceP();
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 2.5) % 2;
        e.timer -= dt;
        if (near && e.timer <= 0) set('aim');
      } else if (e.state === 'aim') {
        e.frame = 2; e.vx *= 0.9;
        if (e.st > 0.5) {
          set('shoot'); world.app.audio.sfx('ink', { vol: 0.7 });
          const dx = p.x - e.x, dy = (p.y - 70) - (e.y - 50), d = Math.hypot(dx, dy) || 1;
          world.fireEnemyShot({ kind: 'ink', x: e.x + e.facing * 30, y: e.y - 50, vx: (dx / d) * 400, vy: (dy / d) * 400, g: 0, r: 20, dmg: 10 });
        }
      } else if (e.state === 'shoot') {
        e.frame = 3;
        if (e.st > 0.35) { set('idle'); e.timer = 1.6 + Math.random() * 1.2; }
      } else set('idle');
    },
    snail(dt) {
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 2) % 2; e.guard = false;
        if (e.onGround) {
          if (e.hitWall || !groundAhead()) e.facing *= -1;
          e.vx = e.facing * 34;
        }
        if (e.st > e.timer + 2) set('shell');
      } else if (e.state === 'shell') {
        e.guard = true; e.vx = 0; e.frame = e.st > 0.9 ? 3 : 2;
        if (e.st > 1.5) set(seesP(260, 160) ? 'spike' : 'idle');
      } else if (e.state === 'spike') {
        e.guard = true; e.frame = e.st < 0.25 ? 4 : 5;
        if (e.st > 0.25 && e.st < 0.45) {
          if (!e.spiked) { e.spiked = true; world.fx.ring(e.x, e.y - 30, { r1: 170, color: '#cfe6ff' }); world.app.audio.sfx('guard'); }
          world.hitPlayer({ x: e.x - 150, y: e.y - 150, w: 300, h: 170 }, 16, e.x);
        }
        if (e.st > 0.8) { e.spiked = false; e.guard = false; set('idle'); e.timer = Math.random(); if (seesP(600)) faceP(); }
      } else { e.guard = false; set('idle'); }
    },
    boss(dt) {
      const p = P();
      const rage = e.hp < e.maxHp * 0.5;
      const sp = rage ? 0.7 : 1;
      e.vx = 0;
      if (e.state === 'dizzy') {
        e.frame = 5; e.dizzy -= dt;
        if (e.dizzy <= 0) { set('idle'); e.timer = 0.6; }
        return;
      }
      if (e.state !== 'slam' && e.state !== 'windup') faceP();
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 2) % 2;
        if (!e.awake) { if (seesP(900, 900)) { e.awake = true; world.app.audio.sfx('boss_roar'); world.fx.shake(10, 0.6); world.bossIntro(e); e.timer = 1.6; } return; }
        if (e.st > e.timer * sp) {
          e.pattern += 1;
          const slimes = world.enemies.filter((o) => o.type === 'slime' && !o.dead).length;
          const pick = e.pattern % 4;
          if (distX() < 420 || pick === 1) set('windup');
          else if (pick === 3 && slimes < 3) set('summon');
          else set('ink');
        }
      } else if (e.state === 'windup') {
        e.frame = 2;
        if (e.st > 0.75 * sp) { set('slam'); world.app.audio.sfx('hit_heavy'); world.fx.shake(16, 0.4); }
      } else if (e.state === 'slam') {
        e.frame = 3;
        if (e.st < 0.2) attackRect(40, -160, 420, 170, 20);
        if (!e.waved) {
          e.waved = true;
          world.fx.ring(e.x + e.facing * 300, e.y, { r1: 220, color: '#c9a0ff', width: 16 });
          world.fx.debris(e.x + e.facing * 300, e.y, '#6a4a9a', 12, 520);
          world.fireEnemyShot({ kind: 'wave', x: e.x + e.facing * 320, y: e.y, vx: e.facing * 560, vy: 0, g: 0, r: 46, dmg: 14, life: 2.2 });
          if (rage) world.fireEnemyShot({ kind: 'wave', x: e.x - e.facing * 200, y: e.y, vx: -e.facing * 560, vy: 0, g: 0, r: 46, dmg: 14, life: 2.2 });
        }
        if (e.st > 0.7) { e.waved = false; set('idle'); e.timer = 1.0 + Math.random() * 0.6; }
      } else if (e.state === 'ink') {
        e.frame = 4;
        const n = rage ? 6 : 4;
        const k = Math.floor(e.st / 0.22);
        if (k > (e.inkN || 0) && k <= n) {
          e.inkN = k; world.app.audio.sfx('ink');
          const dx = (p.x - e.x) * (0.55 + Math.random() * 0.7);
          world.fireEnemyShot({ kind: 'ink', x: e.x + e.facing * 110, y: e.y - 220, vx: dx / 1.1, vy: -780 - Math.random() * 160, g: 1500, r: 22, dmg: 12 });
        }
        if (e.st > 0.22 * (n + 2)) { e.inkN = 0; set('idle'); e.timer = 1.1; }
      } else if (e.state === 'summon') {
        e.frame = e.st < 0.5 ? 2 : 1;
        if (e.st > 0.5 && !e.summoned) {
          e.summoned = true; world.app.audio.sfx('boss_roar', { vol: 0.6 });
          for (let i = 0; i < (rage ? 3 : 2); i += 1) {
            const s = world.spawnEnemy('slime', p.x + (Math.random() - 0.5) * 500, world.camY - 40 - i * 60);
            if (s) { s.vy = 200; s.state = 'hop'; }
          }
        }
        if (e.st > 1.0) { e.summoned = false; set('idle'); e.timer = 1.0; }
      } else set('idle');
    },
    crab(dt) {
      // 歩く（無防備）→ はさみを閉じて守る（正面からの軽い攻撃と弾をはじく。後ろからと重い一撃は通る）→ 近ければ、ためて踏み込み、低くはさむ → すき
      e.guardFront = false;
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 5) % 2;
        if (e.onGround) {
          const see = seesP(480, 140);
          if (see) faceP(); else if (e.hitWall || !groundAhead()) e.facing *= -1;
          e.vx = e.facing * (see ? 84 : 46);
          if (!groundAhead() || (see && distX() < 70)) e.vx = 0;
          if (see && distX() < 300 && e.st > e.timer) { set('guard'); e.vx = 0; }
        }
      } else if (e.state === 'guard') {
        e.frame = 2; e.vx = 0; e.guardFront = true;
        if (e.st > 1.1) {
          if (seesP(200, 120)) { faceP(); set('windup'); world.app.audio.sfx('gauge_full', { vol: 0.35 }); }
          else { set('idle'); e.timer = 0.9 + Math.random() * 0.6; }
        }
      } else if (e.state === 'windup') {
        e.frame = 3; e.vx = 0;
        if (e.st > 0.45) { set('snip'); world.app.audio.sfx('snip', { vol: 0.8 }); }
      } else if (e.state === 'snip') {
        e.frame = 4;
        if (e.st < 0.16) { e.vx = groundAhead() ? e.facing * 400 : 0; attackRect(0, -72, 104, 60, 14); } else e.vx = 0;
        if (e.st > 0.24) set('rest');
      } else if (e.state === 'rest') {
        e.frame = 5; e.vx = 0;
        if (e.st > 0.7) { set('idle'); e.timer = 1.0 + Math.random() * 0.7; }
      } else set('idle');
    },
    puffer(dt) {
      // ゆっくり泳ぎ、自機が近づくとふくらんで（その間はかたい）、まわりへトゲを飛ばす。しぼむ間が、すき。
      e.guard = false; e.hb = null;
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 2.4) % 2;
        if (Math.abs(e.x - e.homeX) > 150) e.dirX = e.x > e.homeX ? -1 : 1;
        if (e.hitWall) e.dirX = -e.hitWall;
        e.dirX = e.dirX || -1;
        e.vx += (e.dirX * 44 - e.vx) * Math.min(1, dt * 2);
        e.facing = e.vx < 0 ? -1 : 1;
        e.vy = (e.homeY + Math.sin(e.animT * 2) * 22 - e.y) * 2.2;
        e.timer -= dt;
        if (seesP(230, 230) && e.timer <= 0) { set('swell'); world.fx.ring(e.x, e.y - e.h / 2, { r1: 120, color: '#fff3a0', width: 5 }); world.app.audio.sfx('gauge_full', { vol: 0.45 }); }
      } else if (e.state === 'swell') {
        e.frame = 2; e.vx *= 0.88; e.vy *= 0.88;
        if (e.st > 0.5) {
          set('puff'); e.squash = 1.25; world.app.audio.sfx('puff', { vol: 0.8 });
          const cy = e.y - e.h / 2;
          for (let i = 0; i < 8; i += 1) {
            const a = (i + 0.5) * Math.PI / 4;
            world.fireEnemyShot({ kind: 'needle', x: e.x + Math.cos(a) * 60, y: cy + Math.sin(a) * 60, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, g: 0, r: 10, dmg: 8, life: 1.3 });
          }
        }
      } else if (e.state === 'puff') {
        e.frame = e.st % 0.24 < 0.12 ? 3 : 4; e.vx = 0; e.vy = 0; e.guard = true;
        e.hb = { ahead: -70, top: -e.h / 2 - 70, w: 140, h: 140 };
        world.hitPlayer({ x: e.x - 62, y: e.y - e.h / 2 - 62, w: 124, h: 124 }, 10, e.x);
        if (e.st > 1.0) set('deflate');
      } else if (e.state === 'deflate') {
        e.frame = 5; e.vx = 0; e.vy = 30;
        if (e.st > 1.4) { set('idle'); e.timer = 1.4 + Math.random() * 0.8; }
      } else set('idle');
    },
    eel(dt) {
      // つぼにこもる（かたい）→ 近づくと、がたがた → 首を上げる → 前へかみつく（頭の高さ。しゃがめば上を通る）→ 伸びたまま（すき）→ 戻る
      e.vx = 0; e.guard = false; e.jx = 0;
      const out = { ahead: -46, top: -196, w: 156, h: 196 };
      if (e.state === 'idle') {
        e.guard = true; e.hb = null;
        e.frame = seesP(330, 200) && e.animT % 1.6 < 0.8 ? 1 : 0;
        e.timer -= dt;
        if (seesP(175, 150) && e.timer <= 0) { faceP(); set('rattle'); world.app.audio.sfx('land', { vol: 0.6 }); }
      } else if (e.state === 'rattle') {
        e.guard = true; e.frame = 1; e.jx = Math.sin(e.st * 70) * 3;
        if (e.st > 0.4) { set('rise'); world.app.audio.sfx('slime', { vol: 0.6 }); }
      } else if (e.state === 'rise') {
        e.frame = e.st < 0.08 ? 2 : 3; e.hb = out;
        if (e.st > 0.34) { set('bite'); world.app.audio.sfx('bite', { vol: 0.8 }); }
      } else if (e.state === 'bite') {
        e.frame = 4; e.hb = out;
        if (e.st < 0.14) attackRect(14, -192, 96, 74, 15);
        if (e.st > 0.85) set('back');
      } else if (e.state === 'back') {
        e.frame = 5; e.hb = out;
        if (e.st > 0.25) { set('idle'); e.timer = 0.9 + Math.random() * 0.5; }
      } else { set('idle'); e.timer = 0.5; }
    },
    flyfish(dt) {
      // 離れて飛び、ねらいを定めて（赤い線）、自機の頭の高さをまっすぐ突っこむ。しゃがむか跳べばよけられる。突っこんだあとに、すき。
      const p = P();
      const line = e.y - e.h / 2; // 体の線の高さ
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 7) % 2;
        const near = seesP(640, 420);
        const wantX = near ? p.x + (e.x < p.x ? -330 : 330) : e.homeX;
        e.vx += (Math.max(-170, Math.min(170, (wantX - e.x) * 1.6)) - e.vx) * Math.min(1, dt * 3);
        const wantY = (near ? Math.min(e.homeY, p.y - 150) : e.homeY) + Math.sin(e.animT * 2.6) * 18;
        e.vy = (wantY - e.y) * 2.6;
        if (near) faceP(); else if (Math.abs(e.vx) > 8) e.facing = e.vx < 0 ? -1 : 1;
        e.timer -= dt;
        if (near && distX() < 520 && e.timer <= 0) { set('aim'); world.app.audio.sfx('gauge_full', { vol: 0.4 }); }
      } else if (e.state === 'aim') {
        e.frame = 2; e.vx *= 0.86;
        // ねらう高さ：立った頭と、しゃがんだ頭のあいだ（立っていれば当たり、しゃがめば上を通る）
        if (e.st < 0.45) { faceP(); e.aimY = p.y - (p.h + p.crouchH) / 2 - 2; e.aimHalf = Math.max(8, Math.min(16, (p.h - p.crouchH) / 2 - 4)); }
        e.vy = (e.aimY - line) * 9;
        if (e.st > 0.7) { set('dash'); e.dashDir = e.facing; world.app.audio.sfx('dash', { vol: 0.8 }); }
      } else if (e.state === 'dash') {
        e.frame = e.st % 0.12 < 0.06 ? 3 : 4; e.vy = 0; e.vx = e.dashDir * 860; e.facing = e.dashDir;
        world.hitPlayer({ x: e.x - 84, y: line - e.aimHalf, w: 168, h: e.aimHalf * 2 }, 14, e.x - e.dashDir * 60);
        if (e.st > 0.75 || e.hitWall) { e.vx *= 0.2; set('rest'); }
      } else if (e.state === 'rest') {
        e.frame = 5; e.vx *= 0.9; e.vy = 26;
        if (e.st > 0.85) { set('idle'); e.timer = 1.3 + Math.random() * 0.9; }
      } else set('idle');
    },
    turret(dt) {
      // 口を閉じている間はかたい。口を開けて、墨を3つ続けて撃つ（まっすぐと山なりを交互に）。撃ったあと、口を開けたまま（すき）。
      const p = P();
      e.vx = 0; e.guard = false;
      const mx = e.x + e.facing * 78, my = e.y - 62; // 口の先
      const fire = (lob) => {
        world.app.audio.sfx('cannon', { vol: 0.7 }); e.squash = 0.9;
        if (lob) world.fireEnemyShot({ kind: 'ink', x: mx, y: my, vx: Math.max(-560, Math.min(560, p.x - mx)) / 0.9, vy: -640, g: 1500, r: 17, dmg: 10, life: 3 });
        else world.fireEnemyShot({ kind: 'ink', x: mx, y: my, vx: e.facing * 430, vy: 0, g: 0, r: 17, dmg: 10, life: 2.2 });
      };
      if (e.state === 'idle') {
        e.guard = true; e.frame = 0; e.timer -= dt;
        if (seesP(680, 260) && e.timer <= 0) { faceP(); set('peek'); }
      } else if (e.state === 'peek') {
        e.guard = true; e.frame = 1;
        if (e.st > 0.5) { faceP(); set('charge'); e.cnt = 0; e.lob = !e.lob; world.fx.ring(e.x + e.facing * 78, my, { r1: 50, life: 0.3, width: 5, color: '#ff9db8' }); }
      } else if (e.state === 'charge') {
        e.frame = 2;
        if (e.st > 0.4) { set('fire'); e.cnt = 1; fire(e.lob); }
      } else if (e.state === 'fire') {
        e.frame = e.st < 0.12 ? 3 : 4;
        if (e.st > 0.36) { if (e.cnt < 3) { e.cnt += 1; e.st = 0; fire(e.lob); } else set('open'); }
      } else if (e.state === 'open') {
        e.frame = 4;
        if (e.st > 0.8) { set('idle'); e.timer = 1.3 + Math.random() * 0.6; }
      } else { set('idle'); e.timer = 0.6; }
    },
    jelly(dt) {
      // ふわふわ上下しながら行き来し、自機が近づくと力をためて、まわりへ放電する
      const p = P();
      const near = seesP(240, 240);
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 2.2) % 2;
        e.warned = false;
        if (Math.abs(e.x - e.homeX) > 170) e.dirX = e.x > e.homeX ? -1 : 1;
        if (e.hitWall) e.dirX = -e.hitWall;
        e.dirX = e.dirX || -1;
        const chase = seesP(520, 300) ? Math.sign(p.x - e.x) * 40 : 0;
        e.vx += ((e.dirX * 50 + chase) - e.vx) * Math.min(1, dt * 2);
        e.facing = e.vx < 0 ? -1 : 1;
        const wantY = (seesP(520, 300) ? Math.min(e.homeY + 40, p.y - 70) : e.homeY) + Math.sin(e.animT * 2.4) * 34;
        e.vy = (wantY - e.y) * 2.2;
        e.timer -= dt;
        if (near && e.timer <= 0) set('charge');
      } else if (e.state === 'charge') {
        e.frame = e.st % 0.24 < 0.12 ? 2 : 3; e.vx *= 0.9; e.vy *= 0.9;
        if (!e.warned) { e.warned = true; world.fx.ring(e.x, e.y - 50, { r1: 150, color: '#fff3a0', width: 5 }); world.app.audio.sfx('gauge_full', { vol: 0.5 }); }
        if (e.st > 0.7) { set('zap'); e.warned = false; world.app.audio.sfx('guard', { vol: 0.8 }); world.fx.ring(e.x, e.y - 50, { r1: 170, color: '#fff3a0', width: 12 }); }
      } else if (e.state === 'zap') {
        e.frame = e.st % 0.16 < 0.08 ? 4 : 5; e.vx = 0; e.vy = 0;
        world.hitPlayer({ x: e.x - 140, y: e.y - 190, w: 280, h: 280 }, 13, e.x);
        if (Math.random() < 0.6) { const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 90; world.fx.spark(e.x + Math.cos(a) * r, e.y - 50 + Math.sin(a) * r, '#fff3a0', 2, 260); }
        if (e.st > 0.75) { set('idle'); e.timer = 1.8 + Math.random(); }
      } else set('idle');
    },
    boss2(dt) {
      const p = P();
      const rage = e.hp < e.maxHp * 0.5;
      const sp = rage ? 0.75 : 1;
      const cx = e.x, cy = e.y - e.h * 0.45;
      const ink = (ang, v, o = {}) => world.fireEnemyShot({ kind: 'ink', x: cx + Math.cos(ang) * 70, y: cy + Math.sin(ang) * 70, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, g: 0, r: 17, dmg: 9, life: 5, ...o });
      if (e.state === 'dizzy') {
        // 目を回すと地面近くまで落ちてくる
        e.frame = 5; e.dizzy -= dt; e.vx = 0; e.vy = (e.floorY - 8 - e.y) * 5;
        if (e.dizzy <= 0) { set('idle'); e.timer = 0.8; }
        return;
      }
      if (e.state !== 'dash') {
        // ふだんは自機から少し離れて浮く（広間の外へは出ない）
        const wantX = Math.max(e.homeX - 620, Math.min(e.homeX + 420, p.x + (e.x < p.x ? -400 : 400)));
        const wantY = e.homeY + Math.sin(e.animT * 1.8) * 18;
        const hold = e.state === 'charge' || e.state === 'aim';
        e.vx += ((e.awake && !hold ? (wantX - e.x) * 1.4 : 0) - e.vx) * Math.min(1, dt * 3);
        e.vy = (wantY - e.y) * 3;
        faceP();
      }
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 2) % 2;
        if (!e.awake) { if (seesP(900, 900)) { e.awake = true; world.app.audio.sfx('boss_roar'); world.fx.shake(10, 0.6); world.bossIntro(e); e.timer = 1.6; } return; }
        if (e.st > e.timer * sp) {
          e.pattern += 1; e.cnt = 0;
          const pick = e.pattern % 4;
          set(pick === 1 ? 'fan' : pick === 2 ? 'ring' : pick === 3 ? 'charge' : 'rain');
        }
      } else if (e.state === 'fan') {
        // 自機をねらった扇形の墨
        e.frame = e.st % 0.6 < 0.3 ? 2 : 3;
        const n = rage ? 4 : 3;
        const k = Math.floor((e.st + 0.3) / 0.6);
        if (k > e.cnt && k <= n) {
          e.cnt = k; world.app.audio.sfx('ink');
          const a0 = Math.atan2((p.y - 70) - cy, p.x - cx);
          const m = rage ? 3 : 2;
          for (let i = -m; i <= m; i += 1) ink(a0 + i * 0.2, 330);
        }
        if (e.st > 0.6 * n + 0.5) { set('idle'); e.timer = 1.1; }
      } else if (e.state === 'ring') {
        // 体のまわりから、輪になって広がる墨
        e.frame = 2;
        const n = rage ? 3 : 2;
        const k = Math.floor((e.st + 0.35) / 0.8);
        if (k > e.cnt && k <= n) {
          e.cnt = k; world.app.audio.sfx('ink'); world.fx.ring(cx, cy, { r1: 200, color: '#8ea0ff', width: 10 }); e.squash = 0.86;
          const c = 14;
          for (let i = 0; i < c; i += 1) ink((i + (k % 2) * 0.5) * (Math.PI * 2 / c), 230, { r: 15 });
        }
        if (e.st > 0.8 * n + 0.5) { set('idle'); e.timer = 1.2; }
      } else if (e.state === 'rain') {
        // 上へ吐いた墨が、自機のまわりへ降ってくる
        e.frame = 3;
        const n = rage ? 9 : 6;
        const k = Math.floor(e.st / 0.2);
        if (k > e.cnt && k <= n) {
          e.cnt = k; world.app.audio.sfx('ink', { vol: 0.6 });
          const tx = p.x + (Math.random() - 0.5) * 520 + p.vx * 0.5;
          world.fireEnemyShot({ kind: 'ink', x: cx, y: cy - 60, vx: (tx - cx) / 1.25, vy: -900, g: 1500, r: 20, dmg: 11, life: 5 });
        }
        if (e.st > 0.2 * (n + 3)) { set('idle'); e.timer = 1.0; }
      } else if (e.state === 'charge') {
        // 自機の高さへ下りて、横へ突っこむ前のため
        e.frame = 2; e.vx *= 0.9;
        e.vy = (Math.min(e.floorY - 30, p.y + 40) - e.y) * 4;
        if (e.st > 0.9 * sp) { set('dash'); e.dashDir = e.facing; e.vx = e.dashDir * 1050; e.vy = 0; world.app.audio.sfx('swing3'); world.fx.shake(8, 0.3); }
      } else if (e.state === 'dash') {
        e.frame = 4; e.vy = 0; e.facing = e.dashDir;
        world.hitPlayer({ x: e.x - 190, y: e.y - 150, w: 380, h: 130 }, 20, e.x - e.dashDir * 100);
        if (Math.random() < 0.5) world.fx.debris(e.x - e.dashDir * 150, e.y - 80, '#1a1f4a', 1, 160);
        const out = e.dashDir > 0 ? e.x > e.homeX + 430 : e.x < e.homeX - 630;
        if (e.st > 1.1 || e.hitWall || out) { e.vx = 0; set('idle'); e.timer = rage ? 0.7 : 1.2; }
      } else set('idle');
    },
    seahorse(dt) {
      // 自機から離れて浮く。頭の高さへまっすぐ撃つ水でっぽう（しゃがむか、とんでよける）と、三方向のしぶきを、かわるがわる撃つ。近づかれると逃げる。
      const p = P();
      const near = seesP(760, 420);
      const MOUTH = 86; // 足もとから口までの高さ
      if (near && e.state !== 'shoot') faceP();
      let wantVx = 0;
      if (near) {
        const d = distX();
        if (e.state === 'flee') wantVx = -e.facing * 250;
        else if (e.state === 'idle') wantVx = d > 460 ? e.facing * 120 : (d < 340 ? -e.facing * 120 : 0);
      } else if (Math.abs(e.homeX - e.x) > 20) wantVx = Math.sign(e.homeX - e.x) * 70;
      e.vx += (wantVx - e.vx) * Math.min(1, dt * 4);
      const aiming = (e.state === 'aim' || e.state === 'shoot') && e.aimY != null;
      const wantY = aiming ? e.aimY + MOUTH : (near ? p.y - 120 : e.homeY) + Math.sin(e.animT * 2.4) * 16;
      e.vy = (wantY - e.y) * (aiming ? 7 : 2.5);
      e.aimOff = MOUTH;
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 3) % 2; e.timer -= dt;
        if (near && distX() < 170) { set('flee'); return; }
        if (near && e.timer <= 0) {
          e.high = !e.high;
          if (e.high) { e.aimY = p.y - p.h + 24; set('aim'); }
          else { e.aimY = null; set('spray'); }
        }
      } else if (e.state === 'flee') {
        e.frame = 4;
        if (e.st > 0.7 || distX() > 330) { set('idle'); e.timer = Math.min(e.timer, 0.5); }
      } else if (e.state === 'aim') {
        e.frame = 2; e.vx *= 0.9;
        if (e.st > 0.8) {
          set('shoot'); e.squash = 0.85; world.app.audio.sfx('puff', { vol: 0.7 });
          world.fireEnemyShot({ kind: 'jet', x: e.x + e.facing * 52, y: e.aimY, vx: e.facing * 700, vy: 0, g: 0, r: 13, dmg: 10, life: 1.5 });
          e.vx = -e.facing * 160;
        }
      } else if (e.state === 'spray') {
        e.frame = 2; e.vx *= 0.9;
        if (e.st > 0.55) {
          set('shoot'); e.squash = 0.85; world.app.audio.sfx('puff', { vol: 0.6 });
          const mx = e.x + e.facing * 52, my = e.y - MOUTH;
          const a0 = Math.atan2((p.y - 70) - my, p.x - mx);
          for (let i = -1; i <= 1; i += 1) world.fireEnemyShot({ kind: 'bubble', x: mx, y: my, vx: Math.cos(a0 + i * 0.28) * 300, vy: Math.sin(a0 + i * 0.28) * 300, g: 0, r: 13, dmg: 8, life: 3, ph: i });
        }
      } else if (e.state === 'shoot') {
        e.frame = 3;
        if (e.st > 0.4) { set('idle'); e.timer = 1.5 + Math.random(); }
      } else set('idle');
    },
    clione(dt) {
      // 見られている間は、かわいい顔で固まる。背を向けると、頭を開いて追ってくる。追っている間だけ、ふれると痛い。
      const p = P();
      const near = seesP(640, 460);
      const watched = near && p.facing === (Math.sign(e.x - p.x) || 1);
      if (near) faceP();
      e.noContact = e.state !== 'chase';
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 2.5) % 2;
        const back = Math.abs(e.homeX - e.x) > 30 ? Math.sign(e.homeX - e.x) * 40 : 0;
        e.vx += (back - e.vx) * Math.min(1, dt * 3);
        e.vy = (e.homeY + Math.sin(e.animT * 2) * 18 - e.y) * 2.5;
        if (near) { e.unseen = 0; set(watched ? 'shy' : 'open'); }
      } else if (e.state === 'shy') {
        e.frame = 2; e.vx *= 0.8; e.vy = Math.sin(e.animT * 9) * 10;
        e.unseen = watched ? 0 : (e.unseen || 0) + dt;
        if (!near) set('idle');
        else if (e.unseen > 0.3) { e.unseen = 0; set('open'); }
      } else if (e.state === 'open') {
        e.frame = 3; e.vx *= 0.8; e.vy *= 0.8;
        if (watched && e.st > 0.1) set('shy');
        else if (e.st > 0.34) { set('chase'); e.seen = 0; world.app.audio.sfx('bite', { vol: 0.45 }); }
      } else if (e.state === 'chase') {
        e.frame = 4 + (Math.floor(e.animT * 7) % 2);
        if (!near) { set('idle'); return; }
        e.seen = watched ? (e.seen || 0) + dt : 0;
        if (e.seen > 0.1) { e.seen = 0; set('shy'); return; }
        const dx = p.x - e.x, dy = (p.y - p.h * 0.5 + e.h * 0.5) - e.y, d = Math.hypot(dx, dy) || 1;
        e.vx += ((dx / d) * 300 - e.vx) * Math.min(1, dt * 5);
        e.vy += ((dy / d) * 300 - e.vy) * Math.min(1, dt * 5);
      } else set('idle');
    },
    boss4(dt) {
      // 大あんこう：宙に浮く。かみつき突進、提灯の光の玉、明かりを消す（提灯と自機のまわりしか見えなくなる）、怒るとクリオネを呼ぶ。
      const p = P();
      const rage = e.hp < e.maxHp * 0.5;
      const sp = rage ? 0.75 : 1;
      // 右は、ステージの右端の近くまで追う（ゴールのあたりに立つと突進が届かない、という逃げ場を作らない）
      const L0 = e.homeX - 760, R0 = Math.max(e.homeX + 300, world.level.w * TILE - 240);
      // 提灯の位置（絵は左向き。足もとからのずれ）
      const LAMP = { idle: [-196, -172], lamp: [-232, -236], windup: [-190, -280], dash: [150, -246], dizzy: [-170, -20] };
      const lk = LAMP[e.state] ? e.state : (e.state === 'orbs' || e.state === 'dark' || e.state === 'summon' ? 'lamp' : 'idle');
      const setLamp = () => { e.lamp = { x: e.x - e.facing * LAMP[lk][0], y: e.y + LAMP[lk][1] }; };
      const audio = world.app.audio;
      if (e.state === 'dizzy') {
        e.frame = 5; e.dizzy -= dt; e.vx = 0; e.vy = (e.floorY - 8 - e.y) * 5; setLamp();
        if (e.dizzy <= 0) { set('idle'); e.timer = 0.8; }
        return;
      }
      if (e.state !== 'dash') {
        const wantX = Math.max(L0, Math.min(R0, p.x + (e.x < p.x ? -380 : 380)));
        const hold = e.state === 'windup' || e.state === 'orbs' || e.state === 'dark' || e.state === 'summon';
        e.vx += ((e.awake && !hold ? (wantX - e.x) * 1.2 : 0) - e.vx) * Math.min(1, dt * 3);
        if (e.state !== 'windup') e.vy = (e.homeY + Math.sin(e.animT * 1.6) * 16 - e.y) * 3;
        faceP();
      }
      setLamp();
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * 2) % 2;
        if (!e.awake) { if (seesP(900, 900)) { e.awake = true; audio.sfx('boss_roar'); world.fx.shake(10, 0.6); world.bossIntro(e); e.timer = 1.6; } return; }
        if (e.st > e.timer * sp) {
          e.pattern += 1; e.cnt = 0;
          const pick = e.pattern % 4;
          const cl = world.enemies.filter((o) => o.type === 'clione' && !o.dead).length;
          if (pick === 2) set('orbs');
          else if (pick === 3) set(world.dark ? 'windup' : 'dark');
          else if (pick === 0 && rage && cl < 2) set('summon');
          else set('windup');
        }
      } else if (e.state === 'windup') {
        // 自機の高さへ下りて、口を閉じてためる
        e.frame = 2; e.vx *= 0.9;
        e.vy = (Math.min(e.floorY - 6, p.y + 60) - e.y) * 4;
        if (e.st > 0.85 * sp) { set('dash'); e.dashDir = e.facing; e.vx = e.dashDir * 980; e.vy = 0; audio.sfx('bite'); world.fx.shake(8, 0.3); }
      } else if (e.state === 'dash') {
        // 大口を開けて突っこむ
        e.frame = 3; e.vy = 0; e.facing = e.dashDir;
        world.hitPlayer({ x: e.x + (e.dashDir > 0 ? -40 : -170), y: e.y - 220, w: 210, h: 210 }, 22, e.x - e.dashDir * 100);
        const out = e.dashDir > 0 ? e.x > R0 + 60 : e.x < L0 - 60;
        if (e.st > 0.9 || e.hitWall || out) {
          e.vx = 0; e.cnt += 1;
          // まっくらな間は、つづけてもう一度
          if (world.dark && e.cnt < 2) set('windup'); else { set('idle'); e.timer = rage ? 0.7 : 1.2; }
        }
      } else if (e.state === 'orbs') {
        // 提灯から、光の玉をばらまく
        e.frame = 4;
        const n = rage ? 4 : 3;
        const k = Math.floor((e.st + 0.25) / 0.7);
        if (k > e.cnt && k <= n) {
          e.cnt = k; audio.sfx('lamp', { vol: 0.7 }); world.fx.ring(e.lamp.x, e.lamp.y, { r1: 120, color: '#ffe9a0' });
          const a0 = Math.atan2((p.y - 70) - e.lamp.y, p.x - e.lamp.x);
          const m = rage ? 3 : 2;
          for (let i = -m; i <= m; i += 1) world.fireEnemyShot({ kind: 'orb', x: e.lamp.x, y: e.lamp.y, vx: Math.cos(a0 + i * 0.24) * 290, vy: Math.sin(a0 + i * 0.24) * 290, g: 0, r: 16, dmg: 10, life: 5 });
        }
        if (e.st > 0.7 * n + 0.5) { set('idle'); e.timer = 1.1; }
      } else if (e.state === 'dark') {
        // 明かりを消す。しばらく、提灯と自機のまわりしか見えない。
        e.frame = 4;
        if (!e.cnt && e.st > 0.6) { e.cnt = 1; world.setDark(rage ? 9 : 7); audio.sfx('dark'); world.fx.text(e.x, e.y - e.h - 40, 'まっくら！', { size: 30, color: '#ffe9a0' }); }
        if (e.st > 1.3) { e.cnt = 0; set('windup'); }
      } else if (e.state === 'summon') {
        e.frame = 4;
        if (!e.summoned && e.st > 0.5) {
          e.summoned = true; audio.sfx('lamp');
          for (const s of [-1, 1]) { const o = world.spawnEnemy('clione', Math.max(L0, Math.min(R0, e.x + s * 240)), e.floorY); if (o) world.fx.ring(o.x, o.y - 40, { r1: 110, color: '#dff4ff' }); }
        }
        if (e.st > 1.0) { e.summoned = false; set('idle'); e.timer = 1.0; }
      } else set('idle');
    },
    star(dt) {
      // 天井に張りついて眠る → 真下を通ると、気づいて落ちてくる → 転がって追う（壁と崖ではね返る）→ へたる（すき）。
      // 真上に天井が無い所では、床で眠る（近づくと、丸まって転がる）。
      const p = P();
      if (!e.inited) {
        e.inited = true; e.timer = 0;
        const tx = Math.floor(e.x / TILE), row = Math.round(e.y / TILE) - 1;
        for (let k = 2; k <= 8; k += 1) {
          if (!world.solidOrPlat(tx, row - k)) continue;
          e.cling = true; e.fly = true; e.y = (row - k + 1) * TILE + e.h + 2; e.clingY = e.y;
          break;
        }
      }
      // たたかれて落ちたら、張りつきは終わり
      if (e.cling && Math.abs(e.y - e.clingY) > 6) { e.cling = false; e.fly = false; }
      e.jx = 0;
      const roll = () => { faceP(); set('roll'); e.rot = 0; world.app.audio.sfx('whirl', { vol: 0.55 }); };
      if (e.state === 'idle') {
        e.frame = 0; e.vx = 0; e.rot = 0;
        if (e.cling) e.vy = 0;
        e.timer -= dt;
        const under = e.cling && !p.dead && Math.abs(p.x - e.x) < 120 && p.y > e.y && p.y - e.y < 560;
        const near = !e.cling && seesP(340, 150);
        if (e.timer <= 0 && (under || near)) set('notice');
      } else if (e.state === 'notice') {
        e.frame = 1; e.vx = 0; e.jx = Math.sin(e.st * 60) * 3;
        if (e.cling) e.vy = 0;
        if (e.st > 0.32) {
          if (e.cling) { e.cling = false; e.fly = false; e.vy = 120; set('drop'); } else set('curl');
        }
      } else if (e.state === 'drop') {
        e.frame = 2; e.vx = 0;
        if (e.onGround) { e.squash = 0.7; world.fx.shake(4, 0.15); world.fx.debris(e.x, e.y, '#d9c7a0', 5, 260); world.app.audio.sfx('land'); roll(); }
      } else if (e.state === 'curl') {
        e.frame = 2; e.vx = 0;
        if (e.st > 0.3) roll();
      } else if (e.state === 'roll') {
        e.frame = 4;
        if (e.hitWall) e.facing = -e.hitWall; else if (e.onGround && !groundAhead()) e.facing *= -1;
        e.vx = e.facing * 310;
        e.rot += e.facing * dt * 9;
        if (e.st > 2.4) { set('tired'); e.rot = 0; }
      } else if (e.state === 'tired') {
        e.frame = 5; e.vx *= 0.8; e.rot = 0;
        if (e.st > 1.4) { set('idle'); e.timer = 0.8; }
      } else { set('idle'); e.rot = 0; }
    },
    urchin(dt) {
      // とげを立てて、ゆっくりはう（その間は、じかにたたくと自機が痛い。弾と重い一撃は通る）
      // → 近づくと、とげを伸ばしていかく → ひと休み（とげを寝かせる。ここが、すき）
      e.spiky = false;
      if (e.state === 'idle') {
        e.spiky = true;
        e.frame = Math.floor(e.animT * 3) % 2;
        if (e.onGround) {
          const see = seesP(420, 130);
          if (see) faceP(); else if (e.hitWall || !groundAhead()) e.facing *= -1;
          e.vx = e.facing * (see ? 52 : 34);
          if (!groundAhead() || (see && distX() < 60)) e.vx = 0;
          if (see && distX() < 150 && e.st > 0.5) { set('threat'); e.vx = 0; e.squash = 1.2; world.app.audio.sfx('prick'); }
          else if (e.st > e.timer + 2.6) set('rest');
        }
      } else if (e.state === 'threat') {
        e.spiky = true; e.frame = 2; e.vx = 0;
        if (e.st > 0.12 && e.st < 0.7) world.hitPlayer({ x: e.x - 92, y: e.y - 132, w: 184, h: 132 }, 12, e.x);
        if (e.st > 0.9) set('rest');
      } else if (e.state === 'rest') {
        e.frame = Math.floor(e.animT * 2) % 2 ? 4 : 3; e.vx = 0;
        if (e.st > 2.2) { set('idle'); e.timer = Math.random() * 0.8; }
      } else { set('idle'); e.timer = Math.random() * 0.8; }
    },
    boss3(dt) {
      // 横歩きで間合いを取り、はさみのたたきつけ（地面を走る衝撃）・泡・横ばいの突進を使い分ける。
      // 体力が半分を切ると、手数が増え、たたきつけが二度になり、子ガニを呼ぶ。突進のあとの息切れが、いちばんのすき。
      const p = P();
      const audio = world.app.audio;
      const rage = e.hp < e.maxHp * 0.5;
      const sp = rage ? 0.72 : 1;
      const L = e.homeX - 1000, R = e.homeX + 330;
      if (e.state === 'dizzy') {
        e.frame = 5; e.vx = 0; e.jx = 0; e.dizzy -= dt;
        if (e.dizzy <= 0) { set('idle'); e.timer = 0.6; }
        return;
      }
      if (e.state === 'idle') {
        e.frame = Math.floor(e.animT * (Math.abs(e.vx) > 20 ? 6 : 2)) % 2;
        if (!e.awake) { e.vx = 0; if (seesP(900, 900)) { e.awake = true; audio.sfx('boss_roar'); world.fx.shake(10, 0.6); world.bossIntro(e); e.timer = 1.6; } return; }
        faceP();
        // 間合い：近すぎれば下がり、遠ければ寄る（広間の外へは出ない）
        const d = distX();
        let vx = e.facing * (d > 430 ? 1 : (d < 250 ? -1 : 0)) * (rage ? 150 : 110);
        if ((vx < 0 && e.x < L) || (vx > 0 && e.x > R) || e.hitWall === Math.sign(vx)) vx = 0;
        e.vx = vx;
        if (e.st > e.timer * sp) {
          e.pattern += 1; e.cnt = 0; e.vx = 0;
          const crabs = world.enemies.filter((o) => o.type === 'crab' && !o.dead).length;
          const pick = e.pattern % 4;
          if (pick === 2) set('bubble');
          else if (pick === 3) set('charge');
          else if (pick === 0 && rage && crabs < 2) set('summon');
          else set('windup');
        }
      } else if (e.state === 'windup') {
        e.frame = 2; e.vx = 0;
        if (e.st > 0.7 * sp) { set('slam'); audio.sfx('slam'); world.fx.shake(16, 0.4); }
      } else if (e.state === 'slam') {
        e.frame = 3; e.vx = 0;
        if (e.st < 0.2) attackRect(20, -170, 330, 180, 22);
        if (!e.waved) {
          e.waved = true;
          const wx = e.x + e.facing * 280;
          world.fx.ring(wx, e.y, { r1: 220, color: '#ffb0a0', width: 16 });
          world.fx.debris(wx, e.y, '#8a8f9a', 12, 520);
          world.fireEnemyShot({ kind: 'wave', x: wx, y: e.y, vx: e.facing * 600, vy: 0, g: 0, r: 46, dmg: 14, life: 2.2 });
        }
        if (e.st > 0.6) {
          e.waved = false;
          // 怒ると、向き直ってもう一度たたく
          if (rage && e.cnt < 1) { e.cnt += 1; faceP(); set('windup'); e.st = 0.3; }
          else { set('idle'); e.timer = 1.0 + Math.random() * 0.5; }
        }
      } else if (e.state === 'bubble') {
        // 口から泡を吹く。泡は、ゆらゆら漂って自機へ向かう（攻撃で割れる）
        e.frame = 4; e.vx = 0; faceP();
        const n = rage ? 7 : 5;
        const k = Math.floor(e.st / 0.28);
        if (k > e.cnt && k <= n) {
          e.cnt = k; audio.sfx('bubble', { vol: 0.7 });
          const mx = e.x + e.facing * 110, my = e.y - 150;
          const a = Math.atan2((p.y - 70) - my, p.x - mx) + (Math.random() - 0.5) * 0.7;
          world.fireEnemyShot({ kind: 'bubble', x: mx, y: my, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, g: 0, r: 24, dmg: 10, life: 5, ph: Math.random() * 6 });
        }
        if (e.st > 0.28 * (n + 2)) { set('idle'); e.timer = 0.9; }
      } else if (e.state === 'charge') {
        // 突進の前のため：その場で足ぶみ
        e.frame = Math.floor(e.st * 14) % 2; e.vx = 0; e.jx = Math.sin(e.st * 50) * 4;
        if (e.st > 0.85 * sp) { e.jx = 0; e.dashDir = e.facing; set('dash'); audio.sfx('swing3'); world.fx.shake(8, 0.3); }
      } else if (e.state === 'dash') {
        e.frame = Math.floor(e.st * 16) % 2; e.facing = e.dashDir;
        e.vx = e.dashDir * 720;
        world.hitPlayer({ x: e.x - e.w / 2 - 30, y: e.y - e.h + 20, w: e.w + 60, h: e.h - 20 }, 18, e.x - e.dashDir * 80);
        if (Math.random() < 0.5) world.fx.debris(e.x - e.dashDir * 120, e.y, '#c9c0b0', 1, 200);
        const out = e.dashDir > 0 ? e.x > R : e.x < L;
        if (e.st > 1.3 || e.hitWall || out || (e.onGround && !groundAhead())) { e.vx = 0; set('rest'); world.fx.shake(6, 0.2); }
      } else if (e.state === 'rest') {
        // 息切れ
        e.frame = 1; e.vx = 0;
        if (e.st > (rage ? 0.75 : 1.15)) { set('idle'); e.timer = 0.6; }
      } else if (e.state === 'summon') {
        e.frame = e.st < 0.5 ? 2 : 4; e.vx = 0;
        if (e.st > 0.5 && !e.summoned) {
          e.summoned = true; audio.sfx('boss_roar', { vol: 0.6 });
          for (let i = 0; i < 2; i += 1) {
            const s = world.spawnEnemy('crab', Math.max(L + 60, Math.min(R, p.x + (i ? 260 : -260))), world.camY - 40 - i * 60);
            if (s) s.vy = 200;
          }
        }
        if (e.st > 1.0) { e.summoned = false; set('idle'); e.timer = 1.0; }
      } else set('idle');
    },
    // ライバル（rival.js）
    boss5(dt) { e.ai(dt); },
    // ライバル（rival-hanabi.js）
    boss6(dt) { e.ai(dt); },
    boss7(dt) { e.ai(dt); },
  };

  e.update = (dt) => {
    e.st += dt; e.animT += dt;
    if (e.flash > 0) e.flash -= dt;
    e.squash += (1 - e.squash) * Math.min(1, dt * 12);
    if (e.dead) {
      if (e.deadUpdate) { e.deadUpdate(dt); return; }
      e.deadT -= dt;
      if (e.isBoss) {
        e.frame = 5;
        if (Math.random() < 0.3) { const x = e.x + (Math.random() - 0.5) * e.w, y = e.y - Math.random() * e.h; world.fx.hit(x, y, true); world.fx.ring(x, y, { r1: 120 }); world.app.audio.sfx('explode', { vol: 0.5 }); world.fx.shake(8, 0.2); }
      } else {
        if (!e.fixed) { e.vy += GRAV * dt; e.x += e.vx * dt; e.y += e.vy * dt; }
        e.frame = e.def.deadF ?? (e.def.sheet === 'e-slime' ? 5 : (e.type === 'squid' ? 4 : (e.type === 'jelly' ? 7 : 6)));
      }
      if (e.deadT <= 0) e.remove = true;
      return;
    }
    // ぬるぬるの膜：体力が半分を切ったら張る。割られる（はがれる）と、少し間をおいて張り直す。
    if (veilBoss) {
      e.veilT += dt;
      if (e.veilFlash > 0) e.veilFlash -= dt;
      if (e.veil > 0) { e.veilLife -= dt; if (e.veilLife <= 0) dropVeil(false); }
      else if (e.awake && !world.training && e.hp < e.maxHp * 0.5) { e.veilCd -= dt; if (e.veilCd <= 0) raiseVeil(); }
    }
    if (e.stun > 0) {
      // 吹き飛び中：重力で落ち、壁と床で止まる。空中にいる間は追撃できる。
      e.stun -= dt;
      e.vy = Math.min(1200, e.vy + GRAV * dt);
      if (e.onGround) e.vx *= 0.85;
      world.moveBody(e, dt);
      e.frame = e.def.hurtF ?? (e.type === 'slime' ? 5 : (e.type === 'squid' ? 4 : 6));
      e.guardFront = false; e.jx = 0; e.spiky = false; e.rot = 0;
      if (e.stun <= 0 || (!e.fixed && e.onGround && e.stun < 0.25)) { e.stun = 0; set('idle'); e.timer = 0.3 + Math.random() * 0.4; }
    } else {
      AI[e.type](dt);
      if (!e.fly) e.vy = Math.min(1200, e.vy + GRAV * dt);
      world.moveBody(e, dt);
    }
    // 体当たり
    if (!e.dead && e.stun <= 0 && e.def.contact && e.state !== 'dash' && !e.noContact) world.hitPlayer({ x: e.x - e.w / 2 + 6, y: e.y - e.h + 8, w: e.w - 12, h: e.h - 12 }, e.def.contact, e.x);
    if (e.y > world.level.h * TILE + 300) { e.dead = true; e.remove = true; }
  };

  e.draw = (g) => {
    if (e.drawSelf) { e.drawSelf(g); return; }
    const flip = e.facing > 0; // 絵は左向き
    g.save();
    g.translate(e.x, e.y); g.scale(1 / e.squash, e.squash); g.translate(-e.x, -e.y);
    if (e.dead && !e.isBoss) g.globalAlpha = Math.max(0, e.deadT / 0.55);
    if (e.dead && e.isBoss) g.globalAlpha = Math.max(0, Math.min(1, e.deadT / 0.6));
    // 回る敵（ヒトデ）は、体の中心で回す。天井に張りついている間は、逆さま。
    const turn = e.dead || e.stun > 0 ? 0 : (e.cling ? Math.PI : (e.rot || 0));
    if (turn) { const cy = e.y - e.def.th / 2; g.translate(e.x, cy); g.rotate(turn); g.translate(-e.x, -cy); }
    const jitter = (e.flash > 0 ? (Math.random() - 0.5) * 8 : 0) + (e.jx || 0);
    // 絵を置く高さ。ふつうは足もと。mid / line のある敵は、絵の中心（体の線）を当たりの中心へ合わせる。
    let oy = 2;
    const sh = assets.sheet(e.def.sheet);
    if (sh && e.def.line) oy = -e.h / 2 + (e.def.line[e.frame] ?? e.def.line[0]) * e.scale;
    else if (sh && e.def.mid && sh.bbox[e.frame]) oy = -e.h / 2 + (sh.bbox[e.frame].h * e.scale) / 2;
    // ねらいの線（突っこむ前の知らせ）
    if (e.state === 'aim' && e.aimY != null && !e.dead && e.stun <= 0) {
      g.save();
      g.strokeStyle = `rgba(255,96,96,${0.6 + Math.sin(e.st * 26) * 0.25})`; g.lineWidth = 5; g.setLineDash([20, 12]); g.lineDashOffset = -e.st * 160;
      const ly = e.y - (e.aimOff ?? e.h / 2);
      g.beginPath(); g.moveTo(e.x, ly); g.lineTo(e.x + e.facing * 720, ly); g.stroke();
      g.restore();
    }
    const ok = drawFrame(g, e.def.sheet, e.frame, e.x + jitter, e.y + oy, e.scale, flip);
    if (ok && e.flash > 0) {
      g.globalCompositeOperation = 'lighter';
      drawFrame(g, e.def.sheet, e.frame, e.x + jitter, e.y + oy, e.scale, flip, 0.7);
    }
    if (!ok) {
      g.fillStyle = e.flash > 0 ? '#fff' : e.def.color;
      g.beginPath(); g.roundRect(e.x - e.w / 2, e.y - e.h, e.w, e.h, 14); g.fill();
      g.fillStyle = '#000'; g.fillRect(e.x + e.facing * e.w * 0.2 - 4, e.y - e.h * 0.7, 8, 8);
      if (e.guard) { g.strokeStyle = '#cfe6ff'; g.lineWidth = 4; g.strokeRect(e.x - e.w / 2, e.y - e.h, e.w, e.h); }
    }
    g.restore();
    // 提灯の明かり（大あんこう）
    if (e.lamp && !e.dead) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const r = 96 + Math.sin(e.animT * 5) * 8;
      const gr = g.createRadialGradient(e.lamp.x, e.lamp.y, 4, e.lamp.x, e.lamp.y, r);
      gr.addColorStop(0, 'rgba(255,240,170,0.7)'); gr.addColorStop(1, 'rgba(255,240,170,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(e.lamp.x, e.lamp.y, r, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    // ぬるぬるの膜：体を包む、うすい膜。下に、残りの枚数。
    if (e.veil > 0 && !e.dead) {
      const cx = e.x, cy = e.y - e.h / 2, t = e.veilT;
      const rx = (e.w * 0.66 + 18) * (1 + Math.sin(t * 3) * 0.03), ry = (e.h * 0.6 + 18) * (1 + Math.cos(t * 3.4) * 0.03);
      const a = 0.2 + (e.veilFlash > 0 ? 0.3 : 0) + Math.sin(t * 5) * 0.04;
      g.save();
      const gr = g.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.45, cx, cy, Math.max(rx, ry));
      gr.addColorStop(0, 'rgba(140,240,210,0)'); gr.addColorStop(0.75, `rgba(140,240,210,${a})`); gr.addColorStop(1, `rgba(225,255,246,${a + 0.22})`);
      g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = `rgba(232,255,248,${0.6 + (e.veilFlash > 0 ? 0.4 : 0)})`; g.lineWidth = 3; g.setLineDash([26, 14]); g.lineDashOffset = -t * 60; g.stroke();
      g.setLineDash([]);
      for (let i = 0; i < e.veilMax; i += 1) {
        const x = cx + (i - (e.veilMax - 1) / 2) * 26, y = cy - ry - 20;
        g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 9, y); g.lineTo(x, y + 11); g.lineTo(x - 9, y); g.closePath();
        g.fillStyle = i < e.veil ? '#9ff0d8' : 'rgba(21,18,23,0.6)'; g.fill();
        g.strokeStyle = '#151217'; g.lineWidth = 2; g.stroke();
      }
      g.restore();
    }
    // 体力（傷ついた雑魚だけ）
    if (!e.dead && !e.isBoss && e.hp < e.maxHp) {
      const bw = 54, x = e.x - bw / 2, y = e.y - e.h - 22;
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x - 1, y - 1, bw + 2, 7);
      g.fillStyle = '#ff5a5a'; g.fillRect(x, y, bw * Math.max(0, e.hp / e.maxHp), 5);
    }
  };
  if (def.rival === 'hanabi') setupHanabiRival(e, world);
  else if (def.rival === 'upa') setupUpaBoss(e, world);
  else if (def.rival) setupRival(e, world);
  return e;
}

export { DEFS as ENEMY_DEFS };
