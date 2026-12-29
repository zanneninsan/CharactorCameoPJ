// 遊ぶ画面の、アイテム・金の印・しくみ（中間地点・墨の関所・出張布教所・ゴール）の1コマと、拾ったとき・クリアの始まり。
import { save } from '../save.js';
import { say } from '../voice.js';
import { T, CLEAR_SUCK } from './const.js';
import { openStall } from './stall.js';

// 墨の関所（第一話）：墨の高さ（足もとから。立ち姿の弾と打撃が届く、胸の高さ）、撃ちはじめる距離
const INKPOST_H = 132;
const INKPOST_RANGE = T * 11;
// 出張布教所：屋台からこの距離（右へ）までにいれば、授かる画面が開く。屋台と壁の間（levels.js の第一話で5マス）より長くしておく。
const STALL_REACH = T * 6;

// アイテム・金の印・しくみの1コマ。ゴール・ボス・全滅で、クリアが始まる所まで。p は自機（play.js の step が持っている物を渡す）
export function stepItems(app, w, p, dt, params, syncMouse) {
  const { fx, level } = w;
  // アイテム
  for (const it of w.items) {
    it.t += dt; it.age += dt;
    if (it.suck != null) {
      // クリアのごほうび：吸い寄せ中の金貨。壁をすり抜けて、だんだん速く自機へ飛ぶ（suck が負の間は、出番を待つ）
      it.suck += dt;
      if (it.suck > 0) {
        const dx = p.x - it.x, dy = (p.y - 70) - it.y, d = Math.hypot(dx, dy) || 1;
        const step = (CLEAR_SUCK.v0 + CLEAR_SUCK.acc * it.suck) * dt;
        if (d <= step + 34) { pickup(app, w, it); w.clearCoins += 1; } else { it.x += (dx / d) * step; it.y += (dy / d) * step; }
      }
      continue;
    }
    if (!it.placed) {
      const dx = p.x - it.x, dy = (p.y - 70) - it.y, d = Math.hypot(dx, dy);
      if (it.type === 'coin' && it.age > 0.35 && d < 190 && !p.dead) { it.vx = (dx / d) * 720; it.vy = (dy / d) * 720; it.x += it.vx * dt; it.y += it.vy * dt; }
      else {
        it.vy = Math.min(900, it.vy + 1800 * dt);
        const b = { x: it.x, y: it.y + 16, vx: it.vx, vy: it.vy, w: 24, h: 30 };
        w.moveBody(b, dt);
        if (b.onGround) { b.vy = it.vy > 260 ? -it.vy * 0.4 : 0; b.vx *= 0.8; }
        it.x = b.x; it.y = b.y - 16; it.vx = b.vx; it.vy = b.vy;
      }
      if (it.age > 14 || it.y > level.h * T + 200) it.dead = true;
    }
    if (!it.dead && !p.dead && it.age > 0.15 && Math.abs(p.x - it.x) < 46 && it.y > p.y - p.h - 26 && it.y < p.y + 26) pickup(app, w, it);
  }
  w.items = w.items.filter((it) => !it.dead);
  // 金の印
  for (const s of w.seals) {
    s.t += dt;
    if (!s.got && !p.dead && Math.abs(p.x - s.x) < 52 && s.y > p.y - p.h - 30 && s.y < p.y + 20) takeSeal(app, w, s, params);
  }

  // しくみ
  for (const pr of w.props) {
    if (pr.t === 'checkpoint' && !pr.on && Math.abs(p.x - pr.x) < 50 && Math.abs(p.y - pr.y) < 120) {
      pr.on = true; w.checkpoint = { x: pr.x, y: pr.y }; w.gim?.mark(); app.audio.sfx('checkpoint'); fx.ring(pr.x, pr.y - 40, { r1: 160, life: 0.5 }); fx.text(pr.x, pr.y - 110, '中間地点', { color: '#ffd84a', size: 24, life: 1.2 }); w.dopa?.event('checkpoint');
      p.heal(p.maxHp * 0.3);
    }
    // 墨の関所：自機が手前にいる間、胸の高さへ、ゆっくりした墨を撃つ（消されるまで何度でも）
    if (pr.t === 'inkpost') {
      pr.sq += (1 - pr.sq) * Math.min(1, dt * 10);
      if (!pr.done && !p.dead && p.x < pr.x - 60 && p.x > pr.x - INKPOST_RANGE) {
        pr.cd -= dt;
        if (pr.cd <= 0) {
          pr.cd = 1.5; pr.sq = 0.85; app.audio.sfx('cannon', { vol: 0.5 });
          w.fireEnemyShot({ kind: 'ink', x: pr.x - 70, y: pr.y - INKPOST_H, vx: -200, vy: 0, g: 0, r: 20, dmg: 4, life: (INKPOST_RANGE + 200) / 200, post: pr });
        }
      }
    }
    // 出張布教所：二段跳びを持っていなければ、ここで必ず授かる（この先の壁は、二段跳びでないと越えられない）
    if (pr.t === 'stall' && !w.stallUI && !p.dead && !w.cleared && p.onGround && !save.skill('doubleJump') && p.x > pr.x - 50 && p.x < pr.x + STALL_REACH && Math.abs(p.y - pr.y) < 40) openStall(app, w, pr, syncMouse);
    if (pr.t === 'goal' && !w.cleared && !p.dead && Math.abs(p.x - pr.x) < 46 && Math.abs(p.y - pr.y) < 150) {
      if (w.boss && !w.boss.dead) { if (!w.msg || w.msg.t <= 0) w.msg = { text: 'ボスを倒すと開く', t: 1.5 }; }
      else clear(app, w);
    }
  }
  if (w.msg && w.msg.t > 0) w.msg.t -= dt;
  if (w.bossDead && !w.hasGoal && !w.cleared && !p.dead) clear(app, w);
  if (w.clearByKills && w.enemies.length === 0 && !w.cleared && !p.dead) clear(app, w);
}

// 金の印を取る。印が記録に残るのは、話が終わったとき（クリア・ゲームオーバー）。途中でやめると、持ち帰れない（save.js の trip が、除いて書く）。
function takeSeal(app, w, s, params) {
  const id = params.stageId;
  s.got = true;
  save.data.seals[id] = (save.data.seals[id] || 0) | (1 << s.i);
  save.store();
  const n = w.seals.filter((x) => x.got).length;
  app.audio.sfx('relic'); w.dopa?.event('seal');
  w.fx.spark(s.x, s.y, '#ffd84a', 16, 460);
  w.fx.text(s.x, s.y - 40, `金の印 ${n}/${w.seals.length}`, { color: '#ffd84a' });
  w.gainExp(40, s.x, s.y - 74);
  if (n === w.seals.length) w.shout('金の印がそろった！', '#ffd84a');
}

export function pickup(app, w, it) {
  const p = w.player, fx = w.fx, a = app.audio;
  it.dead = true;
  w.dopa?.pickup(it);
  switch (it.type) {
    case 'coin': save.data.coins += 1; w.coinsGot += 1; if (!w.dopa?.coin(it)) a.sfx('coin', { vol: 0.6 }); fx.spark(it.x, it.y, '#ffd84a', 4, 200); break;
    case 'ramen': p.heal(p.maxHp * 0.35); a.sfx('heal'); say(p.char, 'ramen'); fx.text(it.x, it.y - 30, 'ラーメン！', { color: '#9dffb0' }); w.say('ramen', 2); break;
    case 'tea': p.heal(p.maxHp); a.sfx('heal'); say(p.char, 'icetea'); fx.text(it.x, it.y - 30, 'アイスティー！全回復', { color: '#9dffb0' }); break;
    case 'drink': p.addGauge(100); a.sfx('pickup'); fx.text(it.x, it.y - 30, 'ゲージ＋1', { color: '#6fb7ff' }); break;
    case 'tarako': p.ammo = Math.min(99, p.ammo + 12); a.sfx('pickup'); say(p.char, 'tarako'); fx.text(it.x, it.y - 30, 'たらこ ×12', { color: '#ff8fb0' }); break;
    case 'kiku': a.sfx('pickup'); w.gainExp(30, it.x, it.y - 30); break;
    default: break;
  }
}

export function clear(app, w) {
  w.cleared = true; w.clearT = 0;
  w.player.setWin();
  app.audio.sfx('goal'); app.audio.bgm('clear');
  say(w.player.char, 'clear');
  w.fx.flash('#fff3c4', 0.6, 0.5);
  if (w.player.char.fx.clear) w.fx.kanji(640, 280, w.player.char.fx.clear, { screen: true, size: 220, life: 2.2, grow: 0.15 });
  w.say('clear', 12); w.dopa?.clear();
  w.eshots.length = 0;
}
