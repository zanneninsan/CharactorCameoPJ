// キャラごとの必殺技の中身と、しばらく続く効果（2026-12-23 追加）。
// 必殺技の「枠」は3つで、全キャラ共通（beam＝そのまま必殺、pillar＝↑＋必殺、tea＝↓＋必殺）。カットイン・声・技名は枠ごとに持つ（characters.js）。
// 枠の中身（type）と数値は、キャラの special に書く。書かなければ、もとの技（光線・光の柱・回復だけ）で動く。
//   type：beam（光線）／volley（追いかける結晶の一斉射）／sonic（自分を中心に広がる声の輪）／fan（貫いて戻ってくるカードの扇）
//         pillar（光の柱）／ascend（打ち上げて、しばらく空を飛ぶ）／stage（その場に照明の舞台を置く）／firework（打ち上げ花火。火の粉が降りつづく）
//         blast（自分ごと大爆発。体力を self の割合だけ失う）／rain（倒れた自分たちが、空から降ってくる）
//         airstrike（前の敵の上へ、ミサイルを順に落とす。当たった所で、まわりごと爆発する）
//   learn：{ max, step }。傷を受けるたびに、攻撃が step ずつ上がる（max 回まで。やられても、その話の間は残る）
//   tea：{ heal 回復する割合, buff 飲んだあとに付く効果, sec 効果の秒数 }。buff を並び（['calm', 'charge']）にすると、その中からどれか1つ（引くまで分からない）
// 効果の名前は、キャラごとに差し替えられる（characters.js の buffNames）。
// しばらく続く効果（BUFFS）は、残り時間を画面の左上に出す（play.js の drawHud）。
// 名前・数値・効果は、すべてゲームの中だけの仮。
import { drawConcert } from './erise-concert.js';
import { heartBurst } from './erise-encore.js';
import { drawCard, drawGem, drawNote, drawWindow } from './fx.js';
import { assets, drawFrame } from './assets.js';
import { TILE } from './level.js';
import { DISP } from './fonts.js';
import { debug } from './debug.js';
import { drawPhoto, drawPress } from './niku-art.js';
import { drawMissile, burst } from './vanilla/art.js';

export const BUFFS = {
  calm: { name: '満足の境地', color: '#ffd84a' },        // 受ける傷が半分、ひるまない、連撃が切れない
  orbit: { name: 'おともの結晶', color: '#bfe4ff' },      // まわりを回る結晶が、近い敵を自動で撃つ。敵の弾を消す
  fly: { name: 'きらめき浮遊', color: '#e2d4ff' },        // 空を飛べる。飛んでいる間、足もとへ結晶が降る
  charge: { name: 'まじかるチャージ', color: '#ffb8e6' }, // 弾が3方向になり、大きく、強く、速く撃てる
  encore: { name: 'アンコール', color: '#ff9fd6' },       // 足と技が速い。打撃を当てると音符が追い撃ちする
  concert: { name: 'オン・ステージ！', color: '#ff86ce' }, // 奥義のあとのライブ。左上の札（幅164）に収まる長さにする
  stage: { name: 'スターライト・ステージ', color: '#6ff0ea' }, // 置いた舞台。中の敵に当たり続ける
  bloom: { name: 'しだれ花火', color: '#ffb7d5' },        // 開いた花火。下へ火の粉が降りつづける
  backup: { name: 'バックアップ', color: '#ffc46b' },     // 体力が尽きても、1回だけ、その場で復元する
};
// 置いた物の残り時間（自機に付く効果ではない。終わっても「おわり」と出さない）
const PLACED = new Set(['stage', 'bloom']);

const LEARN_COLOR = '#c9b8ff';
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
  let divaAge = 1;
  const beatTime = i => 0.55 + i * 0.42;
  const windowSec = 0.10;
  let tap = null;
  let bloom = null;   // 開いた花火（火の粉が降る場所）
  let shell = null;   // 打ち上げ中の花火玉
  let orbA = 0, orbT = 0, orbK = 0, rainT = 0, moteT = 0;
  const card = C.fx.motif === 'card';
  // 学習：傷を受けた回数（max まで）。やられても消えない（このステージの間だけ。sp.clear でも残す）
  let learned = 0;
  let sootT = 0;      // 爆発のあと、頭から煙が出ている残り秒
  let logs = null;    // 降ってくる「過去の自分」の、残りの数と間隔
  let raid = null;    // 爆撃：残りの数と間隔、向き、落とす所
  const nameOf = (id) => (C.buffNames && C.buffNames[id]) || BUFFS[id].name;
  // 技を出している間の一時的な値
  const cs = { ph: 0, n: 0, tick: 0 };

  const has = (id) => !!buffs[id] && buffs[id].t > 0;
  function add(id, sec) {
    buffs[id] = { t: sec, max: sec };
    const b = BUFFS[id];
    fx.text(p.x, p.y - 230 * K, `${nameOf(id)}！`, { size: 30, color: b.color, life: 1.2 });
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
      // 戻ってくる弾（カードの扇）：ret 秒たつと、自機の胸へ向かって戻る。戻りは壁をすり抜け、行きに当てた相手にもう一度当たる
      if (s.ret != null && !s.back && s.t >= s.ret) { s.back = true; s.set = new Set(); }
      if (s.back) {
        const tx = p.x, ty = p.y - 118 * K;
        const d = Math.hypot(tx - s.x, ty - s.y) || 1;
        const v = Math.min(1500, Math.hypot(s.vx, s.vy) + 4200 * dt);
        // 向きを、自機の方へ寄せていく（はじめは行きの勢いが残って、弧を描く）。
        // 寄せる強さは、戻りはじめてからの時間で上げる（一定だと、速いカードが自機のまわりを回りつづけて、なかなか手に戻らない）
        s.bt = (s.bt || 0) + dt;
        const k = Math.min(1, dt * (9 + s.bt * 40));
        s.vx += ((tx - s.x) / d * v - s.vx) * k; s.vy += ((ty - s.y) / d * v - s.vy) * k;
        if (d < 46 * K + 30) { s.dead = true; if (s.onCatch) s.onCatch(s); continue; }
      }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) { s.dead = true; continue; }
      // 空から降る物（sky）は、天井や足場をすり抜けて、自機の足の高さあたりまで落ちる
      if ((!s.sky || s.y > p.y - 40) && world.shotBlocked(s.x, s.y)) {
        world.breakTiles({ x: s.x - 6, y: s.y - 6, w: 12, h: 12 });
        // 戻ってくる弾は、行きに壁へ当たると、そこから戻る
        if (s.ret != null) { if (!s.back) { s.back = true; s.set = new Set(); s.vx *= -0.3; s.vy *= -0.3; fx.spark(s.x, s.y, s.color, 4); } }
        else { s.dead = true; fx.spark(s.x, s.y, s.color, 5); if (s.boom) explode(s); else if (s.skin === 'self') { fx.debris(s.x, s.y, '#8a86a0', 4); audio.sfx('land', { vol: 0.4 }); } continue; }
      }
      const rect = { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 };
      const n = world.hitEnemies(rect, { dmg: s.dmg, kb: s.kb || [160, -140], stun: s.stun || 0.4, special: true, heavy: !!s.heavy, quiet: !!s.quiet, chip: !!s.chip, dir: Math.sign(s.vx) || p.facing }, s.set);
      if (n > 0) {
        if (s.skin === 'self') { fx.ring(s.x, s.y, { r1: 70, life: 0.2, color: s.color, width: 6 }); fx.windows(s.x, s.y, 2, s.color, Math.sign(s.vx) || 1); }
        else if (s.boom) explode(s); else if (s.skin === 'missile') burst(fx, s.x, s.y, 60, s.color);
        else if (s.skin === 'photo') fx.photos(s.x, s.y, 2, Math.sign(s.vx) || 1); else if (s.skin === 'card') fx.cards(s.x, s.y, 2, s.body || s.color, Math.sign(s.vx) || 1, '#fffaf0'); else fx.gems(s.x, s.y, 4, s.color, Math.sign(s.vx) || 1);
        if (!s.pierce) s.dead = true;   // 貫く弾（pierce）は、当たっても消えない（同じ相手には、行きと戻りで1回ずつ）
      }
      world.hitShots(rect);
    }
    shards = shards.filter((s) => !s.dead);
  }

  // 爆撃のミサイルが、はじける。じかに当たった相手には、二度は当てない
  function explode(s) {
    burst(fx, s.x, s.y, s.boom, s.color); fx.shake(5, 0.15); audio.sfx('explode', { vol: 0.35 });
    const rect = { x: s.x - s.boom, y: s.y - s.boom, w: s.boom * 2, h: s.boom * 2 };
    world.hitEnemies(rect, { dmg: s.dmg, kb: [260, -460], stun: 0.7, special: true, heavy: true, radial: s.x, dir: p.facing }, s.set);
    world.hitShots(rect);
  }
  // ミサイルを1発、ねらった所のななめ上から落とす
  function dropMissile() {
    const c = slot('pillar'), i = raid.i; raid.i += 1;
    // 前にいる相手へ、近い順に1発ずつ。いなければ、前へ歩くように落とす
    const near = world.enemies.filter((e) => { if (e.dead || e.tut) return false; const d = (centerOf(e)[0] - p.x) * raid.dir; return d > -90 && d < (c.reach || 700) && Math.abs(e.y - p.y) < 520; })
      .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
    const tg = near.length ? near[i % near.length] : null, [ex, ey] = tg ? centerOf(tg) : [raid.x + raid.dir * (130 + i * 78), p.y];
    const drop = 620, lean = 0.36, x = ex + (tg ? (Math.random() - 0.5) * 60 : 0), y = Math.min(p.y, ey) - drop, v = 1500;
    shard({ x: x - raid.dir * (ey - y) * lean, y, vx: raid.dir * v * lean, vy: v, life: 1.1, dmg: c.dmg || 15, r: 22, size: 66, skin: 'missile', sky: true, heavy: true, boom: c.r || 95, kb: [200, -420], stun: 0.6, color: i % 2 ? col2 : col1 });
    audio.sfx('shot', { vol: 0.35 });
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

  // 学習を1つ進める（傷を受けたとき・自分の爆発に巻きこまれたとき）
  function learn() {
    const L = cfg.learn;
    if (!L || learned >= L.max) return;
    learned += 1;
    fx.text(p.x, p.y - 236 * K, learned >= L.max ? '学習完了！' : `学習 ${learned}/${L.max}`, { size: 22, color: LEARN_COLOR, life: 1.1 });
  }
  // 過去の自分を1体、空から落とす（やられの姿と、倒れた姿を、回しながら）
  function dropLog() {
    const c = slot('pillar'), R = c.reach || 460;
    // 前後の近い相手をねらう。いなければ、まわりへ散らす
    const near = world.enemies.filter((e) => !e.dead && !e.tut && Math.abs(e.x - p.x) < R + 240 && Math.abs(e.y - p.y) < 520);
    const tg = near.length && Math.random() < 0.75 ? near[Math.floor(Math.random() * near.length)] : null;
    const x = tg ? centerOf(tg)[0] + (Math.random() - 0.5) * 130 : p.x + p.facing * 90 + (Math.random() - 0.5) * 2 * R;
    const y = Math.min(p.y, tg ? centerOf(tg)[1] : p.y) - 560;
    shard({ x, y, vx: (Math.random() - 0.5) * 120, vy: 420, grav: 1500, life: 1.5, dmg: c.dmg || 12, r: 34, skin: 'self', heavy: true, sky: true,
      color: Math.random() < 0.5 ? col2 : col1, frame: Math.random() < 0.7 ? 6 : 7, flip: Math.random() < 0.5, rot: Math.random() * TAU, spin: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4),
      kb: [180, -420], stun: 0.6 });
  }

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
          home: 10, acc: 2800, vmax: 1300, delay: 0.1, life: 1.8, dmg: c.dmg || 16, r: 18, size: 46, heavy: true, skin: c.skin, color: i % 2 ? (c.skin ? col2 : '#ffffff') : col1 });
        audio.sfx('shot', { vol: 0.45 });
      }
      if (t < 0.18 + n * 0.045 + 0.22) return false;
      if (c.orbit) add('orbit', c.orbit);
      return true;
    },
    // カードの扇。n 枚を前へ扇に投げる。敵を貫いて飛び、戻ってくる（行きと戻りで1回ずつ当たる）。
    // 戻ってきたカードを受け取ると、1枚につきゲージが少し戻る（back）。
    fan(dt, t) {
      const c = slot('beam');
      p.sheet = 'p-special';
      if (t < 0.2) { p.frame = 2; return false; }
      p.frame = 0;
      const n = c.n || 5;
      if (cs.ph === 0) {
        cs.ph = 1; audio.sfx('special_hit'); fx.shake(8, 0.35); fx.flash('#ffe6ef', 0.35, 0.22);
        fx.ring(p.x + p.facing * 60 * K, p.y - 130 * K, { r1: 200, life: 0.32, color: col1, width: 12 });
        for (let i = 0; i < n; i += 1) {
          const a = (n > 1 ? i / (n - 1) - 0.5 : 0) * (c.spread || 0.95) - 0.06;
          const v = c.speed || 1150;
          shard({ x: p.x + p.facing * 60 * K, y: p.y - 130 * K, vx: p.facing * Math.cos(a) * v, vy: Math.sin(a) * v,
            life: 3.2, ret: c.ret || 0.5, pierce: true, skin: c.skin || 'card', spin: 16 * p.facing, dmg: c.dmg || 17, r: 22, size: 50, heavy: true,
            color: i % 2 ? col2 : col1, body: i % 2 ? '#fffaf0' : (C.fx.cardColor || col1), kb: [260, -160], stun: 0.6,
            onCatch(q) {
              fx.spark(q.x, q.y, '#ffffff', 4, 200);
              if (c.back) { p.addGauge(c.back); audio.sfx('coin', { vol: 0.35 }); }
            } });
        }
        audio.sfx('shot', { vol: 0.6 });
      }
      return t >= 0.62;
    },
    // 打ち上げ花火。花火玉を前ななめ上へ打ち上げ、開いた所の敵をまとめて吹き飛ばす。
    // そのあと sec 秒、開いた花火の下へ火の粉が降りつづける（1粒 rain）。
    firework(dt, t) {
      const c = slot('pillar');
      p.sheet = 'p-special'; p.frame = 4;
      if (cs.ph === 0 && t >= 0.12) {
        cs.ph = 1; audio.sfx('shot'); fx.flash('#ffe6ef', 0.25, 0.15);
        // 開く場所：前にいる、いちばん近い相手の上。いなければ、少し前
        let tx = p.x + p.facing * (c.reach || 280);
        const tg = nearest(p.x + p.facing * 300, p.y - 100 * K, 620, false);
        if (tg) { const [cx] = centerOf(tg); if ((cx - p.x) * p.facing > -80) tx = cx; }
        const ty = p.y - (c.h || 300);
        shell = { x: p.x + p.facing * 30 * K, y: p.y - 200 * K, x0: p.x + p.facing * 30 * K, y0: p.y - 200 * K, tx, ty, t: 0, dur: 0.3 };
      }
      return t >= 0.6;
    },
    // 自分を中心に、声の輪が広がる。近いほど強く押し返す。敵の弾を消す。
    sonic(dt, t, input) {
      const c = slot('beam');
      p.sheet = 'p-special';
      p.frame = t < 0.4 ? 2 : 0;
      const pulses = c.pulses || 3, R = c.r || 640, dmg = c.dmg || [22, 14];
      const cy = p.y - 118 * K;
      // 1拍につき最初の押下だけを判定。少し遅れても同じ拍に乗れるようにする。
      const delta = t - beatTime(cs.n);
      if (tap === null && delta >= -0.21 && delta <= windowSec && input?.pressed('attack')) {
        tap = Math.abs(delta);
      }
      while (cs.n < pulses && t >= beatTime(cs.n) + windowSec) {
        const bonus = tap === null || tap > windowSec ? 1 : tap <= 0.05 ? 2 : 1.5;
        tap = null;
        if (bonus > 1) {
          fx.text(p.x, cy - 74, bonus === 2 ? 'PERFECT ×2' : 'GOOD ×1.5',
            { color: bonus === 2 ? '#ff86ce' : '#65fff2', size: 30, life: 0.39 });
          audio.sfx('ui_ok');
        }
        cs.n += 1;
        const last = C.id === 'erise' && cs.n === pulses;
        if (last) divaAge = 0;
        audio.sfx('special_hit'); fx.shake(last ? 18 : 10, 0.3); fx.flash('#eafffd', 0.3, 0.18);
        fx.ring(p.x, cy, { r0: 40, r1: R, life: 0.42, color: C.id === 'erise' && cs.n % 2 === 0 ? '#ff80c9' : C.color || col1, width: last ? 50 : 30 });
        fx.ring(p.x, cy, { r0: 20, r1: R * 0.6, life: 0.32, color: '#ffffff', width: 12 });
        fx.notes(p.x + 40, cy, 6, col1, 1, col2); fx.notes(p.x - 40, cy, 6, col1, -1, col2);
        const outer = { x: p.x - R, y: cy - R * 0.8, w: R * 2, h: R * 0.8 + 150 };
        const set = new Set();
        world.hitEnemies({ x: p.x - R * 0.42, y: cy - R * 0.42, w: R * 0.84, h: R * 0.42 + 150 }, { dmg: dmg[0] * bonus * (last ? 2 : 1), kb: last ? [1450, -650] : [900, -380], stun: 0.9, special: true, heavy: true, radial: p.x, dir: p.facing }, set);
        world.hitEnemies(outer, { dmg: dmg[1] * bonus * (last ? 2 : 1), kb: last ? [960, -400] : [460, -180], stun: 0.7, special: true, heavy: true, radial: p.x, dir: p.facing }, set);
        world.clearEnemyShots(outer);
        world.breakTiles({ x: p.x - 420, y: cy - 62, w: 840, h: 120 });
      }
      return t >= beatTime(pulses - 1) + 0.39;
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
        for (let i = 0; i < 9; i += 1) { const ty = Math.floor((p.y + 2) / TILE) + i; if (world.solidOrPlat(tx, ty)) { gy = world.terrain?.slope(tx, ty) ? world.terrain.surf(tx, ty, p.x) : ty * TILE; break; } }
        const sec = c.sec || 9;
        stage = { x: p.x, y: gy, w: c.w || 300, t: sec, max: sec, tick: 0.3, age: 0, beats: 0, lastBeat: -1 };
        buffs.stage = { t: sec, max: sec };
        for (const off of [-0.66, -0.22, 0.22, 0.66]) fx.pillar(stage.x + off * stage.w, gy + 40, { rgb: C.rgb, core: C.core, cross: false, life: 0.8 });
        world.hitEnemies(stageRect(), { dmg: c.burst || 20, kb: [0, -900], stun: 1.0, special: true, heavy: true, launcher: true, dir: p.facing }, null);
        fx.text(stage.x, gy - 250, `${nameOf('stage')}！`, { size: 30, color: BUFFS.stage.color, life: 1.2 });
      }
      return t >= 0.6;
    },
    // とりあえず実行：ためてから、自分を中心に大爆発。敵の弾も消す。自分も巻きこまれて、体力を self の割合だけ失う（これでは倒れない）。
    blast(dt, t) {
      const c = slot('beam'), T0 = 0.5;
      const cy = p.y - 100 * K;
      if (t < T0) {
        p.sheet = 'p-special'; p.frame = 2;
        if (cs.ph === 0) { cs.ph = 1; fx.text(p.x, p.y - 232 * K, '実行しますか？ → はい', { size: 22, color: '#ffffff', life: 0.55 }); }
        cs.tick -= dt;
        if (cs.tick <= 0) { cs.tick = 0.05; const a = Math.random() * TAU, r = 90 + t * 200; fx.spark(p.x + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, col2, 1, 60); }
        return false;
      }
      if (cs.ph === 1) {
        cs.ph = 2;
        const R = c.r || 360, dmg = c.dmg || [120, 70];
        audio.sfx('explode'); audio.sfx('special_hit'); fx.shake(18, 0.6); fx.flash('#fff1d6', 0.7, 0.3);
        fx.ring(p.x, cy, { r0: 30, r1: R, life: 0.4, color: '#ffb45e', width: 34 });
        fx.ring(p.x, cy, { r0: 10, r1: R * 0.62, life: 0.32, color: '#ffffff', width: 16 });
        fx.boom(p.x, cy, R);
        fx.windows(p.x, cy, 6, col1, 1); fx.windows(p.x, cy, 6, col1, -1);
        const set = new Set(), outer = { x: p.x - R, y: cy - R, w: R * 2, h: R + 150 };
        world.hitEnemies({ x: p.x - R * 0.5, y: cy - R * 0.6, w: R, h: R * 0.6 + 150 }, { dmg: dmg[0], kb: [760, -640], stun: 1.1, special: true, heavy: true, launcher: true, radial: p.x, dir: p.facing }, set);
        world.hitEnemies(outer, { dmg: dmg[1], kb: [560, -420], stun: 0.9, special: true, heavy: true, launcher: true, radial: p.x, dir: p.facing }, set);
        world.clearEnemyShots(outer);
        world.breakTiles({ x: p.x - 420, y: cy - 90, w: 840, h: 170 });
        // 自分も巻きこまれる（体力1は残る）。敵から受けた傷ではないので、結果の「受けた傷」には数えない
        const lose = debug.invincible ? 0 : Math.min(p.hp - 1, debug.take(p.maxHp * (c.self || 0.08)));
        if (lose > 0) { p.hp -= lose; p.hurtT = 2.4; fx.text(p.x, p.y - 160 * K, `-${Math.max(1, Math.round(lose))}`, { size: 24, color: '#ff9c8a' }); }
        learn();
        sootT = 3.2;
      }
      // 吹き飛んで、ばんざいの姿で宙へ → 落ちてくる
      p.sheet = 'p-move'; p.frame = 6;
      p.vx = -p.facing * 150; p.vy = -460 + 1500 * (t - T0); p.onGround = false;
      world.moveBody(p, dt);
      if (t < T0 + 0.5) return false;
      p.vx = 0; p.vy = 0;
      return true;
    },
    // ミサイル爆撃：手を上げて呼ぶと、前の敵の上へ、ミサイルが n 発、順に落ちる
    airstrike(dt, t) {
      const c = slot('pillar');
      p.sheet = 'p-special'; p.frame = 4;
      if (cs.ph === 0 && t >= 0.12) {
        cs.ph = 1; audio.sfx('special_hit'); fx.shake(8, 0.3); fx.flash('#ffe9d2', 0.3, 0.2);
        fx.ring(p.x, p.y - 210 * K, { r1: 180, life: 0.32, color: col1, width: 14 });
        raid = { n: c.n || 8, tick: 0.1, dir: p.facing, x: p.x, i: 0 };
      }
      return t >= 0.6;
    },
    // 過去ログ大放出：これまで倒れた自分たちが、空から降ってくる。学習が進んでいるほど、数が多い（n ＋ 学習×per）
    rain(dt, t) {
      const c = slot('pillar');
      p.sheet = 'p-special'; p.frame = 4;
      if (cs.ph === 0 && t >= 0.12) {
        cs.ph = 1; audio.sfx('special_hit'); fx.shake(8, 0.35); fx.flash('#e9e2ff', 0.35, 0.2);
        fx.ring(p.x, p.y - 210 * K, { r1: 200, life: 0.35, color: col1, width: 14 });
        logs = { n: (c.n || 8) + learned * (c.per || 0), tick: 0.1 };
      }
      return t >= 0.6;
    },
  };

  const sp = {
    cast, has, add,
    // その枠の技の種類（書いていなければ、もとの技）
    type: (kind) => slot(kind).type || kind,
    cfg: slot,
    begin() { tap = null; cs.ph = 0; cs.n = 0; cs.tick = 0; },
    // 走る速さの倍率
    runMul: () => (has('encore') ? 1.3 : 1) * (has('concert') ? 1.35 : inStage() ? 1.15 : 1) * (has('fly') && !p.onGround ? 1.1 : 1),
    // 跳ぶ高さの倍率（奥義のライブ中）
    jumpMul: () => has('concert') ? 1.15 : 1,
    // 技が速いか（ライブ中・アンコール中、または自分の舞台の中）
    fast: () => has('concert') || has('encore') || inStage(),
    // 空中で攻撃できる回数に、限りが無いか
    freeAir: () => has('encore') || has('fly'),
    // 弾の強化（無ければ null）
    shotBoost: () => (has('charge') ? { dmg: 1.5, r: 1.3, pierce: 2 } : null),
    shotCdMul: () => (has('charge') ? 0.6 : 1),
    // 攻撃の倍率（学習。エリセは、ライブ中と、体力の減りぶん）。world.hitEnemies が、敵へ当てるときに掛ける
    atkMul: () => C.id === 'erise'
      ? (has('concert') ? 1.4 : 1) * (1 + 0.8 * Math.min(1, Math.max(0, (1 - p.hp / p.maxHp) / 0.7)))
      : 1 + learned * ((cfg.learn && cfg.learn.step) || 0),
    // 傷を受けた（player.js の damage）
    onHurt: learn,
    // 体力が尽きる一撃を受けた。バックアップがあれば、消して、その場で復元する（true なら、倒れない）
    restore() {
      if (!has('backup')) return false;
      delete buffs.backup;
      p.hp = Math.max(1, Math.round(p.maxHp * (slot('tea').revive || 0.3)));
      p.inv = 2.2; p.pinchSaid = false; p.hurtT = 2.4;
      audio.sfx('levelup'); audio.sfx('gauge_full', { vol: 0.5 }); fx.flash('#fff1d6', 0.5, 0.3);
      fx.ring(p.x, p.y - 100 * K, { r0: 220, r1: 20, life: 0.35, color: BUFFS.backup.color, width: 14 });
      fx.text(p.x, p.y - 236 * K, '復元しました！', { size: 32, color: BUFFS.backup.color, life: 1.6 });
      const said = slot('tea').said ?? '記憶が ちょっと とびました'; // 復元したときのひとこと。書かなければ AIニケちゃんの文、'' なら出さない
      if (said) fx.text(p.x, p.y - 200 * K, said, { size: 19, color: '#ffffff', life: 1.8 });
      return true;
    },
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
    // 奥義の発動地点は演出にだけ使う。設置技とは独立し、再発動で時間を更新。
    startConcert() {
      if (C.id === 'erise') buffs.concert = { t: 20, max: 20, x: p.x, y: p.y };
    },
    drawConcertBackdrop(g, w, h, camX, camY, zoom) {
      if (has('concert')) {
        const live = buffs.concert;
        drawConcert(g, { age: live.max - live.t, t: live.t }, w, h, (live.x - camX) * zoom, (live.y - 120 - camY) * zoom);
      }
    },
    // 画面に出す、続いている効果の一覧
    list() {
      const out = [];
      for (const id of Object.keys(BUFFS)) if (has(id)) out.push({ id, name: nameOf(id), color: BUFFS[id].color, t: buffs[id].t, max: buffs[id].max });
      // 学習は、残り時間ではなく数。始まる前（0）は出さない
      if (learned > 0) out.push({ id: 'learn', name: '学習', color: LEARN_COLOR, t: learned, max: cfg.learn.max, count: `${learned}/${cfg.learn.max}` });
      return out;
    },
    clear() { divaAge = 1; for (const id of Object.keys(buffs)) delete buffs[id]; shards = []; stage = null; bloom = null; shell = null; logs = null; raid = null; sootT = 0; },

    // 毎コマ（やられ・必殺技の最中も進む）
    update(dt, flying) {
      if (divaAge < 1) divaAge += dt;
      for (const id of Object.keys(buffs)) {
        const b = buffs[id];
        if (b.t <= 0) continue;
        b.t -= dt;
        if (b.t <= 0) {
          if (!PLACED.has(id)) { fx.text(p.x, p.y - 210 * K, `${nameOf(id)} おわり`, { size: 18, color: '#cfd3dc', life: 0.9 }); audio.sfx('ui_cancel', { vol: 0.4 }); }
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
      if (has('encore') && card) { if (tick && Math.random() < 0.3) fx.add({ kind: 'card', x: p.x + (Math.random() - 0.5) * 80, y: p.y - (60 + Math.random() * 130) * K, vx: 0, vy: -70, life: 0.6, size: 22, color: Math.random() < 0.5 ? col2 : col1, rot: Math.random() * 6, spin: 5 }); }
      else if (has('encore') && tick && Math.random() < 0.35) fx.add({ kind: 'note', x: p.x + (Math.random() - 0.5) * 80, y: p.y - (60 + Math.random() * 130) * K, vx: 0, vy: -70, life: 0.6, size: 26, color: Math.random() < 0.5 ? col2 : col1, variant: Math.floor(Math.random() * 3), rot: (Math.random() - 0.5) * 0.5 });

      if (logs) {
        logs.tick -= dt;
        while (logs && logs.tick <= 0) { logs.tick += 0.075; dropLog(); logs.n -= 1; if (logs.n <= 0) logs = null; }
      }
      if (raid) {
        raid.tick -= dt;
        while (raid && raid.tick <= 0) { raid.tick += 0.1; dropMissile(); raid.n -= 1; if (raid.n <= 0) raid = null; }
      }
      if (sootT > 0) {
        sootT -= dt;
        if (tick) fx.smoke(p.x + (Math.random() - 0.5) * 40 * K, p.y - (185 + Math.random() * 25) * K);
      }
      if (has('backup') && tick && Math.random() < 0.4) fx.mote(p.x + (Math.random() - 0.5) * 80, p.y - Math.random() * 130 * K, BUFFS.backup.color);
      if (shell) {
        // 花火玉が上がる（放物線ではなく、勢いよく上がって、上で止まる）
        shell.t += dt;
        const u = Math.min(1, shell.t / shell.dur), e = 1 - (1 - u) * (1 - u);
        shell.x = shell.x0 + (shell.tx - shell.x0) * u; shell.y = shell.y0 + (shell.ty - shell.y0) * e;
        fx.spark(shell.x, shell.y, '#ffe9a0', 1, 120);
        if (u >= 1) {
          const c = slot('pillar'), R = c.r || 300, sec = c.sec || 7;
          audio.sfx('special_hit'); fx.shake(12, 0.5); fx.flash('#ffe6ef', 0.45, 0.25);
          fx.firework(shell.tx, shell.ty, { r: R, colors: [col1, col2] });
          fx.ring(shell.tx, shell.ty, { r1: R, life: 0.4, color: col1, width: 16 });
          const rect = { x: shell.tx - R, y: shell.ty - R, w: R * 2, h: R * 2 + 120 };
          world.hitEnemies(rect, { dmg: c.dmg || 34, kb: [520, -520], stun: 1.0, special: true, heavy: true, radial: shell.tx, dir: p.facing }, null);
          world.clearEnemyShots(rect);
          bloom = { x: shell.tx, y: shell.ty, r: R, t: sec, max: sec, tick: 0.2, age: 0, burst: 1.4 };
          buffs.bloom = { t: sec, max: sec };
          fx.text(shell.tx, shell.ty - R * 0.5, `${nameOf('bloom')}！`, { size: 30, color: BUFFS.bloom.color, life: 1.2 });
          shell = null;
        }
      }
      if (bloom) {
        const c = slot('pillar');
        bloom.t -= dt; bloom.age += dt; bloom.tick -= dt; bloom.burst -= dt;
        if (bloom.tick <= 0) {
          bloom.tick = 0.13;
          // 火の粉：開いた所から、少し広がりながら落ちる
          shard({ x: bloom.x + (Math.random() - 0.5) * bloom.r * 1.5, y: bloom.y + (Math.random() - 0.5) * 60, vx: (Math.random() - 0.5) * 90, vy: 180, grav: 900,
            life: 1.5, dmg: c.rain || 6, r: 13, size: 22, skin: 'ember', quiet: true, chip: true, stun: 0.22, kb: [60, 60], color: Math.random() < 0.5 ? col2 : col1 });
        }
        // ときどき、小さな花火がもう一度開く（見た目だけ）
        if (bloom.burst <= 0 && bloom.t > 0.8) {
          bloom.burst = 1.1 + Math.random() * 0.6;
          fx.firework(bloom.x + (Math.random() - 0.5) * bloom.r * 1.2, bloom.y + (Math.random() - 0.5) * 90, { r: bloom.r * (0.3 + Math.random() * 0.2), life: 0.8, n: 14, colors: Math.random() < 0.5 ? [col2, col1] : [col1, '#ffffff'] });
          audio.sfx('shot', { vol: 0.2 });
        }
        if (bloom.t <= 0) bloom = null;
      }
      if (stage) {
        const c = slot('pillar');
        stage.t -= dt; stage.age += dt; stage.tick -= dt;
        if (stage.tick <= 0) {
          stage.tick = 0.45 + (C.id === 'erise' ? stage.tick : 0);
          const accent = C.id === 'erise' && ++stage.beats % 4 === 0;
          if (accent) {
            stage.lastBeat = stage.age;
            world.clearEnemyShots(stageRect());
            for (const d of [-0.68, 0, 0.68]) {
              fx.pillar(stage.x + d * stage.w, stage.y + 40, { rgb: C.rgb, core: C.core, cross: false, life: 0.46, w: 110 });
            }
          }
          const set = new Set();
          world.hitEnemies(stageRect(), { dmg: (c.dmg || 4) * (accent ? 3 : 1), pullTo: accent ? stage.x : null, kb: [0, -60], stun: 0.25, special: true, quiet: true, noCombo: true, chip: true, dir: p.facing }, set);
          // 見とれて、動きが鈍る
          for (const e of set) sp.slow(e, 0.7, c.mark || '♪');
        }
        if (stage.t <= 0) {
          // 自然に終わった時だけ発動。張り直しや戦闘終了では発動しない。
          if (C.id === 'erise' && c.finish) {
            const area = stageRect();
            world.clearEnemyShots(area);
            world.hitEnemies(area, { dmg: c.finish, kb: [120, -1050], radial: stage.x,
              stun: 0.9, heavy: true, launcher: true, special: true, dir: p.facing }, null);
            fx.pillar(stage.x, stage.y + 40, { rgb: C.rgb, core: C.core, cross: false, life: 0.75, w: 340 });
            for (const side of [-1, 1]) fx.notes(stage.x, stage.y - 150, 12, col1, side, col2);
            audio.sfx('special_hit', { vol: 0.65 });
          }
          fx.ring(stage.x, stage.y - 40, { r1: stage.w, life: 0.4, color: BUFFS.stage.color, width: 8 });
          stage = null;
        }
      }
    },

    // 自機より後ろに描くもの（舞台、体の後ろを回る結晶、足もとの輪、羽）
    drawBack(g) {
      if (stage) {
        drawStage(g);
        heartBurst(g, stage.x, stage.y - 185, stage.age - stage.lastBeat, 170);
      }
      heartBurst(g, p.x, p.y - 118 * K, divaAge, 244);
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
      if (C.id === 'erise' && p.spec === 'beam' && cs.n < slot('beam').pulses) {
        const left = beatTime(cs.n) - p.specT;
        g.save();
        g.translate(p.x, p.y - 126 * K);
        g.fillStyle = '#170e32eb';
        g.beginPath(); g.arc(0, 0, 36, 0, Math.PI * 2); g.fill();
        g.lineWidth = 5;
        g.strokeStyle = '#65fff2'; g.stroke();
        g.strokeStyle = Math.abs(left) <= windowSec ? '#fff' : '#ff80c9';
        g.beginPath(); g.arc(0, 0, 36 + left * 166, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = 'bold 21px sans-serif'; g.fillText('攻撃', 0, 1);
        for (let i = 0; i < slot('beam').pulses; ++i) {
          g.fillStyle = i === cs.n ? '#ff80c9' : i < cs.n ? '#65fff2' : '#fff';
          g.beginPath(); g.arc((i - 1.5) * 17, 53, i === cs.n ? 7 : 4, 0, Math.PI * 2); g.fill();
        }
        g.restore();
      }
      if (has('orbit')) for (const q of orbPts()) if (q.z >= 0) drawOrb(g, q, 1);
      if (shell) {
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(shell.x, shell.y, 1, shell.x, shell.y, 22);
        gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.4, 'rgba(255,233,160,0.8)'); gr.addColorStop(1, 'rgba(255,183,213,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(shell.x, shell.y, 22, 0, TAU); g.fill();
        g.restore();
      }
      if (has('backup')) {
        // 頭の横に浮かぶ、復元の1回ぶんの印（焼き芋。special.tea の mark が 'window' のキャラは、小窓）。残りが少なくなると点滅する
        const b = buffs.backup, a = b.t < 3 && Math.floor(b.t * 6) % 2 ? 0.35 : 0.95, mx = p.x - p.facing * 62 * K, my = p.y - 196 * K + Math.sin(world.time * 3) * 5;
        if (slot('tea').mark === 'window') drawWindow(g, mx, my, 44, C.color, 0, a, 2); else drawImo(g, mx, my, a);
      }
      for (const s of shards) {
        if (s.skin === 'self') {
          // 過去の自分：回りながら落ちてくる（少し透けた、紫がかった姿）
          const sh = assets.sheet(`${C.skey}p-move`), b0 = sh && sh.bbox && sh.bbox[0], bb = sh && sh.bbox && sh.bbox[s.frame];
          if (b0 && bb) {
            const sc = C.standH / b0.h * 0.82;
            g.save(); g.translate(s.x, s.y); g.rotate(s.rot + s.t * s.spin);
            g.globalAlpha *= 0.9 * Math.min(1, s.life / 0.2);
            drawFrame(g, `${C.skey}p-move`, s.frame, 0, bb.h * sc / 2, sc, s.flip);
            g.restore();
          }
          continue;
        }
        if (s.skin === 'missile') { drawMissile(g, s.x, s.y, s.size * 1.1, Math.atan2(s.vy, s.vx), s.color, s.t); continue; }
        if (s.skin === 'photo') { drawPhoto(g, s.x, s.y, s.size * 1.25, s.t * (s.spin || 12) * 0.35, 1, s.color === col1 ? 0 : 1); continue; }
        if (s.skin === 'card') {
          // カード：回りながら飛ぶ。後ろへ光の尾
          g.save(); g.translate(s.x, s.y);
          g.save(); g.rotate(Math.atan2(s.vy, s.vx)); g.globalCompositeOperation = 'lighter';
          g.fillStyle = `${s.color}55`; g.beginPath(); g.moveTo(-4, -9); g.lineTo(-s.size * 1.5, 0); g.lineTo(-4, 9); g.closePath(); g.fill();
          g.restore();
          drawCard(g, 0, 0, s.size, s.body || s.color, s.t * (s.spin || 12));
          g.restore();
          continue;
        }
        if (s.skin === 'ember') {
          // 火の粉：光の粒と、短い尾
          g.save(); g.globalCompositeOperation = 'lighter';
          const a = Math.min(1, s.life / 0.3);
          const gr = g.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.size * 0.7);
          gr.addColorStop(0, `rgba(255,255,255,${0.95 * a})`); gr.addColorStop(0.4, `${s.color}cc`); gr.addColorStop(1, `${s.color}00`);
          g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, s.size * 0.7, 0, TAU); g.fill();
          g.strokeStyle = `${s.color}88`; g.lineWidth = 3; g.lineCap = 'round';
          g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.05, s.y - s.vy * 0.05); g.stroke();
          g.restore();
          continue;
        }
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

  // 焼き芋（バックアップの印）
  function drawImo(g, x, y, a) {
    g.save(); g.translate(x, y); g.rotate(-0.5); g.globalAlpha *= a;
    const gr = g.createRadialGradient(0, 0, 2, 0, 0, 30);
    gr.addColorStop(0, 'rgba(255,196,107,0.55)'); gr.addColorStop(1, 'rgba(255,196,107,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
    g.fillStyle = '#7a2f4a'; g.strokeStyle = '#2a1016'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-17, 0); g.quadraticCurveTo(-8, -11, 4, -9); g.lineTo(8, 8); g.quadraticCurveTo(-8, 11, -17, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ffd35a'; g.beginPath(); g.ellipse(7, -0.5, 5, 9, -0.22, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }

  function drawStage(g) {
    if (slot('pillar').look === 'press') { drawPress(g, stage); return; } // 緊急会見（大鹿ニク）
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
    if (C.id === 'erise' && s.t <= 1) {
      g.strokeStyle = '#ff91d9'; g.lineWidth = 5;
      for (const side of [-1, 1]) {
        const x = s.x + side * s.w * Math.max(0, s.t);
        g.beginPath(); g.moveTo(x, s.y); g.lineTo(x, s.y - 400); g.stroke();
        for (let j = 0; j < 5; j++) {
          const y = s.y - 45 - 76 * j;
          g.beginPath(); g.moveTo(x + side * 22, y - 14); g.lineTo(x, y); g.lineTo(x + side * 22, y + 14); g.stroke();
        }
      }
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
