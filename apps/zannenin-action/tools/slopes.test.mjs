// 坂の当たりの検査：node --test tools/slopes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTerrain, slideStep, SLIDE, slideKind } from '../src/slopes.js';

const T = 64, DT = 1 / 60;
function terrain(rows) {
  const tile = (x, y) => (x < 0 || x >= rows[0].length ? '#' : y < 0 || y >= rows.length ? '.' : rows[y][x]);
  return createTerrain({ T, tile, solid: (x, y) => '#~'.includes(tile(x, y)), oneway: (x, y) => tile(x, y) === '=' });
}
const body = (x, y, o = {}) => ({ x: x * T, y: y * T, w: 46, h: 168, vx: 0, vy: 0, onGround: true, ...o });
// 重力つきで1コマ進める
const fall = (tr, b) => { b.vy = Math.min(1300, b.vy + 2700 * DT); tr.move(b, DT); };

// 平地 → 急な上り2つ → 台 → ゆるい下り → 急な下り → 平地 → 山（J の次が L）→ 谷（L の次が J）
const HILL = [
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '.........J####34............JL....#L....12#34...',
  '........J#######L..........J##L...##LJ##########',
  '################################################',
  '################################################',
];

for (const w of [30, 42, 46, 90, 126]) {
  for (const v of [40, 110, 380, 430, 900]) {
    test(`幅${w}・速さ${v}：坂を行って戻っても、引っかからない・浮かない`, () => {
      const tr = terrain(HILL);
      for (const dir of [1, -1]) {
        // 34列目の台は、左が切り立った壁なので、右へ行く回は手前まで、別に台の右側も歩く
        for (const [a, z] of [[2, 32], [34.9, 46]]) {
          const b = body(dir > 0 ? a : z, 5, { w, h: w > 60 ? 80 : 168, onGround: false });
          for (let i = 0; i < 60; i += 1) fall(tr, b);
          assert.ok(b.onGround);
          let steps = 0;
          while (dir > 0 ? b.x < z * T : b.x > a * T) {
            b.vx = dir * v; fall(tr, b); steps += 1;
            assert.equal(b.hitWall, 0, `x=${(b.x / T).toFixed(2)} で止まった`);
            assert.ok(b.onGround, `x=${(b.x / T).toFixed(2)} で浮いた`);
            const s = tr.floorAt(b.x, b.y, 2, 2);
            assert.ok(s != null && Math.abs(s - b.y) < 0.02, `x=${(b.x / T).toFixed(2)} で面からずれた`);
            assert.ok(steps < 5000);
          }
        }
      }
    });
  }
}

test('坂の上で止まると、すべらない', () => {
  const tr = terrain(HILL);
  for (const x of [8.5, 9.3, 13.4, 14.6, 16.5, 28.9]) {
    const b = body(x, 3, { onGround: false });
    for (let i = 0; i < 300; i += 1) fall(tr, b);
    assert.equal(b.x, x * T); assert.ok(b.onGround); assert.equal(b.vy, 0);
    assert.ok(Math.abs(tr.floorAt(b.x, b.y) - b.y) < 0.01);
  }
});

test('坂の高い側の、切り立った面は壁（外からは入れない）', () => {
  const tr = terrain(['..........', '..........', '..........', '....J.....', '##########']);
  const b = body(8, 4, { h: 100 });
  for (let i = 0; i < 200; i += 1) { b.vx = -380; fall(tr, b); }
  assert.ok(b.x > 5 * T + 22 && b.x < 5 * T + 24, String(b.x / T)); assert.equal(b.hitWall, -1);
  // 低い側からは登れて、先の端から降りる
  const c = body(2, 4, { h: 100 });
  let top = 1e9;
  for (let i = 0; i < 200; i += 1) { c.vx = 200; fall(tr, c); top = Math.min(top, c.y); }
  assert.ok(c.x > 8 * T); assert.ok(top < 3 * T + 6);
});

test('坂の下から跳んでも、坂の裏で止まる。すり抜けない', () => {
  const tr = terrain(['........', '........', '..J#L...', '........', '........', '........', '........', '########']);
  for (const x of [2.5, 3.5, 4.5]) {
    const b = body(x, 7);
    b.vy = -930; b.onGround = false;
    let min = 1e9;
    for (let i = 0; i < 90; i += 1) { fall(tr, b); min = Math.min(min, b.y - b.h); }
    assert.ok(min >= 3 * T - 0.01, `頭が ${min / T}`);
    assert.equal(b.y, 7 * T);
  }
});

test('坂の上で跳ぶ・坂へ落ちる・斜め上へ跳びこむ：地面に埋まらない', () => {
  const tr = terrain(HILL);
  for (let k = 0; k < 400; k += 1) {
    const x = 2 + (k * 7.31) % 29, b = body(x, 1, { onGround: false, h: 60 });
    let seed = k * 97 + 1; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    let vx = 0;
    for (let i = 0; i < 240; i += 1) {
      if (rnd() < 0.06) vx = [-900, -380, 0, 380, 900][Math.floor(rnd() * 5)];
      if (b.onGround && rnd() < 0.1) { b.vy = -930 * rnd(); b.onGround = false; }
      b.vx = vx; fall(tr, b);
      // 足もとの真ん中が、固いマスや坂の中に入っていない
      const tx = Math.floor(b.x / T), ty = Math.floor((b.y - 1.5) / T);
      assert.ok(!'#~'.includes((HILL[ty] || '')[tx] || '.'), `k=${k} i=${i} x=${(b.x / T).toFixed(2)} y=${(b.y / T).toFixed(2)}`);
      assert.ok(!tr.inside(b.x, b.y - 1.5), `k=${k} i=${i} 坂の中 x=${(b.x / T).toFixed(2)} y=${(b.y / T).toFixed(2)}`);
    }
  }
});

test('坂の先がすり抜け床でも、つながって歩ける', () => {
  const tr = terrain(['..........', '..........', '..........', '..........', '...J===L..', '##########']);
  const b = body(1, 5);
  for (let i = 0; i < 200 && b.x < 9 * T; i += 1) { b.vx = 380; fall(tr, b); assert.ok(b.onGround, `x=${b.x / T}`); }
  assert.ok(b.x >= 9 * T - 40);
});

test('登った先の天井が低いと、手前で止まる（めり込まない）', () => {
  const tr = terrain(['##########', '######....', '..........', '..........', '....J#####', '##########']);
  const b = body(1, 5);
  for (let i = 0; i < 200; i += 1) { b.vx = 380; fall(tr, b); }
  assert.ok(b.y - b.h >= 2 * T - 0.01, `頭 ${(b.y - b.h) / T}`);
  assert.ok(b.onGround);
});

test('登った先の天井が坂でも、手前で止まる（めり込まない）', () => {
  for (const c of ['#', 'J', 'L', '1', '2', '3', '4']) {
    const tr = terrain(['##########', '#..'.padEnd(9, c) + '#', '..........', '..........', '....J#####', '##########']);
    const b = body(1, 5);
    for (let i = 0; i < 200; i += 1) { b.vx = 380; fall(tr, b); }
    assert.ok(b.y - b.h >= 2 * T - 0.01, `天井 ${c}：頭 ${(b.y - b.h) / T}`); assert.ok(b.onGround, c);
  }
});

test('坂の高い端から落ちながら、坂のほうへ戻っても、坂の中へ入らない・地面を抜けない', () => {
  for (const [rows, top] of [[['..........', '..........', '..........', '....J.....', '##########', '##########'], 5], [['..........', '..........', '.....J....', '....J#....', '##########', '##########'], 6]]) {
    for (let wait = 0; wait < 30; wait += 1) for (const v of [200, 380, 900]) {
      const tr = terrain(rows), b = body(3, 4, { h: 100 }); let off = -1;
      for (let i = 0; i < 300; i += 1) {
        if (off < 0 && b.x > top * T) off = i;
        b.vx = off >= 0 && i > off + wait ? -v : 200; fall(tr, b);
        assert.ok(b.y <= 4 * T + 0.01 && !tr.inside(b.x, b.y - 1.5), `${wait}コマ後に速さ${v}で戻る：${(b.x / T).toFixed(2)},${(b.y / T).toFixed(2)}`);
      }
    }
  }
});

// でたらめな地形（床にも天井にも坂がある）を、走る・跳ぶ・落ちるで動き回っても、体が天井・壁・坂に埋まらない
test('でたらめな地形でも、頭と体が、固いマスにも坂にも埋まらない', () => {
  for (let k = 0; k < 600; k += 1) {
    let seed = k * 7919 + 13; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }, pick = (a) => a[Math.floor(rnd() * a.length)];
    const W = 24, H = 14, g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, () => (y < 1 || y > 11 ? '#' : '.')));
    for (let i = 0; i < 26; i += 1) g[1 + Math.floor(rnd() * 11)][Math.floor(rnd() * W)] = pick([...'JJLL1234##=']);
    for (let i = 0; i < 6; i += 1) { const y = 2 + Math.floor(rnd() * 6), x = Math.floor(rnd() * 18), c = pick([...'JL1234#']); for (let n = 0; n < 5; n += 1) g[y][x + n] = c; } // 坂の天井
    const rows = g.map((r) => r.join('')), tr = terrain(rows), at = (x, y) => (x < 0 || x >= W ? '#' : (rows[y] || '')[x] || '.');
    const { w, h } = pick([{ w: 46, h: 168 }, { w: 46, h: 100 }, { w: 60, h: 50 }]);
    // 埋まってはいけないマス：固いマスは体の幅で、坂は足もとの真ん中の列で見る（坂の高い端から落ちるとき、体の端は坂に重なってよい）。足もとの坂・つなぎ目の角は除く
    const stuck = (b) => { for (let ty = Math.floor((b.y - b.h + 1.5) / T); (ty + 1) * T < b.y - 40; ty += 1) for (let tx = Math.floor((b.x - 21) / T); tx <= Math.floor((b.x + 21) / T); tx += 1) if (at(tx, ty) === '#' || ('JL1234'.includes(at(tx, ty)) && tx === Math.floor(b.x / T))) return `${at(tx, ty)}(${tx},${ty})`; return b.y > 12 * T + 1 ? '地面の下' : tr.inside(b.x, b.y - 1.5) ? '坂の中' : ''; };
    let b = null;
    for (let i = 0; i < 200 && !b; i += 1) { const q = body(1 + rnd() * 22, 4 + rnd() * 7.9, { w, h, onGround: false }); let ok = true; for (let ty = Math.floor((q.y - h) / T); ty <= Math.floor(q.y / T); ty += 1) for (let tx = Math.floor((q.x - 30) / T); tx <= Math.floor((q.x + 30) / T); tx += 1) if (at(tx, ty) !== '.') ok = false; if (ok) b = q; }
    if (!b) continue;
    let vx = 0;
    for (let i = 0; i < 400; i += 1) {
      if (rnd() < 0.05) vx = pick([-900, -380, 0, 380, 900]);
      if (b.onGround && rnd() < 0.08) { b.vy = -930 * (0.3 + 0.7 * rnd()); b.onGround = false; }
      const was = [(b.x / T).toFixed(2), (b.y / T).toFixed(2), b.vy.toFixed(0)];
      b.vx = vx; fall(tr, b);
      const e = stuck(b); assert.equal(e, '', `k=${k} i=${i} w${w} h${h} vx=${vx} ${was} → ${(b.x / T).toFixed(2)},${(b.y / T).toFixed(2)}\n${rows.join('\n')}`);
    }
  }
});

test('敵が坂で折り返さない（先に地面があると分かる）。崖では止まる', () => {
  const tr = terrain(['............', '............', '..J##L......', '########....', '............']);
  assert.equal(tr.ahead(body(1.9, 3), 1), true);
  assert.equal(tr.ahead(body(2.9, 2.1), 1), true);
  assert.equal(tr.ahead(body(5.2, 2.2), 1), true);
  assert.equal(tr.ahead(body(7.8, 3), 1), false);
});

// ---- すべり（slideStep：横の速さだけ） ----
const step = (o, n = 1, p = { vx: 0, slid: 0 }) => { let r = ''; for (let i = 0; i < n; i += 1) r = slideStep(p, { dt: DT, ground: true, grade: 0, slip: false, ax: 0, duck: false, run: 380, busy: false, lower: () => true, ...o }); return { ...p, r }; };
test('緩い坂は、立っていると動かない。きつい坂は、うっすら流れる', () => {
  assert.equal(step({ grade: 0.5 }, 60).vx, 0);
  assert.equal(step({ grade: 1 }, 60).vx, SLIDE.drift); assert.equal(step({ grade: -1 }, 60).vx, -SLIDE.drift);
  assert.equal(step({ grade: 1, ax: -1 }, 60).vx, 0); assert.equal(step({ grade: 1, lower: () => false }, 60).vx, 0); assert.equal(step({ grade: 1, busy: true }, 60).vx, 0);
});
test('しゃがむと坂下へ、だんだん速く、上限まで。きつい坂のほうが強い', () => {
  for (const [g, slip] of [[0.5, false], [1, false], [1, true]]) { const k = slideKind(g, slip); assert.ok(step({ grade: g, slip, duck: true }, 6).vx < k.max * 0.5); assert.equal(step({ grade: g, slip, duck: true }, 120).vx, k.max); assert.equal(step({ grade: -g, slip, duck: true }, 120).vx, -k.max); }
  assert.ok(SLIDE.soft.max < SLIDE.hard.max && SLIDE.hard.max < SLIDE.slick.max);
  assert.equal(step({ grade: 1, duck: true, ax: -1 }, 30).r, ''); assert.equal(step({ grade: 1, duck: true, ax: 1 }, 30).r, 'slide');
});
test('いきおいは、平らで だんだん止まる。跳ぶと残る。逆の向きで消える', () => {
  const go = () => ({ vx: 700, slid: 1 });
  const duck = step({ duck: true }, 30, go()), up = step({}, 30, go()), air = step({ ground: false }, 30, go()), run = step({ ax: 1 }, 60, go());
  assert.ok(duck.vx > up.vx && up.vx >= 0 && air.vx > duck.vx && duck.vx > 300); assert.equal(run.vx, 380); assert.equal(run.slid, 0);
  assert.equal(step({ ax: -1 }, 1, go()).slid, 0); assert.ok(step({ duck: true }, 600, go()).vx < SLIDE.STOP); assert.equal(step({ ground: false }, 1, { vx: -300, slid: 1 }).slid, 0);
});
