// 遊ぶ画面の、戦い：攻撃の当たり・受ける傷・弾・敵とアイテムを出す所・倒したとき・経験値。
import { ENT_DEFS } from '../level.js';
import { createEnemy } from '../enemies.js';
import { hitDamage } from '../balance.js';
import { save } from '../save.js';
import { say } from '../voice.js';
import { isRival, meetRival } from '../dex-rivals.js';
import { T, SWITCH_H, SONIC_H } from './const.js';

// ルナティックの撃ち返し：倒した敵がこの距離より近ければ、撃ち返さない
const REVENGE_NEAR = 220;
// 墨の関所（第一話）：開いたときに出す金貨
const INKPOST_COINS = 14;

// 攻撃と被弾・弾を出す・敵とアイテムを出す・倒したとき・経験値を、w へ付ける。footY は、置いたマスの足もとの高さ（ground.js の setupGround が返す）
export function setupCombat(app, w, { footY }) {
  const { fx } = w;
  // ---- 攻撃の当たり ----
  // 敵が攻撃を受ける範囲は、敵の側が決める（ふだんは体の箱。首を伸ばす敵・ふくらむ敵は別の箱）
  const overlap = (r, e) => { const b = e.box(); return r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y; };
  w.hitEnemies = (rect, spec, set) => {
    // 自機の攻撃の倍率（傷を受けるほど強くなるキャラ。specials.js の atkMul）
    const am = w.player && w.player.sp ? w.player.sp.atkMul() : 1;
    if (am !== 1) spec = Object.assign(spec, { dmg: spec.dmg * am });
    let n = 0;
    for (const e of w.enemies) {
      if (e.dead || (set && set.has(e))) continue;
      if (!overlap(rect, e)) continue;
      if (set) set.add(e);
      if (e.takeHit(spec, spec.dir || 1)) {
        n += 1;
        // noCombo：その場に残って当たり続ける技（舞台）は、連撃に数えない
        if (!spec.noCombo) { w.combo += 1; w.comboT = 2.4; w.maxCombo = Math.max(w.maxCombo, w.combo); }
        if (!spec.noCombo) for (const [c, word] of w.player.char.fx.comboWords) if (w.combo === c) { if (!w.dopa?.comboWord(c, word)) fx.text(w.player.x, w.player.y - 230 * w.player.k, word + (w.player.char.fx.comboMark ?? '！'), { size: 40, color: '#ffd84a', life: 1.0 }); app.audio.sfx('levelup', { vol: 0.5 }); say(w.player.char, `combo${c}`); w.say(c >= 20 ? 'combobig' : 'combo', c >= 20 ? 7 : 4); break; }
        if (!spec.special) w.player.addGauge(5);
        w.dopa?.hit(e, spec);
      }
    }
    // 相棒の遠隔判定は敵だけ。仕掛け、門、宝箱は手元の打撃で操作する。
    if (!spec.enemiesOnly) w.gim?.hit(rect, spec);
    for (const pr of w.props) {
      if (spec.enemiesOnly) break;
      // スイッチは、ふつうの攻撃と弾でだけ動く（広い範囲に届く必殺技・奥義で、思わぬ門が動かないように）
      if (pr.t === 'switch' && !spec.special && pr.cd <= 0 && rect.x < pr.x + 26 && rect.x + rect.w > pr.x - 26 && rect.y < pr.y && rect.y + rect.h > pr.y - SWITCH_H) {
        // どのスイッチをたたいても、すべての門がいっしょに切り替わる。続けて当たっても、少しの間は切り替わらない。
        for (const q of w.props) if (q.t === 'switch') q.cd = 0.9;
        w.gateWant = !w.gateWant;
        app.audio.sfx('switch');
        fx.ring(pr.x, pr.y - SWITCH_H * 0.7, { r1: 110, life: 0.3, color: w.gateWant ? '#6fb7ff' : '#ff6b6b', width: 8 });
        fx.text(pr.x, pr.y - SWITCH_H - 30, w.gateWant ? '門が開いた' : '門が閉じた', { size: 20, color: w.gateWant ? '#bfe9ff' : '#ffb0b0', life: 1.0 });
      }
      if (pr.t === 'chest' && !pr.open && rect.x < pr.x + 30 && rect.x + rect.w > pr.x - 30 && rect.y < pr.y && rect.y + rect.h > pr.y - 56) {
        pr.open = true; app.audio.sfx('break_block'); app.audio.sfx('coin'); fx.hit(pr.x, pr.y - 30, true); w.say('chest', 2); w.dopa?.event('chest');
        for (let i = 0; i < 8; i += 1) w.spawnItem('coin', pr.x, pr.y - 30, (Math.random() - 0.5) * 420, -350 - Math.random() * 300);
        w.spawnItem(['ramen', 'drink', 'tarako', 'kiku'][Math.floor(Math.random() * 4)], pr.x, pr.y - 40, 0, -520);
      }
    }
    // quiet：しばらく続く効果の当たり（おともの弾・降る結晶・舞台）は、画面を止めない・揺らさない
    if (n > 0 && !spec.quiet) { w.hitstop = Math.max(w.hitstop, spec.ultimate ? 0.25 : spec.heavy ? 0.085 : 0.045); fx.shake(spec.heavy ? 7 : 3, 0.12); if (spec.heavy) fx.punch = Math.max(fx.punch, spec.ultimate ? 0.1 : 0.045); w.dopa?.impact(n, spec); }
    return n;
  };
  w.hitShots = (rect) => {
    for (const s of w.eshots) {
      if (s.dead || (s.kind !== 'ink' && s.kind !== 'needle' && s.kind !== 'bubble' && s.kind !== 'orb' && s.kind !== 'note' && s.kind !== 'card')) continue;
      if (s.x > rect.x - s.r && s.x < rect.x + rect.w + s.r && s.y > rect.y - s.r && s.y < rect.y + rect.h + s.r) { s.dead = true; fx.spark(s.x, s.y, s.col || '#8fa8ff', 8); if (!s.col) fx.debris(s.x, s.y, '#1a1f4a', 5); w.player.addGauge(3); app.audio.sfx('hit1', { vol: 0.6 }); w.dopa?.event('parry'); if (s.post) w.inkCleared(s.post); }
    }
  };
  w.clearEnemyShots = (rect) => {
    for (const s of w.eshots) {
      if (!rect || (s.x > rect.x && s.x < rect.x + rect.w && s.y > rect.y && s.y < rect.y + rect.h)) { if (s.post && !s.dead) w.inkCleared(s.post); s.dead = true; fx.spark(s.x, s.y, '#fff3c4', 5); }
    }
  };
  // 墨の関所（第一話）：関所の墨を、弾か打撃で消した。need 個で門が開く。
  w.inkCleared = (pr) => {
    if (pr.done) return;
    pr.count += 1; pr.sq = 0.8;
    fx.text(pr.x, pr.y - 170, `${pr.count} / ${pr.need}`, { size: 34, color: '#ffd84a', life: 0.9 });
    if (pr.count < pr.need) return;
    pr.done = true; w.gateWant = true;
    app.audio.sfx('switch'); app.audio.sfx('levelup', { vol: 0.5 });
    fx.ring(pr.x, pr.y - 60, { r1: 200, life: 0.5, color: '#6fb7ff', width: 10 });
    fx.text(pr.x, pr.y - 210, '門が開いた', { size: 26, color: '#bfe9ff', life: 1.4 });
    for (const s of w.eshots) if (s.post === pr && !s.dead) { s.dead = true; fx.spark(s.x, s.y, '#8fa8ff', 6); }
    for (let i = 0; i < INKPOST_COINS; i += 1) w.spawnItem('coin', pr.x, pr.y - 50, -120 - Math.random() * 420, -320 - Math.random() * 320);
    w.msg = { text: '敵の墨は、弾でも打撃でも消せる', t: 3.5 };
  };
  // 受ける傷。難しさ・話の進み・話ごとの強さ・生き残り戦の波・自機の体力の上限から決める（balance.js）。
  // hazard：穴とトゲ（敵ではないしかけ）。
  w.dmgOf = (base, hazard = false) => hitDamage(base, { diff: w.diff, power: w.power, tough: w.tough, scale: hazard ? 1 : w.dmgScale, maxHp: w.player.maxHp, hazard });
  // チュートリアル：受ける傷は、難しさによらず、ごく小さい（体力はすぐ戻る。やられない）
  if (w.tut) w.dmgOf = () => Math.max(1, Math.round(w.player.maxHp * 0.05));
  w.hitPlayer = (rect, dmg, fromX) => {
    const p = w.player;
    if (p.dead || p.inv > 0) return false;
    const ph = p.crouch ? p.crouchH : p.h; // しゃがんでいる間は、受ける範囲が低い
    if (rect.x < p.x + p.hurtW / 2 && rect.x + rect.w > p.x - p.hurtW / 2 && rect.y < p.y && rect.y + rect.h > p.y - ph) {
      const d = w.dmgOf(dmg);
      if (p.damage(d, fromX)) { w.dmgTaken += p.lastDmg; return true; }
    }
    return false;
  };
  // aim：ねらい（{ y: -1 上 / 1 下, diag: ななめか }）。無ければ真横。
  // boost：弾の強化（specials.js の「まじかるチャージ」）。{ dmg 威力の倍率, r 大きさの倍率, pierce 貫く数の足し算 }。弾1が3方向、弾2が5方向になる。
  w.firePlayerShot = (kind, x, y, dir, aim, boost) => {
    // 進む向きの角度（右向きを基準に、上がマイナス）。左向きは最後に横だけ裏返す。
    const base = !aim ? 0 : aim.y * (aim.diag ? Math.PI / 4 : Math.PI / 2);
    // 弾の威力・速さ・大きさはキャラごと（characters.js の stats）
    const st0 = w.player.stats[kind === 'tarako' ? 'tarako' : 'nen'];
    const st = boost ? { ...st0, dmg: st0.dmg * boost.dmg, r: st0.r * boost.r, pierce: st0.pierce + boost.pierce } : st0;
    const big = !!boost;
    if (kind === 'tarako') {
      for (const a of (boost ? [-0.26, -0.13, 0, 0.13, 0.26] : [-0.13, 0, 0.13])) w.shots.push({ kind, x, y, vx: dir * st.speed * Math.cos(base + a), vy: st.speed * Math.sin(base + a), dmg: st.dmg, pierce: st.pierce, life: st.life, r: st.r, dir, set: new Set(), rot: 0, big });
      fx.spark(x, y, w.player.char.fx.shot2Color, 6, 260);
    } else {
      for (const a of (boost?.full ? [-0.30, -0.15, 0, 0.15, 0.30] : boost ? [-0.15, 0, 0.15] : [0])) w.shots.push({ kind, x, y, vx: dir * st.speed * Math.cos(base + a), vy: st.speed * Math.sin(base + a), dmg: st.dmg, pierce: st.pierce, life: st.life, r: st.r, dir, set: new Set(), rot: 0, big });
      fx.ring(x, y, { r1: 44, life: 0.15, width: 5, ...(w.player.char.color ? { color: w.player.char.color } : {}) });
    }
  };
  w.fireEnemyShot = (o) => { w.eshots.push({ life: 4, t: 0, ...o }); };
  // とげを立てた敵を、じかにたたいたときの痛み
  w.prick = (dmg, fromX) => { const d = w.dmgOf(dmg); if (w.player.damage(d, fromX)) w.dmgTaken += w.player.lastDmg; };
  w.spawnEnemy = (type, x, y) => { const e = createEnemy(w, type, x, y); if (e) { w.enemies.push(e); if (e.isBoss) { w.bosses.push(e); w.bossCount += 1; if (!w.boss) w.boss = e; } } return e; };
  w.spawnItem = (type, x, y, vx = 0, vy = 0, placed = false) => { w.items.push({ type, x, y, vx, vy, placed, t: Math.random() * 6, age: 0 }); };
  w.comboBreak = () => { w.combo = 0; w.comboT = 0; };
  w.bossIntro = (e) => {
    // ライバル（ゲストとの対決）は、「警告」ではなく「登場」の帯と、対決の曲
    const rival = !!(e && e.def.rival);
    w.bossBanner = 2.6; w.bossName = (e && e.def.title) || '大ぬるぬる'; w.bossRival = rival; w.bossLast = !!(e && e.def.lastBoss);
    if (w.live && e && e.variant === 'boss5') w.live.begin(1);
    else app.audio.bgm(rival && app.audio.hasBgm('rival') ? 'rival' : 'boss');
    // 図鑑の相手役：戦いが始まったら「会った」。負けても・途中でやめても残るよう、その場で書く
    if (e && meetRival(e.variant, save.data)) save.store();
    w.say(e && e.variant !== 'boss' ? e.variant : 'boss', 7);
    say(w.player.char, 'boss');
    w.dopa?.bossIntro();
  };
  w.onEnemyKilled = (e) => {
    if (e.variant === 'boss5') w.live?.stop();
    w.kills += 1;
    w.dopa?.kill(e);
    if (e.placed) w.foeKills += 1;
    // 図鑑：種類ごとの倒した数（修行場・自作ステージでも数える）。相手役（src/dex-rivals.js）は、勝った数
    if (isRival(e.variant) || !(ENT_DEFS[e.variant] && ENT_DEFS[e.variant].hidden)) save.data.dex[e.variant] = (save.data.dex[e.variant] || 0) + 1;
    const rival = !!e.def.rival; // ゲストとの対決：爆発も「滅」も出さない（勝負がついただけ）
    if (e.isBoss) { w.bossKilled.push(e.variant); if (w.bosses.some((b) => b !== e && !b.dead)) w.bgmBack = 3.2; }
    if (e.isBoss) { w.say(e.variant === 'boss' ? 'bosskill' : `bosskill${e.variant.slice(4)}`, 10); if (!rival && w.player.char.fx.bossKill) { w.shout(w.player.char.fx.bossKill, '#ffd84a'); say(w.player.char, 'bossKill'); } } else if (Math.random() < 0.3) w.say('kill', 1);
    w.player.addGauge(12);
    gainExp(Math.round(e.def.exp * w.diff.gain * w.tough), e.x, e.y - e.h);
    const [c0, c1] = e.def.coins;
    const drop = (c0 + Math.floor(Math.random() * (c1 - c0 + 1))) * w.diff.gain * w.tough;
    const n = w.coinRate === 1 ? Math.round(drop) : Math.floor(drop * w.coinRate + Math.random()); // 生き残り戦は少なめ。1〜2枚の敵でも平均が倍率どおりになるように、端数は運で決める
    for (let i = 0; i < n; i += 1) w.spawnItem('coin', e.x, e.y - e.h / 2, (Math.random() - 0.5) * 460, -300 - Math.random() * 380);
    // 回復（ラーメン）の出やすさは、難しさで変わる（ルナティックでは落とさない）
    const r = Math.random(), pr = 0.1 * w.diff.drop;
    if (r < pr) w.spawnItem('ramen', e.x, e.y - e.h / 2, 0, -480);
    else if (r < pr + 0.14) w.spawnItem('tarako', e.x, e.y - e.h / 2, 0, -480);
    // ルナティック：離れた所から倒すと、倒れぎわに墨を撃ち返す。近くで倒せば出ない（打撃で倒すほうが安全）。
    if (w.diff.luna && !e.isBoss && !w.training) {
      const pl = w.player, cx = e.x, cy = e.y - e.h / 2, dx = pl.x - cx, dy = (pl.y - pl.h * 0.5) - cy, d = Math.hypot(dx, dy);
      if (!pl.dead && d > REVENGE_NEAR && d < 900) w.fireEnemyShot({ kind: 'ink', x: cx, y: cy, vx: (dx / d) * 330, vy: (dy / d) * 330, g: 0, r: 15, dmg: 8, life: 3 });
    }
    if (rival) {
      app.audio.sfx('hit_heavy'); app.audio.sfx('cheer');
      fx.notes(e.x, e.y - e.h * 0.6, 10, e.def.color, 1); fx.notes(e.x, e.y - e.h * 0.6, 10, e.def.color, -1);
      w.hitstop = 0.6; fx.flash('#fff', 0.8, 0.7); fx.shake(14, 0.8); app.audio.stopBgm(1.5);
      fx.word(640, 300, '勝負あり', { h: 170, life: 1.6, color: '#fff3c4' });
      return;
    }
    app.audio.sfx(e.isBoss ? 'explode' : 'enemy_die');
    fx.debris(e.x, e.y - e.h / 2, e.def.color, e.isBoss ? 30 : 8, e.isBoss ? 700 : 380);
    if (e.isBoss) { w.hitstop = 0.6; fx.flash('#fff', 0.9, 0.8); fx.shake(20, 1.5); app.audio.stopBgm(1.5); fx.kanji(640, 300, '滅', { screen: true, size: 300, life: 1.4 }); }
    else w.hitstop = Math.max(w.hitstop, 0.07);
  };
  function gainExp(base, x, y) {
    const n = w.expRate === 1 ? base : Math.max(1, Math.round(base * w.expRate)); // 生き残り戦は少なめ（survival.js の EXP_RATE）
    const ups = save.addExp(n);
    if (ups > 0) {
      const p = w.player;
      p.maxHp = save.maxHp(); p.hp = p.maxHp; w.atk = save.atk();
      app.audio.sfx('levelup'); fx.flash('#fff3c4', 0.35, 0.4);
      say(p.char, 'levelup');
      w.lvToast = 2.2; w.say('levelup', 2); // レベルの知らせは、画面中央の演出と重ならないよう HUD の所に出す
      fx.ring(p.x, p.y - 80, { r1: 220, life: 0.5, width: 14 });
      w.dopa?.levelup();
    }
    if (x != null) fx.text(x, y, `+${n}exp`, { size: 16, color: '#9dffb0', life: 0.8 });
  }
  w.gainExp = gainExp;

  // 配置物の敵を出す（幅のある敵は、置いたマスの並びの中央に立たせる）
  function spawnFromEnt(e) {
    const d = ENT_DEFS[e.t], ex = (e.x + (d ? d.w : 1) / 2) * T;
    const en = w.spawnEnemy(e.t, ex, footY(e, ex));
    if (en) en.placed = true;
    return en;
  }
  w.spawnFromEnt = spawnFromEnt;
  return { spawnFromEnt };
}

// 弾の1コマ。edt は、敵の時間の進み（ルナティックで速くなる）
export function stepShots(w, dt, edt) {
  const { fx } = w;
  // 自機の弾
  for (const s of w.shots) {
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += dt * 10;
    if (s.life <= 0) s.dead = true;
    if (w.shotBlocked(s.x, s.y)) { s.dead = true; fx.spark(s.x, s.y, s.kind === 'tarako' ? w.player.char.fx.shot2Color : w.player.char.fx.shot1Color, 5); w.breakTiles({ x: s.x - 4, y: s.y - 4, w: 8, h: 8 }); }
    if (!s.dead) {
      const spec = { dmg: s.dmg, kb: [130, -120], stun: 0.3, dir: s.dir, shot: true };
      const n = w.hitEnemies({ x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 }, spec, s.set);
      if (n > 0) { if (s.pierce > 0) s.pierce -= 1; else s.dead = true; }
      // ボスの膜（enemies.js）にはじかれた弾は、そこで消える
      if (spec.bounced) s.dead = true;
      w.hitShots({ x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 });
    }
  }
  w.shots = w.shots.filter((s) => !s.dead);

  // 敵の弾
  for (const s of w.eshots) {
    s.t += edt; s.life -= edt;
    // step：弾ごとの動き（戻ってくるカードなど。rival-hanabi.js）
    if (s.step) s.step(s, edt);
    s.vy += (s.g || 0) * edt; s.x += s.vx * edt; s.y += s.vy * edt;
    if (s.life <= 0) s.dead = true;
    if (s.kind === 'wave') {
      const tx = Math.floor((s.x + Math.sign(s.vx) * 30) / T), ty = Math.floor((s.y - 10) / T);
      if (w.terrain) followGround(w, s); else if (w.solid(tx, ty) || !w.solidOrPlat(tx, ty + 1)) s.dead = true;
      w.hitPlayer({ x: s.x - 34, y: s.y - 64, w: 68, h: 64 }, s.dmg, s.x - s.vx);
      if (Math.random() < 0.4) fx.debris(s.x, s.y, '#6a4a9a', 1, 200);
    } else if (s.kind === 'sonic') {
      // 声の波（ライバル）：地面を走る、背の低い波。壁で消える。跳びこすか、ダッシュですり抜ける（しゃがんでも当たる）。
      if (w.terrain) followGround(w, s, true); else if (w.solid(Math.floor((s.x + Math.sign(s.vx) * 30) / T), Math.floor((s.y - 10) / T))) s.dead = true;
      w.hitPlayer({ x: s.x - 34, y: s.y - SONIC_H, w: 68, h: SONIC_H }, s.dmg, s.x - s.vx);
    } else {
      // 飛ぶ弾（墨・トゲ・泡・音符）。壁か自機に当たると消える。泡は、ゆらゆら漂う。
      const col = s.col ? s.col : s.kind === 'needle' ? '#f4f0e0' : (s.kind === 'bubble' || s.kind === 'jet' ? '#bfe8ff' : (s.kind === 'orb' ? '#ffe9a0' : '#1a1f4a'));
      if (s.kind === 'bubble') s.y += Math.sin(s.t * 4 + (s.ph || 0)) * 46 * edt;
      // thru：壁で消えない。keep：自機に当たっても消えない（どちらも、戻ってくるカード）
      if (!s.thru && w.shotBlocked(s.x, s.y)) { s.dead = true; fx.debris(s.x, s.y, col, s.kind === 'needle' ? 3 : 6, 240); }
      if (!s.dead && w.hitPlayer({ x: s.x - s.r * 0.7, y: s.y - s.r * 0.7, w: s.r * 1.4, h: s.r * 1.4 }, s.dmg, s.x - s.vx)) { if (!s.keep) s.dead = true; fx.debris(s.x, s.y, col, s.kind === 'needle' ? 3 : 6, 240); }
    }
  }
  w.eshots = w.eshots.filter((s) => !s.dead);
}

// 地面を走る敵の弾（波）を、坂に沿わせる。先が壁か崖なら消える（fly：崖でも消えない）
function followGround(w, s, fly = false) {
  const tr = w.terrain, d = Math.sign(s.vx) * 30, y = tr.floorAt(s.x, s.y, 40, 40);
  if (y != null) s.y = y; else if (!fly) s.dead = true;
  if (w.solid(Math.floor((s.x + d) / T), Math.floor((s.y - 10) / T)) && tr.floorAt(s.x + d, s.y, 40, 40) == null) s.dead = true;
}
