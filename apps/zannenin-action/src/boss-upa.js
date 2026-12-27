// 第一章のラスボス「うーぱ」（ウーパールーパーの少女。ユーザーのオリジナルキャラ）。
// 自機と同じ並びの絵・同じ技表（player.js の buildMoves）で動く。あとで自機にするときも、同じ絵を使う。
// 役どころ・技の名前と中身・数値・文言は、すべてゲームの中だけの仮。
//
// 3段階（体力の60％と30％が境。境を一度に飛びこえないよう、下限を置く＝e.hpFloor）。
//   段階1：袖の連撃／しっぽのなぎ払い（低い。跳ぶ）／泡（ゆっくり。たたき落とせる）／水の弾（高い＝しゃがむ、低い＝跳ぶ）／もぐる（床の輪から飛び出す。輪の外へ）
//   段階2：＋うちの子たち（スライムを呼ぶ）／床をぬるぬるに。45％で1度だけ「再生」（たたけば止まる）
//   段階3：＋大波（画面の端から来る。跳びこす・足場へ・ダッシュ）。20％で大技「おおぬるなみ」（ためている間にたたけば止まる）
// どの技も、前ぶれ（構え・床の色・輪・矢印）が見えてから当たる。画面の外からは撃たない（見える距離まで歩くか、もぐって近づく）。
// 倒しても爆発しない。座りこんで、立ち上がる（このあとの掛け合いは upa-talk.js）。
import { drawFrame, assets } from './assets.js';
import { TILE, tileAt, setTile } from './level.js';
import { hiddenChar, charStats, BASE_STAND_H } from './characters.js';
import { buildMoves } from './player.js';
import { playerScale } from './player-look.js';
import { say } from './voice.js';

const RUN = 300, ACC = 2600, GRAV = 2700, MAXFALL = 1300;
const RUN_CYCLE = 210;
const TAU = Math.PI * 2;
const SEE = 500; // 見えている距離（画面の幅 984 の半分）。これより遠くへは撃たない
// 技ごとの、もとの傷（受ける傷は、難しさなどを掛けて play/combat.js が決める）。tools/check-balance.mjs がこの表を読む。
export const UPA_DMG = { a1: 9, a2: 9, a3: 11, a4: 15, sweep: 13, bubble: 7, water: 8, dive: 16, tide: 17 };
// 段階の境（体力の割合）。HUD の目印にも使う。
export const UPA_PHASES = [0.6, 0.3];
const REGEN_AT = 0.45, REGEN_HEAL = 0.1, REGEN_STOP = 0.025, REGEN_SEC = 2.4;
const ULT_AT = 0.2, ULT_FLOOR = 0.14, ULT_STOP = 0.045;
// 難しさごとの腕前（考える間・合図の長さに掛かる）
const SKILL = { easy: 0.6, normal: 0.8, hard: 1, lunatic: 1.12 };
// たたかれても、ひるまない行動
const ARMOR = new Set(['meet', 'intro', 'shift', 'ult', 'ultfire', 'dizzy', 'dive', 'sweep', 'tide', 'victory']);
const SWEEP_R = 190, SWEEP_H = 66;           // なぎ払いの届く長さ・高さ
const DIVE_W = 92, DIVE_H = 330;             // 飛び出す水柱の半分の幅・高さ（足場の上まで届く）
const TIDE = { v: 600, w: 96, h: 104, tell: 0.95 };
const SLICK = { half: 4, tell: 0.95, sec: 9 };
const KIDS = { alive: 3, total: 8 };

export function setupUpaBoss(e, world) {
  const C = hiddenChar(e.def.char);
  // 絵は、話を選ぶ画面で先に読む。読む前にここへ来たときは、ここから読みはじめる（読めるまでは四角で出るだけで、止まらない）。
  if (!assets.charReady(C.key)) assets.loadChar(C.key);
  world.app.audio.loadVoices?.(`${C.id}_`); // 声も、戦う話に入ってから読む（main.js）
  const S = charStats(C);
  const MV = buildMoves(C, S);
  const K = C.standH / BASE_STAND_H;
  const fx = world.fx, audio = world.app.audio;
  const SK = SKILL[world.diff.id] || 0.8;
  const QK = Math.min(1.1, SK + 0.15); // 合図の長さを割る値（難しいほど、合図が短い）
  const [aw0, aw1] = e.def.arena;
  const L = e.homeX - aw0 * TILE, RB = Math.min(e.homeX + aw1 * TILE, world.level.w * TILE - TILE * 1.6);
  const REACH = 165 * K * S.reach;
  const PINK = '#ffb3d1', AQUA = '#9fd8ff', NURU = '#b98cf0';

  e.char = C; e.k = K; e.fk = K * S.reach; e.stats = S;
  e.fly = true; e.inv = 0.1; e.invAll = true; e.dmgMul = 1; e.facing = -1;
  e.hpFloor = 0;
  const R = e.rv = {
    act: 'wait', t: 0, o: {}, sheet: 'p-move', frame: 0, phase: 1, phases: 3, marksAt: UPA_PHASES, time: 0,
    think: 0.6, hist: [], last: [], cd: {}, marks: [], zones: [], rects: [], tides: [], spawns: [], slicks: [], kids: [], kidsMade: 0,
    move: null, moveId: '', moveT: 0, fxDone: false, lunged: false, chain: [], landed: false,
    runD: 0, hitT: 9, comboN: 0, comboT: 0, lim: 6, down: false, sink: 0,
    regenDone: false, ultDone: false, ultDmg: 0, regenDmg: 0, saidKids: false, introT: 0,
    bar: '', tag: '', // 体力の棒の色と、名前の右に出す段階の字（play.js の HUD）
  };
  let DT = 0, s = null;

  const P = () => world.player;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const go = (act, o = {}) => { R.act = act; R.t = 0; R.o = o; };
  const face = (x) => { e.facing = x < e.x ? -1 : 1; };
  const pose = (sheet, frame) => { R.sheet = sheet; R.frame = frame; };
  const callout = (text, color = '#ffe6f1') => fx.text(e.x, e.y - e.h - 72, text, { size: 26, color, life: 1.1, vy: -30 });
  const sampleAt = (t) => { const h = R.hist; for (let i = h.length - 1; i >= 0; i -= 1) if (h[i].t <= t) return h[i]; return h[0]; };
  const voice = (key) => say(C, `foe_${key}`); // うーぱの声（場面は characters-hidden.js の voice、鳴らし方は voice.js の KIND）
  const clampX = (x) => Math.max(L, Math.min(RB, x));
  // 段階ごとの値（1・2・3）
  const by = (a, b, c) => (R.phase === 1 ? a : (R.phase === 2 ? b : c));

  function steer(want) {
    if ((want < 0 && e.x < L) || (want > 0 && e.x > RB)) want = 0;
    const a = ACC * DT;
    if (e.vx < want) e.vx = Math.min(want, e.vx + a); else if (e.vx > want) e.vx = Math.max(want, e.vx - a);
  }

  // ---- 袖の連撃（自機と同じ技表） ----
  function startMove(id) {
    const m = MV[id];
    R.move = m; R.moveId = id; R.moveT = 0; R.fxDone = false; R.lunged = false;
    if (m.sfx) audio.sfx(m.sfx, { vol: 0.8 });
    if (m.lunge && m.lungeAt == null) { e.vx = e.facing * m.lunge; R.lunged = true; }
  }
  function endMove() { R.move = null; R.moveId = ''; }
  function stepMove() {
    const m = R.move;
    R.moveT += DT;
    if (m.lungeAt != null && !R.lunged && R.moveT >= m.lungeAt) { R.lunged = true; e.vx = e.facing * m.lunge; }
    if (m.fx && !R.fxDone && R.moveT >= (m.fxAt || 0)) { R.fxDone = true; m.fx(e, fx); }
    e.vx *= 0.86 ** (DT * 60);
    let f = m.seq[0];
    for (const q of m.seq) if (R.moveT >= q[0]) f = q;
    pose(f[2] || m.sheet, f[1]);
    for (const h of m.hits || []) {
      if (R.moveT < h.t0 || R.moveT > h.t1) continue;
      const b0 = h.box[0] * e.fk, b2 = h.box[2] * e.fk;
      hit({ x: e.facing > 0 ? e.x + b0 : e.x - b0 - b2, y: e.y + h.box[1] * K, w: b2, h: h.box[3] * K }, UPA_DMG[R.moveId]);
    }
    if (R.moveT >= m.dur) { endMove(); return true; }
    return false;
  }
  function hit(rect, dmg) {
    R.rects.push(rect);
    if (world.hitPlayer(rect, dmg, e.x)) { R.landed = true; return true; }
    return false;
  }
  function startString(chain) {
    face(s.x); R.chain = chain.slice(); R.landed = false;
    const tell = by(0.42, 0.34, 0.28) / QK;
    go('windup', { tell }); voice(chain.includes('a4') ? 'heavy' : 'atk');
    const m = MV[chain[0]];
    pose(m.seq[0][2] || m.sheet, m.seq[0][1]);
    fx.ring(e.x + e.facing * 36 * K, e.y - 112 * K, { r0: 56, r1: 8, life: tell, width: 5, color: '#ffffff' });
  }
  const chainOf = () => {
    const r = Math.random();
    return R.phase === 1 ? (r < 0.5 ? ['a1', 'a2'] : ['a1', 'a2', 'a3']) : (r < 0.45 ? ['a1', 'a2', 'a3', 'a4'] : ['a1', 'a2', 'a3']);
  };

  // ---- 弾 ----
  // ふちの赤い輪は「相手の弾」の印（ほかのライバルと同じ決まり）
  function drawBubble(g, q) {
    g.save(); g.translate(q.x, q.y);
    const k = 1 + Math.sin(q.t * 7 + q.ph) * 0.06;
    g.scale(k, 2 - k);
    const gr = g.createRadialGradient(-q.r * 0.3, -q.r * 0.3, 2, 0, 0, q.r);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.7, 'rgba(255,179,209,0.35)'); gr.addColorStop(1, 'rgba(255,150,195,0.75)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, q.r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,80,130,0.95)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(-q.r * 0.36, -q.r * 0.42, q.r * 0.28, q.r * 0.15, -0.6, 0, TAU); g.fill();
    g.restore();
  }
  function drawWater(g, q) {
    g.save(); g.translate(q.x, q.y); g.rotate(Math.atan2(q.vy, q.vx));
    g.fillStyle = 'rgba(120,190,255,0.55)'; g.beginPath(); g.moveTo(4, -q.r); g.quadraticCurveTo(-30, -q.r * 0.7, -62, 0); g.quadraticCurveTo(-30, q.r * 0.7, 4, q.r); g.fill();
    const gr = g.createRadialGradient(-4, -5, 1, 0, 0, q.r * 1.05);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#bfe6ff'); gr.addColorStop(1, '#5fa8f0');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, q.r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,70,110,0.95)'; g.lineWidth = 3; g.stroke();
    g.restore();
  }
  function fireBubble(i, n) {
    const ox = e.x + e.facing * 52 * K, oy = e.y - 150 * K;
    const base = Math.max(-0.95, Math.min(0.45, Math.atan2((s.y - 90) - oy, Math.max(90, Math.abs(s.x - ox)))));
    const a = base + (n > 1 ? i / (n - 1) - 0.5 : 0) * 0.62;
    const v = by(205, 235, 265);
    world.fireEnemyShot({ kind: 'bubble', x: ox, y: oy, vx: e.facing * Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, r: 22, dmg: UPA_DMG.bubble, life: 3.4, ph: i * 1.7, col: PINK, draw: drawBubble, cue: 'dash' });
    audio.sfx('bubble', { vol: 0.7 });
  }
  function fireWater(low) {
    const ox = e.x + e.facing * 76 * K, oy = e.y - (low ? 58 : 142 * K);
    const up = !s.g || e.y - s.y > 100; // 跳んでいる・足場の上の相手は、ねらう
    const a = up && !low ? Math.max(-0.9, Math.min(0.3, Math.atan2((s.y - 90) - oy, Math.max(80, Math.abs(s.x - ox))))) : 0;
    const v = by(470, 530, 580);
    world.fireEnemyShot({ kind: 'orb', x: ox, y: oy, vx: e.facing * Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, r: 17, dmg: UPA_DMG.water, life: 2, col: AQUA, draw: drawWater, cue: low ? 'jump' : (a ? 'dash' : 'duck') });
    fx.ring(ox, oy, { r1: 46, life: 0.14, width: 5, color: AQUA });
    audio.sfx('shot', { vol: 0.7 });
  }

  // ---- 技の始め方 ----
  function startSweep(n) { face(s.x); go('sweep', { n: n || 1, tell: by(0.62, 0.54, 0.46) / QK, stage: 0 }); audio.sfx('swing1', { vol: 0.5 }); voice('sweep'); }
  function startBubbles() { face(s.x); go('bubbles', { n: by(3, 4, 5), fired: 0, tell: by(0.55, 0.45, 0.38) / QK }); voice('bubble'); }
  function startWater() {
    face(s.x);
    const n = by(2, 3, 3) + (R.phase === 3 && Math.random() < 0.5 ? 1 : 0);
    const seq = []; for (let i = 0; i < n; i += 1) seq.push(Math.random() < 0.45);
    go('water', { seq, fired: 0, next: by(0.5, 0.42, 0.36) / QK, gap: by(0.56, 0.5, 0.44) / QK }); voice('water');
  }
  // もぐる。evade：連撃から逃げるだけ（飛び出しても当たらない）
  function startDive(evade = false) {
    endMove(); R.chain = []; R.cd.dive = by(8, 7, 6);
    e.vx = 0; e.inv = 3;
    let tx = null;
    if (evade) {
      const p = P();
      const a = clampX(p.x - 420), b = clampX(p.x + 420);
      tx = Math.abs(a - p.x) > Math.abs(b - p.x) ? a : b;
      if (Math.abs(Math.abs(a - p.x) - Math.abs(b - p.x)) < 60 && Math.random() < 0.5) tx = a;
    }
    go('dive', { evade, tx, stage: 'sink', x0: e.x });
    if (!evade) { callout('もぐった！'); voice('dive'); }
    audio.sfx('slime', { vol: 0.7 }); fx.debris(e.x, e.y, NURU, 10, 300);
  }
  function startSummon() {
    face(s.x); R.cd.summon = by(14, 14, 16);
    const n = Math.min(2, KIDS.alive - alive(), KIDS.total - R.kidsMade);
    go('summon', { n, cast: false });
    audio.sfx('special_start', { vol: 0.7 });
    if (!R.saidKids) { R.saidKids = true; world.cutin.play({ kind: 'band', image: `${C.key}cutin-pillar`, title: C.cutin.pillar.title, bandY: C.cutin.pillar.bandY, dur: 1.0 }); voice('call'); } else { callout(C.cutin.pillar.title); voice('kids'); }
  }
  const alive = () => { R.kids = R.kids.filter((k) => !k.dead && !k.remove); return R.kids.length; };
  function startSlick() { face(s.x); R.cd.slick = 15; go('slick', { cast: false }); audio.sfx('special_start', { vol: 0.5 }); callout('床が ぬるぬるに…'); voice('slick'); }
  function castSlick() {
    const ty = Math.floor((e.homeY + 4) / TILE), c = Math.floor(P().x / TILE);
    const cols = [];
    for (let tx = c - SLICK.half; tx <= c + SLICK.half; tx += 1) if (tx * TILE > L - TILE && (tx + 1) * TILE < RB + TILE * 1.6 && tileAt(world.level, tx, ty) === '#') cols.push(tx);
    if (cols.length) R.slicks.push({ cols, ty, t: 0, tell: SLICK.tell / QK, on: false });
  }
  function dropSlicks() {
    for (const z of R.slicks) if (z.on) for (const tx of z.cols) if (tileAt(world.level, tx, z.ty) === '~') setTile(world.level, tx, z.ty, '#');
    R.slicks.length = 0;
  }
  function startTide() { face(s.x); R.cd.tide = 9; go('tide', { cast: false }); audio.sfx('special_start', { vol: 0.7 }); callout('大波が来る！'); voice('tide'); }
  // 大波：画面の端から、床を走ってくる。dir：進む向き
  function castTide(dir) {
    R.tides.push({ dir, t: 0, tell: TIDE.tell / QK, x: edge(dir), on: false, hit: false });
    audio.sfx('wave', { vol: 0.6 });
  }
  const edge = (dir) => (dir > 0 ? Math.max(20, world.camX - 60) : Math.min(world.level.w * TILE - TILE * 2, world.camX + world.viewW + 60));
  function startRegen() {
    endMove(); R.chain = []; R.regenDone = true; R.regenDmg = 0; e.vx = 0; e.noDizzy = true; e.hitstunAcc = 0;
    go('regen');
    audio.sfx('heal', { vol: 0.7 }); voice('regen');
    world.msg = { text: '再生している！　たたいて止めよう', t: 2.2 };
    world.cutin.play({ kind: 'band', image: `${C.key}cutin-tea`, title: C.cutin.tea.title, bandY: C.cutin.tea.bandY, dur: 0.9 });
  }
  // 段階が進む
  function startShift(n) {
    endMove(); R.chain = []; R.marks.length = 0; R.tides.length = 0; R.phase = n;
    R.bar = n === 2 ? '#ff7fb2' : '#ff4f78'; R.tag = n === 2 ? 'ちょっと本気' : 'おこった';
    e.state = 'idle'; e.dizzy = 0; e.hitstunAcc = 0; e.jx = 0; e.noDizzy = true; e.inv = 9; e.vx = 0; R.sink = 0;
    face(P().x);
    go('shift', { burst: false });
    audio.sfx('special_start'); audio.sfx('cheer', { vol: 0.6 }); voice(`shift${n}`);
    world.say('awake7', 7);
    world.cutin.play({ kind: 'band', image: `${C.key}cutin-special`, title: n === 2 ? 'ちょっと本気うぱ' : 'もう おこったうぱ', bandY: C.cutin.beam.bandY, dur: 1.1 });
  }
  function startUlt() {
    endMove(); R.chain = []; R.ultDone = true; R.ultDmg = 0; R.marks.length = 0;
    e.noDizzy = true; e.vx = 0; e.inv = 0.35; R.comboN = 0;
    face(s.x);
    go('ult', { dur: 3.1 / Math.min(1.15, SK + 0.2) });
    audio.sfx('ultimate', { vol: 0.8 }); voice('ult');
    world.msg = { text: '波を呼ぶ前に、たたいて止めろ！', t: 2.6 };
    world.say('awake7', 5);
    world.cutin.play({ kind: 'full', image: `${C.key}cutin-ultimate`, title: C.cutin.ultimate.title, sub: C.cutin.ultimate.sub, dur: 1.3 });
  }
  // 技のあとの、すき（攻めどき）
  const recover = (sec) => go('recover', { dur: sec * by(1.15, 1, 0.85) });

  // ---- 次の手を選ぶ ----
  function pick() {
    const p = P(), d = Math.abs(s.x - e.x), high = e.y - s.y > 120;
    // 見えない所からは撃たない。広間の外の相手は、ふちで待つ。
    if (d > SEE) {
      if (p.x < L - 60 || p.x > RB + 120) return go('walk', { dur: 0.5, want: 60 });
      if (!(R.cd.dive > 0) && Math.random() < 0.45) return startDive();
      return go('walk', { dur: 1.2, want: rnd(280, 400) });
    }
    if (p.inv > 0.5 && d < 260) return go('walk', { dur: 0.6, want: rnd(300, 380) }); // 起き上がりには重ねない
    const w = {
      string: high ? 0 : (d < 240 ? 2.4 : 0.7),
      sweep: high ? 0 : (d < 230 ? 2.1 : (d < 420 ? 0.9 : 0)),
      bubbles: d > 130 ? 1.9 : 0.5,
      water: d > 170 ? 2.1 : 0.4,
      dive: R.cd.dive > 0 ? 0 : (high ? 2.4 : 1.5),
      summon: R.phase >= 2 && !(R.cd.summon > 0) && alive() < KIDS.alive - 1 && R.kidsMade < KIDS.total ? 2.6 : 0,
      slick: R.phase >= 2 && !(R.cd.slick > 0) && !R.slicks.length && d < 480 ? 1.7 : 0,
      tide: R.phase === 3 && R.ultDone && !(R.cd.tide > 0) ? 2.8 : 0,
      walk: 0.7,
    };
    R.last.forEach((id, i) => { if (w[id]) w[id] *= i === 0 ? 0.35 : 0.7; });
    let sum = 0;
    for (const k of Object.keys(w)) sum += w[k];
    let r = Math.random() * sum, id = 'walk';
    for (const k of Object.keys(w)) { r -= w[k]; if (r <= 0) { id = k; break; } }
    R.last.unshift(id); R.last.length = Math.min(2, R.last.length);
    switch (id) {
      case 'string': return go('approach', { want: REACH * rnd(0.75, 1), timeout: 1.1, then: () => startString(chainOf()) });
      case 'sweep': return go('approach', { want: SWEEP_R * 0.85, timeout: 1.1, then: () => startSweep(R.phase === 1 ? 1 : 2) });
      case 'bubbles': return startBubbles();
      case 'water': return startWater();
      case 'dive': return startDive();
      case 'summon': return startSummon();
      case 'slick': return startSlick();
      case 'tide': return startTide();
      default: return go('walk', { dur: rnd(0.5, 0.9), want: rnd(230, 380) });
    }
  }

  function autoFrame() {
    if (!e.onGround) { pose('p-move', e.vy < 80 ? 2 : 3); return; }
    if (Math.abs(e.vx) > 40) {
      const rs = assets.sheet(`${C.key}p-run`), rn = rs ? rs.n : 6;
      R.runD += Math.abs(e.vx) * DT;
      pose('p-run', Math.floor((R.runD / RUN_CYCLE) * rn) % rn);
      return;
    }
    R.runD = 0;
    const idle = assets.sheet(`${C.key}p-idle`);
    if (idle) pose('p-idle', Math.floor(e.animT * 5) % idle.n); else pose('p-move', Math.floor(e.animT * 1.6) % 2);
  }

  // ---- 場に出ている物（輪・波・床・子分の予告） ----
  function stepField(dt, p) {
    // 飛び出す水柱
    for (const m of R.marks) {
      m.t += dt;
      if (m.t >= m.dur && !m.hit) {
        m.hit = true;
        fx.ring(m.x, m.y - 20, { r1: 190, life: 0.35, color: AQUA, width: 14 }); fx.debris(m.x, m.y - 20, AQUA, 16, 620); fx.debris(m.x, m.y - 20, PINK, 8, 520); fx.shake(8, 0.25);
        audio.sfx('geyser', { vol: 0.8 }); audio.sfx('explode', { vol: 0.3 });
      }
      if (m.hit && m.t < m.dur + 0.16) hit({ x: m.x - m.w, y: m.y - DIVE_H, w: m.w * 2, h: DIVE_H }, m.dmg);
    }
    if (R.marks.length) R.marks = R.marks.filter((m) => m.t < m.dur + 0.45);
    // 大波
    for (const w of R.tides) {
      w.t += dt;
      if (!w.on) {
        w.x = edge(w.dir);
        if (w.t >= w.tell) { w.on = true; audio.sfx('wave'); fx.shake(5, 0.4); }
        continue;
      }
      w.x += w.dir * TIDE.v * dt;
      if (!w.hit && !p.dead) { const r = { x: w.x - TIDE.w / 2, y: e.homeY - TIDE.h, w: TIDE.w, h: TIDE.h }; if (hit(r, UPA_DMG.tide)) w.hit = true; }
      if (Math.random() < 0.5) fx.debris(w.x - w.dir * 20, e.homeY - Math.random() * TIDE.h, Math.random() < 0.5 ? NURU : PINK, 1, 220);
      if (w.x < world.camX - 260 || w.x > world.camX + world.viewW + 260 || w.t > 6 || world.solid(Math.floor((w.x + w.dir * 30) / TILE), Math.floor((e.homeY - 20) / TILE))) w.dead = true;
    }
    if (R.tides.length) R.tides = R.tides.filter((w) => !w.dead);
    // 床のぬるぬる
    for (const z of R.slicks) {
      z.t += dt;
      if (!z.on && z.t >= z.tell) {
        z.on = true;
        for (const tx of z.cols) { setTile(world.level, tx, z.ty, '~'); fx.debris((tx + 0.5) * TILE, z.ty * TILE, NURU, 3, 260); }
        audio.sfx('slime');
      }
      if (z.on && z.t >= z.tell + SLICK.sec) { for (const tx of z.cols) if (tileAt(world.level, tx, z.ty) === '~') setTile(world.level, tx, z.ty, '#'); z.dead = true; }
    }
    if (R.slicks.length) R.slicks = R.slicks.filter((z) => !z.dead);
    // うちの子たち
    for (const q of R.spawns) {
      q.t += dt;
      if (q.t < q.dur) continue;
      q.dead = true;
      const k = world.spawnEnemy('slime', q.x, q.y);
      if (!k) continue;
      k.facing = p.x < q.x ? -1 : 1; k.vy = -520; k.onGround = false; k.upaKid = true;
      R.kids.push(k); R.kidsMade += 1;
      fx.debris(q.x, q.y, '#a05be0', 10, 380); audio.sfx('slime', { vol: 0.7 });
    }
    if (R.spawns.length) R.spawns = R.spawns.filter((q) => !q.dead);
  }
  function clearField() { R.marks.length = 0; R.tides.length = 0; R.spawns.length = 0; dropSlicks(); }

  // ---- 1コマ ----
  e.ai = (dt) => {
    DT = dt;
    const p = P();
    R.time += dt; R.t += dt; R.hitT += dt;
    R.rects.length = 0;
    if (e.inv > 0) e.inv -= dt;
    // 戦いが始まる前（気づく前・掛け合い）に、遠くから削られないようにする
    if (!e.awake) e.inv = Math.max(e.inv, 0.1);
    e.invAll = !e.awake || R.act === 'intro' || R.act === 'shift';
    for (const k of Object.keys(R.cd)) if (R.cd[k] > 0) R.cd[k] -= dt;
    if (R.comboT > 0) { R.comboT -= dt; if (R.comboT <= 0) R.comboN = 0; }
    if (e.hitstunAcc > 0 && e.state !== 'dizzy' && R.hitT > 0.8) e.hitstunAcc = Math.max(0, e.hitstunAcc - e.maxHp * 0.04 * dt);
    // 体力の下限：段階の境・再生・大技を飛びこえない
    const M = e.maxHp;
    e.hpFloor = Math.ceil(M * (R.phase === 1 ? UPA_PHASES[0] : (R.phase === 2 ? (R.regenDone ? UPA_PHASES[1] : REGEN_AT) : ((R.ultDone && R.act !== 'ult' && R.act !== 'ultfire') ? 0 : ULT_FLOOR))));
    // 見えている姿（少し前のもの）
    R.hist.push({ t: R.time, x: p.x, y: p.y, vx: p.vx, g: p.onGround });
    while (R.hist.length > 2 && R.hist[1].t < R.time - 0.7) R.hist.shift();
    s = sampleAt(R.time - by(0.26, 0.22, 0.18) / SK);
    stepField(dt, p);
    // 登場の台詞：自機の声（0.9秒後から）のあと、空いた所で1度だけ。5秒のうちに言えなければ、言わない
    if (R.introT > 0) { R.introT -= dt; if (R.introT < 2.8 && voice('intro')) R.introT = 0; }
    act(dt, p);
    if (e.awake && ((e.x < L - 30 && e.vx < 0) || (e.x > RB + 30 && e.vx > 0))) e.vx = 0;
    e.vy = Math.min(MAXFALL, e.vy + GRAV * dt);
  };

  function act(dt, p) {
    if (!e.awake) {
      steer(0); autoFrame();
      if (R.act === 'meet') {
        // 戦う前の掛け合い（upa-talk.js。play.js が、終わるまで時間を止める）が済んだら、始まる
        if (world.talk && world.talk.busy) return;
        e.awake = true; e.inv = 1.7; face(p.x);
        go('intro'); world.bossIntro(e); audio.sfx('cheer', { vol: 0.6 }); R.introT = 5;
        return;
      }
      if (!p.dead && Math.abs(p.x - e.x) < 540 && Math.abs(p.y - e.y) < 500) { face(p.x); go('meet'); if (world.talk) world.talk.begin('before'); }
      return;
    }
    if (e.state === 'dizzy' && R.act !== 'dizzy') { endMove(); R.chain = []; go('dizzy'); voice('dizzy'); }
    const hp = e.hp / e.maxHp, busy = R.act === 'shift' || R.act === 'dive' || R.act === 'ult' || R.act === 'ultfire' || R.act === 'regen';
    if (!busy && !p.dead) {
      if (R.phase === 1 && hp <= UPA_PHASES[0] + 0.0005) { startShift(2); return; }
      if (R.phase === 2 && !R.regenDone && hp <= REGEN_AT + 0.0005 && e.state !== 'dizzy') { startRegen(); return; }
      if (R.phase === 2 && R.regenDone && hp <= UPA_PHASES[1] + 0.0005) { startShift(3); return; }
      if (R.phase === 3 && !R.ultDone && hp <= ULT_AT && e.state !== 'dizzy') { startUlt(); return; }
    }
    // 相手が倒れた：場を片づけて、待つ
    if (p.dead && R.act !== 'victory' && R.act !== 'shift' && R.act !== 'dizzy' && R.act !== 'dive') { endMove(); R.chain = []; clearField(); e.noDizzy = false; go('victory'); voice('win'); }

    if (R.move) {
      if (!stepMove()) return;
      if (R.chain.length && (R.landed || Math.abs(p.x - e.x) < REACH * 1.6)) { if (Math.random() < 0.6) face(s.x); startMove(R.chain.shift()); return; }
      R.chain = []; recover(0.55);
      return;
    }

    const dx = s.x - e.x, d = Math.abs(dx);
    switch (R.act) {
      case 'intro':
        e.vx = 0; pose('p-special', 5);
        if (R.t > 1.5) { go('idle'); R.think = 0.4; }
        break;
      case 'victory':
        steer(0);
        if (R.t > 0.35) pose('p-special', 7); else autoFrame();
        if (!p.dead) { go('idle'); R.think = 1.4; }
        break;
      case 'dizzy':
        e.vx *= 0.8; pose('p-move', 6); e.jx = Math.sin(R.t * 22) * 3;
        e.dizzy -= dt;
        if (e.dizzy <= 0) { e.state = 'idle'; e.jx = 0; e.inv = 0.3; e.hitstunAcc = 0; R.comboN = 0; go('idle'); R.think = 0.3; }
        break;
      case 'flinch':
        e.vx *= 0.8; pose('p-move', 6);
        if (R.t > R.o.dur) { go('idle'); R.think = rnd(0.1, 0.3); }
        break;
      case 'idle':
        face(s.x); steer(0); autoFrame();
        if (R.t > R.think * (d < 200 ? 0.7 : 1) && e.onGround) { R.think = by(rnd(0.4, 0.75), rnd(0.28, 0.55), rnd(0.2, 0.42)) / SK; pick(); }
        break;
      case 'walk': {
        // 間合いを取り直す（遠ければ寄る、近ければ下がる）
        const far = d > R.o.want + 40, near = d < R.o.want - 90;
        const dir = far ? Math.sign(dx) : (near ? -Math.sign(dx) : 0);
        const stuck = (dir < 0 && e.x < L + 6) || (dir > 0 && e.x > RB - 6);
        steer(stuck ? 0 : dir * RUN * by(0.85, 0.95, 1.05));
        if (dir && !stuck) e.facing = dir; else face(s.x);
        autoFrame();
        if (R.t > R.o.dur) { go('idle'); R.think = rnd(0, 0.15); }
        break;
      }
      case 'approach':
        face(s.x); steer(Math.sign(dx) * RUN * by(1, 1.1, 1.2)); autoFrame();
        if (d <= R.o.want && Math.abs(s.y - e.y) < 150) { e.vx *= 0.3; R.o.then(); } else if (R.t > R.o.timeout) { go('idle'); R.think = 0.1; }
        break;
      case 'windup':
        e.vx *= 0.8;
        if (R.t >= R.o.tell) { go('string'); startMove(R.chain.shift()); }
        break;
      case 'string': recover(0.4); break;
      case 'recover':
        steer(0); autoFrame();
        if (R.t > R.o.dur) { go('idle'); R.think = rnd(0.05, 0.25); }
        break;

      case 'sweep': {
        // しっぽのなぎ払い：しっぽを振りかぶって、床が赤くなる → 低く払う（跳ぶ）
        e.vx *= 0.8;
        const o = R.o, T1 = o.tell, T2 = T1 + 0.15;
        if (R.t < T1 - 0.1) pose('p-tail', 0);
        else if (R.t < T1) pose('p-tail', 1);
        else if (R.t < T2 + 0.08) {
          pose('p-tail', 2);
          if (!o.stage) {
            o.stage = 1; audio.sfx('swing3', { vol: 0.9 });
            fx.add({ kind: 'ring', x: e.x + e.facing * 70, y: e.y - 20, r0: 20, r1: 130, life: 0.2, color: AQUA, width: 10 });
            for (let i = 0; i < 9; i += 1) fx.add({ kind: 'debris', x: e.x + e.facing * (50 + i * 16), y: e.y - 12, vx: e.facing * rnd(120, 420), vy: -rnd(60, 260), life: 0.45, color: i % 2 ? AQUA : PINK, size: rnd(5, 10), rot: 0 });
          }
          if (R.t < T2) hit({ x: e.facing > 0 ? e.x - 24 : e.x - SWEEP_R, y: e.y - SWEEP_H, w: SWEEP_R + 24, h: SWEEP_H }, UPA_DMG.sweep);
        } else {
          pose('p-tail', 3);
          if (R.t > T2 + 0.26) {
            // 段階2から：向き直って、もう1回
            if (o.n > 1 && !p.dead) { face(p.x); go('sweep', { n: o.n - 1, tell: by(0.5, 0.46, 0.4) / QK, stage: 0 }); } else recover(0.55);
          }
        }
        break;
      }
      case 'bubbles': {
        steer(0);
        const o = R.o;
        if (R.t < o.tell) { pose('p-tail', 4); break; }
        const k = R.t - o.tell;
        if (o.fired < o.n && k >= o.fired * 0.2) { fireBubble(o.fired, o.n); o.fired += 1; }
        pose('p-tail', o.fired >= o.n && k > o.n * 0.2 + 0.1 ? 7 : (Math.floor(k * 9) % 2 ? 6 : 5));
        if (k > o.n * 0.2 + 0.35) recover(0.4);
        break;
      }
      case 'water': {
        // 袖を高く向けたら高い弾（しゃがむ）、低く向けたら低い弾（跳ぶ）
        steer(0);
        const o = R.o, low = o.seq[Math.min(o.fired, o.seq.length - 1)];
        pose('p-special', low ? 1 : 0);
        if (o.fired < o.seq.length && R.t >= o.next) { face(s.x); fireWater(low); o.fired += 1; o.next = R.t + o.gap; o.at = R.t; }
        if (o.fired >= o.seq.length) { pose('p-special', o.seq[o.seq.length - 1] ? 1 : 0); if (R.t > o.at + 0.3) recover(0.35); }
        break;
      }
      case 'dive': {
        const o = R.o;
        e.vx = 0; e.inv = Math.max(e.inv, 0.1);
        if (o.stage === 'sink') {
          pose('p-move', 4); R.sink = Math.min(1, R.t / 0.28);
          if (R.t >= 0.28) {
            o.stage = 'under'; R.t = 0; o.x0 = e.x; o.dur = o.evade ? 0.55 : by(0.95, 0.88, 0.8) / QK;
            if (o.tx == null) o.tx = clampX(p.x + p.vx * 0.15);
            if (!o.evade) R.marks.push({ x: o.tx, y: e.homeY, t: 0, dur: o.dur, w: DIVE_W, dmg: UPA_DMG.dive, hit: false });
          }
        } else if (o.stage === 'under') {
          R.sink = 1; pose('p-move', 4);
          const k = Math.min(1, R.t / (o.dur * 0.8));
          e.x = o.x0 + (o.tx - o.x0) * k;
          if (R.t >= o.dur) {
            o.stage = 'out'; R.t = 0; R.sink = 0; e.x = o.tx; face(p.x); e.inv = 0;
            if (o.evade) { fx.debris(e.x, e.y, NURU, 12, 380); audio.sfx('slime', { vol: 0.7 }); } else { e.vy = -640; e.onGround = false; }
          }
        } else {
          e.inv = 0;
          if (o.evade) { pose('p-move', 4); if (R.t > 0.16) { go('idle'); R.think = rnd(0.1, 0.35); } } else { autoFrame(); if (e.onGround && R.t > 0.1) { e.squash = 0.86; audio.sfx('land', { vol: 0.4 }); recover(0.7); } }
        }
        break;
      }
      case 'summon':
        steer(0); pose('p-special', 4);
        if (!R.o.cast && R.t > 0.35) {
          R.o.cast = true;
          // 自機の足もとには出さない
          for (let i = 0; i < R.o.n; i += 1) {
            const side = i % 2 ? -1 : 1;
            let x = clampX(e.x + side * rnd(140, 230));
            if (Math.abs(x - p.x) < 120) x = clampX(x + (x < p.x ? -140 : 140));
            R.spawns.push({ x, y: e.homeY, t: 0, dur: 0.75 + i * 0.2 });
          }
        }
        if (R.t > 0.95) recover(0.45);
        break;
      case 'slick':
        steer(0); pose('p-special', R.t < 0.4 ? 2 : 4);
        if (!R.o.cast && R.t > 0.4) { R.o.cast = true; castSlick(); }
        if (R.t > 0.9) { go('idle'); R.think = 0.15; }
        break;
      case 'tide':
        steer(0); pose('p-special', R.t < 0.45 ? 5 : 4);
        if (!R.o.cast && R.t > 0.45) { R.o.cast = true; castTide(Math.random() < 0.5 ? 1 : -1); }
        if (R.t > 1.1) recover(0.4);
        break;
      case 'regen':
        // 再生：しっぽを抱いて、体力が少し戻る。たたけば止まる。
        steer(0); pose('p-special', 6);
        e.hp = Math.min(e.maxHp * UPA_PHASES[0], e.hp + (e.maxHp * REGEN_HEAL * dt) / REGEN_SEC);
        if (Math.random() < 0.5) fx.mote(e.x + rnd(-50, 50), e.y - rnd(10, 180), '#9dffb0');
        if (R.regenDmg >= e.maxHp * REGEN_STOP) {
          e.noDizzy = false; go('flinch', { dur: 1.1 });
          fx.text(e.x, e.y - e.h - 60, '中断！', { size: 34, color: '#ffd84a', life: 1.1 }); audio.sfx('guard'); voice('stop'); fx.shake(6, 0.25); world.msg = null;
          break;
        }
        if (R.t > REGEN_SEC) { e.noDizzy = false; go('idle'); R.think = 0.2; }
        break;
      case 'shift':
        e.vx = 0; pose('p-special', R.t < 0.5 ? 2 : 3);
        if (!R.o.burst && R.t > 0.5) {
          R.o.burst = true;
          fx.flash('#ffe6f2', 0.7, 0.5); fx.shake(16, 0.7); audio.sfx('explode', { vol: 0.6 }); audio.sfx('wave');
          for (let i = 0; i < 3; i += 1) fx.ring(e.x, e.y - 100 * K, { r1: 260 + i * 160, life: 0.4 + i * 0.12, width: 16, color: i % 2 ? AQUA : C.color });
          fx.debris(e.x, e.y - 60, PINK, 16, 700); fx.debris(e.x, e.y - 60, AQUA, 16, 700);
          world.clearEnemyShots(null);
          for (const sh of world.shots) sh.dead = true;
          // 押しのけるだけ（傷は無い）
          if (!p.dead && !p.locked() && Math.abs(p.x - e.x) < 380 && Math.abs(p.y - e.y) < 260) { p.vx = (Math.sign(p.x - e.x) || e.facing) * 900; p.vy = -420; p.onGround = false; }
        }
        if (R.t > 1.25) { e.inv = 0.3; e.noDizzy = false; R.cd.dive = 2; R.cd.summon = 0; go('idle'); R.think = 0.25; }
        break;
      case 'ult':
        // 大技のため。たたいて止めると、長く目を回す。
        e.vx = 0; pose('p-special', 2);
        if (Math.random() < 0.6) { const a = Math.random() * TAU, r0 = rnd(180, 320); fx.add({ kind: 'spark', x: e.x + Math.cos(a) * r0, y: e.y - 110 * K + Math.sin(a) * r0, vx: -Math.cos(a) * r0 * 2.2, vy: -Math.sin(a) * r0 * 2.2, life: 0.4, size: 4, color: Math.random() < 0.5 ? AQUA : PINK }); }
        if (R.ultDmg >= e.maxHp * ULT_STOP) {
          e.noDizzy = false; e.state = 'dizzy'; e.dizzy = 3.2; e.hitstunAcc = 0; go('dizzy');
          fx.text(e.x, e.y - e.h - 60, '止めた！', { size: 34, color: '#ffd84a', life: 1.2 }); audio.sfx('guard'); voice('stop'); fx.shake(8, 0.3);
          world.msg = null;
          break;
        }
        if (R.t > R.o.dur) {
          go('ultfire', { wave: 0, dir: p.x < e.x ? 1 : -1 });
          audio.sfx('explode', { vol: 0.7 }); fx.flash('#ffe6f2', 0.7, 0.4); fx.shake(14, 0.6);
          fx.word(640, 330, C.fx.ultimateWord, { h: 200, life: 1.5, color: C.color });
          world.shout(C.fx.shout, C.color);
          world.msg = { text: '波は、跳びこすか、足場へ！', t: 3.2 };
          for (const sh of world.shots) sh.dead = true;
        }
        break;
      case 'ultfire':
        e.vx = 0; pose('p-special', 3);
        if (R.o.wave < 3 && R.t >= 0.5 + R.o.wave * 1.55) { castTide(R.o.dir); R.o.dir *= -1; R.o.wave += 1; }
        if (R.o.wave >= 3 && !R.tides.length) { e.noDizzy = false; R.cd.tide = 9; recover(1.1); }
        break;
      default:
        go('idle');
    }
  }

  // たたかれたとき（enemies.js から呼ばれる）
  e.onHit = (dmg, spec, adir) => {
    if (R.act === 'ult') { R.ultDmg += dmg; return; }
    if (R.act === 'regen') { R.regenDmg += dmg; return; }
    if (spec.chip) return;
    R.hitT = 0;
    // もぐっている所へ必殺技：引きずり出す
    if (R.act === 'dive' && R.o.stage !== 'out' && spec.special) {
      R.sink = 0; e.inv = 0; R.marks.length = 0;
      fx.text(e.x, e.y - e.h - 50, '引きずり出した！', { size: 26, color: '#ffd84a' });
      go('flinch', { dur: 0.8 });
      return;
    }
    if (R.move || ARMOR.has(R.act) || (R.act === 'windup' && (R.phase > 1 || !spec.heavy)) || e.state === 'dizzy') return;
    if (!spec.special) {
      if (R.comboT > 0) R.comboN += 1; else { R.comboN = 1; R.lim = by(5, 4, 4) + (Math.random() < 0.4 ? 1 : 0); }
      R.comboT = 0.9;
    }
    R.chain = [];
    // 押しこまれつづけたら、もぐって離れる（傷は無い）。覚えのすき（recover）で始まった連撃は、少し長く受ける
    if (R.comboN >= R.lim) { R.comboN = 0; R.comboT = 0; fx.text(e.x, e.y - e.h - 50, 'ぬるっ', { size: 24, color: '#ffe6f1' }); startDive(true); return; }
    e.vx = adir * 140;
    go('flinch', { dur: 0.26 }); voice('hurt');
  };
  e.onDodge = (cx, cy) => {
    if (R.act !== 'dive' || R.time - (R.dodgeSaid || -9) < 0.6) return;
    R.dodgeSaid = R.time;
    fx.text(cx, cy, 'ぬるっ', { size: 22, color: '#ffe6f1' });
  };

  // 倒れたあと：爆発はしない。座りこんで、立ち上がる（消えない）。子分は、床へしみこんで帰る。
  e.deadUpdate = (dt) => {
    DT = dt; R.t += dt; e.inv = 0; e.jx = 0;
    if (!R.down) {
      R.down = true; R.t = 0; R.sink = 0; endMove(); clearField(); e.vx = -e.facing * 200; e.vy = -340; e.onGround = false;
      world.clearEnemyShots(null); voice('down');
      for (const k of world.enemies) if (k.upaKid && !k.remove) { k.remove = true; if (!k.dead) { fx.ring(k.x, k.y - 20, { r0: 60, r1: 8, life: 0.4, color: NURU, width: 6 }); fx.debris(k.x, k.y - 20, '#a05be0', 6, 200); } }
      R.kids.length = 0;
    }
    e.vy = Math.min(MAXFALL, e.vy + GRAV * dt);
    if (e.onGround) e.vx *= 0.84;
    world.moveBody(e, dt);
    if (!e.onGround) pose('p-move', 6);
    else if (R.t < 3.3) pose('p-move', 7);
    else if (R.t < 3.6) pose('p-move', 4);
    else { face(P().x); autoFrame(); }
    e.deadT -= dt;
    if (e.deadT <= 0) e.gone = true;
  };

  // ---- 描く ----
  function drawTide(g, w) {
    const y = e.homeY;
    if (!w.on) {
      // 画面の端の矢印と、床の帯：こちらから来る
      const k = Math.min(1, w.t / w.tell), x = world.camX + (w.dir > 0 ? 46 : world.viewW - 46);
      g.save();
      g.globalAlpha = 0.65 + Math.sin(w.t * 24) * 0.3;
      g.fillStyle = '#ff5a86'; g.strokeStyle = '#ffffff'; g.lineWidth = 4;
      for (let i = 0; i < 3; i += 1) { const ax = x + w.dir * (i * 30 + k * 16); g.beginPath(); g.moveTo(ax - w.dir * 12, y - 92); g.lineTo(ax + w.dir * 16, y - 58); g.lineTo(ax - w.dir * 12, y - 24); g.closePath(); g.fill(); g.stroke(); }
      g.globalAlpha = 0.16 + 0.16 * k; g.fillRect(world.camX - 40, y - 8, world.viewW + 80, 8);
      g.restore();
      return;
    }
    g.save(); g.translate(w.x, y); g.scale(w.dir, 1);
    const H = TIDE.h + 12 + Math.sin(w.t * 14) * 5;
    const gr = g.createLinearGradient(0, -H, 0, 0);
    gr.addColorStop(0, 'rgba(255,214,234,0.96)'); gr.addColorStop(0.35, 'rgba(206,150,240,0.9)'); gr.addColorStop(1, 'rgba(120,96,220,0.85)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(-210, 0); g.quadraticCurveTo(-90, -H * 0.35, -30, -H * 0.92); g.quadraticCurveTo(6, -H * 1.12, 50, -H * 0.82); g.quadraticCurveTo(26, -H * 0.72, 30, -H * 0.42); g.quadraticCurveTo(36, -H * 0.12, 56, 0); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4; g.beginPath(); g.moveTo(-110, -H * 0.42); g.quadraticCurveTo(-60, -H * 0.66, -28, -H * 0.92); g.quadraticCurveTo(6, -H * 1.12, 50, -H * 0.82); g.stroke();
    // 波の中の「うちの子」の目
    g.fillStyle = '#2a1840'; for (const [ex, ey] of [[-18, 0.5], [2, 0.5], [-92, 0.2], [-78, 0.2]]) { g.beginPath(); g.ellipse(ex, -H * ey, 4, 6, 0, 0, TAU); g.fill(); }
    g.restore();
  }
  e.drawSelf = (g) => {
    const sc = playerScale(R.sheet, C, R.frame);
    // 床のぬるぬるの予告
    for (const z of R.slicks) {
      const left = z.on ? z.tell + SLICK.sec - z.t : 0;
      if (z.on && left > 1.4) continue;
      const a = z.on ? 0.25 + Math.sin(z.t * 18) * 0.2 : 0.25 + 0.35 * Math.min(1, z.t / z.tell);
      g.save(); g.fillStyle = `rgba(200,130,255,${Math.max(0, a)})`;
      for (const tx of z.cols) g.fillRect(tx * TILE, z.ty * TILE - 10, TILE, 16);
      g.restore();
    }
    // 子分の予告
    for (const q of R.spawns) {
      const k = Math.min(1, q.t / q.dur);
      g.save(); g.fillStyle = `rgba(160,91,224,${0.3 + k * 0.4})`; g.beginPath(); g.ellipse(q.x, q.y, 20 + k * 26, 5 + k * 5, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.stroke(); g.restore();
    }
    // 飛び出す所の輪と水柱
    for (const m of R.marks) {
      g.save();
      if (!m.hit) {
        const k = Math.min(1, m.t / m.dur);
        g.fillStyle = `rgba(255,90,130,${0.2 + k * 0.35})`; g.beginPath(); g.ellipse(m.x, m.y, m.w, 15, 0, 0, TAU); g.fill();
        g.strokeStyle = `rgba(255,255,255,${0.5 + k * 0.5})`; g.lineWidth = 3; g.beginPath(); g.ellipse(m.x, m.y, m.w * (1.4 - k * 0.4), 15 * (1.4 - k * 0.4), 0, 0, TAU); g.stroke();
        const cg = g.createLinearGradient(0, m.y - DIVE_H, 0, m.y); cg.addColorStop(0, 'rgba(255,120,160,0)'); cg.addColorStop(1, `rgba(255,120,160,${0.08 + k * 0.2})`);
        g.fillStyle = cg; g.fillRect(m.x - m.w, m.y - DIVE_H, m.w * 2, DIVE_H);
      } else {
        const k = (m.t - m.dur) / 0.45, h = DIVE_H * Math.min(1, k * 5 + 0.3) * (1 - Math.max(0, k - 0.4));
        g.globalAlpha = Math.max(0, 1 - k);
        const cg = g.createLinearGradient(0, m.y - h, 0, m.y); cg.addColorStop(0, 'rgba(255,240,250,0.95)'); cg.addColorStop(0.4, 'rgba(159,216,255,0.85)'); cg.addColorStop(1, 'rgba(150,120,240,0.8)');
        g.fillStyle = cg; g.beginPath(); g.moveTo(m.x - m.w, m.y); g.quadraticCurveTo(m.x - m.w * 0.55, m.y - h * 0.5, m.x - m.w * 0.8, m.y - h); g.quadraticCurveTo(m.x, m.y - h * 1.16, m.x + m.w * 0.8, m.y - h); g.quadraticCurveTo(m.x + m.w * 0.55, m.y - h * 0.5, m.x + m.w, m.y); g.fill();
      }
      g.restore();
    }
    for (const w of R.tides) drawTide(g, w);
    // なぎ払いの届く所（床が赤くなる）と、水のすじ
    if (R.act === 'sweep' && !e.dead) {
      const x0 = e.facing > 0 ? e.x - 24 : e.x - SWEEP_R;
      if (R.t < R.o.tell) {
        const k = R.t / R.o.tell;
        g.save(); g.fillStyle = `rgba(255,80,120,${0.16 + k * 0.3})`; g.fillRect(x0, e.y - SWEEP_H, SWEEP_R + 24, SWEEP_H);
        g.fillStyle = `rgba(255,120,150,${0.6 + k * 0.4})`; g.fillRect(x0, e.y - 6, (SWEEP_R + 24), 6); g.restore();
      } else if (R.t < R.o.tell + 0.23) {
        const k = (R.t - R.o.tell) / 0.23;
        g.save(); g.globalAlpha = 1 - k * 0.8; g.translate(e.x, e.y); g.scale(e.facing, 1);
        const cg = g.createLinearGradient(20, 0, SWEEP_R, 0); cg.addColorStop(0, 'rgba(255,179,209,0)'); cg.addColorStop(0.6, 'rgba(191,230,255,0.9)'); cg.addColorStop(1, '#ffffff');
        g.fillStyle = cg; g.beginPath(); g.moveTo(20, -30); g.quadraticCurveTo(SWEEP_R * 0.8, -SWEEP_H, SWEEP_R + 6, -22); g.quadraticCurveTo(SWEEP_R * 0.7, -6, 20, -10); g.fill(); g.restore();
      }
    }
    // 段階が進むほど、体の光が強くなる
    if (R.phase > 1 && !e.dead && R.sink < 1) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const r = (R.phase === 3 ? 170 : 140) + Math.sin(e.animT * 6) * 12, cy = e.y - 100 * K;
      const gr = g.createRadialGradient(e.x, cy, 10, e.x, cy, r);
      gr.addColorStop(0, `rgba(${C.rgb},${R.phase === 3 ? 0.3 : 0.18})`); gr.addColorStop(1, `rgba(${C.rgb},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(e.x, cy, r, 0, TAU); g.fill();
      g.restore();
    }
    // 大技のため・再生：止めるまでの残り
    if (R.act === 'ult' || R.act === 'regen') {
      const ult = R.act === 'ult', cy = e.y - 110 * K;
      if (ult) {
        const k = Math.min(1, R.t / R.o.dur);
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${C.rgb},0.9)`; g.lineWidth = 8;
        g.beginPath(); g.arc(e.x, cy, 300 - 230 * k, 0, TAU); g.stroke(); g.restore();
      }
      const bw = 150, bx = e.x - bw / 2, y = e.y - C.standH - 34, v = ult ? R.ultDmg / (e.maxHp * ULT_STOP) : R.regenDmg / (e.maxHp * REGEN_STOP);
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(bx - 2, y - 2, bw + 4, 14);
      g.fillStyle = '#ffd84a'; g.fillRect(bx, y, bw * Math.min(1, v), 10);
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(bx - 2, y - 2, bw + 4, 14);
    }
    // もぐっている間：床の水たまり
    if (R.sink > 0) {
      const w = 60 + Math.sin(e.animT * 12) * 6;
      g.save(); g.fillStyle = 'rgba(150,110,235,0.75)'; g.beginPath(); g.ellipse(e.x, e.y, w, 10, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,214,234,0.95)'; g.lineWidth = 3; g.stroke(); g.restore();
    }
    if (R.sink < 1) {
      g.save();
      if (R.sink > 0) { g.beginPath(); g.rect(e.x - 220, e.y - 400, 440, 402); g.clip(); }
      g.translate(e.x, e.y); g.scale(1 / e.squash, e.squash); g.translate(-e.x, -e.y);
      const jitter = (e.flash > 0 ? (Math.random() - 0.5) * 8 : 0) + (e.jx || 0), y = e.y + 2 + R.sink * 130;
      const ok = drawFrame(g, C.key + R.sheet, R.frame, e.x + jitter, y, sc, e.facing < 0);
      if (ok && e.flash > 0) { g.globalCompositeOperation = 'lighter'; drawFrame(g, C.key + R.sheet, R.frame, e.x + jitter, y, sc, e.facing < 0, 0.7); }
      if (!ok) { g.fillStyle = e.flash > 0 ? '#fff' : e.def.color; g.beginPath(); g.roundRect(e.x - e.w / 2, e.y - e.h, e.w, e.h, 14); g.fill(); }
      g.restore();
    }
    if (e.dead || R.sink >= 1) return;
    // 頭の上の印
    if (e.awake) {
      const hy = e.y - C.standH - 26 + Math.sin(e.animT * 4) * 3;
      g.fillStyle = R.phase === 3 ? '#ff5a86' : (R.phase === 2 ? '#ff9fc6' : '#ffe6f1');
      g.beginPath(); g.moveTo(e.x - 9, hy); g.lineTo(e.x + 9, hy); g.lineTo(e.x, hy + 12); g.fill();
    }
    if (e.state === 'dizzy') for (let i = 0; i < 3; i += 1) { const a = e.animT * 5 + i * 2.1; g.fillStyle = i % 2 ? '#ffd84a' : '#bfe6ff'; g.beginPath(); g.arc(e.x + Math.cos(a) * 34, e.y - C.standH + 6 + Math.sin(a) * 8, 7, 0, TAU); g.fill(); }
  };
}
