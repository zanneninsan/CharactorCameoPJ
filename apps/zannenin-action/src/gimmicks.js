// からくりの動き（色玉・色ブロック・ふみ板・動く床・風・鍵・ワープ・時間で出入りする床）。2026-12-25 追加。名前と数字は仮。
// 定義（名前・値・範囲）は stage-parts.js、絵は parts-draw.js。play.js からは、決まった呼び口だけを使う：
//   solid（地形の固さ）→ moverPath（動く床の位置）→ before（自機が動く前：風）→ after（動いた後：板・鍵・輪）→ hit（攻撃が当たった）→ drawBack・drawTile・drawMover・drawHud
// 使っていないステージでは作らない（createGimmicks が null を返す）ので、いまのステージの動きは変わらない。
import { PART_ENTS, PART_TILES, SLOPES, COLORS, COLOR_KEYS, isColorTile, BEAT, BEAT_WARN, moverAt, moverSec } from './stage-parts.js';
import { BODY } from './fonts.js';
import { drawMark, drawOrb, drawPlate, drawKey, drawWarp, drawWind, drawMoverBody, drawMoverPath, drawPartTile } from './parts-draw.js';

const TRICK = new Set(PART_TILES.filter((t) => t.group === 'trick').map((t) => t.ch));
const ORB_R = 26;          // 色玉の当たりの半径
const ORB_CD = 0.4;        // 続けて当たっても、この間は切り替わらない（3方向に飛ぶ弾・連打で、行ったり来たりしないように）
const WIND_UP = -430;      // 上向きの風で上がる速さ
const WIND_SIDE = 260;     // 横向きの風が運ぶ速さ
const GRAV = 2700;

export function usesParts(level) {
  return level.ents.some((e) => PART_ENTS[e.t]) || level.tiles.some((row) => row.some((c) => TRICK.has(c)));
}

// w：プレイの世界。env：{ T, tile(tx, ty), clear(tx, ty)（マスを空きにする）, sfx(name, opt), down()（下を押しているか） }
export function createGimmicks(w, env) {
  const level = w.level;
  if (!usesParts(level)) return null;
  const { T, tile } = env;
  const tog = {}, held = {}, back = {};     // tog：玉で切り替えた状態、held：ふみ板が効いている残り秒、back：戻るまでの秒（時間つきの玉）
  for (const c of COLOR_KEYS) { tog[c] = false; held[c] = 0; back[c] = 0; }
  const orbs = [], plates = [], winds = [], keys = [], warps = [];
  const hold = new Set();                   // いま現れたいが、体が重なっているので待っているマス
  const was = {};                           // 前のコマの、色の入・切と、時間の床の表裏
  const usedColors = COLOR_KEYS.filter((c) => level.tiles.some((r) => r.some((ch) => isColorTile(ch) && ch.toLowerCase() === c))
    || level.ents.some((e) => (PART_ENTS[e.t] && ((e.t === 'orb' || e.t === 'plate') ? e.color === c : String(e.link || '').toLowerCase() === c))));
  let nKeys = 0, warpAt = null, saved = null, beatT = 0;

  const on = (c) => tog[c] !== (held[c] > 0);
  const linked = (l) => !l || (l === l.toLowerCase() ? !on(l) : on(l.toLowerCase()));
  const beatIx = () => Math.floor(beatT / BEAT) % 2;
  // そのマスは、いま有ることになっているか（体が重なって待っているかは見ない）
  const present = (ch) => {
    if (ch === 'K') return true;
    if (ch === 't') return beatIx() === 0;
    if (ch === 'T') return beatIx() === 1;
    return ch === ch.toLowerCase() ? !on(ch) : on(ch.toLowerCase());
  };
  const ckey = (tx, ty) => tx + ty * level.w;

  for (const e of level.ents) {
    // y0：マスの下の辺、y：足もと（坂の上に置いた物は、坂の面の高さ）
    const x = (e.x + 0.5) * T, y0 = (e.y + 1) * T, sl = SLOPES[tile(e.x, e.y)], y = sl ? y0 - T * (sl[0] + sl[1]) / 2 : y0;
    if (e.t === 'orb') orbs.push({ e, x, y: y0 - T / 2, cd: 0, hitT: 9 });
    else if (e.t === 'plate') plates.push({ e, x, y, k: 0 });
    else if (e.t === 'key') keys.push({ e, x, y: y0 - T / 2, got: false });
    else if (e.t === 'warp') warps.push({ e, x, y, id: e.id });
    else if (e.t === 'wind') {
      const len = e.len * T, wid = e.wid * T, x0 = e.x * T;
      const box = e.dir === 'up' ? { x: x0, y: y - len, w: wid, h: len }
        : { x: e.dir === 'right' ? x0 : x0 + T - len, y: y - wid, w: len, h: wid };
      winds.push({ e, box, k: 1 });
    } else if (e.t === 'mover') {
      const o = { ...e, T, sec: moverSec(e), x0: (e.x + e.wid / 2) * T, y0: e.y * T };
      const l = { part: o, w: T * e.wid - 10, dx: 0, dy: 0, u: e.phase, idle: 0 };
      [l.x, l.y] = moverAt(o, kOf(l));
      w.lifts.push(l);
    }
  }
  for (const a of warps) a.to = warps.find((b, i) => b !== a && b.id === a.id && i > warps.indexOf(a)) || warps.find((b) => b !== a && b.id === a.id) || null;

  // 動く床の進み（u）を、通り道の位置（0〜1）にする
  function kOf(l) {
    const m = l.part.mode;
    if (m === 'ride') return l.u;
    if (m === 'swing') { const c = (l.u * 2) % 2; return c <= 1 ? c : 2 - c; }
    return l.u % 1;
  }
  // play/ground.js の stepGimmicks が、動く床ごとに毎コマ呼ぶ
  function moverPath(l, dt) {
    const o = l.part;
    if (linked(o.link)) {
      if (o.mode === 'ride') {
        const riding = w.player.ride === l && !w.player.dead;
        if (riding) { l.idle = 0; l.u = Math.min(1, l.u + dt / o.sec); } else { l.idle += dt; if (l.idle > 1.6) l.u = Math.max(0, l.u - dt / o.sec); }
      } else l.u += dt / (o.mode === 'swing' ? o.sec * 2 : o.sec);
    }
    return moverAt(o, kOf(l));
  }

  const bodies = () => [w.player, ...w.enemies.filter((e) => !e.dead)];
  // 体が重なっているマス（現れさせない）を覚える
  function holdUnder(test) {
    for (const b of bodies()) {
      const tx0 = Math.floor((b.x - b.w / 2 + 1) / T), tx1 = Math.floor((b.x + b.w / 2 - 1) / T), ty0 = Math.floor((b.y - b.h + 1) / T), ty1 = Math.floor((b.y - 1) / T);
      for (let ty = ty0; ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) if (test(tile(tx, ty))) hold.add(ckey(tx, ty));
    }
  }
  function releaseHold() {
    if (!hold.size) return;
    const bs = bodies();
    for (const key of hold) {
      const tx = key % level.w, ty = Math.floor(key / level.w);
      if (!bs.some((b) => b.x + b.w / 2 > tx * T && b.x - b.w / 2 < (tx + 1) * T && b.y > ty * T && b.y - b.h < (ty + 1) * T)) hold.delete(key);
    }
  }
  // 色と時間の状態が変わったら、いま現れるマスのうち、体が重なっている所を待たせる
  function watch() {
    for (const c of usedColors) {
      const v = on(c);
      if (was[c] === undefined) { was[c] = v; continue; }
      if (was[c] !== v) { was[c] = v; holdUnder((ch) => ch === (v ? c.toUpperCase() : c)); }
    }
    const b = beatIx();
    if (was.beat !== undefined && was.beat !== b) holdUnder((ch) => ch === (b ? 'T' : 't'));
    was.beat = b;
  }

  function flash(x, y, c) {
    const v = on(c);
    env.sfx('switch');
    w.fx.ring(x, y, { r1: 120, life: 0.3, color: COLORS[c].hex, width: 8 });
    w.fx.text(x, y - 52, `${COLORS[c].name}${COLORS[c].mark}${v ? '　入' : '　切'}`, { size: 22, color: COLORS[c].light, life: 0.9 });
  }

  // 自機をよこへ運ぶ（壁にはめり込ませない）
  function nudge(p, v, dt) {
    const b = { x: p.x, y: p.y, w: p.w, h: p.h, vx: v, vy: 0, onGround: p.onGround, dropT: 0 };
    w.moveBody(b, dt);
    p.x = b.x;
    if (p.onGround && b.onGround) p.y = b.y;
  }

  const inBox = (p, b) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y - p.h * 0.5 < b.y + b.h;

  return {
    on, linked, tog, colors: usedColors, warps, orbs,
    // いまの状態を読む（自動で通す道具 tools/stage-bot.js 用）
    peek: () => ({ tog, held, back, beatT, got: keys.map((k) => k.got) }),
    get keys() { return nKeys; },
    // 顔の下に、使っている色の入・切と、持っている鍵の数を縦に並べる
    drawHud(g, outlined) {
      let y = 138;
      const row = (paint, label, color, wide = 0) => {
        g.fillStyle = 'rgba(21,18,23,0.88)'; g.beginPath(); g.roundRect(20, y - 14, 76 + wide, 28, 8); g.fill();
        paint(y);
        g.textAlign = 'left'; g.font = `900 16px ${BODY}`; outlined(g, label, 56, y + 6, color, 3);
        y += 33;
      };
      g.save();
      for (const c of usedColors) {
        // 時間で戻る玉・ふみ板は、玉が画面の外でも分かるように、残り秒も出す
        const on1 = on(c), rest = Math.ceil(back[c] > 0 ? back[c] : held[c] > 0.3 ? held[c] : 0);
        row((yy) => { g.fillStyle = on1 ? COLORS[c].hex : 'rgba(255,255,255,0.12)'; g.strokeStyle = COLORS[c].hex; g.lineWidth = 2.5; g.beginPath(); g.arc(38, yy, 11, 0, Math.PI * 2); g.fill(); g.stroke(); drawMark(g, c, 38, yy, 6); }, `${on1 ? '入' : '切'}${rest ? `　${rest}` : ''}`, on1 ? '#fff' : '#b9b2c4', rest ? 36 : 0);
      }
      if (nKeys > 0) row((yy) => { g.save(); g.translate(38, yy); g.scale(0.5, 0.5); drawKey(g, 0, 0, 1); g.restore(); }, `×${nKeys}`, '#ffd84a');
      g.restore();
    },
    solid(ch, tx, ty) { return TRICK.has(ch) && present(ch) && !hold.has(ckey(tx, ty)); },
    moverPath,
    // 自機が動く前
    before(dt) {
      const p = w.player;
      beatT += dt;
      for (const c of COLOR_KEYS) {
        if (held[c] > 0) held[c] -= dt;
        if (back[c] > 0) { back[c] -= dt; if (back[c] <= 0) { tog[c] = !tog[c]; env.sfx('switch', { vol: 0.5 }); } }
      }
      for (const wd of winds) {
        wd.on = linked(wd.e.link);
        wd.k += ((wd.on ? 1 : 0) - wd.k) * Math.min(1, dt * 8);
        if (!wd.on || p.dead || p.locked() || p.state === 'dash' || p.flying || !inBox(p, wd.box)) continue;
        if (wd.e.dir === 'up') {
          const want = env.down() ? 170 : WIND_UP;
          if (p.vy > want) p.vy = Math.max(want, p.vy - (GRAV + 2600) * dt);
        } else nudge(p, wd.e.dir === 'right' ? WIND_SIDE : -WIND_SIDE, dt);
      }
      watch();
    },
    // 自機が動いた後
    after(dt) {
      const p = w.player;
      releaseHold();
      for (const o of orbs) { if (o.cd > 0) o.cd -= dt; o.hitT += dt; }
      // ふみ板
      for (const pl of plates) {
        let down = false;
        for (const b of bodies()) if (b.onGround && !b.dead && Math.abs(b.x - pl.x) < b.w / 2 + 24 && Math.abs(b.y - pl.y) < 6) { down = true; break; }
        if (down) {
          if (!pl.down) env.sfx('switch', { vol: 0.7 });
          held[pl.e.color] = Math.max(held[pl.e.color], pl.e.sec + dt * 1.5, 0.05);
        }
        pl.down = down; pl.k += ((down ? 1 : 0) - pl.k) * Math.min(1, dt * 18);
      }
      if (!p.dead) {
        const near = (x, y, rx) => Math.abs(p.x - x) < rx + p.w / 2 && y > p.y - p.h - 20 && y < p.y + 20;
        for (const k of keys) {
          if (k.got || !near(k.x, k.y, 24)) continue;
          k.got = true; nKeys += 1; env.sfx('relic');
          w.fx.spark(k.x, k.y, '#ffd84a', 14, 420); w.fx.text(k.x, k.y - 44, `鍵 ×${nKeys}`, { size: 26, color: '#ffd84a', life: 1.1 });
        }
        // 鍵の扉：触れたら、つながった扉をまとめて開く
        const tx0 = Math.floor((p.x - p.w / 2 - 5) / T), tx1 = Math.floor((p.x + p.w / 2 + 5) / T), ty0 = Math.floor((p.y - p.h - 4) / T), ty1 = Math.floor((p.y + 3) / T);
        let door = null;
        for (let ty = ty0; ty <= ty1 && !door; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) if (tx >= 0 && tx < level.w && ty >= 0 && ty < level.h && tile(tx, ty) === 'K') { door = [tx, ty]; break; }
        if (door) {
          if (nKeys > 0) {
            nKeys -= 1;
            const todo = [door];
            while (todo.length) {
              const [x, y] = todo.pop();
              if (x < 0 || y < 0 || x >= level.w || y >= level.h || tile(x, y) !== 'K') continue;
              env.clear(x, y); w.fx.debris((x + 0.5) * T, (y + 0.5) * T, '#d4a72c', 6, 320);
              todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
            }
            env.sfx('switch'); env.sfx('break_block');
            w.fx.text((door[0] + 0.5) * T, door[1] * T - 20, '扉が開いた', { size: 24, color: '#ffe9a0', life: 1.2 });
          } else if (!w.msg || w.msg.t <= 0) w.msg = { text: '鍵が要る', t: 1.2 };
        }
        // ワープの輪：くぐったら、相手の輪へ。出た輪から離れるまでは、もう一度くぐったことにしない
        const at = warps.find((q) => q.to && Math.abs(p.x - q.x) < 34 && p.y > q.y - 110 && p.y < q.y + 12) || null;
        if (at && at !== warpAt && !p.locked()) {
          const to = at.to, dy = Math.min(0, p.y - at.y);
          w.fx.ring(at.x, at.y - 70, { r1: 140, life: 0.35, color: '#b48cff', width: 10 });
          p.x = to.x; p.y = to.y + dy; p.ride = null; p.inv = Math.max(p.inv, 0.35);
          w.fx.ring(to.x, to.y - 70, { r1: 160, life: 0.45, color: '#e0ccff', width: 12 }); w.fx.flash('#e8dcff', 0.4, 0.25);
          env.sfx('doublejump'); env.sfx('relic', { vol: 0.4 });
          w.camSnap = true; warpAt = to;
        } else if (!at) warpAt = null;
      }
      watch();
    },
    // 攻撃・弾が当たった（play/combat.js の hitEnemies から）。必殺技・奥義では動かない
    hit(rect, spec) {
      if (spec.special) return;
      for (const o of orbs) {
        if (rect.x > o.x + ORB_R || rect.x + rect.w < o.x - ORB_R || rect.y > o.y + ORB_R || rect.y + rect.h < o.y - ORB_R) continue;
        const ok = o.e.by === 'both' || (o.e.by === 'shot') === !!spec.shot;
        if (spec.shot) spec.bounced = true; // 弾は、玉に当たると消える（向こうの玉まで、まとめて動かない）
        if (o.cd > 0) continue;
        o.cd = ORB_CD;
        if (!ok) { env.sfx('ui_cancel', { vol: 0.5 }); w.fx.text(o.x, o.y - 48, o.e.by === 'shot' ? '弾でないと動かない' : '打撃でないと動かない', { size: 18, color: '#ddd', life: 0.9 }); continue; }
        const c = o.e.color;
        o.hitT = 0;
        if (o.e.sec > 0) { if (back[c] <= 0) tog[c] = !tog[c]; back[c] = o.e.sec; } else { tog[c] = !tog[c]; back[c] = 0; }
        flash(o.x, o.y, c);
      }
      watch();
    },
    // 中間の鐘：いまの色の状態を覚え、やられて戻ったときに、その状態へ戻す（閉まった扉の前に戻されて、進めなくなるのを防ぐ）
    mark() { saved = { ...tog }; for (const c of COLOR_KEYS) if (back[c] > 0) saved[c] = !saved[c]; },
    restore() {
      for (const c of COLOR_KEYS) { tog[c] = saved ? saved[c] : false; back[c] = 0; held[c] = 0; }
      warpAt = null; watch(); releaseHold();
    },
    // ---- 描画 ----
    // 絵のうち、地形のうしろ（通り道の点線・風・輪）
    drawBack(g, v) {
      for (const l of w.lifts) if (l.part) drawMoverPath(g, l.part, linked(l.part.link) ? 0.5 : 0.22);
      const seen = (x, y, m) => x > v.x - m && x < v.x + v.w + m && y > v.y - m && y < v.y + v.h + m;
      for (const wd of winds) if (wd.box.x < v.x + v.w && wd.box.x + wd.box.w > v.x && wd.box.y < v.y + v.h && wd.box.y + wd.box.h > v.y) drawWind(g, wd.box, wd.e, w.time, wd.k, linked(wd.e.link));
      for (const q of warps) if (seen(q.x, q.y, 160)) drawWarp(g, q.x, q.y, q.id, w.time, !!q.to);
      for (const pl of plates) if (seen(pl.x, pl.y, 100)) drawPlate(g, pl.x, pl.y, pl.e.color, pl.k);
      for (const o of orbs) if (seen(o.x, o.y, 100)) drawOrb(g, o.x, o.y, o.e.color, { on: on(o.e.color), by: o.e.by, left: o.e.sec > 0 ? Math.max(0, back[o.e.color]) / o.e.sec : 0, t: w.time, hit: o.hitT, timed: o.e.sec > 0 });
      for (const k of keys) if (!k.got && seen(k.x, k.y, 80)) drawKey(g, k.x, k.y + Math.sin(w.time * 2.6) * 5, 1);
    },
    // からくりのタイル。描いたら true
    drawTile(g, ch, tx, ty) {
      if (!TRICK.has(ch)) return false;
      const up = present(ch) && !hold.has(ckey(tx, ty));
      let a = 1;
      if (!up) a = ch === 'K' ? 1 : 0.2;
      else if (ch === 't' || ch === 'T') { const left = BEAT - (beatT % BEAT); if (left < BEAT_WARN) a = Math.floor(left * 12) % 2 ? 0.55 : 1; }
      const same = (x, y) => tile(x, y) === ch;
      drawPartTile(g, ch, tx * T, ty * T, { alpha: a, ghost: !up, same: { l: same(tx - 1, ty), r: same(tx + 1, ty), u: same(tx, ty - 1), d: same(tx, ty + 1) } });
      return true;
    },
    drawMover(g, l) { drawMoverBody(g, l.x, l.y, l.part.wid, l.part.link, linked(l.part.link)); },
  };
}
