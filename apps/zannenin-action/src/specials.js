// キャラごとの必殺技の中身と、しばらく続く効果（2026-12-23 追加）。
// 必殺技の「枠」は3つで、全キャラ共通（beam＝そのまま必殺、pillar＝↑＋必殺、tea＝↓＋必殺）。カットイン・声・技名は枠ごとに持つ（characters.js）。
// 枠の中身（type）と数値は、キャラの special に書く。書かなければ、もとの技（光線・光の柱・回復だけ）で動く。
//   type：beam（光線）／volley（追いかける結晶の一斉射）／sonic（自分を中心に広がる声の輪）
//         pillar（光の柱）／ascend（打ち上げて、しばらく空を飛ぶ）／stage（その場に照明の舞台を置く）
//   tea：{ heal 回復する割合, buff 飲んだあとに付く効果, sec 効果の秒数 }
// しばらく続く効果（BUFFS）は、残り時間を画面の左上に出す（play.js の drawHud）。
// 名前・数値・効果は、すべてゲームの中だけの仮。
import { drawGem, drawNote } from './fx.js';
import { TILE } from './level.js';
import { DISP } from './fonts.js';

export const BUFFS = {
  calm: { name: '満足の境地', color: '#ffd84a' },        // 受ける傷が半分、ひるまない、連撃が切れない
  orbit: { name: 'おともの結晶', color: '#bfe4ff' },      // まわりを回る結晶が、近い敵を自動で撃つ。敵の弾を消す
  fly: { name: 'きらめき浮遊', color: '#e2d4ff' },        // 空を飛べる。飛んでいる間、足もとへ結晶が降る
  charge: { name: 'まじかるチャージ', color: '#ffb8e6' }, // 弾が3方向になり、大きく、強く、速く撃てる
  encore: { name: 'アンコール', color: '#ff9fd6' },       // 足と技が速い。打撃を当てると音符が追い撃ちする
  stage: { name: 'スターライト・ステージ', color: '#6ff0ea' }, // 置いた舞台。中の敵に当たり続ける
};

const TAU = Math.PI * 2;

export function createSpecials(p, world, C, S, K) {
  const fx = world.fx, audio = world.app.audio;
  const cfg = C.special || {};
  const slot = (kind) => cfg[kind] || {};
  const col1 = C.fx.shot1Color, col2 = C.fx.shot2Color;
  const buffs = {};
  // 必殺技から出る弾（追いかける結晶・おともの弾・降る結晶）。ふつうの弾（play.js の w.shots）とは別に持つ。
  let shards = [];
  let stage = null;
  let orbA = 0, orbT = 0, orbK = 0, rainT = 0, moteT = 0;
  // 技を出している間の一時的な値
  const cs = { ph: 0, n: 0, tick: 0 };

  const has = (id) => !!buffs[id] && buffs[id].t > 0;
  function add(id, sec) {
    buffs[id] = { t: sec, max: sec };
    const b = BUFFS[id];
    fx.text(p.x, p.y - 230 * K, `${b.name}！`, { size: 30, color: b.color, life: 1.2 });
    fx.ring(p.x, p.y - 100 * K, { r1: 160, life: 0.35, color: b.color, width: 10 });
    audio.sfx('levelup', { vol: 0.45 });
  }
  const centerOf = (e) => { const b = e.box(); return [b.x + b.w / 2, b.y + b.h / 2]; };
  // いちばん近い相手。skipTut：おけいこの的・人形は、ねらわない（勝手に割らないように）
  function nearest(x, y, range, skipTut) {
    let best = null, bd = range * range;
    for (const e of world.enemies) {
      if (e.dead || (skipTut && e.tut)) continue;
      const [cx, cy] = centerOf(e);
      const d = (cx - x) * (cx - x) + (cy - y) * (cy - y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  // chip：勝手に当たり続ける小さな当たり（おともの弾・降る結晶・舞台）。ボスとライバルは、これではひるまず、ガードも減らない（固めっぱなしにならないように）
  function shard(o) { shards.push({ t: 0, life: 1.4, r: 16, size: 40, color: col1, set: new Set(), ...o }); }

  function stepShards(dt) {
    for (const s of shards) {
      s.t += dt; s.life -= dt;
      if (s.home && s.t > (s.delay || 0)) {
        if (!s.tg || s.tg.dead) s.tg = nearest(s.x, s.y, s.range || 900, s.auto);
        if (s.tg) {
          const [cx, cy] = centerOf(s.tg);
          const cur = Math.atan2(s.vy, s.vx);
          let d = Math.atan2(cy - s.y, cx - s.x) - cur;
          while (d > Math.PI) d -= TAU;
          while (d < -Math.PI) d += TAU;
          const a = cur + Math.max(-s.home * dt, Math.min(s.home * dt, d));
          const v = Math.min(s.vmax || 1100, Math.hypot(s.vx, s.vy) + (s.acc || 0) * dt);
          s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
        }
      }
      if (s.grav) s.vy += s.grav * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) { s.dead = true; continue; }
      if (world.shotSolid(Math.floor(s.x / TILE), Math.floor(s.y / TILE))) {
        s.dead = true; fx.spark(s.x, s.y, s.color, 5);
        world.breakTiles({ x: s.x - 6, y: s.y - 6, w: 12, h: 12 });
        continue;
      }
      const rect = { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 };
      const n = world.hitEnemies(rect, { dmg: s.dmg, kb: s.kb || [160, -140], stun: s.stun || 0.4, special: true, heavy: !!s.heavy, quiet: !!s.quiet, chip: !!s.chip, dir: Math.sign(s.vx) || p.facing }, s.set);
      if (n > 0) { s.dead = true; fx.gems(s.x, s.y, 4, s.color, Math.sign(s.vx) || 1); }
      world.hitShots(rect);
    }
    shards = shards.filter((s) => !s.dead);
  }

  // おともの結晶の位置（胸のまわりを、横長の輪で回る。z < 0 は体の後ろ）
  function orbPts() {
    const out = [];
    for (let i = 0; i < 3; i += 1) {
      const a = orbA + i * TAU / 3;
      out.push({ x: p.x + Math.cos(a) * 86 * K, y: p.y - 112 * K + Math.sin(a) * 26 * K + Math.sin(a * 2 + i) * 6, z: Math.sin(a) });
    }
    return out;
  }
  const stageRect = () => ({ x: stage.x - stage.w, y: stage.y - 470, w: stage.w * 2, h: 510 });
  const inStage = () => !!stage && Math.abs(p.x - stage.x) < stage.w && p.y > stage.y - 470 && p.y < stage.y + 60;

  // ---- 技の中身（出している間、毎コマ呼ばれる。終わったら true を返す）----
  const cast = {
    // 追いかける結晶の一斉射。撃ち終わると、おともの結晶が残る。
    volley(dt, t) {
      const c = slot('beam');
      p.sheet = 'p-special';
      if (t < 0.18) { p.frame = 2; return false; }
      p.frame = 0;
      if (cs.ph === 0) {
        cs.ph = 1; audio.sfx('special_hit'); fx.shake(8, 0.4); fx.flash('#eaf6ff', 0.4, 0.25);
        fx.ring(p.x + p.facing * 60 * K, p.y - 150 * K, { r1: 220, life: 0.35, color: col1, width: 14 });
      }
      const n = c.n || 12;
      cs.tick -= dt;
      while (cs.tick <= 0 && cs.n < n) {
        cs.tick += 0.045;
        const i = cs.n; cs.n += 1;
        // 前へ、扇に広げて撃ち出す（すぐ、近い相手へ曲がっていく）
        const a = ((i % 6) / 5 - 0.5) * 1.7 + (Math.random() - 0.5) * 0.2 - 0.12;
        shard({ x: p.x + p.facing * 64 * K, y: p.y - 150 * K, vx: p.facing * Math.cos(a) * 560, vy: Math.sin(a) * 560,
          home: 10, acc: 2800, vmax: 1300, delay: 0.1, life: 1.8, dmg: c.dmg || 16, r: 18, size: 46, heavy: true, color: i % 2 ? '#ffffff' : col1 });
        audio.sfx('shot', { vol: 0.45 });
      }
      if (t < 0.18 + n * 0.045 + 0.22) return false;
      if (c.orbit) add('orbit', c.orbit);
      return true;
    },
    // 自分を中心に、声の輪が広がる。近いほど強く押し返す。敵の弾を消す。
    sonic(dt, t) {
      const c = slot('beam');
      p.sheet = 'p-special';
      if (t < 0.18) { p.frame = 2; return false; }
      p.frame = 0;
      const pulses = c.pulses || 3, R = c.r || 640, dmg = c.dmg || [22, 14];
      const cy = p.y - 118 * K;
      const k = Math.floor((t - 0.18) / 0.24);
      while (cs.n <= k && cs.n < pulses) {
        cs.n += 1;
        audio.sfx('special_hit'); fx.shake(10, 0.3); fx.flash('#eafffd', 0.3, 0.18);
        fx.ring(p.x, cy, { r0: 40, r1: R, life: 0.42, color: C.color || col1, width: 30 });
        fx.ring(p.x, cy, { r0: 20, r1: R * 0.6, life: 0.32, color: '#ffffff', width: 12 });
        fx.notes(p.x + 40, cy, 6, col1, 1, col2); fx.notes(p.x - 40, cy, 6, col1, -1, col2);
        const outer = { x: p.x - R, y: cy - R * 0.8, w: R * 2, h: R * 0.8 + 150 };
        const set = new Set();
        world.hitEnemies({ x: p.x - R * 0.42, y: cy - R * 0.42, w: R * 0.84, h: R * 0.42 + 150 }, { dmg: dmg[0], kb: [900, -380], stun: 0.9, special: true, heavy: true, radial: p.x, dir: p.facing }, set);
        world.hitEnemies(outer, { dmg: dmg[1], kb: [460, -180], stun: 0.7, special: true, heavy: true, radial: p.x, dir: p.facing }, set);
        world.clearEnemyShots(outer);
        world.breakTiles({ x: p.x - 420, y: cy - 62, w: 840, h: 120 });
      }
      return t >= 0.18 + pulses * 0.24 + 0.12;
    },
    // まわりを打ち上げて、自分も舞い上がる。そのあと、しばらく空を飛べる。
    ascend(dt, t) {
      const c = slot('pillar');
      p.sheet = 'p-special'; p.frame = 4;
      if (cs.ph === 0 && t >= 0.12) {
        cs.ph = 1; audio.sfx('special_hit'); fx.shake(12, 0.5); fx.flash('#eaf6ff', 0.45, 0.25);
        const R = c.r || 320;
        fx.pillar(p.x, p.y + 40, { rgb: C.rgb, core: C.core, cross: false, w: 170, life: 0.85 });
        fx.ring(p.x, p.y - 40 * K, { r1: R, life: 0.4, color: col1, width: 18 });
        fx.gems(p.x, p.y - 110 * K, 9, col1, 1, col2); fx.gems(p.x, p.y - 110 * K, 9, col1, -1, col2);
        const rect = { x: p.x - R, y: p.y - 560, w: R * 2, h: 640 };
        world.hitEnemies(rect, { dmg: c.dmg || 30, kb: [240, -1050], stun: 1.1, special: true, heavy: true, launcher: true, radial: p.x, dir: p.facing }, null);
        world.clearEnemyShots(rect);
      }
      if (cs.ph === 1) {
        // 舞い上がる（天井があれば、そこで止まる）
        p.vy = -520 * Math.max(0, 1 - (t - 0.12) / 0.5); p.onGround = false;
        world.moveBody(p, dt);
        p.vy = 0;
        if (Math.random() < 0.6) fx.mote(p.x + (Math.random() - 0.5) * 90, p.y - Math.random() * 60, col1);
      }
      if (t < 0.62) return false;
      if (c.fly) add('fly', c.fly);
      return true;
    },
    // その場に、照明の舞台を置く。置いた瞬間に中の敵を打ち上げ、そのあとも中の敵に当たり続ける。
    stage(dt, t) {
      const c = slot('pillar');
      p.sheet = 'p-special'; p.frame = 4;
      if (cs.ph === 0 && t >= 0.12) {
        cs.ph = 1; audio.sfx('special_hit'); fx.shake(12, 0.5); fx.flash('#eafffd', 0.45, 0.25);
        // 舞台の床：足もとから下へ探す（空中で出したら、下の床に置く。見つからなければ、足の高さ）
        let gy = p.y;
        const tx = Math.floor(p.x / TILE);
        for (let i = 0; i < 9; i += 1) { const ty = Math.floor((p.y + 2) / TILE) + i; if (world.solidOrPlat(tx, ty)) { gy = ty * TILE; break; } }
        const sec = c.sec || 9;
        stage = { x: p.x, y: gy, w: c.w || 300, t: sec, max: sec, tick: 0.3, age: 0 };
        buffs.stage = { t: sec, max: sec };
        for (const off of [-0.66, -0.22, 0.22, 0.66]) fx.pillar(stage.x + off * stage.w, gy + 40, { rgb: C.rgb, core: C.core, cross: false, life: 0.8 });
        world.hitEnemies(stageRect(), { dmg: c.burst || 20, kb: [0, -900], stun: 1.0, special: true, heavy: true, launcher: true, dir: p.facing }, null);
        fx.text(stage.x, gy - 250, `${BUFFS.stage.name}！`, { size: 30, color: BUFFS.stage.color, life: 1.2 });
      }
      return t >= 0.6;
    },
  };

  const sp = {
    cast, has, add,
    // その枠の技の種類（書いていなければ、もとの技）
    type: (kind) => slot(kind).type || kind,
    cfg: slot,
    begin() { cs.ph = 0; cs.n = 0; cs.tick = 0; },
    // 走る速さの倍率
    runMul: () => (has('encore') ? 1.3 : 1) * (inStage() ? 1.15 : 1) * (has('fly') && !p.onGround ? 1.1 : 1),
    // 技が速いか（アンコール中、または自分の舞台の中）
    fast: () => has('encore') || inStage(),
    // 空中で攻撃できる回数に、限りが無いか
    freeAir: () => has('encore') || has('fly'),
    // 弾の強化（無ければ null）
    shotBoost: () => (has('charge') ? { dmg: 1.5, r: 1.3, pierce: 2 } : null),
    shotCdMul: () => (has('charge') ? 0.6 : 1),
    // 受ける傷の倍率と、ひるまないか
    guard: () => (has('calm') ? { mul: 0.5, armor: true } : null),
    // 打撃が当たったときの追い撃ち（アンコール中）
    onMeleeHit() {
      if (!has('encore')) return;
      world.firePlayerShot('nen', p.x + p.facing * 70 * K, p.y - 124 * K, p.facing, null);
      audio.sfx('shot', { vol: 0.4 });
    },
    // 敵を鈍らせる（満足波）。mark は、頭の上に出す印
    slow(e, sec, mark) { if (!e.tut) { e.slowT = Math.max(e.slowT || 0, sec); e.slowMark = mark; } },
    inStage,
    // 画面に出す、続いている効果の一覧
    list() {
      const out = [];
      for (const id of Object.keys(BUFFS)) if (has(id)) out.push({ id, name: BUFFS[id].name, color: BUFFS[id].color, t: buffs[id].t, max: buffs[id].max });
      return out;
    },
    clear() { for (const id of Object.keys(buffs)) delete buffs[id]; shards = []; stage = null; },

    // 毎コマ（やられ・必殺技の最中も進む）
    update(dt, flying) {
      for (const id of Object.keys(buffs)) {
        const b = buffs[id];
        if (b.t <= 0) continue;
        b.t -= dt;
        if (b.t <= 0) {
          if (id !== 'stage') { fx.text(p.x, p.y - 210 * K, `${BUFFS[id].name} おわり`, { size: 18, color: '#cfd3dc', life: 0.9 }); audio.sfx('ui_cancel', { vol: 0.4 }); }
        }
      }
      stepShards(dt);
      moteT -= dt;
      const tick = moteT <= 0;
      if (tick) moteT = 0.08;

      if (has('orbit')) {
        orbA += dt * 3.2;
        const pts = orbPts();
        for (const q of pts) world.hitShots({ x: q.x - 22, y: q.y - 22, w: 44, h: 44 });
        orbT -= dt;
        if (orbT <= 0) {
          const tg = nearest(p.x, p.y - 100 * K, 600, true);
          if (!tg) orbT = 0.12;
          else {
            orbT = 0.4;
            const q = pts[orbK % 3]; orbK += 1;
            const [cx, cy] = centerOf(tg);
            const a = Math.atan2(cy - q.y, cx - q.x);
            shard({ x: q.x, y: q.y, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, home: 12, acc: 2000, vmax: 1150, life: 1.0, dmg: slot('beam').orbitDmg || 7, r: 12, size: 28, quiet: true, auto: true, chip: true, stun: 0.15, kb: [70, -50] });
            audio.sfx('shot', { vol: 0.25 });
          }
        }
      }
      if (has('fly') && flying) {
        // 飛んでいる間、足もとへ結晶が降る
        rainT -= dt;
        if (rainT <= 0) {
          rainT = 0.2;
          shard({ x: p.x + (Math.random() - 0.5) * 70, y: p.y - 10, vx: (Math.random() - 0.5) * 120, vy: 520, grav: 1400, life: 1.3, dmg: slot('pillar').rain || 9, r: 14, size: 30, quiet: true, chip: true, stun: 0.2, kb: [80, 160], color: Math.random() < 0.5 ? col2 : col1 });
        }
        if (tick) fx.mote(p.x + (Math.random() - 0.5) * 80, p.y - Math.random() * 40, col2);
      }
      if (has('charge') && tick && Math.random() < 0.6) fx.spark(p.x + p.facing * 44 * K + (Math.random() - 0.5) * 30, p.y - (150 + Math.random() * 30) * K, BUFFS.charge.color, 1, 120);
      if (has('calm') && tick && Math.random() < 0.5) fx.mote(p.x + (Math.random() - 0.5) * 90, p.y - Math.random() * 150 * K, '#ffe9a0');
      if (has('encore') && tick && Math.random() < 0.35) fx.add({ kind: 'note', x: p.x + (Math.random() - 0.5) * 80, y: p.y - (60 + Math.random() * 130) * K, vx: 0, vy: -70, life: 0.6, size: 26, color: Math.random() < 0.5 ? col2 : col1, variant: Math.floor(Math.random() * 3), rot: (Math.random() - 0.5) * 0.5 });

      if (stage) {
        const c = slot('pillar');
        stage.t -= dt; stage.age += dt; stage.tick -= dt;
        if (stage.tick <= 0) {
          stage.tick = 0.45;
          const set = new Set();
          world.hitEnemies(stageRect(), { dmg: c.dmg || 4, kb: [0, -60], stun: 0.25, special: true, quiet: true, noCombo: true, chip: true, dir: p.facing }, set);
          // 見とれて、動きが鈍る
          for (const e of set) sp.slow(e, 0.7, '♪');
        }
        if (stage.t <= 0) { fx.ring(stage.x, stage.y - 40, { r1: stage.w, life: 0.4, color: BUFFS.stage.color, width: 8 }); stage = null; }
      }
    },

    // 自機より後ろに描くもの（舞台、体の後ろを回る結晶、足もとの輪、羽）
    drawBack(g) {
      if (stage) drawStage(g);
      if (has('calm')) {
        g.save(); g.globalCompositeOperation = 'lighter';
        const k = Math.min(1, buffs.calm.t / 0.6), pulse = 0.75 + Math.sin(world.time * 4) * 0.25;
        g.strokeStyle = `rgba(255,216,74,${0.55 * k * pulse})`; g.lineWidth = 4;
        g.beginPath(); g.ellipse(p.x, p.y - 2, 62 * K, 13 * K, 0, 0, TAU); g.stroke();
        // 後光
        const gr = g.createRadialGradient(p.x, p.y - 150 * K, 20 * K, p.x, p.y - 150 * K, 120 * K);
        gr.addColorStop(0, `rgba(255,243,196,${0.28 * k})`); gr.addColorStop(1, 'rgba(255,216,74,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y - 150 * K, 120 * K, 0, TAU); g.fill();
        g.restore();
      }
      if (has('fly') && !p.onGround) {
        // 光の羽（背中から左右へ）
        g.save(); g.globalCompositeOperation = 'lighter';
        const k = Math.min(1, buffs.fly.t / 0.6), flap = Math.sin(world.time * 9) * 0.22;
        for (const side of [-1, 1]) {
          g.save(); g.translate(p.x - p.facing * 10 * K, p.y - 128 * K); g.scale(side, 1); g.rotate(-0.5 + flap);
          for (let i = 0; i < 3; i += 1) {
            g.rotate(0.34);
            const gr = g.createLinearGradient(0, 0, 92 * K, 0);
            gr.addColorStop(0, `rgba(255,255,255,${0.5 * k})`); gr.addColorStop(1, 'rgba(226,212,255,0)');
            g.fillStyle = gr; g.beginPath(); g.ellipse((50 - i * 6) * K, 0, (46 - i * 6) * K, (11 - i * 2) * K, 0, 0, TAU); g.fill();
          }
          g.restore();
        }
        g.restore();
      }
      if (has('orbit')) for (const q of orbPts()) if (q.z < 0) drawOrb(g, q, 0.75);
    },
    // 自機より手前に描くもの（体の前を回る結晶、必殺技の弾、鈍った敵の印）
    drawFront(g) {
      if (has('orbit')) for (const q of orbPts()) if (q.z >= 0) drawOrb(g, q, 1);
      for (const s of shards) {
        g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx));
        g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(0, 0, 2, 0, 0, s.size * 0.65);
        gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.45, `${s.color}99`); gr.addColorStop(1, `${s.color}00`);
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, s.size * 0.65, 0, TAU); g.fill();
        g.fillStyle = `${s.color}77`; g.beginPath(); g.moveTo(-6, -5); g.lineTo(-s.size * 1.4, 0); g.lineTo(-6, 5); g.closePath(); g.fill();
        g.globalCompositeOperation = 'source-over';
        drawGem(g, 0, 0, s.size, s.color, Math.PI / 2);
        g.restore();
      }
      for (const e of world.enemies) {
        if (e.dead || !(e.slowT > 0) || !e.slowMark) continue;
        const b = e.box();
        const x = b.x + b.w / 2, y = b.y - 26 + Math.sin(world.time * 5 + e.x * 0.01) * 4;
        if (e.slowMark === '♪') drawNote(g, x, y - 6, 26, col1, 0, Math.sin(world.time * 4) * 0.2, 0.9);
        else {
          g.save(); g.font = `800 20px ${DISP}`; g.textAlign = 'center'; g.lineJoin = 'round';
          g.lineWidth = 5; g.strokeStyle = '#151217'; g.strokeText(e.slowMark, x, y);
          g.fillStyle = '#ffd84a'; g.fillText(e.slowMark, x, y);
          g.restore();
        }
      }
    },
  };

  function drawOrb(g, q, a) {
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(q.x, q.y, 2, q.x, q.y, 26);
    gr.addColorStop(0, `rgba(255,255,255,${0.8 * a})`); gr.addColorStop(1, 'rgba(190,228,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(q.x, q.y, 26, 0, TAU); g.fill();
    g.restore();
    const blink = has('orbit') && buffs.orbit.t < 2.5 && Math.floor(buffs.orbit.t * 8) % 2 ? 0.45 : 1;
    drawGem(g, q.x, q.y, 30 * (0.85 + q.z * 0.15), col1, orbA * 0.6, a * blink);
  }

  function drawStage(g) {
    const s = stage, a = Math.min(1, s.age / 0.25) * Math.min(1, s.t / 0.6);
    const top = s.y - 540;
    const rgb = C.rgb, pink = '255,159,214';
    g.save(); g.globalCompositeOperation = 'lighter';
    // 照明（上から、ゆっくり首を振る）
    for (let i = 0; i < 5; i += 1) {
      const bx = s.x + (i - 2) * s.w * 0.44 + Math.sin(s.age * 1.5 + i * 1.7) * 46;
      const tx = s.x + (i - 2) * s.w * 0.3;
      const gr = g.createLinearGradient(0, top, 0, s.y);
      const cc = i % 2 ? pink : rgb;
      gr.addColorStop(0, `rgba(${cc},0)`); gr.addColorStop(0.25, `rgba(${cc},${0.1 * a})`); gr.addColorStop(1, `rgba(${cc},${0.3 * a})`);
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(tx - 10, top); g.lineTo(tx + 10, top); g.lineTo(bx + 74, s.y); g.lineTo(bx - 74, s.y); g.closePath(); g.fill();
      g.fillStyle = `rgba(${cc},${0.22 * a})`; g.beginPath(); g.ellipse(bx, s.y - 3, 74, 12, 0, 0, TAU); g.fill();
    }
    // 床の光と、舞台の端
    const pulse = 0.7 + Math.sin(s.age * 6) * 0.3;
    g.strokeStyle = `rgba(${rgb},${0.8 * a * pulse})`; g.lineWidth = 4;
    g.beginPath(); g.ellipse(s.x, s.y - 3, s.w, 18, 0, 0, TAU); g.stroke();
    g.fillStyle = `rgba(${rgb},${0.1 * a})`; g.beginPath(); g.ellipse(s.x, s.y - 3, s.w, 18, 0, 0, TAU); g.fill();
    for (const side of [-1, 1]) {
      const gr = g.createLinearGradient(0, s.y - 420, 0, s.y);
      gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(1, `rgba(${rgb},${0.5 * a})`);
      g.fillStyle = gr; g.fillRect(s.x + side * s.w - 2, s.y - 420, 4, 420);
    }
    g.restore();
    // ただよう音符
    for (let j = 0; j < 7; j += 1) {
      const ph = (s.age * 0.45 + j / 7) % 1;
      const nx = s.x + Math.sin(j * 12.9898) * s.w * 0.88 + Math.sin(s.age * 2 + j) * 10, ny = s.y - 30 - ph * 360;
      drawNote(g, nx, ny, 30, j % 2 ? '#ff9fd6' : col1, j % 3, Math.sin(s.age * 3 + j) * 0.25, Math.sin(ph * Math.PI) * 0.85 * a);
    }
    // 残りが少なくなったら、床の輪が点滅する
    if (s.t < 2 && Math.floor(s.t * 8) % 2) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(s.x, s.y - 3, s.w, 18, 0, 0, TAU); g.stroke(); g.restore();
    }
  }

  return sp;
}
