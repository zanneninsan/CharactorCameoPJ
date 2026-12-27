// 遊ぶ画面の、足場：地形の当たり、置いてある物、戻る場所、しかけ（動く床・門・崩れる床・ばね・噴き出し口）の1コマ。
import { ENT_DEFS, tileAt, setTile } from '../level.js';
import { UNSTEADY, COMEBACK, SLOPES } from '../stage-parts.js';
import { hasSlopes, createTerrain } from '../slopes.js';
import { assets } from '../assets.js';
import { save } from '../save.js';
import { sealPlaces } from '../levels.js';
import { currentChar, charText } from '../characters.js';
import { MOUSE_CAPABLE } from '../input.js';
import { T, VW, ITEM_FRAME, GEYSER_H } from './const.js';
import { TOUCH_UI, touchSignText, keySignText, mouseSignText } from './controls-help.js';

// 地形の当たり（固い床・坂・動く床・こわせる箱）を w へ付ける。w.moveBody などは、自機・敵・弾が使う。
export function setupGround(app, w) {
  const { level, fx } = w;
  // ---- 地形との当たり ----
  // 固いタイルか。崩れる床は消えている間、門は開いている間だけ、すり抜ける。
  w.crumble = new Map(); // 崩れる床の状態。キーは tx + ty * 幅。{ shake: 残り秒, gone: 消えているか, back: 戻るまでの秒 }
  w.gatesOpen = false; w.gateWant = false;
  const ckey = (tx, ty) => tx + ty * level.w;
  const isSolidAt = (tx, ty) => {
    const c = tileAt(level, tx, ty);
    if (c === '#' || c === 'B' || c === '~') return true;
    if (c === 'C') { const st = w.crumble.get(ckey(tx, ty)); return !(st && st.gone); }
    if (c === 'G') return !w.gatesOpen;
    return w.gim ? w.gim.solid(c, tx, ty) : false; // 色ブロック・時間の床・鍵の扉（gimmicks.js）
  };
  // 門のマスに居る敵を、左右の近い方の、立てる所へずらす（onGate：門に重なっているか）。4マスまでに無ければ、ずらさない
  w.shiftOffGate = (e, onGate) => {
    const x0 = e.x, hw = e.w / 2 - 1, tx = Math.floor(e.x / T);
    const free = () => {
      const a = Math.floor((e.x - hw) / T), b = Math.floor((e.x + hw) / T);
      for (let x = a; x <= b; x += 1) { for (let y = Math.floor((e.y - e.h) / T); y <= Math.floor((e.y - 1) / T); y += 1) if (isSolidAt(x, y) || SLOPES[tileAt(level, x, y)]) return false; if (!isSolidAt(x, Math.floor((e.y + 1) / T))) return false; }
      return a >= 0 && b < level.w && !onGate(e);
    };
    for (let k = 1; k <= 4; k += 1) for (const s of [Math.sign(x0 - (tx + 0.5) * T) || 1, -Math.sign(x0 - (tx + 0.5) * T) || -1]) { e.x = (tx + s * k + 0.5) * T; if (free()) return true; }
    e.x = x0; return false;
  };
  // 坂（slopes.js）。1つも無いステージでは null で、下の moveBody が、いままでの計算のまま動く
  w.terrain = hasSlopes(level) ? createTerrain({ T, tile: (tx, ty) => tileAt(level, tx, ty), solid: isSolidAt, oneway: (tx, ty) => tileAt(level, tx, ty) === '=' }) : null;
  const isSlope = (tx, ty) => !!SLOPES[tileAt(level, tx, ty)];
  w.solid = isSolidAt;
  // 弾にとっての壁。門は格子なので、弾はすり抜ける（門の向こうのスイッチを撃てる）。
  w.shotSolid = (tx, ty) => tileAt(level, tx, ty) !== 'G' && isSolidAt(tx, ty);
  // 弾がその点で止まるか（坂は、面より下だけ）
  w.shotBlocked = (x, y) => w.shotSolid(Math.floor(x / T), Math.floor(y / T)) || (!!w.terrain && w.terrain.inside(x, y));
  w.solidOrPlat = (tx, ty) => isSolidAt(tx, ty) || tileAt(level, tx, ty) === '=' || (!!w.terrain && isSlope(tx, ty));
  // 足もとがぬるぬる床か（自機の加速が鈍る）。坂は、真下のマスがぬるぬる床なら、坂もすべる
  w.slipAt = (b) => {
    const c = w.terrain && w.terrain.cellAt(b);
    if (c) return tileAt(level, c.tx, c.ty + 1) === '~';
    return tileAt(level, Math.floor(b.x / T), Math.floor((b.y + 2) / T)) === '~';
  };
  // すべる坂の傾き（右へ下がるほど＋。すべらない所は 0）
  w.slideAt = (b) => (w.terrain && w.slipAt(b) ? w.terrain.gradeAt(b) : 0);
  // 動く床（上からだけ乗れる。乗れるのは自機だけ）
  w.lifts = [];
  w.onOneWay = (b) => {
    if (w.terrain && w.terrain.cellAt(b)) return false;
    const ty = Math.floor((b.y + 2) / T);
    const tx0 = Math.floor((b.x - b.w / 2) / T), tx1 = Math.floor((b.x + b.w / 2 - 0.01) / T);
    let any = false;
    for (let tx = tx0; tx <= tx1; tx += 1) { if (isSolidAt(tx, ty)) return false; if (tileAt(level, tx, ty) === '=') any = true; }
    return any || !!b.ride;
  };
  w.moveBody = (b, dt) => {
    if (w.terrain) { w.terrain.move(b, dt, b === w.player ? w.lifts : null); return; }
    b.hitWall = 0;
    // 横
    b.x += b.vx * dt;
    let top = b.y - b.h, bottom = b.y;
    let ty0 = Math.floor(top / T), ty1 = Math.floor((bottom - 0.01) / T);
    if (b.vx > 0) {
      const tx = Math.floor((b.x + b.w / 2) / T);
      for (let ty = ty0; ty <= ty1; ty += 1) if (isSolidAt(tx, ty)) { b.x = tx * T - b.w / 2 - 0.01; b.vx = 0; b.hitWall = 1; break; }
    } else if (b.vx < 0) {
      const tx = Math.floor((b.x - b.w / 2) / T);
      for (let ty = ty0; ty <= ty1; ty += 1) if (isSolidAt(tx, ty)) { b.x = (tx + 1) * T + b.w / 2 + 0.01; b.vx = 0; b.hitWall = -1; break; }
    }
    // 縦
    const prevBottom = b.y;
    b.y += b.vy * dt;
    b.onGround = false;
    const tx0 = Math.floor((b.x - b.w / 2) / T), tx1 = Math.floor((b.x + b.w / 2 - 0.01) / T);
    const isP = b === w.player;
    if (isP) b.ride = null;
    if (b.vy >= 0) {
      // 動く床（自機だけ）。前のコマで床より上にいて、今のコマで床の高さを越えたら乗る。
      if (isP && !(b.dropT > 0)) {
        for (const l of w.lifts) {
          if (b.x + b.w / 2 > l.x - l.w / 2 && b.x - b.w / 2 < l.x + l.w / 2 && prevBottom <= l.y + Math.max(6, Math.abs(l.dy) + 3) && b.y >= l.y) { b.y = l.y; b.vy = 0; b.onGround = true; b.ride = l; break; }
        }
      }
      const ty = Math.floor(b.y / T);
      for (let tx = tx0; tx <= tx1; tx += 1) {
        if (isSolidAt(tx, ty) || (tileAt(level, tx, ty) === '=' && !(b.dropT > 0) && prevBottom <= ty * T + 0.5)) { if (b.y > ty * T || !b.onGround) { b.y = ty * T; if (isP) b.ride = null; } b.vy = 0; b.onGround = true; break; }
      }
    } else {
      const ty = Math.floor((b.y - b.h) / T);
      for (let tx = tx0; tx <= tx1; tx += 1) if (isSolidAt(tx, ty)) { b.y = (ty + 1) * T + b.h; b.vy = 0; break; }
    }
  };
  w.breakTiles = (r) => {
    const tx0 = Math.floor(r.x / T), tx1 = Math.floor((r.x + r.w) / T), ty0 = Math.floor(r.y / T), ty1 = Math.floor((r.y + r.h) / T);
    let n = 0;
    for (let ty = ty0; ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) {
      if (tx < 0 || tx >= level.w || ty < 0 || ty >= level.h) continue;
      if (level.tiles[ty][tx] === 'B') {
        setTile(level, tx, ty, '.'); n += 1;
        const cx = tx * T + T / 2, cy = ty * T + T / 2;
        fx.debris(cx, cy, level.theme === 'shimokita' ? '#a9773f' : level.theme === 'neosaitama' ? '#ff4fd8' : '#d4a72c', 8);
        if (Math.random() < 0.35) w.spawnItem('coin', cx, cy, (Math.random() - 0.5) * 200, -380);
      }
    }
    if (n) { app.audio.sfx('break_block'); fx.shake(4, 0.12); w.dopa?.event('break'); }
    return n;
  };
  // 足もとの高さ。坂のマスに置いた物は、坂の面に立たせる
  const footY = (e, x) => (w.terrain && isSlope(Math.floor(x / T), e.y) ? w.terrain.surf(Math.floor(x / T), e.y, x) : (e.y + 1) * T);
  return { isSolidAt, isSlope, footY };
}

// 置いてある物（しかけ・立て札・敵・アイテム・金の印）を並べ、落ちた・やられたあとに戻る場所（w.safeSpot）を用意する。返す物は、始まりの場所。p は、面の始め方（play.js の params）
export function placeEnts(app, w, p, { isSolidAt, isSlope, footY, spawnFromEnt }) {
  const { level } = w;
  // ---- 配置物 ----
  let start = null;
  for (const e of level.ents) {
    const cx = (e.x + 0.5) * T, fy = footY(e, cx);
    switch (e.t) {
      case 'start': start = { x: cx, y: fy }; break;
      case 'goal': w.props.push({ t: 'goal', x: cx, y: fy }); break;
      case 'checkpoint': w.props.push({ t: 'checkpoint', x: cx, y: fy, on: false }); break;
      // 文は、読むたびに作る（ポーズで操作の形を替えると、ボタンの名前・押し方が変わるため）
      case 'sign': w.props.push({ t: 'sign', x: cx, y: fy, get text() { const s = e.text || ''; return charText(currentChar(assets), p.from === 'story' ? (TOUCH_UI ? touchSignText(s) : keySignText(s)) : s); }, textMouse: MOUSE_CAPABLE && p.from === 'story' ? charText(currentChar(assets), mouseSignText(e.text || '')) : null }); break;
      case 'chest': w.props.push({ t: 'chest', x: cx, y: fy, open: false }); break;
      case 'spring': w.props.push({ t: 'spring', x: cx, y: fy, ext: 0 }); break;
      case 'switch': w.props.push({ t: 'switch', x: cx, y: fy, cd: 0 }); break;
      case 'stall': w.props.push({ t: 'stall', x: cx, y: fy }); break;
      case 'inkpost': w.props.push({ t: 'inkpost', x: cx + T / 2, y: fy, count: 0, need: 3, cd: 0.8, done: false, sq: 1 }); break;
      // 噴き出し口は、置いた列でタイミングをずらす（1マスおきに並べると、となりと交互に噴く）
      case 'geyser': w.props.push({ t: 'geyser', x: cx, y: fy, ph: (e.x % 4) * 0.8, on: false }); break;
      case 'lift': case 'liftv': {
        // 置いた位置と、そこから dist マス先の間を行き来する。床の上の面は、置いたマスの上の辺。
        const dist = Math.max(-12, Math.min(12, parseInt(e.dist, 10) || 0));
        const x0 = (e.x + 1.5) * T, y0 = e.y * T;
        w.lifts.push({ x: x0, y: y0, x0, y0, w: T * 3 - 10, mx: e.t === 'lift' ? dist * T : 0, my: e.t === 'liftv' ? -dist * T : 0, period: 1.8 + Math.abs(dist) * 0.85, dx: 0, dy: 0 });
        break;
      }
      default:
        if (ENT_DEFS[e.t] && ENT_DEFS[e.t].group === 'enemy') { if (spawnFromEnt(e)) w.foes += 1; }
        else if (ITEM_FRAME[e.t] != null) w.spawnItem(e.t, cx, fy - T * 0.45, 0, 0, true);
        break;
    }
  }
  // かくし収集物「金の印」：ものがたりの話にだけ置く。もう取ってある印は、うすく出すだけ。
  if (p.from === 'story' && p.stageId) {
    const have = save.data.seals[p.stageId] || 0;
    sealPlaces(p.stageId, level).forEach((s, i) => { const had = !!(have & (1 << i)); w.seals.push({ i, x: s.x, y: s.y, got: had, t: i * 1.3 }); });
  }
  if (p.startAt) { const sx = (p.startAt.x + 0.5) * T; start = { x: sx, y: footY(p.startAt, sx) }; }
  // 落ちた・やられたあとに戻る場所。(x, y) の足もとが固く、いま体の入る所なら、そのまま返す。だめなら、近い列から（列の中では上から）地面を探す：
  // 1. 体の入る所で、あとから固いマスが現れる所（COMEBACK）も重ならない　2. いまは体が入る　3. 足もとのすぐ上だけは空いている
  // 体が固いマスの中に戻されると、横へ押し出されて穴へ落ちたり、坂のあるステージでは床を抜けたりする（slopes.js は、上が固いマスの面を床と見ない）
  const tall = currentChar(assets).body.h;
  const room = (tx, foot, bad) => { for (let ty = Math.floor((foot - tall + 1) / T); ty < Math.floor((foot + 2) / T); ty += 1) if (bad(tx, ty)) return false; return true; };
  const mayFill = (tx, ty) => isSolidAt(tx, ty) || COMEBACK.includes(tileAt(level, tx, ty));
  w.safeSpot = (x, y) => {
    const tx0 = Math.max(0, Math.min(level.w - 1, Math.floor(x / T)));
    // 崩れる床は、戻る場所にしない（戻った足もとがまた崩れるため）
    const ty0 = Math.floor((y + 2) / T);
    if (w.solidOrPlat(tx0, ty0) && !UNSTEADY.includes(tileAt(level, tx0, ty0)) && room(tx0, y, isSolidAt)) return { x, y };
    let now = null, last = null;
    for (let d = 0; d < level.w; d += 1) {
      for (const tx of d === 0 ? [tx0] : [tx0 - d, tx0 + d]) {
        if (tx < 0 || tx >= level.w) continue;
        for (let ty = 1; ty < level.h; ty += 1) {
          if (!isSolidAt(tx, ty) || UNSTEADY.includes(tileAt(level, tx, ty)) || isSolidAt(tx, ty - 1)) continue;
          const s = { x: (tx + 0.5) * T, y: isSlope(tx, ty - 1) ? w.terrain.surf(tx, ty - 1, (tx + 0.5) * T) : ty * T };
          if (room(tx, s.y, mayFill)) return s;
          if (room(tx, s.y, isSolidAt)) now ||= s; else last ||= s;
        }
      }
    }
    return now || last || { x, y: Math.min(y, 3 * T) }; // 地面がどこにも無いステージ
  };
  // スタートが無いステージ：左端に近い地面の上
  if (!start) start = w.safeSpot(1.5 * T, -T);
  return start;
}

// しかけ（自機が動く前）：動く床を進め、乗っている自機を運ぶ。門の開け閉め。
export function stepGimmicks(w, dt) {
  const p = w.player, level = w.level;
  for (const l of w.lifts) {
    l.t = (l.t || 0) + dt;
    const k = 0.5 - 0.5 * Math.cos((l.t / l.period) * Math.PI * 2);
    const [nx, ny] = l.part ? w.gim.moverPath(l, dt) : [l.x0 + l.mx * k, l.y0 + l.my * k];
    l.dx = nx - l.x; l.dy = ny - l.y; l.x = nx; l.y = ny;
    if (p.ride === l && !p.dead) {
      // 床といっしょに動く。横は、壁にめり込むなら運ばない。
      const ox = p.x; p.x += l.dx;
      const tx = Math.floor((p.x + Math.sign(l.dx) * p.w / 2) / T);
      for (let ty = Math.floor((l.y - p.h) / T); ty <= Math.floor((l.y - 1) / T); ty += 1) if (w.solid(tx, ty)) { p.x = ox; break; }
      const tr = w.terrain, y0 = l.y - l.dy;
      if (tr && tr.sideHit(p, ox, l.y)) p.x = ox;
      // 上へ動いて頭が天井に当たるなら、運ばずに床をすり抜けさせる（天井へ押し込まない）
      let head = false;
      if (l.dy < 0) { const hy = Math.floor((l.y - p.h) / T); for (let hx = Math.floor((p.x - p.w / 2) / T); hx <= Math.floor((p.x + p.w / 2 - 0.01) / T); hx += 1) if (w.solid(hx, hy)) { head = true; break; } }
      // 運ばれる途中で、坂や地面の面を越えるなら、そこへ降ろす（速い床に乗ったまま、地面を抜けない）
      const land = tr ? tr.floorAt(p.x, l.y, Math.abs(p.x - ox) + Math.max(0, l.dy) + 1, 0, { noPlat: true }) : null;
      const to = land != null && land < l.y ? land : l.y;
      if (tr && to < y0 - 0.01 && tr.ceiling(p, y0, to) != null) { head = true; p.x = ox; }
      if (to < l.y && !head) { p.ride = null; p.y = to; } else if (head) { p.ride = null; p.dropT = Math.max(p.dropT || 0, 0.25); } else p.y = l.y;
    }
  }
  w.gim?.before(dt);
  // 門：閉じるのは、自機と地上の敵が門のマスに重なっていない時まで待つ（はさまれないように）
  if (w.gateWant !== w.gatesOpen) {
    let blocked = false;
    if (!w.gateWant) {
      const onGate = (b) => {
        const tx0 = Math.floor((b.x - b.w / 2) / T), tx1 = Math.floor((b.x + b.w / 2) / T), ty0 = Math.floor((b.y - b.h) / T), ty1 = Math.floor((b.y - 1) / T);
        for (let ty = ty0; ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) if (tileAt(level, tx, ty) === 'G') return true;
        return false;
      };
      blocked = onGate(p);
      // 地上の敵も、門の中に埋まらないように待つ（飛ぶ敵は地形に当たらないので待たない）
      // 画面から遠く離れた敵は待たない（動きを止めたまま門のマスに居続けることがあり、待つと、どの門も橋も閉じなくなる）。門の外へずらす
      if (!blocked) for (const e of w.enemies) if (!e.dead && !e.fly && onGate(e) && !(Math.abs(e.x - p.x) > VW && w.shiftOffGate(e, onGate))) { blocked = true; break; }
    }
    if (!blocked) w.gatesOpen = w.gateWant;
  }
}

// しかけ（自機が動いた後）：ばね、崩れる床、墨の噴き出し口。
export function stepGimmicksAfter(app, w, dt) {
  const p = w.player, fx = w.fx, level = w.level;
  w.gim?.after(dt);
  // 崩れる床：自機が乗ると少しゆれて消え、しばらくすると戻る
  if (p.onGround && !p.dead && !p.ride) {
    const ty = Math.floor((p.y + 2) / T);
    const tx0 = Math.floor((p.x - p.w / 2) / T), tx1 = Math.floor((p.x + p.w / 2 - 0.01) / T);
    for (let tx = tx0; tx <= tx1; tx += 1) {
      if (tileAt(level, tx, ty) === 'C' && !w.crumble.has(tx + ty * level.w)) { w.crumble.set(tx + ty * level.w, { shake: 0.55, gone: false, back: 0 }); app.audio.sfx('crumble', { vol: 0.8 }); }
    }
  }
  for (const [key, st] of w.crumble) {
    const tx = key % level.w, ty = Math.floor(key / level.w);
    if (!st.gone) {
      st.shake -= dt;
      if (st.shake <= 0) { st.gone = true; st.back = 3.2; fx.debris(tx * T + T / 2, ty * T + T / 2, '#8a7a6a', 7, 260); app.audio.sfx('break_block', { vol: 0.45 }); }
    } else {
      st.back -= dt;
      // 戻るのは、自機が重なっていない時
      const over = p.x + p.w / 2 > tx * T && p.x - p.w / 2 < (tx + 1) * T && p.y > ty * T && p.y - p.h < (ty + 1) * T;
      if (st.back <= 0 && !over) { w.crumble.delete(key); fx.ring(tx * T + T / 2, ty * T + T / 2, { r1: 50, life: 0.2, width: 4, color: '#fff3c4' }); }
    }
  }
  for (const pr of w.props) {
    if (pr.t === 'spring') {
      if (pr.ext > 0) pr.ext -= dt;
      // 落ちてきた（または歩いてきた）自機を、高く跳ね上げる。空中で使える回数も戻る。
      if (!p.dead && !p.locked() && p.state !== 'dash' && p.vy >= 0 && Math.abs(p.x - pr.x) < 32 && p.y > pr.y - 44 && p.y <= pr.y + 4) {
        p.spring(1420);
        pr.ext = 0.32;
        app.audio.sfx('spring'); app.audio.sfx('jump', { vol: 0.4 });
        fx.ring(pr.x, pr.y - 20, { r1: 90, life: 0.25, width: 8, color: '#ffd84a' });
      }
    } else if (pr.t === 'switch') {
      if (pr.cd > 0) pr.cd -= dt;
    } else if (pr.t === 'geyser') {
      // 待つ 1.5 秒 → 泡で知らせる 0.6 秒 → 噴く 1.1 秒
      const c = (w.time + pr.ph) % 3.2;
      const was = pr.on;
      pr.warn = c >= 1.5 && c < 2.1;
      pr.on = c >= 2.1;
      pr.k = pr.on ? Math.min(1, (c - 2.1) / 0.12, (3.2 - c) / 0.15) : 0;
      const near = Math.abs(p.x - pr.x) < 760;
      if (pr.on && !was && near) app.audio.sfx('geyser', { vol: 0.55 });
      if (pr.warn && near && Math.random() < 0.35) fx.debris(pr.x + (Math.random() - 0.5) * 20, pr.y - 50, '#3a4ab0', 1, 120);
      if (pr.on && pr.k > 0.6) w.hitPlayer({ x: pr.x - 20, y: pr.y - 50 - GEYSER_H, w: 40, h: GEYSER_H }, 12, pr.x - p.facing * 10);
    }
  }
}
