// 坂の当たり（2026-12-25 追加）。画面に頼らない計算だけ（tools/slopes.test.mjs で確かめる）。
// 坂が1つも無いステージでは使わない（play.js の moveBody が、いままでの計算のまま動く。いまのステージの手ごたえを変えないため）。
//
// 考え方：
// - 坂に立つ高さは、体の「足もとの真ん中の1点」で決める。体の横の端は、坂や、坂の先の平地に少し重なってよい。
// - だから、壁の判定では「坂の高い端とつながっている物」を壁と見なさない（つなぎ目で引っかからないように）。
// - 下りは、前のコマで地面にいたなら、面へ吸い付ける（宙に浮いて見えない・落ちる動きにならないように）。
import { SLOPES } from './stage-parts.js';

const HALF_FOOT = 24; // 幅の広い敵は、足もとの行だけ、この幅で壁を見る
const REACH = 6;      // 登り・下りの1コマの動きに足す、ゆとり(px)

export function hasSlopes(level) {
  return level.tiles.some((row) => row.some((c) => SLOPES[c]));
}

// env: { T, tile(tx, ty), solid(tx, ty), oneway(tx, ty) }
export function createTerrain(env) {
  const { T, tile, solid, oneway } = env;
  const slope = (tx, ty) => SLOPES[tile(tx, ty)] || null;
  // 坂の面の高さ（世界の y）。x は、そのマスの中の点
  const surf = (tx, ty, x) => { const s = SLOPES[tile(tx, ty)]; const k = Math.max(0, Math.min(1, x / T - tx)); return (ty + 1) * T - T * (s[0] + (s[1] - s[0]) * k); };
  // マスの左右の端で、面が来ている高さ（固いマスは1、坂は端の高さ、空きは0）。side: -1 左の端, 1 右の端
  const edge = (tx, ty, side) => { const s = slope(tx, ty); if (s) return side < 0 ? s[0] : s[1]; return solid(tx, ty) ? 1 : 0; };
  // 坂の高い端が、となりの固いマスの上の面へつながっているか
  const joined = (tx, ty, from) => { const s = slope(tx + from, ty); return !!s && (from < 0 ? s[1] : s[0]) === 1; };

  // 坂のマスへ、横から入るときに壁になるか。from：動く前の、進む側の体の端。reach：足もとの真ん中から、動いた後の体の端まで（続いている坂なら、この分までは高くてよい）。外から入ってきたときだけ壁（中を歩いている間は壁ではない）
  function slopeSide(tx, ty, from, dir, footY, reach) {
    if (dir > 0 ? from > tx * T + 0.02 : from < (tx + 1) * T - 0.02) return false;
    if (footY - (ty + 1) * T > reach + REACH) return true; // 足もとから続く坂ではなく、頭や胸の高さに浮いた坂
    const s = slope(tx, ty), hgt = dir > 0 ? s[0] : s[1];
    return hgt > 0 && footY > (ty + 1) * T - hgt * T + 1 && edge(tx - dir, ty, dir) !== hgt; // 高い側の、切り立った面
  }
  // 運ばれる体（動く床・風）が、横へ動いて坂の壁に当たるか。x0：動く前の x
  function sideHit(b, x0, footY) {
    const dir = Math.sign(b.x - x0), tx = Math.floor((b.x + dir * b.w / 2) / T);
    if (dir) for (let ty = Math.floor((footY - b.h) / T); ty <= Math.floor((footY - 1) / T); ty += 1) if (slope(tx, ty) && slopeSide(tx, ty, x0 + dir * b.w / 2, dir, footY, Math.abs(b.x - x0) + b.w / 2)) return true;
    return false;
  }
  // 足もとが y0 から y へ上がるとき、頭が当たる天井（固いマス・坂の裏）の下の面。無ければ null。下から来たときだけ当たる（坂に重なっている足もとのマスを、天井と見まちがえない）。
  // 頭の判定は、跳ぶ・登る・運ばれるのどれも、ここだけを使う。坂は、幅の広い敵が自分の登っている坂に当たらないように、細い幅で見る
  function ceiling(b, y0, y) {
    const n = Math.min(b.w / 2, HALF_FOOT), cols = (h) => [Math.floor((b.x - h) / T), Math.floor((b.x + h - 0.01) / T)], [a, z] = cols(b.w / 2), [sa, sz] = cols(n);
    let r = null;
    for (let ty = Math.floor((y - b.h) / T); (ty + 1) * T <= y0 - b.h + 1; ty += 1) for (let tx = a; tx <= z; tx += 1) if (solid(tx, ty) || (tx >= sa && tx <= sz && slope(tx, ty))) { r = (ty + 1) * T; break; }
    return r;
  }

  // x の真下で、y のあたり（up 上まで・down 下まで）にある面のうち、いちばん高い物。無ければ null
  function floorAt(x, y, up = REACH, down = REACH, opt = {}) {
    const tx = Math.floor(x / T);
    for (let ty = Math.floor((y - up) / T) - 1; ty <= Math.floor((y + down) / T); ty += 1) {
      let s = null;
      if (slope(tx, ty)) s = surf(tx, ty, x);
      else if (solid(tx, ty) && !solid(tx, ty - 1) && !slope(tx, ty - 1)) s = ty * T;
      else if (!opt.noPlat && oneway(tx, ty)) s = ty * T;
      if (s != null && s >= y - up - 0.01 && s <= y + down + 0.01) return s;
    }
    return null;
  }

  // 体を動かす。lifts：乗れる動く床（自機だけ）。b.ride に乗っている床を入れる
  function move(b, dt, lifts = null) {
    const wasGround = !!b.onGround && b.vy >= 0;
    const x0 = b.x, y0 = b.y, vy0 = b.vy, drop0 = b.dropT;
    b.hitWall = 0;
    // ---- 横 ----
    b.x += b.vx * dt;
    const dir = Math.sign(b.vx);
    if (dir) {
      const rowT = Math.floor((b.y - b.h) / T), rowB = Math.floor((b.y - 0.01) / T);
      // 近くに坂があるときだけ、足もとを細い幅で見る
      let near = false;
      if (b.w / 2 > HALF_FOOT) for (let tx = Math.floor((b.x - b.w / 2) / T) - 1; tx <= Math.floor((b.x + b.w / 2) / T) + 1 && !near; tx += 1) near = !!slope(tx, rowB) || !!slope(tx, rowB + 1);
      for (let ty = rowT; ty <= rowB; ty += 1) {
        // 足もとの1マスぶんの行は、細い幅で見る（幅の広い敵が、坂の先の平地に引っかからないように）
        const half = near && (ty + 1) * T > b.y - T ? HALF_FOOT : b.w / 2;
        const lead = b.x + dir * half, tx = Math.floor(lead / T);
        let stop = false;
        if (solid(tx, ty)) stop = !(joined(tx, ty, -dir) && b.y - ty * T <= T + REACH);
        else if (slope(tx, ty)) stop = slopeSide(tx, ty, x0 + dir * half, dir, b.y, Math.abs(b.x - x0) + half);
        if (stop) { b.x = (dir > 0 ? tx * T : (tx + 1) * T) - dir * (half + 0.01); b.vx = 0; b.hitWall = dir; break; }
      }
      // 足もとの真ん中が、坂の面より下から、坂の列へ入ろうとしている（坂の高い端から落ちながら戻ったときなど。体の端はもう坂に重なっているので、上の判定では壁にならない）
      const c1 = Math.floor(b.x / T);
      if (c1 !== Math.floor(x0 / T)) for (let ty = rowT; ty <= rowB; ty += 1) {
        const ex = dir > 0 ? c1 * T : (c1 + 1) * T;
        if (!slope(c1, ty) || b.y <= surf(c1, ty, ex) + Math.abs(ex - x0) + REACH) continue; // 続いている坂なら、入口までに上がる分だけ低くてよい
        b.x = ex - dir * 0.01; b.vx = 0; b.hitWall = dir; break;
      }
      // 細い幅で見た行の壁に当たって戻した所が、もとより進んでいたら（めり込んでいた体）、もとの場所にとどめる
      if (b.hitWall && (b.x - x0) * dir < 0 && Math.abs(b.x - x0) > T) b.x = x0;
    }
    // ---- 縦 ----
    const go = Math.abs(b.x - x0);
    const prevBottom = b.y;
    b.y += b.vy * dt;
    b.onGround = false;
    if (lifts) b.ride = null;
    const tx0 = Math.floor((b.x - b.w / 2) / T), tx1 = Math.floor((b.x + b.w / 2 - 0.01) / T), cx = Math.floor(b.x / T);
    const climb = go + REACH, snap = wasGround && !(b.dropT > 0) ? go + REACH : 0;
    if (b.vy >= 0) {
      let best = null, ride = null;
      if (lifts && !(b.dropT > 0)) {
        for (const l of lifts) {
          if (b.x + b.w / 2 > l.x - l.w / 2 && b.x - b.w / 2 < l.x + l.w / 2 && prevBottom <= l.y + Math.max(6, Math.abs(l.dy) + 3) && b.y >= l.y) { best = l.y; ride = l; break; }
        }
      }
      // 足もとの真ん中の列：坂・平地・すり抜け床。登り（climb）と、下りの吸い付け（snap）を見る
      let onSlopeCol = false;
      for (let ty = Math.floor((prevBottom - climb) / T); ty <= Math.floor((b.y + Math.max(snap, T)) / T); ty += 1) {
        let s = null, up = climb;
        if (slope(cx, ty)) { s = surf(cx, ty, b.x); if (s > prevBottom - climb && s < prevBottom + T + 1) onSlopeCol = true; }
        else if (solid(cx, ty)) { s = ty * T; if (solid(cx, ty - 1) || slope(cx, ty - 1)) s = null; } else if (oneway(cx, ty) && !(b.dropT > 0)) { s = ty * T; up = wasGround ? climb : 0.5; }
        if (s == null) continue;
        if (s >= prevBottom - up && s <= b.y + snap) { if (best == null || s < best) { best = s; ride = null; } break; }
      }
      // 体の端だけが乗っている平地。真ん中が坂の上にあるときは見ない（坂の面に従う）
      if (best == null && !onSlopeCol) {
        const ty = Math.floor(b.y / T);
        for (let tx = tx0; tx <= tx1; tx += 1) {
          if (tx === cx) continue;
          const plat = oneway(tx, ty) && !(b.dropT > 0) && prevBottom <= ty * T + 0.5;
          if (plat || (solid(tx, ty) && prevBottom <= ty * T + 1)) { best = ty * T; break; }
        }
      }
      if (best != null) { b.y = best; b.vy = 0; b.onGround = true; if (lifts) b.ride = ride; }
    } else {
      const c = ceiling(b, y0, b.y);
      if (c != null) { b.y = c + b.h; b.vy = 0; }
      // 上がりながら坂へ入った：面の上へ押し出す（勢いはそのまま）
      const s = floorAt(b.x, b.y, climb, 0, { noPlat: true });
      if (s != null && s < b.y) b.y = s;
    }
    // 登った先・押し上げられた先に頭がつかえるなら、横へは進まなかったことにして、縦だけ動かし直す（天井へ押し込まない）
    if (go > 0 && b.y < y0 - 0.01 && ceiling(b, y0, b.y) != null) {
      b.x = x0; b.y = y0; b.vx = 0; b.vy = vy0; b.dropT = drop0; b.onGround = wasGround;
      move(b, dt, lifts);
      b.hitWall = dir;
    }
  }

  return {
    slope, surf, floorAt, move, sideHit, ceiling,
    // その点が、坂の中か（弾の当たり）
    inside: (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return !!slope(tx, ty) && y > surf(tx, ty, x); },
    // 立っている坂の傾き（右へ下がるほど＋。平地は0）
    gradeAt(b) {
      const tx = Math.floor(b.x / T), ty = Math.floor((b.y - 0.5) / T);
      const s = slope(tx, ty) || slope(tx, ty + 1);
      return s ? s[0] - s[1] : 0;
    },
    // 立っている坂のマス（無ければ null）
    cellAt(b) {
      const tx = Math.floor(b.x / T);
      for (const ty of [Math.floor((b.y - 0.5) / T), Math.floor((b.y + 2) / T)]) if (slope(tx, ty) && Math.abs(surf(tx, ty, b.x) - b.y) < 4) return { tx, ty };
      return null;
    },
    // 進む向きの先に、歩いて行ける地面があるか（敵が、坂で折り返さないように）
    ahead(b, facing) {
      const d = Math.min(b.w / 2 + 6, 46);
      return floorAt(b.x + facing * d, b.y, d + 8, d + 8) != null;
    },
  };
}
