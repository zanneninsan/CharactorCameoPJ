// ライバル（夜桜はなび）：スペシャルステージ「対戦！」の相手。自機のはなびと同じ体・同じ技表で動く。
// エリセ・ヴーガ（rival.js）は、近づいて蹴りと光刃で押す。はなびは、間合いを取って、カードと花火で場を埋める。
// 名前・動き・数値・文言は、すべてゲームの中だけの仮（キャラの設定には足していない）。
//
// 手の内：
//   1. カード：2〜4枚を続けて投げる。高い札（まっすぐ飛ぶ。しゃがんでくぐる）と、低い札（跳ぶ）がある。打撃や弾でたたき落とせる。
//      跳んでいる相手・足場の上の相手には、体をねらって投げる（ダッシュですり抜ける）。
//   2. ファイブカード：扇の形に5枚。届く所で止まって、手もとへ戻ってくる（戻りは後ろから来る）。金の輪のカードは、たたき落とせない。
//      投げる前に、飛ぶ向きと届く所までの赤い線が出る。届かない所まで離れるか、ダッシュですり抜ける。
//   3. 打ち上げ花火：ねらった所の地面に輪が出て、花火玉が上がる。開いたあと、しばらく火の粉が降りつづける（しだれ花火）。輪の外へ出て、火の粉の下に長居しない。
//   4. ドロー：札を1枚引いて、しばらく強くなる（はやて＝足と手が速い／れんしゃ＝カードが3方向／まもり＝傷が半分で、ひるまない）。たたけば止まる。
//   5. 近づかれたら：下がる・跳びこえる・すり抜ける。逃げきれないときだけ、蹴りで押し返す。ガードはしない。
// 人らしく見せる仕組み（少し前の姿を見ている・スタミナ・ゲージ・よけの回数・こちらの癖・同じ手を続けにくい・受け身）は、rival.js と同じ考え方。
// 体力が半分を切ると覚醒（phase 2）：カードが増え、花火が2発になり、火の粉が長く残る。押しこまれると、かんしゃく玉で押しのける（傷は無い）。
// 体力が4分の1を切ると、奥義「夜桜スターマイン」をためる。ためている間にたたいて止めれば、長いすきができる。
// 止められなければ、画面を6つに分けた列のうち4つへ、続けて3回、花火が落ちる（地面の輪が予告。輪の無い列へ動く）。
import { drawFrame, assets } from './assets.js';
import { TILE } from './level.js';
import { charById, charStats, BASE_STAND_H } from './characters.js';
import { buildMoves } from './player.js';
import { playerScale } from './player-look.js';
import { drawCard } from './fx.js';
import { DISP } from './fonts.js';

const RUN = 380, ACC_G = 4200, ACC_A = 2600, GRAV = 2700, JUMP = 930, MAXFALL = 1300;
const RUN_CYCLE = 200;
const TAU = Math.PI * 2;
const MELEE = new Set(['a1', 'a2', 'a3', 'a4', 'up', 'air', 'dup', 'adup', 'akick', 'dive']);
// 技ごとの、もとの傷（受ける傷は、難しさなどを掛けて play/combat.js が決める）
const DMG = { a1: 13, a2: 13, a3: 16, a4: 22, up: 15, dup: 15, air: 13, adup: 13 };
const DMG_CARD = 8, DMG_FAN = 18, DMG_FAN_BACK = 12, DMG_BLAST = 24, DMG_EMBER = 4, DMG_STAR = 26;
// 奥義を止めるのに要る傷（体力の上限に対する割合）
const ULT_STOP = 0.03;
// 難しさごとの腕前（見てからの速さ・よけやすさに掛かる）
const SKILL = { easy: 0.6, normal: 0.8, hard: 1, lunatic: 1.12 };
// ひるまない行動（技の最中は別に見る）
const ARMOR = new Set(['intro', 'awaken', 'ult', 'ultfire', 'burst', 'dizzy', 'dash', 'fire', 'victory', 'ukemi']);
// 見てから応じられる行動
const OPEN = new Set(['idle', 'space', 'breath']);
// ファイブカード：速さ、止まるまでの秒、広がり（ラジアン）
const FAN_V = 700, FAN_RET = 0.7, FAN_SPREAD = 0.95;
const FAN_REACH = FAN_V * FAN_RET;
// 花火：輪の半分の幅、合図の秒、火の粉の残る秒（覚醒前・後）
const FW_W = 150, FW_TELL = 0.95, FW_RAIN = [3.5, 5];
// スターマイン：列の数、1回に落ちる列の数、回数、合図の秒、間隔
const STAR_LANES = 6, STAR_HIT = 4, STAR_WAVES = 3, STAR_TELL = 0.85, STAR_GAP = 1.0;
// 引く札（効果の秒数は、覚醒前・後）
const DRAWS = {
  hayate: { name: 'はやての札', color: '#ff9fd6', label: 'はやて' },
  rensha: { name: 'れんしゃの札', color: '#ffd84a', label: 'れんしゃ' },
  mamori: { name: 'まもりの札', color: '#9fe8c8', label: 'まもり' },
};
const DRAW_SEC = [9, 11];

export function setupHanabiRival(e, world) {
  const C = charById(e.def.char);
  // 相手の絵は、ふだんは うでだめしの画面で先に読む。読む前にここへ来たときは、ここから読みはじめる（読めるまでは姿が見えないだけで、止まらない）。
  if (!assets.charReady(C.key)) assets.loadChar(C.key);
  const S = charStats(C);
  const MV = buildMoves(C, S);
  const K = C.standH / BASE_STAND_H;
  const fx = world.fx, audio = world.app.audio;
  const SK = SKILL[world.diff.id] || 0.8;
  const QK = Math.min(1.1, SK + 0.15); // 合図の長さを割る値（難しいほど、合図が短い）
  const RUN_C = RUN * S.run, JUMP_C = JUMP * S.jump;
  // 動ける範囲（広間の左端〜右端）
  const [aw0, aw1] = e.def.arena || [18, 5];
  const L = e.homeX - aw0 * TILE, RB = Math.min(e.homeX + aw1 * TILE, world.level.w * TILE - TILE * 1.6);
  const REACH = 170 * K * S.reach; // 蹴りの届く距離のめやす
  const col1 = C.fx.shot1Color, col2 = C.fx.shot2Color, body = C.fx.cardColor || col1;

  e.char = C; e.k = K; e.fk = K * S.reach; e.stats = S;
  e.fly = true;      // 重力は、このファイルで持つ（ダッシュの間は切るため）
  e.inv = 0.1; e.invAll = true; // よけ・登場前・演出の間の無敵（enemies.js の takeHit が見る。invAll：必殺技でも抜けない）
  e.dmgMul = 1;      // 受ける傷の倍率（「まもりの札」の間は半分。enemies.js の takeHit が見る）
  e.facing = -1;
  const R = e.rv = {
    act: 'wait', t: 0, o: {}, sheet: 'p-move', frame: 0, phase: 1, time: 0,
    sta: 100, gauge: 70, dodge: 2, dodgeT: 0, pressure: 0, pressT: 0, burstCd: 4,
    think: 0.5, hist: [], habit: { shot: 0, air: 0, melee: 0 }, last: [], cd: {}, far: 0,
    drawLeft: 3, buff: null, ultDone: false, ultDmg: 0, marks: [], zones: [], chain: [], landed: false,
    move: null, moveId: '', moveT: 0, fxDone: false, lunged: false, nograv: false,
    runD: 0, hopAt: -9, lastMv: '', mvAt: 0, seenMv: -1, seenWhiff: -1, seenAir: false, ghostT: 0, rects: [],
    hitT: 9, down: false, comboN: 0, comboT: 0, punish: false, closeT: 0, lim: 4, lastSafe: -1,
  };
  let DT = 0;
  let s = null; // 少し前に見た自機の姿

  const P = () => world.player;
  const p2 = () => R.phase === 2;
  const has = (id) => !!R.buff && R.buff.id === id;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const go = (act, o = {}) => {
    if (R.act === 'dash') { R.nograv = false; if (e.state === 'dash') e.state = 'idle'; }
    R.act = act; R.t = 0; R.o = o;
  };
  const face = (x) => { e.facing = x < e.x ? -1 : 1; };
  const sampleAt = (t) => { const h = R.hist; for (let i = h.length - 1; i >= 0; i -= 1) if (h[i].t <= t) return h[i]; return h[0]; };
  const cornered = () => (e.x < L + 170 && s.x > e.x) || (e.x > RB - 170 && s.x < e.x);
  const callout = (text, color = '#fff0f6') => fx.text(e.x, e.y - e.h - 60, text, { size: 26, color, life: 1.1, vy: -30 });
  const keep = () => (p2() ? 480 : 450); // 保ちたい間合い（ファイブカードが届く、少し内側）

  // 横の速さを、ねらいの速さへ寄せる（広間の外へは出ない）
  function steer(want) {
    if ((want < 0 && e.x < L) || (want > 0 && e.x > RB)) want = 0;
    const acc = (e.onGround ? ACC_G : ACC_A) * DT;
    if (e.vx < want) e.vx = Math.min(want, e.vx + acc); else if (e.vx > want) e.vx = Math.max(want, e.vx - acc);
  }
  // 小さく後ろへ跳ぶ（相手のほうを向いたまま下がる）。続けては出さない。
  function backhop(dx, far = false) {
    if (!e.onGround || cornered() || R.time - R.hopAt < 0.5) return false;
    R.hopAt = R.time; e.vy = far ? -430 : -360; e.vx = -Math.sign(dx) * (far ? 420 : 330) * (has('hayate') ? 1.2 : 1); e.onGround = false;
    return true;
  }
  function jump(v = JUMP_C) { e.vy = -v; e.onGround = false; e.squash = 1.16; audio.sfx('jump', { vol: 0.5 }); }

  // ---- 蹴り（自機と同じ技表） ----
  function startMove(id) {
    const m = MV[id];
    R.move = m; R.moveId = id; R.moveT = 0; R.fxDone = false; R.lunged = false;
    if (m.sfx) audio.sfx(m.sfx, { vol: 0.8 });
    if (m.lunge && m.lungeAt == null && e.onGround) { e.vx = e.facing * m.lunge; R.lunged = true; }
    R.sta -= id === 'a4' ? 13 : 8;
  }
  function endMove() { if (R.moveId) R.lastId = R.moveId; R.move = null; R.moveId = ''; R.nograv = false; }
  // 自機の弾を、蹴りでたたき落とす
  function swat(r) {
    for (const sh of world.shots) {
      if (sh.dead || sh.x < r.x - sh.r || sh.x > r.x + r.w + sh.r || sh.y < r.y - sh.r || sh.y > r.y + r.h + sh.r) continue;
      sh.dead = true; fx.spark(sh.x, sh.y, C.color, 8); audio.sfx('guard', { vol: 0.5 });
    }
  }
  // 技を1コマ進める。終わったら true。
  function stepMove() {
    const m = R.move;
    R.moveT += DT;
    if (m.lungeAt != null && !R.lunged && R.moveT >= m.lungeAt) { R.lunged = true; if (e.onGround) e.vx = e.facing * m.lunge; }
    if (m.fx && !R.fxDone && R.moveT >= (m.fxAt || 0)) { R.fxDone = true; m.fx(e, fx); }
    R.nograv = !!m.fixed;
    if (e.onGround && !m.air) e.vx *= 0.86 ** (DT * 60);
    let f = m.seq[0];
    for (const q of m.seq) if (R.moveT >= q[0]) f = q;
    R.frame = f[1]; R.sheet = f[2] || m.sheet;
    for (const h of m.hits || []) {
      if (R.moveT < h.t0 || R.moveT > h.t1) continue;
      const b0 = h.box[0] * e.fk, b2 = h.box[2] * e.fk;
      const rect = { x: e.facing > 0 ? e.x + b0 : e.x - b0 - b2, y: e.y + h.box[1] * K, w: b2, h: h.box[3] * K };
      R.rects.push(rect);
      swat(rect);
      if (world.hitPlayer(rect, DMG[R.moveId] || 12, e.x)) {
        R.landed = true; R.gauge = Math.min(300, R.gauge + 18);
        if (h.bounce) { e.vy = -620; e.vx = -e.facing * 120; endMove(); return true; }
      }
    }
    if ((m.air || m.fixed) && e.onGround && R.moveT > 0.05) { endMove(); return true; }
    if (R.moveT >= m.dur) { endMove(); return true; }
    return false;
  }

  // ---- 弾（敵の弾として play/combat.js が動かす。描き方と、戻る動きは、ここで持つ） ----
  // 赤い輪：同じキャラどうしでも、相手のカードと分かるように。金の輪：たたき落とせないカード（ファイブカード）。
  function drawShot(g, q) {
    g.save(); g.translate(q.x, q.y);
    g.save(); g.rotate(Math.atan2(q.vy, q.vx)); g.globalCompositeOperation = 'lighter';
    g.fillStyle = `${q.col}66`; g.beginPath(); g.moveTo(-4, -9); g.lineTo(-q.size * 1.5, 0); g.lineTo(-4, 9); g.closePath(); g.fill();
    g.restore();
    if (q.fan) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(0, 0, 2, 0, 0, q.size * 0.9);
      gr.addColorStop(0, 'rgba(255,240,180,0.55)'); gr.addColorStop(1, 'rgba(255,216,74,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, q.size * 0.9, 0, TAU); g.fill();
      g.restore();
    }
    g.strokeStyle = q.fan ? 'rgba(255,216,74,0.95)' : 'rgba(255,70,110,0.9)'; g.lineWidth = q.fan ? 3.5 : 2.5;
    g.beginPath(); g.arc(0, 0, q.size * 0.62, 0, TAU); g.stroke();
    drawCard(g, 0, 0, q.size, q.body, q.t * q.spin);
    g.restore();
  }
  function drawEmber(g, q) {
    g.save(); g.globalCompositeOperation = 'lighter';
    const a = Math.min(1, q.life / 0.3);
    const gr = g.createRadialGradient(q.x, q.y, 1, q.x, q.y, 17);
    gr.addColorStop(0, `rgba(255,255,255,${0.95 * a})`); gr.addColorStop(0.4, `${q.col}cc`); gr.addColorStop(1, `${q.col}00`);
    g.fillStyle = gr; g.beginPath(); g.arc(q.x, q.y, 17, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,90,120,0.8)'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.05, q.y - q.vy * 0.05); g.stroke();
    g.restore();
  }
  // カード1枚。hip：腰の高さから（低い札）。ang は、前を 0 として、下がプラス。
  function fireCard(ang, speed, hip, aimed = false) {
    const ox = e.x + e.facing * 58 * K, oy = e.y - (hip ? 66 : 132) * K;
    world.fireEnemyShot({ kind: 'card', x: ox, y: oy, vx: e.facing * Math.cos(ang) * speed, vy: Math.sin(ang) * speed, g: 0, r: 15, dmg: DMG_CARD, life: 1.9,
      col: hip ? col2 : col1, body: hip ? '#fffaf0' : body, size: 40, spin: 14 * e.facing, draw: drawShot, cue: hip ? 'jump' : (aimed ? 'dash' : 'duck') });
    fx.ring(ox, oy, { r1: 40, life: 0.14, width: 5, color: C.color });
  }
  // 扇のカード：FAN_RET 秒で止まり、手もとへ戻る。行きは壁で折り返す。自機に当たっても消えない（行きと戻りで、別の当たり）。
  function stepFan(q, dt) {
    if (e.dead) { q.dead = true; return; }
    if (!q.back) {
      if (q.t >= FAN_RET || world.shotBlocked(q.x, q.y)) {
        q.back = true; q.bt = 0; q.dmg = DMG_FAN_BACK; q.vx *= 0.25; q.vy *= 0.25;
        fx.spark(q.x, q.y, col2, 4, 200);
      }
      return;
    }
    const tx = e.x, ty = e.y - 118 * K;
    const d = Math.hypot(tx - q.x, ty - q.y) || 1;
    const v = Math.min(980, Math.hypot(q.vx, q.vy) + 2600 * dt);
    q.bt += dt;
    const k = Math.min(1, dt * (7 + q.bt * 34));
    q.vx += ((tx - q.x) / d * v - q.vx) * k; q.vy += ((ty - q.y) / d * v - q.vy) * k;
    if (d < 46 * K + 30) { q.dead = true; fx.spark(q.x, q.y, '#ffffff', 4, 200); R.gauge = Math.min(300, R.gauge + 4); }
  }
  function fireFan() {
    const ox = e.x + e.facing * 58 * K, oy = e.y - 130 * K;
    const n = R.o.n;
    for (let i = 0; i < n; i += 1) {
      const a = fanAngle(i, n);
      world.fireEnemyShot({ kind: 'fcard', fan: true, x: ox, y: oy, vx: e.facing * Math.cos(a) * FAN_V, vy: Math.sin(a) * FAN_V, g: 0, r: 20, dmg: DMG_FAN, life: 4,
        col: i % 2 ? col2 : col1, body: i % 2 ? '#fffaf0' : body, size: 50, spin: 16 * e.facing, draw: drawShot, step: stepFan, thru: true, keep: true, cue: 'dash' });
    }
    audio.sfx('special_hit', { vol: 0.5 }); audio.sfx('shot', { vol: 0.6 }); fx.shake(6, 0.25);
    fx.ring(ox, oy, { r1: 200, life: 0.3, color: col1, width: 12 });
    fx.cards(ox, oy, 4, body, e.facing, '#fffaf0');
  }
  const fanAngle = (i, n) => (n > 1 ? i / (n - 1) - 0.5 : 0) * FAN_SPREAD * (n > 5 ? 1.25 : 1) - 0.06;

  // ---- 行動の始め方 ----
  // then：よけたあとにすること（'idle'・'throw'＝下がってカード・'string'＝その場で蹴り）
  function backdash(then = 'idle') {
    // 下がる側が壁なら、相手の向こうへすり抜ける
    let dir = Math.sign(e.x - s.x) || -e.facing;
    if ((dir < 0 && e.x < L + 190) || (dir > 0 && e.x > RB - 190)) dir = -dir;
    face(s.x);
    go('dash', { dir, dur: 0.2, then });
    e.inv = 0.26; R.sta -= 10; audio.sfx('dash', { vol: 0.6 });
  }
  // 相手の向こうへ、すり抜ける
  function dashThrough(quick = false) {
    const dir = Math.sign(s.x - e.x) || e.facing;
    e.facing = dir;
    go('dashtell', { dir, then: 'throw', quick });
  }
  function startString(chain, tell) {
    face(s.x);
    R.chain = chain.slice(); R.landed = false;
    go('windup', { tell: tell != null ? tell : (p2() ? 0.2 : 0.3) / QK });
    const m = MV[chain[0]];
    R.sheet = (m.seq[0][2] || m.sheet); R.frame = m.seq[0][1];
    if (R.o.tell > 0.12) fx.ring(e.x + e.facing * 36 * K, e.y - 112 * K, { r0: 54, r1: 8, life: R.o.tell, width: 5, color: '#ffffff' });
  }
  function pokeChain() {
    const r = Math.random();
    if (p2()) return r < 0.45 ? ['a1', 'a2', 'a3', 'a4'] : (r < 0.85 ? ['a1', 'a2', 'a3'] : ['a1', 'a2']);
    return r < 0.2 ? ['a1', 'a2', 'a3', 'a4'] : (r < 0.7 ? ['a1', 'a2', 'a3'] : ['a1', 'a2']);
  }
  // 離れた直後の返し：ゲージがあれば、扇か花火。無ければ、カード。
  function answer(n) {
    const d = Math.abs(s.x - e.x), r = Math.random();
    if (R.gauge >= 100 && !(R.cd.fan > 0) && d > 150 && d < FAN_REACH && r < 0.32) return startFan();
    if (R.gauge >= 100 && !(R.cd.fire > 0) && r < 0.58) return startFire();
    return startThrow(n);
  }
  // カードを続けて投げる
  function startThrow(n) {
    face(s.x);
    const two = p2();
    const cnt = n || (two ? (Math.random() < 0.5 ? 4 : 3) : (Math.random() < 0.5 ? 3 : 2)) + (has('rensha') ? 1 : 0);
    go('throw', { n: cnt, fired: 0, next: (two ? 0.2 : 0.26) / QK, hip: false, at: -1 });
  }
  function startFan() {
    face(s.x); R.gauge -= 100; R.cd.fan = p2() ? 5 : 7; R.sta -= 14;
    go('fan', { tell: (p2() ? 0.5 : 0.68) / QK, n: p2() ? 7 : 5, fired: false });
    audio.sfx('special_start', { vol: 0.7 }); callout(C.cutin.beam.title);
  }
  function startFire() {
    face(s.x); R.gauge -= 100; R.cd.fire = p2() ? 6 : 8; R.sta -= 12;
    go('fire', { cast: false });
    audio.sfx('special_start', { vol: 0.7 }); callout(C.cutin.pillar.title);
  }
  // 花火の予告（地面の輪）。花火玉は、手もとから上がって、輪の上で開く。
  function castFireworks() {
    const p = P();
    const gy = p.onGround ? Math.max(p.y, e.y) : e.y;
    const xs = [p.x + p.vx * 0.4];
    // 覚醒後は、もう1発：自機と自分の間（近づく道）へ
    if (p2()) { const mid = p.x + (e.x - p.x) * 0.45; if (Math.abs(mid - xs[0]) > FW_W * 1.4) xs.push(mid); else xs.push(p.x - (Math.sign(e.x - p.x) || 1) * FW_W * 2); }
    for (const x of xs) {
      R.marks.push({ x: Math.max(L - 200, Math.min(RB + 60, x)), y: gy, t: 0, dur: FW_TELL / QK, w: FW_W, dmg: DMG_BLAST, hit: false, rain: FW_RAIN[p2() ? 1 : 0],
        sx: e.x + e.facing * 30 * K, sy: e.y - 190 * K });
    }
    audio.sfx('shot', { vol: 0.7 });
  }
  function startDraw() {
    R.gauge -= 100; R.drawLeft -= 1; R.cd.draw = 16;
    const ids = Object.keys(DRAWS);
    go('draw', { dur: 1.25, id: ids[Math.floor(Math.random() * ids.length)], shown: false });
    audio.sfx('heal', { vol: 0.6 }); callout(C.cutin.tea.title);
  }
  function setBuff(id) {
    const sec = DRAW_SEC[p2() ? 1 : 0];
    R.buff = { id, t: sec, max: sec };
    e.dmgMul = id === 'mamori' ? 0.5 : 1;
    const b = DRAWS[id];
    fx.text(e.x, e.y - e.h - 84, `${b.name}！`, { size: 30, color: b.color, life: 1.3 });
    fx.ring(e.x, e.y - 100 * K, { r1: 170, life: 0.35, color: b.color, width: 10 });
    audio.sfx('levelup', { vol: 0.45 });
  }
  function endBuff(quiet) {
    if (!R.buff) return;
    if (!quiet) fx.text(e.x, e.y - e.h - 50, `${DRAWS[R.buff.id].name} おわり`, { size: 18, color: '#cfd3dc', life: 0.9 });
    R.buff = null; e.dmgMul = 1;
  }
  function startAwaken() {
    endMove(); R.marks.length = 0; R.chain = [];
    e.state = 'idle'; e.dizzy = 0; e.hitstunAcc = 0; e.noDizzy = true; e.inv = 9; e.vx = 0;
    R.phase = 2;
    go('awaken', { burst: false });
    face(P().x);
    audio.sfx('special_start'); audio.sfx('cheer');
    world.say('awake6', 8);
    world.cutin.play({ kind: 'band', image: `${C.key}cutin-special`, title: '覚醒', bandY: C.cutin.beam.bandY, dur: 1.1 });
  }
  function startUlt() {
    endMove(); R.ultDone = true; R.ultDmg = 0; R.gauge = 0;
    e.noDizzy = true; e.vx = 0; e.inv = 0.35; R.chain = []; R.comboN = 0; R.punish = false;
    face(s.x);
    go('ult', { dur: 3.0 / Math.min(1.15, SK + 0.2) });
    audio.sfx('ultimate', { vol: 0.8 });
    world.msg = { text: '打ち上げる前に、たたいて止めろ！', t: 2.4 };
    world.say('awake6', 5);
    world.cutin.play({ kind: 'full', image: `${C.key}cutin-ultimate`, title: C.cutin.ultimate.title, sub: C.cutin.ultimate.sub, dur: 1.3 });
  }
  // スターマインの1回ぶん：画面を列に分け、そのうち STAR_HIT 列へ花火が落ちる。自機のとなりの列は、どちらかを必ず空ける。
  function castStarWave() {
    const p = P();
    const x0 = world.camX - 40, lw = (world.viewW + 80) / STAR_LANES;
    const pi = Math.max(0, Math.min(STAR_LANES - 1, Math.floor((p.x - x0) / lw)));
    const near = [pi - 1, pi + 1].filter((i) => i >= 0 && i < STAR_LANES && i !== R.lastSafe);
    const safe = new Set([near.length ? near[Math.floor(Math.random() * near.length)] : (pi > 0 ? pi - 1 : pi + 1)]);
    const rest = [];
    for (let i = 0; i < STAR_LANES; i += 1) if (!safe.has(i) && i !== pi) rest.push(i);
    while (safe.size < STAR_LANES - STAR_HIT && rest.length) safe.add(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
    R.lastSafe = [...safe][0];
    for (let i = 0; i < STAR_LANES; i += 1) {
      if (safe.has(i)) continue;
      R.marks.push({ x: x0 + (i + 0.5) * lw, y: e.y, t: 0, dur: STAR_TELL / QK, w: lw / 2 - 10, dmg: DMG_STAR, hit: false, rain: 0, star: true });
    }
    audio.sfx('lamp', { vol: 0.6 });
  }
  // 受け身：連撃を受けつづけたら、後ろへ跳んで仕切り直す。少しの間は当たらない。壁ぎわなら、相手の頭上を越えて入れ替わる。
  function ukemi(adir) {
    let dir = adir || -e.facing;
    if ((dir < 0 && e.x < L + 220) || (dir > 0 && e.x > RB - 220)) dir = -dir;
    R.comboN = 0; R.comboT = 0; R.punish = false; R.pressure = 0; R.chain = [];
    e.inv = 0.7; e.vx = dir * 600; e.vy = -560; e.onGround = false; e.squash = 1.12;
    go('ukemi', { dir });
    face(P().x);
    fx.ring(e.x, e.y - 90 * K, { r1: 120, life: 0.2, width: 8, color: '#ffffff' });
    fx.text(e.x, e.y - e.h - 50, '受け身', { size: 22, color: '#fff0f6' });
    audio.sfx('jump', { vol: 0.6 });
  }
  // かんしゃく玉（覚醒後）：まわりを押しのけるだけ（傷は無い）
  function burst() {
    const p = P();
    R.pressure = 0; R.comboN = 0; R.comboT = 0; R.punish = false; R.burstCd = 6; e.inv = 0.55; e.vx = 0;
    go('burst');
    fx.ring(e.x, e.y - 90 * K, { r1: 300, life: 0.3, width: 18, color: C.color }); fx.shake(8, 0.2);
    fx.firework(e.x, e.y - 100 * K, { r: 240, life: 0.5, n: 14, colors: [col2, col1] });
    fx.text(e.x, e.y - e.h - 50, 'かんしゃく玉！', { size: 24, color: '#ffd84a' });
    audio.sfx('guard'); audio.sfx('explode', { vol: 0.35 });
    if (!p.dead && !p.locked() && Math.abs(p.x - e.x) < 300 && Math.abs(p.y - e.y) < 240) {
      p.vx = (Math.sign(p.x - e.x) || e.facing) * 860; p.vy = -380; p.onGround = false;
    }
    for (const sh of world.shots) if (Math.abs(sh.x - e.x) < 300 && Math.abs(sh.y - (e.y - 90)) < 240) sh.dead = true;
  }
  // 跳ぶ。away：相手から離れる向き／over：相手を跳びこえる／それ以外：その場。空中でカードを投げる。
  function startAir(mode, cards = 1) {
    const dx = s.x - e.x, sg = Math.sign(dx) || e.facing;
    face(s.x);
    let vx = 0;
    if (mode === 'away') vx = -sg * RUN_C * 0.9;
    else if (mode === 'over') vx = Math.max(-RUN_C * 1.35, Math.min(RUN_C * 1.35, (dx + sg * 230) / 0.7));
    go('air', { vx, cards, over: mode === 'over' });
    jump(mode === 'over' ? JUMP_C * 1.06 : JUMP_C);
    R.sta -= 6;
  }

  // 札を引けるか（ドロー）：残りの回数・ゲージ・前の札が切れていること。体力が減ってから使う。
  function canDraw() { return R.drawLeft > 0 && R.gauge >= 100 && !R.buff && e.hp < e.maxHp * 0.85 && !(R.cd.draw > 0); }

  // ---- 次の手を選ぶ ----
  function pick() {
    const d = Math.abs(s.x - e.x), h = R.habit, two = p2();
    if (R.sta < 22) return go('breath', { dur: (two ? 0.8 : 1.25) + rnd(0, 0.45) });
    const corner = cornered(), sp = R.gauge >= 100;
    const w = {
      cards: d > 300 ? 3 : (d > 170 ? 1.2 : 0.15),
      fan: sp && !(R.cd.fan > 0) && d < FAN_REACH + 60 ? (d > 150 ? 3.6 : 1.8) : 0,
      fire: sp && !(R.cd.fire > 0) ? (d > 260 ? 3.0 : 1.8) : 0,
      draw: canDraw() && d > 300 ? 2.4 : 0,
      space: d > keep() + 160 ? 2.2 : (d < keep() - 140 ? 1.3 : 0.7),
      hop: d < 330 && !corner ? 1.6 + h.melee * 0.12 : 0,
      air: d < 480 ? 1.2 : 0.5,
      poke: d < 200 ? (two ? 1.3 : 0.9) : 0,
      cross: corner ? 3.2 : (d < 190 ? 0.4 : 0),
    };
    if (e.y - s.y > 140) { w.air += 1.6; w.cards *= 0.5; w.poke = 0; }            // 足場の上の相手には、跳んで投げる
    if (h.shot > 2.5) { w.air += 0.8; w.fire *= 1.3; }                             // 撃ち合いには、跳んで角度を変える
    if (R.far > 4) { w.space += 1; w.fire *= 1.4; }                                // 離れて待つ相手には、花火を届かせる
    if (P().inv > 0.4 && d < 420) { w.poke = 0; w.fan = 0; w.hop += 1; w.space += 1; } // 倒れて起き上がるまでは、間合いを取り直す
    R.last.forEach((id, i) => { if (w[id]) w[id] *= i === 0 ? 0.45 : 0.75; });      // 同じ手は続けにくい
    let sum = 0;
    for (const k of Object.keys(w)) sum += w[k];
    let r = Math.random() * sum, id = 'space';
    for (const k of Object.keys(w)) { r -= w[k]; if (r <= 0) { id = k; break; } }
    R.last.unshift(id); R.last.length = Math.min(2, R.last.length);
    switch (id) {
      case 'cards': return startThrow();
      case 'fan': return startFan();
      case 'fire': return startFire();
      case 'draw': return startDraw();
      case 'hop': if (!backhop(s.x - e.x, true)) return go('space', { dur: 0.3 }); R.sta -= 4; return go('space', { dur: 0.35 });
      case 'air': return startAir(d < 360 && !corner ? 'away' : 'up', two ? 2 : 1);
      case 'poke': return go('approach', { want: REACH * rnd(0.72, 1.0), chain: pokeChain(), timeout: 0.9 });
      case 'cross':
        if (R.dodge > 0 && d < 200 && Math.random() < 0.5) { R.dodge -= 1; R.dodgeT = 0; return dashThrough(); }
        return startAir(d < 420 ? 'over' : 'up', two ? 2 : 1);
      default: return go('space', { dur: rnd(0.45, 1.0) });
    }
  }

  // ---- 間合いに入られた：見てからでは間に合わないので、先に決める ----
  function closeIn() {
    const p = P();
    if (R.closeT > 0 || !e.onGround || p.dead) return false;
    if (Math.abs(p.x - e.x) > REACH * 1.25 || Math.abs(p.y - e.y) > 150) return false;
    R.closeT = rnd(0.3, 0.55) / SK;
    if (p.inv > 0.35) { backhop(p.x - e.x, true); return false; }
    const two = p2(), r = Math.random();
    const pPoke = (two ? 0.34 : 0.24) * Math.min(1.1, SK + 0.2);
    const pAway = 0.42 * Math.min(1.1, SK + 0.2);
    if (r < pPoke && R.sta > 24) { startString(pokeChain(), (two ? 0.08 : 0.13) / QK); return true; }
    if (r < pPoke + pAway) {
      if (cornered()) { if (R.dodge > 0) { R.dodge -= 1; R.dodgeT = 0; dashThrough(true); } else startAir('over', 1); return true; }
      if (R.dodge > 0 && Math.random() < 0.45) { R.dodge -= 1; R.dodgeT = 0; backdash(Math.random() < 0.6 ? 'throw' : 'idle'); return true; }
      if (Math.random() < 0.4 && R.sta > 20) { startAir('away', 1); return true; }
      backhop(p.x - e.x, true);
    }
    return false; // ためらう
  }

  // ---- 見てから応じる ----
  function reactions() {
    const two = p2(), p = P();
    const d = Math.abs(s.x - e.x);
    // こちらへ向けた打撃：下がる（すり抜ける）か、相打ち覚悟で蹴るか、もらうか
    if (s.mv && MELEE.has(s.mv) && s.mvAt !== R.seenMv) {
      R.seenMv = s.mvAt;
      const toward = Math.sign(e.x - s.x) === s.f || d < 60;
      if (d < 300 && toward && Math.abs(s.y - e.y) < 200) {
        const r = Math.random(), pd = (two ? 0.52 : 0.34) * SK;
        if (R.dodge > 0 && r < pd) { R.dodge -= 1; R.dodgeT = 0; backdash(Math.random() < (two ? 0.7 : 0.5) ? 'throw' : 'idle'); return true; }
        if (r < pd + 0.14 && R.sta > 30) { startString(['a1', 'a2', 'a3'], 0.06); return true; }
        if (r < pd + 0.14 + 0.2 * SK && e.onGround && backhop(s.x - e.x, true)) return true;
      }
    }
    // 跳びこみ：下をくぐって入れ替わるか、蹴り上げて落とす
    if (!s.g && !R.seenAir) {
      const dx = s.x - e.x, ad = Math.abs(dx), up = e.y - s.y;
      if (ad < 300 && up > 50 && (ad < 120 || Math.sign(s.vx) === -Math.sign(dx))) {
        R.seenAir = true;
        const r = Math.random();
        if (r < (two ? 0.4 : 0.26) * SK && R.sta > 20) { startString([ad < 110 ? 'up' : 'dup'], 0.07); return true; }
        if (R.dodge > 0 && r < 0.62 * SK) { R.dodge -= 1; R.dodgeT = 0; if (ad < 200) dashThrough(true); else backdash('throw'); return true; }
      }
    }
    if (s.g) R.seenAir = false;
    // 弾：跳びこすか、蹴りでたたき落とすか、もらうか（見えてから少しの間は動けない）
    for (const sh of world.shots) {
      if (sh.rv || sh.dead) continue;
      const ds = Math.abs(sh.x - e.x);
      if (Math.sign(sh.vx) !== Math.sign(e.x - sh.x) || ds > 470 || sh.y < e.y - e.h - 30 || sh.y > e.y + 10) continue;
      if (sh.rvT == null) sh.rvT = R.time;
      if (R.time - sh.rvT < (two ? 0.1 : 0.15) / SK) continue;
      sh.rv = true;
      const r = Math.random(), ph = (two ? 0.46 : 0.34) * SK;
      if (r < ph && ds > 200 && e.onGround) { startAir('up', two ? 2 : 1); return true; }
      if (r < ph + 0.12 && ds < 270 && R.sta > 20) { startString(['a1'], 0.02); return true; }
    }
    // すきへの差しこみ：ひと休みの最中、空振りのあと
    if (p.state === 'tea' && d < 900 && !(R.cd.punish > 0)) {
      R.cd.punish = 2;
      if (R.gauge >= 100 && !(R.cd.fan > 0) && d < FAN_REACH) { startFan(); return true; }
      if (R.gauge >= 100 && !(R.cd.fire > 0)) { startFire(); return true; }
      startThrow(); return true;
    }
    if (s.mv && MELEE.has(s.mv) && s.mt > 0.2 && R.seenWhiff !== s.mvAt && R.hitT > 0.5 && d > 190 && d < 560) {
      R.seenWhiff = s.mvAt;
      if (Math.random() < (two ? 0.5 : 0.3) * SK && R.sta > 20) { startThrow(2); return true; }
    }
    return false;
  }

  // 技のあとの、すき。whiff：蹴りを空振りしたあと（すきが長く、たたかれると受け身が遅れる）
  function recover(extra = 0, whiff = false) {
    const base = p2() ? rnd(0.14, 0.3) : rnd(0.26, 0.46);
    go('recover', { dur: (base + extra + (whiff ? 0.14 : 0)) * (has('hayate') ? 0.7 : 1), whiff });
  }
  function afterMove() {
    if (!e.onGround) { R.chain = []; go('air', { vx: e.vx, cards: 0 }); return; }
    if (R.chain.length) {
      const near = Math.abs(P().x - e.x) < REACH * 1.5;
      if (R.landed || near || Math.random() < 0.25) {
        if (p2() || Math.random() < 0.5) face(s.x);
        startMove(R.chain.shift()); go('string');
        return;
      }
      R.chain = [];
    }
    // 蹴りを当てきったら、下がって間合いを取り直す（追いかけない）
    if (R.landed && e.onGround && !cornered() && Math.random() < 0.6) { R.landed = false; backhop(P().x - e.x, true); go('space', { dur: 0.3 }); return; }
    recover(0, !R.landed);
  }

  // ---- 1コマ ----
  e.ai = (dt) => {
    DT = dt;
    const p = P(), two = p2();
    R.time += dt; R.t += dt; R.hitT += dt;
    R.rects.length = 0;
    if (e.inv > 0) e.inv -= dt;
    // 戦いが始まる前（まだ気づいていない間）に、遠くから削られないようにする
    if (!e.awake) e.inv = Math.max(e.inv, 0.1);
    e.invAll = !e.awake || R.act === 'intro' || R.act === 'awaken';
    for (const k of Object.keys(R.cd)) if (R.cd[k] > 0) R.cd[k] -= dt;
    if (R.burstCd > 0) R.burstCd -= dt;
    if (R.pressT > 0) { R.pressT -= dt; if (R.pressT <= 0) R.pressure = 0; }
    if (R.comboT > 0) { R.comboT -= dt; if (R.comboT <= 0) { R.comboN = 0; R.punish = false; } }
    if (R.closeT > 0) R.closeT -= dt;
    if (R.buff) { R.buff.t -= dt; if (R.buff.t <= 0) endBuff(false); }
    // 目を回すまでの量は、たたかれていないと少しずつ戻る
    if (e.hitstunAcc > 0 && e.state !== 'dizzy' && R.hitT > 0.8) e.hitstunAcc = Math.max(0, e.hitstunAcc - e.maxHp * 0.04 * dt);
    const maxDodge = two ? 3 : 2;
    if (R.dodge < maxDodge) { R.dodgeT += dt; if (R.dodgeT > (two ? 1.8 : 2.5) / SK) { R.dodge += 1; R.dodgeT = 0; } }
    if (e.awake) R.gauge = Math.min(300, R.gauge + dt * (two ? 11 : 7.5));
    if (OPEN.has(R.act) || R.act === 'recover') R.sta = Math.min(100, R.sta + dt * (R.act === 'breath' ? 46 : (two ? 26 : 20)));
    // こちらの癖
    const decay = Math.exp(-dt / 9);
    R.habit.shot *= decay; R.habit.air *= decay; R.habit.melee *= decay;
    if (!p.onGround && !p.dead) R.habit.air += dt;
    const pm = p.move ? p.move.like || p.moveId : '';
    if (pm !== R.lastMv) {
      if (pm) { R.mvAt = R.time; if (MELEE.has(pm)) R.habit.melee += 1; else if (p.move.fire) R.habit.shot += 1; }
      R.lastMv = pm;
    }
    R.far = Math.abs(p.x - e.x) > 700 ? R.far + dt : 0;
    // 見えている姿（少し前のもの）
    R.hist.push({ t: R.time, x: p.x, y: p.y, vx: p.vx, vy: p.vy, g: p.onGround, mv: pm, mt: p.moveT, mvAt: R.mvAt, f: p.facing });
    while (R.hist.length > 2 && R.hist[1].t < R.time - 0.7) R.hist.shift();
    s = sampleAt(R.time - (two ? 0.16 : 0.24) / SK / (has('hayate') ? 1.2 : 1));

    // 花火の予告と、開く瞬間
    for (const m of R.marks) {
      m.t += dt;
      if (m.t >= m.dur && !m.hit) {
        m.hit = true;
        const top = m.y - m.w * 1.25;
        fx.firework(m.x, top, { r: m.w * 1.75, colors: m.star ? [col2, col1] : [col1, col2] });
        fx.ring(m.x, m.y - 30, { r1: m.w * 1.2, life: 0.3, color: m.star ? col2 : col1, width: 14 });
        audio.sfx('special_hit', { vol: m.star ? 0.3 : 0.4 }); fx.shake(m.star ? 5 : 7, 0.2);
        if (m.rain > 0) R.zones.push({ x: m.x, y: m.y, w: m.w * 1.15, t: m.rain, max: m.rain, tick: 0.25, pop: 1.2 });
      }
      if (m.hit && m.t < m.dur + 0.14) world.hitPlayer({ x: m.x - m.w, y: m.y - 700, w: m.w * 2, h: 760 }, m.dmg, m.x);
    }
    if (R.marks.length) R.marks = R.marks.filter((m) => m.t < m.dur + 0.3);
    // しだれ花火：開いた所の下へ、火の粉が降りつづける
    for (const z of R.zones) {
      z.t -= dt; z.tick -= dt; z.pop -= dt;
      if (z.tick <= 0) {
        z.tick = 0.24;
        world.fireEnemyShot({ kind: 'ember', x: z.x + (Math.random() - 0.5) * z.w * 2, y: z.y - 330 + (Math.random() - 0.5) * 50, vx: (Math.random() - 0.5) * 70, vy: 170, g: 900, r: 13, dmg: DMG_EMBER, life: 1.5,
          col: Math.random() < 0.5 ? col2 : col1, draw: drawEmber });
      }
      if (z.pop <= 0 && z.t > 0.8) {
        z.pop = 1.1 + Math.random() * 0.6;
        fx.firework(z.x + (Math.random() - 0.5) * z.w * 1.4, z.y - 330 + (Math.random() - 0.5) * 80, { r: z.w * (0.5 + Math.random() * 0.3), life: 0.8, n: 14, colors: Math.random() < 0.5 ? [col2, col1] : [col1, '#ffffff'] });
        audio.sfx('shot', { vol: 0.15 });
      }
    }
    if (R.zones.length) R.zones = R.zones.filter((z) => z.t > 0);

    act(dt, p, two);

    // 広間の外へは流れない
    if (e.awake && ((e.x < L - 30 && e.vx < 0) || (e.x > RB + 30 && e.vx > 0))) e.vx = 0;
    // 重力（ダッシュの間は切る）
    if (!R.nograv) e.vy = Math.min(MAXFALL, e.vy + GRAV * dt);
    // 残像（覚醒中の速い動き）
    if (R.phase === 2 && Math.abs(e.vx) > 300 && R.act !== 'dash') {
      R.ghostT -= dt;
      if (R.ghostT <= 0) { R.ghostT = 0.07; fx.ghost(C.key + R.sheet, R.frame, e.x, e.y, playerScale(R.sheet, C, R.frame), e.facing < 0, C.ghost); }
    }
  };

  function autoFrame() {
    if (!e.onGround) { R.sheet = 'p-move'; R.frame = e.vy < 80 ? 2 : 3; return; }
    if (Math.abs(e.vx) > 40) {
      const rs = assets.sheet(`${C.key}p-run`), rn = rs ? rs.n : 6;
      R.runD += Math.abs(e.vx) * DT;
      R.sheet = 'p-run'; R.frame = Math.floor((R.runD / RUN_CYCLE) * rn) % rn;
      return;
    }
    R.runD = 0;
    const idle = assets.sheet(`${C.key}p-idle`);
    if (idle) { R.sheet = 'p-idle'; R.frame = Math.floor(e.animT * 6) % idle.n; } else { R.sheet = 'p-move'; R.frame = Math.floor(e.animT * 1.6) % 2; }
  }
  // カードを投げる絵（上段＝高い札、下段＝低い札）。t は、投げてからの秒数。
  function throwFrame(t, hip) {
    if (!assets.sheet(`${C.key}p-card`)) { R.sheet = 'p-special'; R.frame = 0; return; }
    R.sheet = 'p-card';
    R.frame = (hip ? 4 : 0) + (t < 0 ? 0 : (t < 0.05 ? 1 : (t < 0.14 ? 2 : 3)));
  }

  function act(dt, p, two) {
    // まだ気づいていない
    if (!e.awake) {
      steer(0); autoFrame();
      if (!p.dead && Math.abs(p.x - e.x) < 900 && Math.abs(p.y - e.y) < 500) {
        e.awake = true; e.inv = 1.7; face(p.x);
        go('intro'); world.bossIntro(e); audio.sfx('cheer');
      }
      return;
    }
    // 目を回している（enemies.js がたたかれた量で決める）
    if (e.state === 'dizzy' && R.act !== 'dizzy') { endMove(); R.chain = []; go('dizzy'); }
    // 体力が半分を切ったら、覚醒
    if (R.phase === 1 && e.hp <= e.maxHp * 0.5) { startAwaken(); return; }
    // 体力が4分の1を切ったら、奥義をためる（1回だけ）
    if (R.phase === 2 && !R.ultDone && e.hp <= e.maxHp * 0.25 && !p.dead && e.state !== 'dizzy' && R.act !== 'awaken' && R.act !== 'dash' && e.onGround) { startUlt(); return; }
    // 相手が倒れた
    if (p.dead && R.act !== 'victory' && R.act !== 'awaken' && R.act !== 'dizzy') { endMove(); R.chain = []; e.noDizzy = false; go('victory'); }

    // 蹴りの最中
    if (R.move) {
      if (!stepMove()) return;
      afterMove();
      return;
    }

    const dx = s.x - e.x, d = Math.abs(dx);
    switch (R.act) {
      case 'intro':
        e.vx = 0; R.sheet = 'p-special'; R.frame = 7;
        if (R.t > 1.5) { go('idle'); R.think = 0.4; }
        break;
      case 'victory':
        steer(0);
        if (R.t > 0.35 && e.onGround) { R.sheet = 'p-special'; R.frame = 7; } else autoFrame();
        if (!p.dead) { go('idle'); R.think = 1.2; }
        break;
      case 'dizzy':
        e.vx *= 0.8; R.sheet = 'p-move'; R.frame = 6; e.jx = Math.sin(R.t * 22) * 3;
        e.dizzy -= dt;
        if (e.dizzy <= 0) {
          e.state = 'idle'; e.jx = 0; e.inv = 0.3; e.hitstunAcc = 0;
          if (R.dodge > 0 && Math.random() < 0.6) { R.dodge -= 1; R.dodgeT = 0; backdash('idle'); } else { go('idle'); R.think = 0.25; }
        }
        break;
      case 'flinch':
        e.vx *= 0.8; R.sheet = 'p-move'; R.frame = 6;
        if (R.t > R.o.dur) {
          if (!R.punish && R.dodge > 0 && Math.random() < 0.34 * SK + (two ? 0.2 : 0)) { R.dodge -= 1; R.dodgeT = 0; backdash(two && Math.random() < 0.5 ? 'throw' : 'idle'); }
          else { go('idle'); R.think = rnd(0.05, 0.2); }
        }
        break;
      case 'ukemi':
        steer(R.o.dir * 260); autoFrame();
        if (e.onGround && R.t > 0.12) {
          e.squash = 0.86; audio.sfx('land', { vol: 0.4 }); R.closeT = 0;
          // 受け身で離れられたら、その間に札を引くことがある（追いかけて、たたけば止められる）
          if (canDraw() && d > 300 && Math.random() < 0.5 * SK) startDraw();
          else if (d > 260 && R.sta > 14 && Math.random() < 0.4 * SK) answer(2);
          else { go('idle'); R.think = rnd(0, 0.12); }
        }
        break;
      case 'burst':
        e.vx = 0; R.sheet = 'p-special'; R.frame = 3;
        if (R.t > 0.4) { go('idle'); R.think = rnd(0.1, 0.3); }
        break;
      case 'idle':
        // 考えている間：向き直り、近すぎたら下がる
        if (e.onGround) face(s.x);
        steer(0);
        if (d < 190) backhop(dx);
        autoFrame();
        if (closeIn() || reactions()) break;
        if (R.t > R.think && e.onGround) {
          R.think = (two ? rnd(0.1, 0.3) : rnd(0.2, 0.52)) / SK * (has('hayate') ? 0.6 : 1);
          pick();
        }
        break;
      case 'space': {
        // 間合いの取り直し：保ちたい間合いへ寄る。近ければ、向き合ったまま下がる。
        if (e.onGround) face(s.x);
        const want = keep();
        if (e.onGround) {
          if (d > want + 40) steer(Math.sign(dx) * RUN_C * (has('hayate') ? 1.05 : 0.8));
          else { steer(0); if (d < want - 150) backhop(dx, d < 260); }
        }
        autoFrame();
        if (closeIn() || reactions()) break;
        if (R.t > R.o.dur && e.onGround) { go('idle'); R.think = rnd(0, 0.12); }
        break;
      }
      case 'breath':
        // 息を入れる：下がりぎみに立つ。ここが、攻めどき。
        if (e.onGround) face(s.x);
        steer(0);
        if (d < 240) backhop(dx);
        autoFrame();
        if (e.onGround && Math.abs(e.vx) < 40) e.squash = 1 + Math.sin(R.t * 9) * 0.035;
        if (Math.random() < 0.5 * SK && reactions()) break;
        if (R.t > R.o.dur) { go('idle'); R.think = 0.1; }
        break;
      case 'approach':
        if (e.onGround) face(s.x);
        steer(Math.sign(dx) * RUN_C);
        autoFrame();
        if (reactions()) break;
        if (d <= R.o.want && e.onGround && Math.abs(s.y - e.y) < 150) startString(R.o.chain);
        else if (R.t > R.o.timeout) { go('idle'); R.think = 0.1; }
        break;
      case 'windup':
        e.vx *= 0.8;
        if (R.t >= R.o.tell) { startMove(R.chain.shift()); go('string'); }
        break;
      case 'string':
        afterMove();
        break;
      case 'recover':
        steer(0); autoFrame();
        if (R.t > R.o.dur) { go('idle'); R.think = rnd(0.05, 0.2); }
        break;
      case 'air': {
        // 空中：横へ流れながら、てっぺんの手前からカードを投げる
        steer(R.o.vx);
        autoFrame();
        if (R.o.cards > 0 && e.vy > -220 && !p.dead) {
          R.o.cards -= 1; R.o.at = R.t;
          face(p.x);
          const oy = e.y - 132 * K, ad = Math.max(60, Math.abs(p.x - e.x));
          const ang = Math.max(-0.3, Math.min(1.15, Math.atan2((p.y - 70) - oy, ad))) + rnd(-0.05, 0.05);
          const sp = two ? 680 : 600;
          if (has('rensha')) for (const a of [-0.2, 0, 0.2]) fireCard(ang + a, sp, false, true); else fireCard(ang, sp, false, true);
          audio.sfx('shot', { vol: 0.6 }); R.sta -= 5;
          if (R.o.cards > 0) e.vy = Math.min(e.vy, -120); // 続けて投げる間は、少し浮く
        }
        if (R.o.at != null && R.t - R.o.at < 0.22) throwFrame(R.t - R.o.at, false);
        if (e.onGround && R.t > 0.08) { e.squash = 0.86; audio.sfx('land', { vol: 0.4 }); go('idle'); R.think = rnd(0.05, 0.2); }
        break;
      }
      case 'dashtell':
        e.vx *= 0.7; R.sheet = 'p-move'; R.frame = 4;
        if (R.t > (R.o.quick ? 0.04 : (two ? 0.13 : 0.2))) {
          go('dash', { dir: R.o.dir, dur: 0.24, then: R.o.then });
          e.inv = Math.max(e.inv, 0.28); R.sta -= 8; audio.sfx('dash', { vol: 0.6 });
        }
        break;
      case 'dash':
        R.nograv = true; e.vy = 0; e.vx = R.o.dir * 900; e.state = 'dash';
        if ((R.o.dir < 0 && e.x < L) || (R.o.dir > 0 && e.x > RB)) e.vx = 0;
        R.sheet = 'p-move'; R.frame = 5; e.facing = R.o.dir;
        R.ghostT -= dt;
        if (R.ghostT <= 0) { R.ghostT = 0.035; fx.ghost(`${C.key}p-move`, 5, e.x, e.y, playerScale('p-move', C, 5), e.facing < 0, C.ghost); }
        if (R.t > R.o.dur || e.hitWall) {
          R.nograv = false; e.state = 'idle'; e.vx = R.o.dir * RUN_C * 0.5;
          const then = R.o.then;
          face(P().x);
          if (then === 'throw' && R.sta > 14) answer(two ? 3 : 2);
          else if (then === 'string' && R.sta > 16 && Math.abs(P().x - e.x) < REACH * 1.6) startString(['a1', 'a2', 'a3'], two ? 0.1 : 0.16);
          else { go('idle'); R.think = rnd(0.08, 0.3); }
        }
        break;
      case 'throw': {
        // カード：高い札は、頭の高さをまっすぐ（しゃがんでくぐる）。低い札は、腰の高さをまっすぐ（跳んでよける）。どちらも、たたき落とせる。
        steer(0);
        if (R.t >= R.o.next && R.o.fired < R.o.n) {
          R.o.fired += 1; R.o.next = R.t + (two ? 0.26 : 0.34) * (has('hayate') ? 0.75 : 1);
          face(s.x);
          const hip = s.g && Math.abs(e.y - s.y) < 60 && Math.random() < 0.36;
          R.o.hip = hip; R.o.at = R.t;
          const oy = e.y - 132 * K;
          let ang = 0;
          // 地上で向き合っているときの高い札は、まっすぐ（頭の高さ。しゃがめば必ずくぐれる）。跳んでいる・足場の上の相手は、ねらう。
          const aim = !hip && (!s.g || Math.abs(e.y - s.y) > 100);
          if (aim) ang = Math.max(-0.95, Math.min(0.4, Math.atan2((s.y - 90) - oy, Math.max(60, d)))) + rnd(-0.04, 0.04);
          const sp = two ? 700 : 620;
          // れんしゃの札：高い札が、上へ広がる3枚になる（しゃがめばくぐれる。跳ぶと当たる）
          if (has('rensha') && !hip) for (const a of (aim ? [-0.18, 0, 0.18] : [-0.34, -0.17, 0])) fireCard(ang + a, sp, false, aim); else fireCard(ang, sp, hip, aim);
          audio.sfx('shot', { vol: 0.7 }); R.sta -= 5;
        }
        throwFrame(R.o.at < 0 ? -1 : R.t - R.o.at, R.o.hip);
        if (R.o.fired >= R.o.n && R.t > R.o.next - 0.1) { go('idle'); R.think = rnd(0.12, 0.38); }
        break;
      }
      case 'fan':
        // ファイブカード：構えて（赤い線が、飛ぶ向きと届く所を知らせる）、扇に投げる
        steer(0); R.sheet = 'p-special';
        if (!R.o.fired && R.t < R.o.tell) { R.frame = 2; break; }
        R.frame = 0;
        if (!R.o.fired) { R.o.fired = true; fireFan(); }
        if (R.t > R.o.tell + 0.55) recover(0.25);
        break;
      case 'fire':
        // 打ち上げ花火：地面の輪が予告。輪の外へ動く。
        steer(0); R.sheet = 'p-special'; R.frame = 4;
        if (!R.o.cast && R.t >= 0.25) { R.o.cast = true; castFireworks(); }
        if (R.t > 0.85) recover(0.15);
        break;
      case 'draw':
        // ドロー：札を引く。体力が少し戻り、しばらく強くなる。たたけば止まる。
        steer(0); R.sheet = 'p-special'; R.frame = 6;
        e.hp = Math.min(e.maxHp, e.hp + (e.maxHp * 0.03 * dt) / R.o.dur);
        if (!R.o.shown && R.t > 0.85) { R.o.shown = true; setBuff(R.o.id); }
        if (R.t > R.o.dur) { go('idle'); R.think = 0.2; }
        break;
      case 'awaken':
        e.vx = 0; R.sheet = 'p-special'; R.frame = R.t < 0.5 ? 5 : 3;
        if (!R.o.burst && R.t > 0.5) {
          R.o.burst = true;
          fx.flash('#ffe6ef', 0.7, 0.5); fx.shake(16, 0.7); audio.sfx('explode', { vol: 0.6 }); audio.sfx('gauge_full');
          for (let i = 0; i < 3; i += 1) fx.ring(e.x, e.y - 100 * K, { r1: 260 + i * 160, life: 0.4 + i * 0.12, width: 16, color: i % 2 ? col2 : C.color });
          fx.firework(e.x, e.y - 260 * K, { r: 300, colors: [col1, col2] });
          fx.cards(e.x, e.y - 120 * K, 8, body, 1, '#fffaf0'); fx.cards(e.x, e.y - 120 * K, 8, body, -1, '#fffaf0');
          fx.text(e.x, e.y - e.h - 70, '覚醒！', { size: 40, color: '#fff0f6', life: 1.3 });
          world.clearEnemyShots(null);
          R.zones.length = 0;
          for (const sh of world.shots) sh.dead = true;
          if (!p.dead && !p.locked() && Math.abs(p.x - e.x) < 380 && Math.abs(p.y - e.y) < 260) { p.vx = (Math.sign(p.x - e.x) || e.facing) * 900; p.vy = -420; p.onGround = false; }
        }
        if (R.t > 1.25) {
          e.inv = 0.3; e.noDizzy = false;
          R.sta = 100; R.gauge = Math.max(R.gauge, 200); R.dodge = 3; R.pressure = 0; R.burstCd = 2;
          go('idle'); R.think = 0.25;
        }
        break;
      case 'ult': {
        // 奥義のため。ためている間にたたいて止めると、長く目を回す。
        e.vx = 0; R.sheet = 'p-special'; R.frame = 5;
        if (Math.random() < 0.6) { const a = Math.random() * TAU, r0 = rnd(180, 320); fx.add({ kind: 'card', x: e.x + Math.cos(a) * r0, y: e.y - 110 * K + Math.sin(a) * r0, vx: -Math.cos(a) * r0 * 2.2, vy: -Math.sin(a) * r0 * 2.2, life: 0.4, size: 26, color: Math.random() < 0.5 ? body : '#fffaf0', rot: Math.random() * 6, spin: 8 }); }
        if (R.ultDmg >= e.maxHp * ULT_STOP) {
          e.noDizzy = false; e.state = 'dizzy'; e.dizzy = 3.2; e.hitstunAcc = 0; go('dizzy');
          fx.text(e.x, e.y - e.h - 60, '止めた！', { size: 34, color: '#ffd84a', life: 1.2 }); audio.sfx('guard'); fx.shake(8, 0.3);
          world.msg = null;
          break;
        }
        if (R.t > R.o.dur) {
          go('ultfire', { wave: 0 });
          audio.sfx('explode', { vol: 0.7 });
          fx.flash('#ffffff', 0.7, 0.4); fx.shake(14, 0.6);
          fx.word(640, 330, C.fx.ultimateWord, { h: 250, life: 1.5, color: C.color });
          world.shout(C.fx.shout, C.color);
          world.msg = { text: '地面の輪が無い列へ、動け！', t: 3.2 };
          for (const sh of world.shots) sh.dead = true;
        }
        break;
      }
      case 'ultfire':
        // スターマイン：画面の列へ、続けて花火が落ちる
        e.vx = 0; R.sheet = 'p-special'; R.frame = 3;
        if (R.o.wave < STAR_WAVES && R.t >= 0.3 + R.o.wave * STAR_GAP) { R.o.wave += 1; castStarWave(); }
        if (R.t > 0.3 + (STAR_WAVES - 1) * STAR_GAP + STAR_TELL / QK + 0.5) { e.noDizzy = false; recover(0.7); }
        break;
      default:
        go('idle');
    }
  }

  // たたかれたとき（enemies.js から呼ばれる）
  e.onHit = (dmg, spec, adir) => {
    // 勝手に当たり続ける小さな当たり（おともの弾・降る結晶・舞台）では、ひるまない。ゲージも少しだけ
    if (spec.chip) { R.gauge = Math.min(300, R.gauge + 2); return; }
    R.gauge = Math.min(300, R.gauge + 8);
    R.pressure += 1; R.pressT = 1.3; R.hitT = 0;
    if (R.act === 'ult') { R.ultDmg += dmg; return; }
    if (R.act === 'draw') {
      // 札を見せる前なら、引きそこなう
      if (!R.o.shown) { R.cd.draw = 10; fx.text(e.x, e.y - e.h - 50, '中断！', { size: 26, color: '#ffd84a' }); }
      go('flinch', { dur: 0.3 });
      return;
    }
    // 蹴りの最中・決めた動きの最中・「まもりの札」の間は、ひるまない。構えは、覚醒前だけ、重い一撃で止められる。
    if (R.move || ARMOR.has(R.act) || has('mamori') || ((R.act === 'windup' || R.act === 'fan') && (R.phase === 2 || !spec.heavy)) || e.state === 'dizzy') return;
    // 息を入れている間・カードを投げている間・空振りのあとに受けたら、受け身が遅れる
    if (R.act === 'breath' || R.act === 'throw' || (R.act === 'recover' && R.o.whiff)) R.punish = true;
    if (R.act === 'fan' && !R.o.fired) { fx.text(e.x, e.y - e.h - 50, '中断！', { size: 26, color: '#ffd84a' }); R.cd.fan = 3; }
    // 連撃の数（ゲージを使う必殺技は数えない）
    if (!spec.special) {
      if (R.comboT > 0) R.comboN += 1;
      else { R.comboN = 1; R.lim = (R.phase === 2 ? 3 : 4) + (Math.random() < 0.3 ? 1 : 0); }
      R.comboT = 0.9;
    }
    R.chain = [];
    // 押しこまれたら、仕切り直す：覚醒後は、かんしゃく玉。それ以外は、受け身。
    if (R.comboN >= (R.punish ? R.lim + 2 : R.lim)) {
      if (R.phase === 2 && R.burstCd <= 0) burst(); else ukemi(adir);
      return;
    }
    e.vx = adir * 150;
    go('flinch', { dur: 0.3 });
  };

  // よけている間に攻撃が来た（enemies.js から呼ばれる）
  e.onDodge = (cx, cy) => {
    if ((R.act !== 'dash' && R.act !== 'dashtell') || R.time - (R.dodgeSaid || -9) < 0.5) return;
    R.dodgeSaid = R.time;
    fx.text(cx, cy - 70, 'ひらり', { size: 22, color: '#fff0f6' });
  };

  // 倒れたあと：爆発はしない。ひざをついて、立ち上がる（消えない）。
  e.deadUpdate = (dt) => {
    DT = dt; R.t += dt; R.marks.length = 0; R.zones.length = 0; R.nograv = false; e.inv = 0; e.jx = 0;
    if (!R.down) {
      R.down = true; R.t = 0; endMove(); endBuff(true); e.vx = -e.facing * 220; e.vy = -360; e.onGround = false;
      world.clearEnemyShots(null);
    }
    e.vy = Math.min(MAXFALL, e.vy + GRAV * dt);
    if (e.onGround) e.vx *= 0.84;
    world.moveBody(e, dt);
    R.sheet = 'p-move';
    if (!e.onGround) R.frame = 6;
    else if (R.t < 3.3) R.frame = 7;
    else if (R.t < 3.6) R.frame = 4;
    else R.frame = Math.floor(e.animT * 1.6) % 2;
    if (R.t > 3.5) face(P().x);
    e.deadT -= dt;
    if (e.deadT <= 0) e.gone = true; // ボスとしては終わり（play.js がクリアにする）。姿は残す。
  };

  // 描く
  e.drawSelf = (g) => {
    const sc = playerScale(R.sheet, C, R.frame);
    const two = R.phase === 2 && !e.dead;
    // しだれ花火の下：地面の帯と、うすい光の幕（ここに火の粉が降る）
    for (const z of R.zones) {
      const a = Math.min(1, z.t / 0.6) * Math.min(1, (z.max - z.t) / 0.3);
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createLinearGradient(0, z.y - 330, 0, z.y);
      gr.addColorStop(0, `rgba(${C.rgb},${0.16 * a})`); gr.addColorStop(1, `rgba(${C.rgb},${0.03 * a})`);
      g.fillStyle = gr; g.fillRect(z.x - z.w, z.y - 330, z.w * 2, 330);
      g.fillStyle = `rgba(255,90,120,${(0.3 + Math.sin(R.time * 9) * 0.1) * a})`;
      g.beginPath(); g.ellipse(z.x, z.y - 2, z.w, 9, 0, 0, TAU); g.fill();
      g.restore();
    }
    // 花火の予告：地面の輪、上がっていく花火玉
    for (const m of R.marks) {
      if (m.hit) continue;
      const k = Math.min(1, m.t / m.dur);
      const top = m.y - m.w * 1.25;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,90,120,${0.14 + k * 0.3})`;
      g.beginPath(); g.ellipse(m.x, m.y, m.w, 15, 0, 0, TAU); g.fill();
      g.strokeStyle = `rgba(255,255,255,${0.4 + k * 0.55})`; g.lineWidth = 3;
      g.beginPath(); g.ellipse(m.x, m.y, m.w * (1.35 - k * 0.35), 15 * (1.35 - k * 0.35), 0, 0, TAU); g.stroke();
      g.fillStyle = `rgba(${C.rgb},${0.04 + k * 0.1})`; g.fillRect(m.x - m.w, m.y - 700, m.w * 2, 700);
      // 花火玉：ふつうの花火は手もとから、スターマインは真下から上がる
      const u = 1 - (1 - k) * (1 - k);
      const bx = m.star ? m.x : m.sx + (m.x - m.sx) * k, by = m.star ? m.y - (m.y - top) * u : m.sy + (top - m.sy) * u;
      const gr = g.createRadialGradient(bx, by, 1, bx, by, 20);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.4, 'rgba(255,233,160,0.8)'); gr.addColorStop(1, 'rgba(255,183,213,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(bx, by, 20, 0, TAU); g.fill();
      g.restore();
    }
    // ファイブカードの、ねらいの線（飛ぶ向きと、届く所まで）
    if (R.act === 'fan' && !R.o.fired && !e.dead) {
      const ox = e.x + e.facing * 58 * K, oy = e.y - 130 * K;
      g.save();
      g.strokeStyle = `rgba(255,96,96,${0.55 + Math.sin(R.t * 26) * 0.25})`; g.lineWidth = 4; g.setLineDash([18, 12]); g.lineDashOffset = -R.t * 160;
      for (let i = 0; i < R.o.n; i += 1) {
        const a = fanAngle(i, R.o.n);
        g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + e.facing * Math.cos(a) * FAN_REACH, oy + Math.sin(a) * FAN_REACH); g.stroke();
      }
      g.restore();
    }
    // 覚醒の光
    if (two) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const r = 150 + Math.sin(e.animT * 6) * 12, cy = e.y - 100 * K;
      const gr = g.createRadialGradient(e.x, cy, 10, e.x, cy, r);
      gr.addColorStop(0, `rgba(${C.rgb},0.34)`); gr.addColorStop(1, `rgba(${C.rgb},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(e.x, cy, r, 0, TAU); g.fill();
      g.restore();
    }
    // まもりの札：体のまわりの、うすい光の輪
    if (has('mamori') && !e.dead) {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(159,232,200,${0.6 + Math.sin(R.time * 7) * 0.2})`; g.lineWidth = 4;
      g.beginPath(); g.ellipse(e.x, e.y - 86 * K, 62 * K, 104 * K, 0, 0, TAU); g.stroke();
      g.restore();
    }
    // 奥義のため：縮む輪と、止めるまでの残り
    if (R.act === 'ult') {
      const k = Math.min(1, R.t / R.o.dur), cy = e.y - 110 * K;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(${C.rgb},0.9)`; g.lineWidth = 8;
      g.beginPath(); g.arc(e.x, cy, 300 - 230 * k, 0, TAU); g.stroke();
      g.restore();
      const bw = 150, bx = e.x - bw / 2, by = e.y - C.standH - 34;
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(bx - 2, by - 2, bw + 4, 14);
      g.fillStyle = '#ffd84a'; g.fillRect(bx, by, bw * Math.min(1, R.ultDmg / (e.maxHp * ULT_STOP)), 10);
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(bx - 2, by - 2, bw + 4, 14);
    }
    g.save();
    g.translate(e.x, e.y); g.scale(1 / e.squash, e.squash); g.translate(-e.x, -e.y);
    if (e.inv > 0 && (R.act === 'dash' || R.act === 'dashtell' || R.act === 'ukemi')) g.globalAlpha = 0.75;
    const jitter = (e.flash > 0 ? (Math.random() - 0.5) * 8 : 0) + (e.jx || 0);
    const ok = drawFrame(g, C.key + R.sheet, R.frame, e.x + jitter, e.y + 2, sc, e.facing < 0);
    if (ok && e.flash > 0) { g.globalCompositeOperation = 'lighter'; drawFrame(g, C.key + R.sheet, R.frame, e.x + jitter, e.y + 2, sc, e.facing < 0, 0.7); }
    if (!ok) { g.fillStyle = e.flash > 0 ? '#fff' : e.def.color; g.beginPath(); g.roundRect(e.x - e.w / 2, e.y - e.h, e.w, e.h, 14); g.fill(); }
    g.restore();
    if (e.dead) return;
    // ドロー：頭の上で、札がめくれる
    if (R.act === 'draw') {
      const k = Math.min(1, R.t / 0.85), b = DRAWS[R.o.id];
      drawCard(g, e.x, e.y - C.standH - 40 - k * 26, 52, R.o.shown ? b.color : body, R.o.shown ? 0 : R.t * 9);
    }
    // 頭の上の印（同じキャラどうしでも、相手が分かるように）。札の効果の間は、その札と残り時間も出す。
    const hy = e.y - C.standH - 26 + Math.sin(e.animT * 4) * 3; // 体の箱（e.h）は絵より低い。絵の頭の上に出す。
    g.fillStyle = two ? '#ff9fd6' : '#fff0f6';
    g.beginPath(); g.moveTo(e.x - 9, hy); g.lineTo(e.x + 9, hy); g.lineTo(e.x, hy + 12); g.fill();
    if (R.buff && R.act !== 'draw') {
      const b = DRAWS[R.buff.id], blink = R.buff.t < 2 && Math.floor(R.buff.t * 8) % 2 ? 0.4 : 1;
      drawCard(g, e.x - 44, hy - 16, 30, b.color, -0.2, blink);
      g.save(); g.globalAlpha = blink;
      g.font = `800 17px ${DISP}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 5; g.strokeStyle = '#151217'; g.strokeText(b.label, e.x - 26, hy - 15);
      g.fillStyle = b.color; g.fillText(b.label, e.x - 26, hy - 15);
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(e.x - 27, hy - 3, 72, 5);
      g.fillStyle = b.color; g.fillRect(e.x - 27, hy - 3, 72 * Math.max(0, R.buff.t / R.buff.max), 5);
      g.restore();
    }
    if (e.state === 'dizzy') for (let i = 0; i < 3; i += 1) { const a = e.animT * 5 + i * 2.1; drawCard(g, e.x + Math.cos(a) * 34, e.y - C.standH + 6 + Math.sin(a) * 8, 20, i % 2 ? '#ffd84a' : '#fffaf0', a); }
    if (R.act === 'breath') {
      g.fillStyle = 'rgba(190,235,255,0.9)';
      const k = (R.t * 1.4) % 1, sx = e.x - e.facing * 26, sy = e.y - e.h + 6 + k * 26;
      g.globalAlpha = 1 - k;
      g.beginPath(); g.moveTo(sx, sy - 9); g.quadraticCurveTo(sx + 7, sy + 3, sx, sy + 6); g.quadraticCurveTo(sx - 7, sy + 3, sx, sy - 9); g.fill();
      g.globalAlpha = 1;
    }
  };
}
