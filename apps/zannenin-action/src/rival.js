// ライバル：自機と同じ体・同じ技表で動くボス（スペシャルステージのエリセ・ヴーガ）。
// ほかのボスのように「決まった順に技を出す」のではなく、人が操作しているように見える動きを目ざす。数値・文言はすべて仮。
//
// 人らしく見せるための仕組み：
//   1. 見てから動くまでの遅れ：自機の位置や動きは、少し前（0.15〜0.4秒前）の姿で見ている。回りこみや、ためらいに引っかかる。
//   2. 体力とは別の「スタミナ」：技・よけ・弾で減り、動かずにいると戻る。切れると、下がって息を入れる（こちらの攻めどき）。
//   3. 「ゲージ」：時間と、当てた・当てられた回数でたまる。必殺技（声の波・光の柱・ひと休み・奥義）で使う。
//   4. よけの回数：続けてよけられるのは2回（覚醒後は3回）まで。使うと、しばらくして1回ずつ戻る。
//   5. こちらの癖を見る：弾が多い・よく跳ぶ・なぐりに来る・離れて待つ、を数えて、次の手の選び方を変える。
//   6. 同じ手を続けにくい：直前に選んだ手は選ばれにくい。技の出だしには構え（知らせ）がある。空振りすると、すきが長い。
//   7. 守り：こちらの打撃を見て、ガードすることがある（正面だけ。重い一撃で崩れる。後ろからは通る。ガードにもスタミナを使う）。
//   8. 押しこまれたら：連撃を続けて受けると、受け身（後ろへ跳んで、少しの間は当たらない）で仕切り直す。覚醒後は、はね返し（まわりを押しのける。傷は無い）も使う。
//      息を入れている間・連撃を空振りしたあと・決めポーズの間・ガードを崩されたあとは、受け身が遅れる（こちらの攻めどき）。壁ぎわでは、跳びこすか、すり抜ける。
//   9. 連撃を決めたあと、決めポーズをとることがある（すきになる）。
//  10. 間合いに入られたら、見てからでは間に合わないので、先に決める：先に手を出す・ガードを固める・下がる・ためらう。
//      技の出だしの構えは、軽い攻撃ではつぶれない（重い一撃ならつぶせる。覚醒後は、つぶれない）。連打で押しきろうとすると、相打ちになる。
// 体力が半分を切ると覚醒（phase 2）：見てからが速く、よけが増え、連撃が4段になり、光の柱と、すり抜けダッシュからの攻めが加わる。
// 体力が4分の1を切ると、奥義をためる。ためている間にたたいて止めれば、長いすきができる。止められなければ、画面全体に届く。
import { drawFrame, assets } from './assets.js';
import { TILE } from './level.js';
import { charById, charStats, BASE_STAND_H } from './characters.js';
import { buildMoves } from './player.js';
import { playerScale } from './player-look.js';
import { drawNote } from './fx.js';

const RUN = 380, ACC_G = 4200, ACC_A = 2600, GRAV = 2700, JUMP = 930, DJUMP = 820, MAXFALL = 1300;
const RUN_CYCLE = 200;
const MELEE = new Set(['a1', 'a2', 'a3', 'a4', 'up', 'air', 'dup', 'adup', 'akick', 'dive']);
// 技ごとの、もとの傷（受ける傷は、難しさなどを掛けて play/combat.js が決める）
const DMG = { a1: 14, a2: 14, a3: 17, a4: 24, up: 16, dup: 16, air: 14, adup: 14, akick: 18 };
const DMG_NOTE = 10, DMG_SONIC = 22, DMG_PILLAR = 24, DMG_ULT = 32;
// 奥義を止めるのに要る傷（体力の上限に対する割合）
const ULT_STOP = 0.03;
// 難しさごとの腕前（見てからの速さ・よけやすさに掛かる）
const SKILL = { easy: 0.6, normal: 0.8, hard: 1, lunatic: 1.12 };
// ひるまない行動（技の最中は別に見る）
const ARMOR = new Set(['intro', 'awaken', 'ult', 'ultfire', 'burst', 'dizzy', 'dash', 'sonic', 'pillar', 'victory', 'ukemi']);
// 見てから応じられる行動（この間だけ、こちらの動きに反応する）
const OPEN = new Set(['idle', 'foot', 'approach', 'breath']);

export function setupRival(e, world) {
  const C = charById(e.def.char);
  // 相手の絵は、ふだんは うでだめしの画面で先に読む。共有コードなどで、読む前にここへ来たときは、ここから読みはじめる
  // （読めるまでは姿が見えないだけで、止まらない）。
  if (!assets.charReady(C.key)) assets.loadChar(C.key);
  const S = charStats(C);
  const MV = buildMoves(C, S);
  const K = C.standH / BASE_STAND_H;
  const fx = world.fx, audio = world.app.audio;
  const SK = SKILL[world.diff.id] || 0.8;
  const RUN_C = RUN * S.run, JUMP_C = JUMP * S.jump;
  // 動ける範囲（広間の左端〜右端）
  const [aw0, aw1] = e.def.arena || [20, 6];
  const L = e.homeX - aw0 * TILE, RB = Math.min(e.homeX + aw1 * TILE, world.level.w * TILE - TILE * 1.6);
  const REACH = 170 * K * S.reach; // 1段目の届く距離のめやす

  e.char = C; e.k = K; e.fk = K * S.reach; e.stats = S;
  e.fly = true;      // 重力は、このファイルで持つ（ダッシュや飛び蹴りの間は切るため）
  e.inv = 0.1; e.invAll = true; // よけ・登場前・演出の間の無敵（enemies.js の takeHit が見る。invAll：必殺技でも抜けない）
  e.facing = -1;
  const R = e.rv = {
    act: 'wait', t: 0, o: {}, sheet: 'p-move', frame: 0, phase: 1, time: 0,
    sta: 100, gauge: 60, dodge: 2, dodgeT: 0, pressure: 0, pressT: 0, burstCd: 4,
    think: 0.5, hist: [], habit: { shot: 0, air: 0, melee: 0 }, last: [], cd: {}, far: 0,
    teaLeft: 2, ultDone: false, ultDmg: 0, marks: [], chain: [], landed: false,
    move: null, moveId: '', moveT: 0, fxDone: false, lunged: false, nograv: false,
    runD: 0, hopAt: -9, lastMv: '', mvAt: 0, seenMv: -1, seenWhiff: -1, seenAir: false, ghostT: 0, rects: [],
    hitT: 9, landKick: false, down: false, comboN: 0, comboT: 0, punish: false, guardFx: 0, closeT: 0, lim: 4,
  };
  let DT = 0;
  let s = null; // 少し前に見た自機の姿

  const P = () => world.player;
  const p2 = () => R.phase === 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const go = (act, o = {}) => {
    if (R.act === 'dash') { R.nograv = false; if (e.state === 'dash') e.state = 'idle'; }
    if (R.act === 'guard') e.guardFront = false;
    R.act = act; R.t = 0; R.o = o;
  };
  const face = (x) => { e.facing = x < e.x ? -1 : 1; };
  const sampleAt = (t) => { const h = R.hist; for (let i = h.length - 1; i >= 0; i -= 1) if (h[i].t <= t) return h[i]; return h[0]; };
  const cornered = () => (e.x < L + 150 && s.x > e.x) || (e.x > RB - 150 && s.x < e.x);
  const callout = (text) => fx.text(e.x, e.y - e.h - 60, text, { size: 26, color: '#eaffff', life: 1.1, vy: -30 });

  // 横の速さを、ねらいの速さへ寄せる（広間の外へは出ない）
  function steer(want) {
    if ((want < 0 && e.x < L) || (want > 0 && e.x > RB)) want = 0;
    const acc = (e.onGround ? ACC_G : ACC_A) * DT;
    if (e.vx < want) e.vx = Math.min(want, e.vx + acc); else if (e.vx > want) e.vx = Math.max(want, e.vx - acc);
  }
  // 小さく後ろへ跳ぶ（相手のほうを向いたまま下がる）。続けては出さない。
  function backhop(dx) {
    if (!e.onGround || cornered() || R.time - R.hopAt < 0.55) return false;
    R.hopAt = R.time; e.vy = -360; e.vx = -Math.sign(dx) * 330; e.onGround = false;
    return true;
  }
  function jump(v = JUMP_C) { e.vy = -v; e.onGround = false; e.squash = 1.16; audio.sfx('jump', { vol: 0.5 }); }

  // ---- 技（自機と同じ技表） ----
  function startMove(id) {
    const m = MV[id];
    R.move = m; R.moveId = id; R.moveT = 0; R.fxDone = false; R.lunged = false;
    if (m.sfx) audio.sfx(m.sfx, { vol: 0.8 });
    if (m.lunge && m.lungeAt == null && e.onGround) { e.vx = e.facing * m.lunge; R.lunged = true; }
    if (id === 'akick') { e.vx = e.facing * 720; e.vy = 500; }
    R.sta -= id === 'a4' ? 13 : 8;
  }
  function endMove() { if (R.moveId) R.lastId = R.moveId; R.move = null; R.moveId = ''; R.nograv = false; }
  // 自機の弾を、技でたたき落とす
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
        R.landed = true; R.gauge = Math.min(300, R.gauge + 22);
        if (h.bounce) { e.vy = -620; e.vx = -e.facing * 120; endMove(); return true; }
      }
    }
    // 空中の技は、着地で終わる
    if ((m.air || m.fixed) && e.onGround && R.moveT > 0.05) {
      const kick = R.moveId === 'akick';
      endMove();
      if (kick) { audio.sfx('land', { vol: 0.6 }); fx.debris(e.x + e.facing * 30, e.y, '#c9b28a', 5); R.landKick = true; }
      return true;
    }
    if (R.moveT >= m.dur) { endMove(); return true; }
    return false;
  }

  // ---- 弾 ----
  function fireNote(ang, speed, chord) {
    const ox = e.x + e.facing * 64 * K, oy = e.y - 124 * K;
    world.fireEnemyShot({ kind: 'note', x: ox, y: oy, vx: e.facing * Math.cos(ang) * speed, vy: Math.sin(ang) * speed, g: 0, r: 16, dmg: DMG_NOTE, life: 1.9, col: chord ? C.fx.shot2Color : C.fx.shot1Color, variant: chord ? 1 : 0 });
    fx.ring(ox, oy, { r1: 44, life: 0.15, width: 5, color: C.color });
  }

  // ---- 行動の始め方 ----
  function backdash(counter) {
    // 下がる側が壁なら、相手の向こうへすり抜ける
    let dir = Math.sign(e.x - s.x) || -e.facing;
    if ((dir < 0 && e.x < L + 190) || (dir > 0 && e.x > RB - 190)) dir = -dir;
    face(s.x);
    go('dash', { dir, dur: 0.2, then: counter ? 'counter' : 'idle' });
    e.inv = 0.26; R.sta -= 10; audio.sfx('dash', { vol: 0.6 });
  }
  function dashIn(then = 'string') {
    const dir = Math.sign(s.x - e.x) || e.facing;
    e.facing = dir;
    go('dashtell', { dir, then });
  }
  function startString(chain, tell) {
    face(s.x);
    R.chain = chain.slice(); R.landed = false;
    go('windup', { tell: tell != null ? tell : (p2() ? 0.18 : 0.27) / Math.min(1.1, SK + 0.15) });
    const m = MV[chain[0]];
    R.sheet = (m.seq[0][2] || m.sheet); R.frame = m.seq[0][1];
    if (R.o.tell > 0.12) fx.ring(e.x + e.facing * 36 * K, e.y - 112 * K, { r0: 54, r1: 8, life: R.o.tell, width: 5, color: '#ffffff' });
  }
  function pokeChain() {
    const r = Math.random();
    if (p2()) return r < 0.62 ? ['a1', 'a2', 'a3', 'a4'] : (r < 0.85 ? ['a1', 'a2', 'a3'] : ['a1', 'a2', 'dup']);
    return r < 0.3 ? ['a1', 'a2', 'a3', 'a4'] : (r < 0.75 ? ['a1', 'a2', 'a3'] : ['a1', 'a2']);
  }
  function startSonic() {
    face(s.x); R.gauge -= 100; R.cd.sonic = p2() ? 5 : 7; R.sta -= 12;
    go('sonic', { tell: (p2() ? 0.44 : 0.62) / Math.min(1.1, SK + 0.15), n: p2() ? 2 : 1, fired: 0 });
    audio.sfx('special_start', { vol: 0.7 }); callout(C.cutin.beam.title);
  }
  function startPillar() {
    face(s.x); R.gauge -= 100; R.cd.pillar = 6; R.sta -= 12;
    go('pillar', { volleys: e.hp < e.maxHp * 0.25 ? 2 : 1, cast: 0 });
    audio.sfx('special_start', { vol: 0.7 }); callout(C.cutin.pillar.title);
  }
  function castPillars() {
    const p = P();
    const gy = p.onGround ? Math.max(p.y, e.y) : e.y;
    const xs = [p.x, p.x + p.vx * 0.55];
    for (let i = 0; i < 6 && xs.length < (e.hp < e.maxHp * 0.25 ? 5 : 4); i += 1) {
      const x = p.x + rnd(-420, 420);
      if (xs.every((q) => Math.abs(q - x) > 150)) xs.push(x);
    }
    for (const x of xs) R.marks.push({ x: Math.max(L - 200, Math.min(RB + 60, x)), y: gy, t: 0, dur: 0.85 / Math.min(1.1, SK + 0.15), hit: false });
    audio.sfx('lamp', { vol: 0.6 });
  }
  function startTea() {
    R.gauge -= 100; R.teaLeft -= 1; R.cd.tea = 14;
    go('tea', { dur: 1.5 });
    audio.sfx('heal', { vol: 0.7 }); callout(C.cutin.tea.title);
  }
  function startAwaken() {
    endMove(); R.marks.length = 0; R.chain = [];
    e.state = 'idle'; e.dizzy = 0; e.hitstunAcc = 0; e.noDizzy = true; e.inv = 9; e.vx = 0;
    R.phase = 2;
    world.live?.begin(2);
    go('awaken', { burst: false });
    face(P().x);
    audio.sfx('special_start'); audio.sfx('cheer');
    world.say('awake5', 8);
    world.cutin.play({ kind: 'band', image: `${C.key}cutin-special`, title: '覚醒', dur: 1.1 });
  }
  function startUlt() {
    endMove(); R.ultDone = true; R.ultDmg = 0; R.gauge = 0;
    e.noDizzy = true; e.vx = 0; e.inv = 0.35; R.chain = []; R.comboN = 0; R.punish = false;
    face(s.x);
    go('ult', { dur: 3.0 / Math.min(1.15, SK + 0.2) });
    audio.sfx('ultimate', { vol: 0.8 });
    world.msg = { text: '歌いきる前に、たたいて止めろ！', t: 2.4 };
    world.say('awake5', 5);
    if (!world.live) world.cutin.play({ kind: 'full', image: `${C.key}cutin-ultimate`, title: C.cutin.ultimate.title, dur: 1.3 });
  }
  // 受け身：連撃を受けつづけたら、後ろへ跳んで仕切り直す。少しの間は当たらない。壁ぎわなら、相手の頭上を越えて入れ替わる。
  function ukemi(adir) {
    let dir = adir || -e.facing;
    if ((dir < 0 && e.x < L + 220) || (dir > 0 && e.x > RB - 220)) dir = -dir;
    R.comboN = 0; R.comboT = 0; R.punish = false; R.pressure = 0; R.chain = [];
    e.inv = 0.7; e.vx = dir * 560; e.vy = -540; e.onGround = false; e.squash = 1.12;
    go('ukemi', { dir });
    face(P().x);
    fx.ring(e.x, e.y - 90 * K, { r1: 120, life: 0.2, width: 8, color: '#ffffff' });
    fx.text(e.x, e.y - e.h - 50, '受け身', { size: 22, color: '#eaffff' });
    audio.sfx('jump', { vol: 0.6 });
  }
  // ガード：正面からの軽い攻撃をはじく（enemies.js の guardFront）。重い一撃・必殺技・後ろからの攻撃は通る。
  function startGuard() {
    face(P().x);
    go('guard', { n: 0, until: 0.5 });
    e.guardFront = true;
  }
  function burst() {
    const p = P();
    R.pressure = 0; R.comboN = 0; R.comboT = 0; R.punish = false; R.burstCd = p2() ? 5 : 7; e.inv = 0.55; e.vx = 0;
    go('burst');
    fx.ring(e.x, e.y - 90 * K, { r1: 300, life: 0.3, width: 18, color: C.color }); fx.shake(8, 0.2);
    fx.notes(e.x, e.y - 110 * K, 8, C.color, 1); fx.notes(e.x, e.y - 110 * K, 8, C.color, -1);
    audio.sfx('guard'); audio.sfx('swing3', { vol: 0.7 });
    if (!p.dead && !p.locked() && Math.abs(p.x - e.x) < 300 && Math.abs(p.y - e.y) < 240) {
      // 押しのけるだけ（傷は無い）
      p.vx = (Math.sign(p.x - e.x) || e.facing) * 860; p.vy = -380; p.onGround = false;
    }
    for (const sh of world.shots) if (Math.abs(sh.x - e.x) < 300 && Math.abs(sh.y - (e.y - 90)) < 240) sh.dead = true;
  }

  // ---- 次の手を選ぶ ----
  function pick() {
    const d = Math.abs(s.x - e.x), h = R.habit, two = p2();
    if (R.sta < 22) return go('breath', { dur: (two ? 0.7 : 1.15) + rnd(0, 0.45) });
    if (P().inv > 0.4 && d < 420) return go('foot', { dur: rnd(0.3, 0.5), want: rnd(260, 330) });
    const w = {
      poke: d < 230 ? 3 : (d < 460 ? 2.2 : 0.8),
      zone: d > 460 ? 3 : (d > 230 ? 1.3 : 0.15),
      jumpin: (d > 230 && d < 560 ? 1.2 : 0.4) + h.shot * 0.2,
      dashin: (two ? (d > 200 ? 1.6 : 0.7) : (d > 230 ? 0.45 : 0.15)) + h.shot * 0.15,
      foot: 1.1 + h.melee * 0.12,
      retreat: d < 230 ? 0.6 + h.melee * 0.1 : 0.05,
      sonic: R.gauge >= 100 && !(R.cd.sonic > 0) ? (d > 420 ? 2.2 : (d > 230 ? 1.2 : 0.25)) : 0,
      pillar: two && R.gauge >= 100 && !(R.cd.pillar > 0) ? 1.7 : 0,
      tea: R.teaLeft > 0 && R.gauge >= 100 && e.hp < e.maxHp * 0.72 && !(R.cd.tea > 0) && d > 430 ? 2.4 : 0,
    };
    if (s.g && e.y - s.y > 140) { w.poke = 0.2; w.jumpin += 2.5; w.zone += 1; w.dashin *= 0.3; }  // 足場の上の相手には、跳んで届かせる
    if (h.air > 2.2) { w.zone *= 0.6; w.foot += 0.6; }                        // よく跳ぶ相手は、待って落とす
    if (R.far > 3.5) { w.dashin += 1.2; w.sonic *= 1.5; w.jumpin += 0.6; }     // 離れて待つ相手には、こちらから詰める
    if (cornered()) { w.dashin += 2; w.jumpin += 1.5; w.retreat = 0; w.foot *= 0.4; } // 壁ぎわは、入れ替わって逃げる
    R.last.forEach((id, i) => { if (w[id]) w[id] *= i === 0 ? 0.45 : 0.75; });  // 同じ手は続けにくい
    let sum = 0;
    for (const k of Object.keys(w)) sum += w[k];
    let r = Math.random() * sum, id = 'foot';
    for (const k of Object.keys(w)) { r -= w[k]; if (r <= 0) { id = k; break; } }
    R.last.unshift(id); R.last.length = Math.min(2, R.last.length);
    switch (id) {
      case 'poke': return go('approach', { want: REACH * rnd(0.72, 1.0), chain: pokeChain(), timeout: 1.7 });
      case 'zone': face(s.x); return go('shoot', { n: two ? 2 : (Math.random() < 0.5 ? 2 : 1), chord: two && Math.random() < 0.6, fired: 0, next: 0.2 });
      case 'jumpin': return startJumpIn(cornered() || (two && Math.random() < 0.3));
      case 'dashin': return dashIn('string');
      case 'retreat': return backdash(false);
      case 'sonic': return startSonic();
      case 'pillar': return startPillar();
      case 'tea': return startTea();
      default: return go('foot', { dur: rnd(0.45, 1.1), want: rnd(250, 340) });
    }
  }
  function startJumpIn(over) {
    const dx = s.x - e.x;
    face(s.x);
    // 着地が、相手の少し手前（over なら、向こう側）になる速さ
    const land = dx + (over ? Math.sign(dx) * 170 : -Math.sign(dx) * 90);
    go('air', { vx: Math.max(-RUN_C * 1.3, Math.min(RUN_C * 1.3, land / 0.69)), kick: !over && Math.random() < 0.5, atk: true });
    jump();
    R.sta -= 6;
  }

  // ---- 間合いに入られた：見てからでは間に合わないので、先に決める ----
  function closeIn() {
    const p = P();
    if (R.closeT > 0 || !e.onGround || p.dead) return false;
    // 目の前の相手は見えている（間合いは、いまの位置で測る）
    if (Math.abs(p.x - e.x) > REACH * 1.25 || Math.abs(p.y - e.y) > 150) return false;
    R.closeT = rnd(0.3, 0.55) / SK;
    // 相手が倒れて起き上がるまで（当たらない間）は、手を出さずに間合いを取り直す
    if (p.inv > 0.35) { backhop(p.x - e.x); return false; }
    const two = p2(), r = Math.random();
    const pPoke = (two ? 0.46 : 0.36) * Math.min(1.1, SK + 0.2);
    const pGuard = (0.2 + Math.min(0.18, R.habit.melee * 0.03)) * SK;
    if (r < pPoke && R.sta > 24) { startString(pokeChain(), (two ? 0.07 : 0.12) / Math.min(1.1, SK + 0.15)); return true; }
    if (r < pPoke + pGuard && R.sta > 12) { startGuard(); return true; }
    if (r < pPoke + pGuard + 0.16) {
      if (R.dodge > 0 && Math.random() < 0.5) { R.dodge -= 1; R.dodgeT = 0; backdash(Math.random() < 0.5); return true; }
      backhop(p.x - e.x);
    }
    return false; // ためらう
  }

  // ---- 見てから応じる ----
  function reactions() {
    const two = p2(), p = P();
    const d = Math.abs(s.x - e.x);
    // こちらへ向けた打撃：下がる（すり抜ける）か、相打ち覚悟で手を出すか、もらうか
    if (s.mv && MELEE.has(s.mv) && s.mvAt !== R.seenMv) {
      R.seenMv = s.mvAt;
      const toward = Math.sign(e.x - s.x) === s.f || d < 60;
      if (d < 300 && toward && Math.abs(s.y - e.y) < 200) {
        const r = Math.random(), pd = (two ? 0.5 : 0.3) * SK;
        // なぐりに来ることが多い相手ほど、ガードを固める
        const pg = (0.24 + Math.min(0.2, R.habit.melee * 0.03) + (two ? 0.06 : 0)) * SK;
        if (R.dodge > 0 && r < pd) {
          R.dodge -= 1; R.dodgeT = 0;
          if (two && Math.random() < 0.4 && d < 220) { e.inv = 0.3; dashIn('string'); R.o.quick = true; } else backdash(Math.random() < (two ? 0.7 : 0.4));
          return true;
        }
        if (r < pd + pg && R.sta > 12 && e.onGround) { startGuard(); return true; }
        if (r < pd + pg + 0.15 && R.sta > 30) { startString(['a1', 'a2', 'a3'], 0.06); return true; }
      }
    }
    // 跳びこみ：上へ突き上げて落とす
    if (!s.g && !R.seenAir) {
      const dx = s.x - e.x, ad = Math.abs(dx), up = e.y - s.y;
      if (ad < 300 && up > 50 && (ad < 120 || Math.sign(s.vx) === -Math.sign(dx))) {
        R.seenAir = true;
        if (Math.random() < (two ? 0.62 : 0.4) * SK && R.sta > 20) { startString([ad < 110 ? 'up' : 'dup'], 0.07); return true; }
        if (R.dodge > 0 && Math.random() < 0.25) { R.dodge -= 1; R.dodgeT = 0; backdash(false); return true; }
      }
    }
    if (s.g) R.seenAir = false;
    // 弾：跳びこすか、たたき落とすか、すり抜けるか、もらうか（見えてから少しの間は動けない）
    for (const sh of world.shots) {
      if (sh.rv || sh.dead) continue;
      const ds = Math.abs(sh.x - e.x);
      if (Math.sign(sh.vx) !== Math.sign(e.x - sh.x) || ds > 470 || sh.y < e.y - e.h - 30 || sh.y > e.y + 10) continue;
      if (sh.rvT == null) sh.rvT = R.time;
      if (R.time - sh.rvT < (two ? 0.1 : 0.15) / SK) continue;
      sh.rv = true;
      const r = Math.random(), ph = (two ? 0.42 : 0.3) * SK;
      if (r < ph && ds > 230) { go('air', { vx: (Math.sign(s.x - e.x) || 1) * RUN_C * 0.7, atk: two, kick: false }); jump(JUMP_C * 0.94); return true; }
      if (r < ph + 0.14 && ds < 270 && R.sta > 20) { startString(['a1'], 0.02); return true; }
      if (r < ph + 0.14 + 0.3 * SK && R.sta > 12 && e.onGround) { startGuard(); R.o.until = 0.32; return true; }
      if (two && r < ph + 0.3 && R.dodge > 0 && d < 420) { R.dodge -= 1; R.dodgeT = 0; e.inv = 0.3; dashIn('string'); R.o.quick = true; return true; }
    }
    // すきへの差しこみ：空振りのあと、ひと休みの最中
    if (p.state === 'tea' && d < 900 && !(R.cd.punish > 0)) {
      R.cd.punish = 2;
      if (R.gauge >= 100 && !(R.cd.sonic > 0) && d > 260) { startSonic(); return true; }
      dashIn('string'); return true;
    }
    if (s.mv && MELEE.has(s.mv) && s.mt > 0.2 && R.seenWhiff !== s.mvAt && R.hitT > 0.5 && d > 190 && d < 520) {
      R.seenWhiff = s.mvAt;
      if (Math.random() < (two ? 0.55 : 0.28) * SK && R.sta > 30) { dashIn('string'); return true; }
    }
    return false;
  }

  // 技のあとの、すき
  // whiff：連撃を空振りしたあと（すきが長く、たたかれると受け身が遅れる）
  function recover(extra = 0, whiff = false) {
    const base = p2() ? rnd(0.12, 0.28) : rnd(0.24, 0.44);
    go('recover', { dur: base + extra + (whiff ? 0.14 : 0), whiff });
  }
  function afterMove() {
    const two = p2();
    if (R.landKick) { R.landKick = false; R.chain = []; go('recover', { dur: 0.34, kland: true }); return; }
    if (!e.onGround) {
      if (R.chain.length && R.chain[0] === 'air') { startMove(R.chain.shift()); go('string'); return; }
      R.chain = []; go('air', { vx: e.vx, atk: false, kick: false }); return;
    }
    if (R.chain.length) {
      // つづきを出すか：当たったか、まだ届きそうなら続ける。空振りなら、やめることもある。
      const near = Math.abs(P().x - e.x) < REACH * 1.5;
      if (R.landed || near || Math.random() < 0.3) {
        if (two || Math.random() < 0.5) face(s.x);
        startMove(R.chain.shift()); go('string');
        return;
      }
      R.chain = [];
    }
    // 連撃を当てきったら、決めポーズをとることがある（すきになる）
    if (R.landed && R.lastId === 'a4' && Math.random() < (two ? 0.12 : 0.26)) { R.landed = false; go('taunt', { dur: 0.6 }); fx.notes(e.x, e.y - 150 * K, 5, C.color, e.facing); return; }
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
    if (R.guardFx > 0) R.guardFx -= dt;
    if (R.closeT > 0) R.closeT -= dt;
    // 目を回すまでの量は、たたかれていないと少しずつ戻る（間をあけた攻めでは、目を回さない）
    if (e.hitstunAcc > 0 && e.state !== 'dizzy' && R.hitT > 0.8) e.hitstunAcc = Math.max(0, e.hitstunAcc - e.maxHp * 0.04 * dt);
    const maxDodge = two ? 3 : 2;
    if (R.dodge < maxDodge) { R.dodgeT += dt; if (R.dodgeT > (two ? 1.7 : 2.4) / SK) { R.dodge += 1; R.dodgeT = 0; } }
    if (e.awake) R.gauge = Math.min(300, R.gauge + dt * (two ? 9 : 5));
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
    R.far = Math.abs(p.x - e.x) > 520 ? R.far + dt : 0;
    // 見えている姿（少し前のもの）
    R.hist.push({ t: R.time, x: p.x, y: p.y, vx: p.vx, vy: p.vy, g: p.onGround, mv: pm, mt: p.moveT, mvAt: R.mvAt, f: p.facing });
    while (R.hist.length > 2 && R.hist[1].t < R.time - 0.7) R.hist.shift();
    s = sampleAt(R.time - (two ? 0.15 : 0.23) / SK);

    // 光の柱の予告と、立ち上がり
    for (const m of R.marks) {
      m.t += dt;
      if (m.t >= m.dur && !m.hit) {
        m.hit = true; fx.pillar(m.x, m.y + 40, { rgb: C.rgb, core: C.core, cross: false }); audio.sfx('special_hit', { vol: 0.35 }); fx.shake(6, 0.2);
      }
      if (m.hit && m.t < m.dur + 0.14) world.hitPlayer({ x: m.x - 56, y: m.y - 700, w: 112, h: 760 }, DMG_PILLAR, m.x);
    }
    if (R.marks.length) R.marks = R.marks.filter((m) => m.t < m.dur + 0.3);

    act(dt, p, two);

    // 広間の外へは流れない
    if (e.awake && ((e.x < L - 30 && e.vx < 0) || (e.x > RB + 30 && e.vx > 0))) e.vx = 0;
    // 重力（ダッシュと、飛び蹴りの間は切る）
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
    R.runD = 0; R.sheet = 'p-move'; R.frame = Math.floor(e.animT * 1.6) % 2;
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
    if (R.phase === 2 && !R.ultDone && e.hp <= e.maxHp * 0.25 && !p.dead && e.state !== 'dizzy' && R.act !== 'awaken' && R.act !== 'dash') {
      if (world.live && world.live.phase < 3) { world.live.begin(3); return; }
      startUlt(); return;
    }
    // 相手が倒れた
    if (p.dead && R.act !== 'victory' && R.act !== 'awaken' && R.act !== 'dizzy') { endMove(); R.chain = []; e.noDizzy = false; go('victory'); }

    // 技の最中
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
          if (R.dodge > 0 && Math.random() < 0.6) { R.dodge -= 1; R.dodgeT = 0; backdash(false); } else { go('idle'); R.think = 0.25; }
        }
        break;
      case 'flinch':
        e.vx *= 0.8; R.sheet = 'p-move'; R.frame = 6;
        if (R.t > R.o.dur) {
          // ひるみが解けた：よけが残っていれば下がることがある。崩されたあとは、すぐには動けない。
          if (!R.punish && R.dodge > 0 && Math.random() < 0.3 * SK + (two ? 0.2 : 0)) { R.dodge -= 1; R.dodgeT = 0; backdash(two && Math.random() < 0.5); }
          else { go('idle'); R.think = rnd(0.05, 0.2); }
        }
        break;
      case 'ukemi':
        // 受け身：後ろへ跳んで、着地したら次の手へ
        steer(R.o.dir * 240); autoFrame();
        if (e.onGround && R.t > 0.12) { e.squash = 0.86; audio.sfx('land', { vol: 0.4 }); R.closeT = 0; go('idle'); R.think = rnd(0, 0.12); }
        break;
      case 'guard':
        // ガード：向きは変えない（覚醒後だけ、相手を追って向き直る）。受けるたびに少し延びる。
        e.vx *= 0.7; R.sheet = 'p-move'; R.frame = 0; e.guardFront = true;
        if (two) face(p.x);
        if (R.t > R.o.until) {
          const near = Math.abs(p.x - e.x) < REACH * 1.4;
          // 受けきったら、差し返す
          if (R.o.n > 0 && near && R.sta > 25 && Math.random() < (two ? 0.85 : 0.6)) startString(pokeChain(), 0.07);
          else { go('idle'); R.think = rnd(0.05, 0.2); }
        }
        break;
      case 'taunt':
        // 決めポーズ（すき）
        steer(0); R.sheet = 'p-special'; R.frame = 7;
        if (R.t > R.o.dur) { R.gauge = Math.min(300, R.gauge + 15); go('idle'); R.think = rnd(0.05, 0.2); }
        break;
      case 'burst':
        e.vx = 0; R.sheet = 'p-special'; R.frame = 3;
        if (R.t > 0.4) { go('idle'); R.think = rnd(0.1, 0.3); }
        break;
      case 'idle':
        // 考えている間：向き直り、間合いを保つ
        if (e.onGround) face(s.x);
        steer(0);
        if (d < 150) backhop(dx);
        autoFrame();
        if (closeIn() || reactions()) break;
        if (R.t > R.think && e.onGround) {
          R.think = (two ? rnd(0.08, 0.26) : rnd(0.18, 0.5)) / SK;
          // 相手が遠くへ離れたら、広間の端まで寄って待つ
          if (d > 1500) { go('foot', { dur: 1, want: 400 }); break; }
          pick();
        }
        break;
      case 'foot': {
        // 間合いの出し入れ：届くか届かないかの所で、前後に動く
        if (e.onGround) face(s.x);
        const want = R.o.want;
        if (e.onGround) {
          if (d > want + 60) steer(Math.sign(dx) * RUN_C * 0.8);
          else { steer(0); if (d < want - 70) backhop(dx); }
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
        // 技が終わった直後の1コマ（afterMove が次を決める）
        afterMove();
        break;
      case 'recover':
        steer(0);
        if (R.o.kland && R.t < 0.2) { R.sheet = 'p-attack3'; R.frame = 3; } else autoFrame();
        if (R.t > R.o.dur) { go('idle'); R.think = rnd(0.05, 0.2); }
        break;
      case 'air': {
        // 空中：横へ流れながら、届けば空中の技
        steer(R.o.vx);
        autoFrame();
        const ax = Math.abs(p.x - e.x), ay = p.y - e.y;
        if (R.o.kick && e.vy > -260 && ay > 40 && ax < 400 && Math.abs(ay / Math.max(1, ax) - 0.69) < 0.22) { face(p.x); R.o.kick = false; R.chain = []; startMove('akick'); go('string'); break; }
        if (R.o.atk && e.vy > -160 && ax < 190 * K && Math.abs(ay) < 190) { face(p.x); R.o.atk = false; R.chain = two ? ['air'] : []; startMove(ay < -80 ? 'adup' : 'air'); go('string'); break; }
        if (e.onGround && R.t > 0.08) { e.squash = 0.86; audio.sfx('land', { vol: 0.4 }); go('idle'); R.think = rnd(0.02, 0.16); }
        break;
      }
      case 'dashtell':
        e.vx *= 0.7; R.sheet = 'p-move'; R.frame = 4;
        if (R.t > (R.o.quick ? 0.03 : (two ? 0.13 : 0.2))) {
          go('dash', { dir: R.o.dir, dur: 0.2, then: R.o.then });
          e.inv = Math.max(e.inv, 0.24); R.sta -= 8; audio.sfx('dash', { vol: 0.6 });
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
          // すり抜けたあとは、その場から連撃。下がってよけたあと（counter）は、踏みこみ直して差し返す。
          if (then === 'string' && R.sta > 16 && Math.abs(P().x - e.x) < REACH * 1.7) startString(two ? ['a1', 'a2', 'a3', 'a4'] : ['a1', 'a2', 'a3'], two ? 0.1 : 0.16);
          else if (then === 'counter' && R.sta > 16) go('approach', { want: REACH * 0.85, chain: two ? ['a1', 'a2', 'a3', 'a4'] : ['a1', 'a2', 'a3'], timeout: 0.6 });
          else { go('idle'); R.think = rnd(0.08, 0.3); }
        }
        break;
      case 'shoot': {
        // 音符の弾：まっすぐ（しゃがめば当たらない）か、体をねらう
        steer(0);
        // 連射ごとに構え直し、弾が出る瞬間に手を伸ばす。予備動作は自機より長い。
        const shot = R.o.chord ? MV.tshot : MV.shot;
        const until = R.o.next - R.t;
        const elapsed = R.t - (R.o.lastShot ?? -1);
        const pose = until <= 0 && R.o.fired < R.o.n || elapsed < 0.09 ? 2
          : elapsed < 0.16 ? 3 : until < 0.09 && R.o.fired < R.o.n ? 1 : 0;
        R.sheet = shot.sheet;
        R.frame = (shot.seq[pose] || shot.seq[0])[1];
        if (R.t >= R.o.next && R.o.fired < R.o.n) {
          R.o.lastShot = R.t; R.o.fired += 1; R.o.next = R.t + (two ? 0.3 : 0.38);
          face(s.x);
          const oy = e.y - 124 * K;
          let ang = Math.random() < 0.55 ? 0 : Math.atan2((s.y - 70) - oy, Math.max(60, d));
          if (!s.g || e.y - s.y > 100) ang = Math.atan2((s.y - 90) - oy, Math.max(60, d));
          ang = Math.max(-0.95, Math.min(0.4, ang)) + rnd(-0.05, 0.05);
          const sp = two ? 660 : 560;
          if (R.o.chord) for (const a of [-0.2, 0, 0.2]) fireNote(ang + a, sp, true); else fireNote(ang, sp, false);
          audio.sfx('shot', { vol: 0.7 }); R.sta -= R.o.chord ? 9 : 6;
        }
        if (R.o.fired >= R.o.n && R.t > R.o.next - 0.12) { go('idle'); R.think = rnd(0.1, 0.35); }
        break;
      }
      case 'sonic':
        // 声の波：ためてから、地面を走る波を飛ばす。跳びこすか、ダッシュですり抜ける。
        steer(0); R.sheet = 'p-special';
        if (R.o.fired === 0 && R.t < R.o.tell) { R.frame = 2; break; }
        R.frame = 0;
        if (R.o.fired < R.o.n && R.t >= R.o.tell + R.o.fired * 0.5) {
          R.o.fired += 1;
          if (R.o.fired > 1) face(s.x);
          world.fireEnemyShot({ kind: 'sonic', x: e.x + e.facing * 70 * K, y: e.y, vx: e.facing * (two ? 880 : 760), vy: 0, g: 0, r: 40, dmg: DMG_SONIC, life: 1.7, col: C.color, col2: C.fx.shot2Color });
          audio.sfx('special_hit', { vol: 0.5 }); fx.shake(6, 0.25);
          fx.notes(e.x + e.facing * 80 * K, e.y - 110 * K, 6, C.color, e.facing);
        }
        if (R.t > R.o.tell + (R.o.n - 1) * 0.5 + 0.5) recover(0.2);
        break;
      case 'pillar':
        // 光の柱：足もとの印が光ってから、柱が立つ。印の外へ動く。
        steer(0); R.sheet = 'p-special'; R.frame = 4;
        if (R.o.cast < R.o.volleys && R.t >= 0.25 + R.o.cast * 0.75) { R.o.cast += 1; castPillars(); }
        if (R.t > 0.25 + R.o.volleys * 0.75 + 0.35) recover(0.15);
        break;
      case 'tea':
        // ひと休み：体力が少し戻る。たたけば止まる。
        steer(0); R.sheet = 'p-special'; R.frame = 6;
        e.hp = Math.min(e.maxHp, e.hp + (e.maxHp * 0.05 * dt) / R.o.dur);
        if (Math.random() < 0.5) fx.mote(e.x + rnd(-40, 40), e.y - rnd(0, 150) * K, '#9dffb0');
        if (R.t > R.o.dur) { go('idle'); R.think = 0.3; }
        break;
      case 'awaken':
        e.vx = 0; R.sheet = 'p-special'; R.frame = R.t < 0.5 ? 5 : 3;
        if (!R.o.burst && R.t > 0.5) {
          R.o.burst = true;
          fx.flash('#d8fffb', 0.7, 0.5); fx.shake(16, 0.7); audio.sfx('explode', { vol: 0.6 }); audio.sfx('gauge_full');
          for (let i = 0; i < 3; i += 1) fx.ring(e.x, e.y - 100 * K, { r1: 260 + i * 160, life: 0.4 + i * 0.12, width: 16, color: i % 2 ? C.fx.shot2Color : C.color });
          fx.notes(e.x, e.y - 120 * K, 10, C.color, 1); fx.notes(e.x, e.y - 120 * K, 10, C.color, -1);
          fx.text(e.x, e.y - e.h - 70, '覚醒！', { size: 40, color: '#eaffff', life: 1.3 });
          world.clearEnemyShots(null);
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
        if (Math.random() < 0.6) { const a = Math.random() * Math.PI * 2, r0 = rnd(180, 320); fx.add({ kind: 'note', x: e.x + Math.cos(a) * r0, y: e.y - 110 * K + Math.sin(a) * r0, vx: -Math.cos(a) * r0 * 2.2, vy: -Math.sin(a) * r0 * 2.2, life: 0.4, size: 30, color: Math.random() < 0.5 ? C.color : C.fx.shot2Color, variant: Math.floor(Math.random() * 3), rot: 0 }); }
        if (R.ultDmg >= e.maxHp * ULT_STOP) {
          e.noDizzy = false; e.state = 'dizzy'; e.dizzy = 3.2; e.hitstunAcc = 0; go('dizzy');
          fx.text(e.x, e.y - e.h - 60, '止めた！', { size: 34, color: '#ffd84a', life: 1.2 }); audio.sfx('guard'); fx.shake(8, 0.3);
          world.msg = null;
          break;
        }
        if (R.t > R.o.dur) {
          go('ultfire');
          audio.sfx('explode'); audio.sfx('special_hit');
          fx.flash('#ffffff', 1, 0.6); fx.shake(22, 1.0);
          fx.word(640, 330, C.fx.ultimateWord, { h: 250, life: 1.5, color: C.color });
          world.shout(C.fx.shout, C.color);
          for (let i = 0; i < 6; i += 1) fx.ring(world.camX + rnd(0.15, 0.85) * world.viewW, world.camY + rnd(0.2, 0.75) * world.viewH, { r1: 260, life: rnd(0.5, 0.9), width: 18, color: C.color });
          for (const sh of world.shots) sh.dead = true;
        }
        break;
      }
      case 'ultfire':
        e.vx = 0; R.sheet = 'p-special'; R.frame = 3;
        // 画面全体に届く。当たるのは、出た瞬間だけ（ダッシュの無敵でかわせる）。
        if (R.t < 0.14) world.hitPlayer({ x: world.camX - 200, y: world.camY - 300, w: world.viewW + 400, h: world.viewH + 600 }, DMG_ULT, e.x);
        if (R.t > 1.3) { e.noDizzy = false; recover(0.5); }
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
    if (R.act === 'tea') { R.cd.tea = 10; fx.text(e.x, e.y - e.h - 50, '中断！', { size: 26, color: '#ffd84a' }); go('flinch', { dur: 0.3 }); return; }
    // 技の最中・決めた動きの最中は、ひるまない。出だしの構えは、覚醒前だけ止められる。
    // ガードを、重い一撃・必殺技・後ろからの攻撃で崩された
    if (R.act === 'guard') {
      R.punish = true; R.comboN = 1; R.comboT = 1.0; R.chain = [];
      fx.text(e.x, e.y - e.h - 50, 'くずし！', { size: 26, color: '#ffd84a' });
      e.vx = adir * 220; go('flinch', { dur: 0.5 });
      return;
    }
    if (R.move || ARMOR.has(R.act) || (R.act === 'windup' && (R.phase === 2 || !spec.heavy)) || e.state === 'dizzy') return;
    // 息を入れている間・技のあとのすきに受けたら、受け身が遅れる
    if (R.act === 'breath' || (R.act === 'recover' && R.o.whiff) || R.act === 'taunt') R.punish = true;
    // 連撃の数（ゲージを使う必殺技は数えない。必殺技のあとも、続けてたたける）
    if (!spec.special) {
      if (R.comboT > 0) R.comboN += 1;
      else { R.comboN = 1; R.lim = (R.phase === 2 ? 3 : 4) + (Math.random() < 0.3 ? 1 : 0); } // 何発めで受け身をとるかは、そのつど少し違う
      R.comboT = 0.9;
    }
    R.chain = [];
    // 押しこまれたら、仕切り直す：覚醒後は、はね返し。それ以外は、受け身。
    if (R.comboN >= (R.punish ? R.lim + 2 : R.lim)) {
      if (R.phase === 2 && R.burstCd <= 0) burst(); else ukemi(adir);
      return;
    }
    e.vx = adir * 150;
    go('flinch', { dur: 0.3 });
  };

  // ガードで受けた（enemies.js から呼ばれる）。受けるたびにスタミナが減り、切れると崩れる。
  e.onGuard = (spec) => {
    if (R.act !== 'guard') return;
    R.o.n += 1; R.sta -= 8; R.guardFx = 0.16; R.gauge = Math.min(300, R.gauge + 4); R.hitT = 0;
    R.o.until = Math.min(1.5, R.t + 0.42);
    if (spec.shot) swat({ x: e.x - 70, y: e.y - e.h - 20, w: 140, h: e.h + 40 });
    if (R.sta <= 0) {
      R.punish = true; R.comboN = 1; R.comboT = 1.0;
      fx.text(e.x, e.y - e.h - 50, 'ガードくずれ！', { size: 26, color: '#ffd84a' });
      go('flinch', { dur: 0.6 });
      return;
    }
    // 弾を受けただけなら、そのまま。打撃を続けて受けたら、重い一撃が来る前に動く：
    // 2発めで下がることがあり、3発めでは、割りこんで差し返すか、下がる（腕前が低いと、固まったまま崩される）。
    if (spec.shot) return;
    R.o.melee = (R.o.melee || 0) + 1;
    if (R.o.melee === 2 && R.dodge > 0 && Math.random() < 0.35 * SK) { R.dodge -= 1; R.dodgeT = 0; backdash(Math.random() < 0.6); return; }
    if (R.o.melee >= 3 && Math.random() < SK + 0.1) {
      if (R.sta > 20 && Math.random() < 0.6) startString(['a1', 'a2', 'a3'], 0.03);
      else { if (R.dodge > 0) { R.dodge -= 1; R.dodgeT = 0; } backdash(false); }
    }
  };

  // よけている間に攻撃が来た（enemies.js から呼ばれる）
  e.onDodge = (cx, cy) => {
    if ((R.act !== 'dash' && R.act !== 'dashtell') || R.time - (R.dodgeSaid || -9) < 0.5) return;
    R.dodgeSaid = R.time;
    fx.text(cx, cy - 70, 'ひらり', { size: 22, color: '#eaffff' });
  };

  // 倒れたあと：爆発はしない。ひざをついて、立ち上がる（消えない）。
  e.deadUpdate = (dt) => {
    DT = dt; R.t += dt; R.marks.length = 0; R.nograv = false; e.inv = 0; e.jx = 0;
    if (!R.down) { R.down = true; R.t = 0; endMove(); e.vx = -e.facing * 220; e.vy = -360; e.onGround = false; }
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
    // 光の柱の予告
    for (const m of R.marks) {
      if (m.hit) continue;
      const k = Math.min(1, m.t / m.dur);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(${C.rgb},${0.16 + k * 0.3})`;
      g.beginPath(); g.ellipse(m.x, m.y, 58, 14, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = `rgba(255,255,255,${0.35 + k * 0.55})`; g.lineWidth = 3;
      g.beginPath(); g.ellipse(m.x, m.y, 58 * (1.5 - k * 0.5), 14 * (1.5 - k * 0.5), 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = `rgba(${C.rgb},${0.05 + k * 0.16})`; g.fillRect(m.x - 4 - k * 10, m.y - 700, 8 + k * 20, 700);
      g.restore();
    }
    // 声の波の、ねらいの線
    if (R.act === 'sonic' && R.o.fired === 0 && !e.dead) {
      g.save();
      g.strokeStyle = `rgba(255,96,96,${0.6 + Math.sin(R.t * 26) * 0.25})`; g.lineWidth = 5; g.setLineDash([20, 12]); g.lineDashOffset = -R.t * 160;
      g.beginPath(); g.moveTo(e.x, e.y - 70); g.lineTo(e.x + e.facing * 760, e.y - 70); g.stroke();
      g.restore();
    }
    // 覚醒の光
    if (two) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const r = 150 + Math.sin(e.animT * 6) * 12, cy = e.y - 100 * K;
      const gr = g.createRadialGradient(e.x, cy, 10, e.x, cy, r);
      gr.addColorStop(0, `rgba(${C.rgb},0.34)`); gr.addColorStop(1, `rgba(${C.rgb},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(e.x, cy, r, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    // 奥義のため：縮む輪と、止めるまでの残り
    if (R.act === 'ult') {
      const k = Math.min(1, R.t / R.o.dur), cy = e.y - 110 * K;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(${C.rgb},0.9)`; g.lineWidth = 8;
      g.beginPath(); g.arc(e.x, cy, 300 - 230 * k, 0, Math.PI * 2); g.stroke();
      g.restore();
      const bw = 150, bx = e.x - bw / 2, by = e.y - C.standH - 34; // 絵の頭の上（体の箱 e.h は、絵より低い）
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
    // ガードの盾（正面に、光の弧）。受けた瞬間は白く光る。
    if (R.act === 'guard') {
      g.save(); g.translate(e.x + e.facing * 30 * K, e.y - 96 * K); g.scale(e.facing, 1); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      const hot = R.guardFx > 0;
      g.strokeStyle = hot ? 'rgba(255,255,255,0.95)' : `rgba(${C.rgb},0.8)`; g.lineWidth = hot ? 11 : 7;
      g.beginPath(); g.ellipse(0, 0, 44 * K, 100 * K, 0, -1.2, 1.2); g.stroke();
      g.strokeStyle = `rgba(${C.rgb},0.35)`; g.lineWidth = 3;
      g.beginPath(); g.ellipse(-12 * K, 0, 44 * K, 86 * K, 0, -1.1, 1.1); g.stroke();
      g.restore();
    }
    // 頭の上の印（同じキャラどうしでも、相手が分かるように）。息を入れている間は、しずくを出す。
    const hy = e.y - C.standH - 26 + Math.sin(e.animT * 4) * 3; // 体の箱（e.h）は絵より低い。絵の頭の上に出す（顔に重ねない）。
    g.fillStyle = two ? '#ff9fd6' : '#eaffff';
    g.beginPath(); g.moveTo(e.x - 9, hy); g.lineTo(e.x + 9, hy); g.lineTo(e.x, hy + 12); g.fill();
    if (e.state === 'dizzy') for (let i = 0; i < 3; i += 1) { const a = e.animT * 5 + i * 2.1; drawNote(g, e.x + Math.cos(a) * 34, e.y - e.h - 12 + Math.sin(a) * 8, 22, '#ffd84a', i % 3, 0); }
    if (R.act === 'breath') {
      g.fillStyle = 'rgba(190,235,255,0.9)';
      const k = (R.t * 1.4) % 1, sx = e.x - e.facing * 26, sy = e.y - e.h + 6 + k * 26;
      g.globalAlpha = 1 - k;
      g.beginPath(); g.moveTo(sx, sy - 9); g.quadraticCurveTo(sx + 7, sy + 3, sx, sy + 6); g.quadraticCurveTo(sx - 7, sy + 3, sx, sy - 9); g.fill();
      g.globalAlpha = 1;
    }
  };
}
