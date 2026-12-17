// 敵。名前・見た目・強さはすべて仮（公式設定ではない）。
// 残念院さんの「苦手なもの：ぬるぬる、軟体生物」から、ぬるぬるした生き物を敵にしている。
import { drawFrame, assets } from './assets.js';
import { TILE } from './level.js';

const GRAV = 2400;

// type ごとの基本値。th は見た目の高さ（コマ ref の外接矩形の高さをこの画素数に合わせる）。
const DEFS = {
  slime: { sheet: 'e-slime', ref: 0, th: 74, w: 60, h: 50, hp: 22, contact: 8, exp: 6, coins: [1, 2], color: '#a05be0' },
  octo: { sheet: 'e-octo', ref: 0, th: 116, w: 58, h: 94, hp: 44, contact: 8, exp: 12, coins: [2, 3], color: '#e0503a' },
  squid: { sheet: 'e-squid', ref: 0, th: 116, w: 56, h: 84, hp: 30, contact: 8, exp: 12, coins: [2, 3], color: '#9fd6f0', fly: true },
  snail: { sheet: 'e-snail', ref: 0, th: 100, w: 104, h: 70, hp: 80, contact: 10, exp: 20, coins: [3, 5], color: '#3c5fb0' },
  jelly: { sheet: 'e-jelly', ref: 0, th: 120, w: 70, h: 90, hp: 36, contact: 6, exp: 14, coins: [2, 4], color: '#f2a6c8', fly: true },
  // 大型版：動きは base と同じで、体と体力が大きい
  bigslime: { base: 'slime', sheet: 'e-slime', ref: 0, th: 150, w: 120, h: 100, hp: 170, contact: 14, exp: 30, coins: [6, 9], color: '#a05be0' },
  bigocto: { base: 'octo', sheet: 'e-octo', ref: 0, th: 200, w: 100, h: 164, hp: 280, contact: 14, exp: 50, coins: [8, 12], color: '#e0503a' },
  bigsnail: { base: 'snail', sheet: 'e-snail', ref: 0, th: 170, w: 176, h: 120, hp: 440, contact: 16, exp: 80, coins: [10, 15], color: '#3c5fb0' },
  boss: { sheet: 'boss-kraken', ref: 0, th: 430, w: 300, h: 320, hp: 1400, contact: 14, exp: 300, coins: [30, 30], color: '#7a3bd0', boss: true, title: '大ぬるぬる' },
  // 2体目のボス：宙に浮いて、墨の弾をばらまく（名前は仮）
  boss2: { sheet: 'boss-squid', ref: 0, th: 400, w: 210, h: 300, hp: 1900, contact: 12, exp: 500, coins: [40, 40], color: '#4a5cc0', boss: true, fly: true, title: '大ぬめぬめ' },
};

function scaleOf(def) {
  const s = assets.sheet(def.sheet);
  if (!s || !s.bbox || !s.bbox[def.ref]) return 1;
  return def.th / s.bbox[def.ref].h;
}

export function createEnemy(world, type, x, y) {
  const def = DEFS[type];
  if (!def) return null;
  const e = {
    type: def.base || type, variant: type, def, x, y, vx: 0, vy: 0, w: def.w, h: def.h, facing: -1, onGround: false,
    hp: def.hp, maxHp: def.hp, state: 'idle', st: 0, animT: Math.random() * 3,
    stun: 0, flash: 0, dead: false, deadT: 0, guard: false, frame: 0, t0: Math.random() * 2,
    homeX: x, homeY: y, timer: 0.5 + Math.random(), pattern: 0, dizzy: 0, hitstunAcc: 0,
    isBoss: !!def.boss, fly: !!def.fly, scale: scaleOf(def), squash: 1,
  };
  if (e.fly) { e.homeY = y - (e.isBoss ? 50 : 150); e.y = e.homeY; e.floorY = y; }

  function set(s) { e.state = s; e.st = 0; }
  const P = () => world.player;

  // 攻撃を受ける。当たったら true。
  e.takeHit = (spec, dir) => {
    if (e.dead) return false;
    const fx = world.fx, audio = world.app.audio;
    const cx = e.x, cy = e.y - e.h * 0.55;
    if (e.guard && !spec.heavy) {
      audio.sfx('guard'); fx.spark(cx, cy, '#cfe6ff', 6, 300); fx.text(cx, cy - 40, 'かたい！', { size: 18, color: '#cfe6ff' });
      return false;
    }
    const dmg = Math.max(1, Math.round(spec.dmg * world.atk * (0.9 + Math.random() * 0.2)));
    e.hp -= dmg; e.flash = 0.12; e.guard = false; e.squash = 0.8;
    fx.hit(cx + (Math.random() - 0.5) * 20, cy + (Math.random() - 0.5) * 20, !!spec.heavy);
    fx.text(cx + (Math.random() - 0.5) * 30, cy - 30, dmg, { color: spec.heavy ? '#ffd84a' : '#fff', size: spec.heavy ? 34 : 24 });
    audio.sfx(spec.heavy ? 'hit_heavy' : (Math.random() < 0.5 ? 'hit1' : 'hit2'));
    if (e.isBoss) {
      // ボスは吹き飛ばない。一定量たたくと目を回す。
      e.hitstunAcc += dmg;
      if (e.hitstunAcc > 260 && e.dizzy <= 0 && e.hp > 0) { e.hitstunAcc = 0; e.dizzy = 2.2; set('dizzy'); fx.text(e.x, e.y - e.h - 40, 'ふらふら！', { size: 30, color: '#ffd84a' }); }
    } else {
      const kdir = spec.radial != null ? (Math.sign(e.x - spec.radial) || dir) : dir;
      e.vx = kdir * spec.kb[0]; e.vy = spec.kb[1]; e.onGround = false;
      e.stun = spec.stun || 0.4; e.facing = -kdir || e.facing;
      set('hurt');
    }
    if (e.hp <= 0) {
      e.dead = true; e.deadT = e.isBoss ? 2.4 : 0.55;
      if (!e.isBoss) { e.vy = Math.min(e.vy, -420); e.vx = (e.vx || dir * 200) * 1.2; }
      world.onEnemyKilled(e);
    }
    return true;
  };

  function faceP() { const p = P(); e.facing = p.x < e.x ? -1 : 1; }
  function distX() { return Math.abs(P().x - e.x); }
  function seesP(range, dy = 160) { const p = P(); return !p.dead && Math.abs(p.x - e.x) < range && Math.abs(p.y - e.y) < dy; }
  // 進行方向の足もとに床があるか
  function groundAhead() {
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
  };

  e.update = (dt) => {
    e.st += dt; e.animT += dt;
    if (e.flash > 0) e.flash -= dt;
    e.squash += (1 - e.squash) * Math.min(1, dt * 12);
    if (e.dead) {
      e.deadT -= dt;
      if (e.isBoss) {
        e.frame = 5;
        if (Math.random() < 0.3) { const x = e.x + (Math.random() - 0.5) * e.w, y = e.y - Math.random() * e.h; world.fx.hit(x, y, true); world.fx.ring(x, y, { r1: 120 }); world.app.audio.sfx('explode', { vol: 0.5 }); world.fx.shake(8, 0.2); }
      } else {
        e.vy += GRAV * dt; e.x += e.vx * dt; e.y += e.vy * dt;
        e.frame = e.def.sheet === 'e-slime' ? 5 : (e.type === 'squid' ? 4 : (e.type === 'jelly' ? 7 : 6));
      }
      if (e.deadT <= 0) e.remove = true;
      return;
    }
    if (e.stun > 0) {
      // 吹き飛び中：重力で落ち、壁と床で止まる。空中にいる間は追撃できる。
      e.stun -= dt;
      e.vy = Math.min(1200, e.vy + GRAV * dt);
      if (e.onGround) e.vx *= 0.85;
      world.moveBody(e, dt);
      e.frame = e.type === 'slime' ? 5 : (e.type === 'squid' ? 4 : 6);
      if (e.type === 'jelly') e.frame = 6;
      if (e.stun <= 0 || (e.onGround && e.stun < 0.25)) { e.stun = 0; set('idle'); e.timer = 0.3 + Math.random() * 0.4; }
    } else {
      AI[e.type](dt);
      if (!e.fly) e.vy = Math.min(1200, e.vy + GRAV * dt);
      world.moveBody(e, dt);
    }
    // 体当たり
    if (!e.dead && e.stun <= 0 && e.def.contact && e.state !== 'dash') world.hitPlayer({ x: e.x - e.w / 2 + 6, y: e.y - e.h + 8, w: e.w - 12, h: e.h - 12 }, e.def.contact, e.x);
    if (e.y > world.level.h * TILE + 300) { e.dead = true; e.remove = true; }
  };

  e.draw = (g) => {
    const flip = e.facing > 0; // 絵は左向き
    g.save();
    g.translate(e.x, e.y); g.scale(1 / e.squash, e.squash); g.translate(-e.x, -e.y);
    if (e.dead && !e.isBoss) g.globalAlpha = Math.max(0, e.deadT / 0.55);
    if (e.dead && e.isBoss) g.globalAlpha = Math.max(0, Math.min(1, e.deadT / 0.6));
    const jitter = e.flash > 0 ? (Math.random() - 0.5) * 8 : 0;
    const ok = drawFrame(g, e.def.sheet, e.frame, e.x + jitter, e.y + 2, e.scale, flip);
    if (ok && e.flash > 0) {
      g.globalCompositeOperation = 'lighter';
      drawFrame(g, e.def.sheet, e.frame, e.x + jitter, e.y + 2, e.scale, flip, 0.7);
    }
    if (!ok) {
      g.fillStyle = e.flash > 0 ? '#fff' : e.def.color;
      g.beginPath(); g.roundRect(e.x - e.w / 2, e.y - e.h, e.w, e.h, 14); g.fill();
      g.fillStyle = '#000'; g.fillRect(e.x + e.facing * e.w * 0.2 - 4, e.y - e.h * 0.7, 8, 8);
      if (e.guard) { g.strokeStyle = '#cfe6ff'; g.lineWidth = 4; g.strokeRect(e.x - e.w / 2, e.y - e.h, e.w, e.h); }
    }
    g.restore();
    // 体力（傷ついた雑魚だけ）
    if (!e.dead && !e.isBoss && e.hp < e.maxHp) {
      const bw = 54, x = e.x - bw / 2, y = e.y - e.h - 22;
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x - 1, y - 1, bw + 2, 7);
      g.fillStyle = '#ff5a5a'; g.fillRect(x, y, bw * Math.max(0, e.hp / e.maxHp), 5);
    }
  };
  return e;
}

export { DEFS as ENEMY_DEFS };
