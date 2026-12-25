// 広域マップ（src/minimap.js）の検査：node --test tools/minimap.test.mjs
// 前半は位置の計算（出す・出さない、世界 → 地図、映っている範囲）、後半は本物のゲームを画面なしで動かす（tools/minimap-play.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { W, H, ZOOM, TILE, TILE_DEFS, LEVEL_LIMITS } from '../src/level.js';
import { STAGES, stageLevel, rushLevel, specialLevel, special2Level, survivalLevel, trainingLevel, randomLevel } from '../src/levels.js';
import { TRICKS } from '../src/trick-levels.js';
import { MINIMAP, hasMinimap, mapSize, fitMap, smallRect, toMap, viewRect, mapCell } from '../src/minimap.js';

const near = (a, b, m = '', e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≠ ${b}`);
const L = (w, h) => ({ w, h });

test('出すのは、上下に広いステージだけ', () => {
  for (const s of STAGES) assert.equal(hasMinimap(stageLevel(s.id)), false, s.id);
  for (const l of [rushLevel(), specialLevel(), special2Level(), survivalLevel(), trainingLevel(), randomLevel(5)]) assert.equal(hasMinimap(l), false, l.name);
  for (const t of TRICKS) assert.equal(hasMinimap(t.level()), true, t.id);
  // 境：ちょうど minH では出さず、超えたら出す。横の広さは関係ない
  const n = Math.floor(MINIMAP.minH / TILE);
  assert.equal(hasMinimap(L(20, n)), false); assert.equal(hasMinimap(L(20, n + 1)), true);
  assert.equal(hasMinimap(L(LEVEL_LIMITS.maxW, n)), false); assert.equal(hasMinimap(L(LEVEL_LIMITS.maxW, n + 1)), true);
});

const SIZES = [L(246, 36), L(38, 104), L(222, 23), L(20, 160), L(400, 100), L(250, 160), L(60, 60), L(400, 23), L(20, 23)];
test('小さい版の大きさ：枠に収まり、細長くても線にならない', () => {
  for (const l of SIZES) {
    const { w, h } = mapSize(l), M = MINIMAP, name = `${l.w}x${l.h}`;
    assert.ok(w <= M.maxW + 1e-6 && h <= M.maxH + 1e-6, `${name} はみ出す ${w}x${h}`);
    assert.ok(Math.min(w, h) >= 20, `${name} 細すぎる ${w}x${h}`);
    const warp = (w / l.w) / (h / l.h); // 縦横の比のくずれ
    assert.ok(warp <= M.stretch + 1e-6 && warp >= 1 / M.stretch - 1e-6, `${name} 比がくずれすぎ ${warp}`);
    for (const dopa of [false, true]) {
      const r = smallRect(l, dopa);
      assert.ok(r.x > 640 && r.x + r.w <= M.right && r.y >= M.top && r.y + r.h < 270, `${name} 置き場所 ${JSON.stringify(r)}`);
      // ドパモードの「ほめられた回数」の札（x 644〜896、y 14〜62）に掛からない
      if (dopa) assert.ok(r.x - 5 > 896 || r.y - 5 > 62, `${name} 札に掛かる`);
    }
  }
});

test('世界の座標 → 地図の上の点', () => {
  const l = L(100, 50), r = { x: 700, y: 20, w: 200, h: 100 };
  const at = (x, y) => { const p = toMap(l, r, x * TILE, y * TILE); return [p.x, p.y]; };
  assert.deepEqual(at(0, 0), [700, 20]); assert.deepEqual(at(100, 50), [900, 120]); assert.deepEqual(at(50, 25), [800, 70]); assert.deepEqual(at(25, 40), [750, 100]);
  // ステージの外は、ふちで止める
  assert.deepEqual(at(-3, -8), [700, 20]); assert.deepEqual(at(130, 60), [900, 120]);
});

test('映っている範囲の四角', () => {
  const l = L(100, 50), r = { x: 700, y: 20, w: 200, h: 100 }, vw = W / ZOOM, vh = H / ZOOM;
  const v = viewRect(l, r, 10 * TILE, 5 * TILE);
  near(v.x, 720); near(v.y, 30); near(v.w, (vw / TILE) * 2); near(v.h, (vh / TILE) * 2);
  // カメラの端：右下のすみ
  const e = viewRect(l, r, 100 * TILE - vw, 50 * TILE - vh);
  near(e.x + e.w, 900); near(e.y + e.h, 120); near(e.w, v.w); near(e.h, v.h);
  // ステージからはみ出した分は切る（四角が、板の外へ出ない）
  const o = viewRect(l, r, -200, -100);
  assert.deepEqual([o.x, o.y], [700, 20]); assert.ok(o.w < v.w && o.h < v.h && o.w > 0 && o.h > 0);
});

test('枠に合わせる：比を保って、まん中', () => {
  const a = fitMap({ w: 240, h: 40 }, { x: 0, y: 0, w: 480, h: 300 }); assert.deepEqual(a, { x: 0, y: 110, w: 480, h: 80 });
  const b = fitMap({ w: 60, h: 190 }, { x: 100, y: 10, w: 400, h: 380 }); assert.deepEqual(b, { x: 240, y: 10, w: 120, h: 380 });
});

test('載せる地形は、変わらない床・壁・坂・すり抜け床だけ', () => {
  assert.equal(TILE_DEFS.filter((t) => mapCell(t.ch)).map((t) => t.ch).sort().join(''), '#1234=JL~');
  assert.equal(mapCell(undefined), '');
});

test('本物のゲームで、出る・隠れる・入り切りできる', () => {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  for (const touch of [[], ['--touch']]) {
    const r = spawnSync(process.execPath, [path.join(dir, 'headless-duel.mjs'), '--run', path.join(dir, 'minimap-play.mjs'), ...touch], { encoding: 'utf8', timeout: 240000 });
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  }
});
