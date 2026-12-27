// ステージの検査（src/stage-check.js）のテスト：node --test tools/stage-check.test.mjs
// 1. 自機の数字が、本物のゲームと同じか　2. だめな例を、だめと言うか　3. 「行ける」と言った跳び方が、本物のゲームで跳べるか　4. からくりステージ3本
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { normalizeLevel } from '../src/level.js';
import { checkStage, lintRaw, lintLevel, MOVE, BODY } from '../src/stage-check.js';
import { CHARACTERS, BASE_STATS } from '../src/characters.js';
import { TRICKS } from '../src/trick-levels.js';
import { expandDraw } from '../src/stage-draw.js';
import { decodeShare } from '../src/userlevels.js';
import { LOOSE } from '../src/stage-bound.js';
import { jumpStage, canJump } from './jump-table.mjs';
import { compare } from './stage-fuzz.mjs';
import { planStage } from './stage-bot.js';
import { playSrc } from './play-src.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const node = (args) => new Promise((ok) => { execFile(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 170000 }, (e, out, err) => ok({ code: e ? e.code ?? 1 : 0, out: `${out}\n${err}` })); });
const rows = (w, h, floor = h - 2) => Array.from({ length: h }, (_, y) => (y >= floor ? '#' : '.').repeat(w));
const stage = (o) => ({ version: 2, name: '試し', theme: 'cathedral', w: 24, h: 12, tiles: rows(24, 12), ents: [{ t: 'start', x: 2, y: 9 }, { t: 'goal', x: 21, y: 9 }], ...o });
const has = (items, lv, re) => items.some((i) => i.lv === lv && re.test(i.text));

test('自機の数字が、本物のゲームと同じ', () => {
  const p = read('src/player.js'), g = read('src/gimmicks.js'), num = (s, k) => Number(new RegExp(`\\b${k} = (-?[\\d.]+)`).exec(s)[1]);
  for (const k of ['RUN', 'ACC_G', 'ACC_A', 'GRAV', 'JUMP', 'DJUMP', 'MAXFALL']) assert.equal(MOVE[k], num(p, k), k);
  for (const k of ['WIND_UP', 'WIND_SIDE']) assert.equal(MOVE[k], num(g, k), k);
  assert.match(playSrc(), new RegExp(`p\\.spring\\(${MOVE.SPRING}\\)`));
  // 弾は、どのキャラでも、検査が見ている距離まで届く
  for (const c of CHARACTERS) { const n = { ...BASE_STATS.nen, ...c.stats?.nen }; assert.ok(n.speed * n.life >= MOVE.SHOT_RANGE, `${c.name}：弾の届く距離が、stage-check.js の SHOT_RANGE より短い`); }
  // 弾の出る高さ（player.js）と背丈の比が、検査の「いちばん低い・高いキャラ」の間に入る
  for (const c of CHARACTERS) { const k = c.standH / 208, at = [(c.shotH?.nen || 124) * k, (c.shotH?.crouch || 54) * k]; assert.ok(at[0] >= MOVE.SHOT_H[0] && at[0] <= MOVE.SHOT_H[1] && at[1] >= MOVE.SHOT_LOW[0] && at[1] <= MOVE.SHOT_LOW[1] + 0.5 && k >= MOVE.SHORT && k <= MOVE.TALL, `${c.name}：弾の出る高さ（${at.map(Math.round)}、背丈の比 ${k.toFixed(3)}）が、stage-check.js の SHOT_H・SHOT_LOW・SHORT・TALL の外`); }
  for (const c of CHARACTERS) assert.ok((c.stats?.run ?? 1) >= 1 && (c.stats?.jump ?? 1) >= 1, `${c.name}：走り・跳びが1倍より弱いキャラが入ったら、stage-check.js の BODY・MOVE を直す`);
});

test('形の間違いを見つける', () => {
  assert.deepEqual(lintRaw(stage()), []);
  const t = rows(24, 12); t[3] = '.'.repeat(23); t[4] = `Q${'.'.repeat(23)}`;
  const bad = lintRaw(stage({ tiles: t, ents: [{ t: 'dragon', x: 1, y: 1 }, { t: 'orb', x: 99, y: 1, color: 'red', foo: 1 }] }));
  assert.ok(has(bad, 'error', /3 行目の長さが 23/)); assert.ok(has(bad, 'error', /知らないマスの文字「Q」/)); assert.ok(has(bad, 'error', /知らない物「dragon」/));
  assert.ok(has(bad, 'error', /範囲の外/)); assert.ok(has(bad, 'error', /color は "r" "a" "y"/)); assert.ok(has(bad, 'warn', /無い値「foo」/));
  assert.ok(has(lintRaw(stage({ w: 401, h: 12 })), 'error', /幅は/)); assert.ok(has(lintRaw({}), 'error', /tiles/));
});

test('置き方の間違いを見つける', () => {
  const see = (o) => lintLevel(normalizeLevel(stage(o)));
  assert.deepEqual(see({}), []);
  assert.ok(has(see({ ents: [{ t: 'goal', x: 21, y: 9 }] }), 'error', /スタートが無い/));
  assert.ok(has(see({ ents: [{ t: 'start', x: 2, y: 9 }, { t: 'goal', x: 21, y: 11 }] }), 'error', /ゴール が地形の中/));
  const e = [{ t: 'start', x: 2, y: 9 }, { t: 'goal', x: 21, y: 9 }];
  assert.ok(has(see({ ents: [...e, { t: 'warp', x: 5, y: 9, id: 1 }] }), 'warn', /ワープの輪 1 番が 1 つ/));
  assert.ok(has(see({ ents: [...e, { t: 'orb', x: 5, y: 7, color: 'r' }] }), 'warn', /赤で変わる物が無い/));
  const t = rows(24, 12); t[9] = `${t[9].slice(0, 12)}K${t[9].slice(13)}`; t[8] = `${t[8].slice(0, 6)}1${t[8].slice(7)}`;
  assert.ok(has(see({ tiles: t }), 'warn', /鍵の扉が 1 か所、鍵が 0 本/)); assert.ok(has(see({ tiles: t }), 'error', /ゆるい坂は/));
});

test('行ける・行けない・二段跳びなら行ける・詰み', async () => {
  const see = (raw) => checkStage(normalizeLevel(raw), { raw });
  assert.ok(has((await see(jumpStage(0, 3))).items, 'ok', /ゴールまで行ける/));
  assert.ok(has((await see(jumpStage(0, 7))).items, 'warn', /二段跳びを覚えていないと/));
  // 1回のジャンプで届くかどうか、ぎりぎりの幅：道は見つからないが、行けないとは言い切らない
  const edge = (await see(jumpStage(0, 6))).items; assert.ok(has(edge, 'warn', /二段跳びなしで行く道を、見つけられなかった.*言い切れない/), JSON.stringify(edge)); assert.ok(!edge.some((i) => i.lv === 'error'));
  const far = await see(jumpStage(0, 12)); assert.ok(has(far.items, 'error', /ゴールまで行けない/)); assert.ok(far.reach.near, '近づけた所を出す');
  // 深い穴（床あり）へ落ちると、登れない
  const pit = jumpStage(0, 3); pit.tiles = pit.tiles.map((r, y) => (y >= 20 ? '#'.repeat(r.length) : r));
  const p = await see(pit); assert.ok(has(p.items, 'ok', /ゴールまで行ける/)); assert.ok(has(p.items, 'error', /詰み/));
  // 赤い柱：玉があれば開けて通れる。玉が無ければ通れない
  const t = rows(24, 12).map((r, y) => (y < 10 ? `${r.slice(0, 12)}r${r.slice(13)}` : r)), e = stage().ents;
  assert.ok(has((await see(stage({ tiles: t, ents: [...e, { t: 'orb', x: 8, y: 7, color: 'r' }] }))).items, 'ok', /行ける/));
  assert.ok(has((await see(stage({ tiles: t }))).items, 'error', /ゴールまで行けない/));
});

// 穴の上に浮いた物：触れたあと穴に落ちても、触れたことは残る（ゲームは、ゴールに触れた時点でクリア。鍵・玉・鐘も、落ちて戻ったあとまで効く）
test('穴の上のゴール・鍵・玉・鐘は、触れてから落ちても、触れたことになる', async () => {
  const see = async (raw) => { const r = await checkStage(normalizeLevel(raw), { raw }); return { ...r, text: r.items.map((i) => `${i.lv} ${i.text}`).join(' / ') }; };
  // 左は床（0〜19列）、右は底なし。ゴールは左の柱の向こう
  const hall = (ents, wall = 'K') => expandDraw({ version: 2, name: '穴の上', theme: 'harbor', w: 40, h: 12, draw: [['#', 0, 9, 19, 11], [wall, 5, 0, 5, 8]], ents: [{ t: 'start', x: 15, y: 8 }, { t: 'goal', x: 1, y: 8 }, ...ents] });
  const goal = expandDraw({ version: 2, name: '穴の上のゴール', theme: 'harbor', w: 24, h: 12, draw: [['#', 0, 9, 3, 11]], ents: [{ t: 'start', x: 1, y: 8 }, { t: 'goal', x: 6, y: 9 }] });
  const key = hall([{ t: 'key', x: 22, y: 8 }]), bell = hall([{ t: 'checkpoint', x: 22, y: 8 }], '.'), orb = hall([{ t: 'orb', x: 22, y: 7, color: 'r', by: 'hit' }], 'r');
  for (const [name, raw] of Object.entries({ goal, key, bell, orb })) {
    const r = await see(raw);
    assert.ok(r.reach.ok, `${name}：${r.text}`); assert.deepEqual(r.reach.traps, [], name); assert.deepEqual(r.reach.missed, { bells: [], keys: [] }, name);
  }
  // 届かない所にあれば、いままでどおり「行けない」
  goal.ents[1].x = 16; assert.ok(!(await see(goal)).reach.ok); goal.ents[1].x = 6;
  assert.ok(!(await see(hall([{ t: 'key', x: 34, y: 8 }]))).reach.ok);
  // 本物のゲームでも通れる
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zapit-'));
  try {
    await Promise.all(Object.entries({ goal, key, orb }).map(async ([name, raw]) => {
      const f = path.join(dir, `${name}.json`); fs.writeFileSync(f, JSON.stringify(raw));
      const r = await node(['tools/headless-duel.mjs', '--run', 'tools/stage-play.mjs', '--file', f, '--sec', '60']); assert.equal(r.code, 0, `${name}：${r.out}`);
    }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('背の高いステージの、長い落下も見る。本物のゲームでも通れる', async () => {
  const raw = expandDraw({ version: 2, name: '長い落下', theme: 'harbor', w: 24, h: 154, draw: [['#', 0, 5, 4, 5], ['#', 0, 150, 23, 153]], ents: [{ t: 'start', x: 2, y: 4 }, { t: 'goal', x: 18, y: 149 }] });
  const r = await checkStage(normalizeLevel(raw), { raw }); assert.ok(r.reach.ok, JSON.stringify(r.items)); assert.deepEqual(r.reach.traps, []);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zafall-'));
  try {
    const f = path.join(dir, 'fall.json'); fs.writeFileSync(f, JSON.stringify(raw));
    const p = await node(['tools/headless-duel.mjs', '--run', 'tools/stage-play.mjs', '--file', f, '--sec', '60']); assert.equal(p.code, 0, p.out);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('途中で打ち切ったら、行けない・詰みと言い切らない', async () => {
  // はじめに二段跳びの要る穴があり、その先が長い
  const raw = expandDraw({ version: 2, name: '長い廊下', theme: 'harbor', w: 160, h: 12, draw: [['#', 0, 9, 4, 11], ['#', 12, 9, 159, 11]], ents: [{ t: 'start', x: 1, y: 8 }, { t: 'checkpoint', x: 130, y: 8 }, { t: 'goal', x: 157, y: 8 }] }), lv = normalizeLevel(raw);
  const all = await checkStage(lv, { raw }); assert.ok(has(all.items, 'warn', /二段跳びを覚えていないと/));
  const cut = await checkStage(lv, { raw, maxLabels: all.reach.states + 5 }); assert.ok(has(cut.items, 'warn', /二段跳びありで行けるかは.*分からない/), JSON.stringify(cut.items)); assert.ok(!cut.items.some((i) => i.lv === 'error'));
  // 途中でやめたら、何も言わない
  let n = 0; const stop = await checkStage(lv, { raw, yieldMs: 1, still: () => (n += 1) < 2 }); assert.ok(!stop.items.some((i) => /行けない/.test(i.text)));
  // ゴールは見つけたが、調べきれていない
  const near = stage({ w: 160, tiles: rows(160, 12), ents: [{ t: 'start', x: 20, y: 9 }, { t: 'goal', x: 24, y: 9 }, { t: 'checkpoint', x: 150, y: 9 }] });
  const half = await checkStage(normalizeLevel(near), { raw: near, maxLabels: 60 }); assert.ok(half.reach.ok && half.reach.cut); assert.ok(has(half.items, 'warn', /調べきれていない/)); assert.ok(!half.items.some((i) => /行き着けない中間|（詰み）/.test(i.text)));
  assert.ok(!half.items.some((i) => i.lv === 'error'));
  const slow = await checkStage(normalizeLevel(near), { raw: near, yieldMs: 0.01, limitMs: 3 }); if (slow.reach.timeout) assert.deepEqual(slow.reach.traps, []);
});

test('時間で戻る色が、落ちている途中で切れても、続きを見る。本物のゲームでも通れる', async () => {
  // 立つとすぐ、足もとの赤い床が消えて落ちる。着く前に、ふみ板の時間が切れる
  const raw = expandDraw({ version: 2, name: '途中で切れる', theme: 'harbor', w: 24, h: 34, draw: [['r', 0, 9, 23, 9], ['#', 0, 30, 23, 33]], ents: [{ t: 'start', x: 2, y: 8 }, { t: 'plate', x: 2, y: 8, color: 'r', sec: 0.5 }, { t: 'goal', x: 18, y: 29 }] });
  const r = await checkStage(normalizeLevel(raw), { raw }); assert.ok(r.reach.ok, JSON.stringify(r.items)); assert.deepEqual(r.reach.traps, []);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zatime-'));
  try {
    const f = path.join(dir, 'time.json'); fs.writeFileSync(f, JSON.stringify(raw));
    const p = await node(['tools/headless-duel.mjs', '--run', 'tools/stage-play.mjs', '--file', f, '--sec', '60']); assert.equal(p.code, 0, p.out);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// 時間の床は、有る間は四方とも固い。ふみ板は、乗っている間だけ効く。「行ける」と言ったら、本物でも通れる
test('時間の床・ふみ板の上からの弾：通れる物だけ「行ける」と言う', async () => {
  const make = (name, w, h, draw, ents) => expandDraw({ version: 2, name, theme: 'harbor', w, h, draw, ents });
  const ends = [{ t: 'start', x: 2, y: 8 }, { t: 'goal', x: 21, y: 8 }], floor = ['#', 0, 9, 23, 11];
  // 互いちがいの壁は、どちらの間（ま）でも体が通らない。証明まではできないので「見つけられなかった」
  const wall = make('互いちがいの壁', 24, 12, [floor, ...Array.from({ length: 9 }, (_, y) => [y % 2 ? 'T' : 't', 12, y])], ends);
  const r = await checkStage(normalizeLevel(wall), { raw: wall }); assert.ok(!r.reach.ok); assert.ok(has(r.items, 'warn', /見つけられなかった/), JSON.stringify(r.items));
  const good = {
    door: make('時間の戸', 24, 12, [floor, ['t', 12, 0, 12, 8]], ends),
    stairs: make('時間の足場', 30, 20, [['#', 0, 16, 4, 19], ['t', 6, 16, 8, 16], ['T', 10, 16, 12, 16], ['t', 14, 16, 16, 16], ['T', 18, 16, 20, 16], ['#', 23, 16, 29, 19]], [{ t: 'start', x: 2, y: 15 }, { t: 'goal', x: 27, y: 15 }]),
    // ふみ板に乗ったまま、開いたしきりの向こうの玉をうつと、うしろの壁が消える
    plate: make('ふみ板と弾', 30, 12, [['#', 0, 9, 29, 11], ['r', 6, 0, 6, 8], ['y', 18, 0, 18, 8]], [{ t: 'start', x: 10, y: 8 }, { t: 'plate', x: 14, y: 8, color: 'y', sec: 0 }, { t: 'orb', x: 22, y: 6, color: 'r', by: 'both', sec: 0 }, { t: 'goal', x: 2, y: 8 }]),
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zabeat-'));
  try {
    await Promise.all(Object.entries(good).map(async ([name, raw]) => {
      const q = await checkStage(normalizeLevel(raw), { raw }); assert.ok(q.reach.ok, `${name}：${JSON.stringify(q.items)}`); assert.deepEqual(q.reach.traps, [], name);
      const f = path.join(dir, `${name}.json`); fs.writeFileSync(f, JSON.stringify(raw));
      const p = await node(['tools/headless-duel.mjs', '--run', 'tools/stage-play.mjs', '--file', f, '--sec', '60']); assert.equal(p.code, 0, `${name}：${p.out}`);
    }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('でたらめなステージでも、「行ける」と言った物は、本物のゲームで通れる', async () => {
  for (const p of await Promise.all(['1,20', '735,8'].map((k) => node(['tools/headless-duel.mjs', '--run', 'tools/stage-play.mjs', '--fuzz', k, '--sec', '40'])))) { assert.equal(p.code, 0, p.out); assert.match(p.out, /「行ける」と言った [1-9]/); }
});

// 「行けない」「詰み」と言い切るのは、本物より必ず甘い計算（src/stage-bound.js）でも届かないときだけ。その計算が、本物より厳しくなっていないか
test('坂を登る途中で、頭が天井の角につかえる所は、「行ける」と言わない', () => {
  // でたらめ 414 の形。床から2マス上の天井の、すぐ右が登り坂。背の低いキャラ（113）でも、坂の途中で角に当たる（本物で走り・跳びを総当たりして、480通りで2回だけ。種414の面では1476通りで0回）
  const at = (roof) => { const t = rows(24, 12); t[9] = `${'.'.repeat(12)}J${'#'.repeat(11)}`; for (let y = 0; y <= roof; y += 1) t[y] = `${'.'.repeat(11)}#${'.'.repeat(12)}`; return normalizeLevel(stage({ tiles: t, ents: [{ t: 'start', x: 2, y: 9 }, { t: 'goal', x: 21, y: 8 }] })); };
  assert.equal(planStage(at(7), { body: { w: 42, h: 113 } }).ok, false);
  assert.equal(planStage(at(6), { body: { w: 42, h: 113 } }).ok, true);
});

test('「行けない」の計算は、どのキャラよりも甘い', async () => {
  for (const c of CHARACTERS) { const s = { ...BASE_STATS, ...c.stats }; assert.ok(s.run <= LOOSE.run && s.jump <= LOOSE.jump, `${c.name}：stage-bound.js の LOOSE より、速いか高く跳ぶ`); assert.ok(c.body.w >= LOOSE.bodyW && c.body.w <= LOOSE.footW && c.body.h >= LOOSE.bodyH, `${c.name}：体の大きさが、LOOSE の外`); for (const k of ['nen', 'tarako']) { const n = { ...BASE_STATS[k], ...s[k] }; assert.ok(n.speed * n.life + 100 <= LOOSE.shot, `${c.name}：弾が LOOSE.shot より遠くへ届く`); } }
  for (const c of CHARACTERS) assert.ok(c.body.h <= 64 * 3, `${c.name}：背が3マスより高い（stage-bound.js の safe は、戻った体が、足もとの上3マスに収まるものとして数える）`);
  // 探索で行けた所は、全部「行けるかもしれない」に入る
  for (let s = 1; s <= 24; s += 1) { const r = compare(s, s % 2 === 0); assert.ok(!r.bad, `種 ${s}：${r.miss.join(' ')}`); }
  // 本物のゲームで、でたらめに動いて居た所も、全部入る
  const p = await node(['tools/headless-duel.mjs', '--run', 'tools/bound-play.mjs', '--from', '1', '--n', '36', '--sec', '20']); assert.equal(p.code, 0, p.out);
});

test('「行ける」と言った いちばんきびしい跳び方が、本物のゲームで跳べる', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zastage-'));
  try {
    const list = [[2, 2, 0], [1, 3, 0], [0, 3, 0], [-2, 4, 0], [-6, 5, 0], [3, 4, 1], [0, 7, 1]];
    const res = await Promise.all(list.map(async ([rise, gap, double]) => {
      assert.ok(canJump(rise, gap, { double: !!double }), `検査では行ける：高さ${rise}・幅${gap}`);
      const f = path.join(dir, `${rise}_${gap}.json`); fs.writeFileSync(f, JSON.stringify(jumpStage(rise, gap)));
      return node(['tools/headless-duel.mjs', '--run', 'tools/stage-play.mjs', '--file', f, '--sec', '60', ...(double ? ['--double'] : [])]);
    }));
    res.forEach((r, i) => assert.equal(r.code, 0, `高さ${list[i][0]}・幅${list[i][1]}：${r.out}`));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('からくりステージ3本：だめな所・気になる所が1つも無く、ゴールまで行ける', async () => {
  const out = await Promise.all(TRICKS.map((t) => node(['tools/stage-check.mjs', '--id', t.id])));
  out.forEach((r, i) => { assert.equal(r.code, 0, r.out); assert.match(r.out, /○ ゴールまで行ける（二段跳びなし/, TRICKS[i].name); assert.doesNotMatch(r.out, /^[✖△]/m, r.out); });
  assert.ok(BODY.h >= 168);
});

test('塗る指示（draw・slope・repeat）を、マスの文字へ直す', async () => {
  const base = { version: 2, name: '塗る', theme: 'harbor', w: 24, h: 12 };
  const lv = expandDraw({ ...base, draw: [['#', 0, 9, 23, 11], ['.', 5, 9, 6, 11], ['slope', 10, 8, 2, 'J', '#', 8], ['slope', 14, 8, 1, '12'], ['=', 20, 5]], ents: [{ t: 'coin', x: 3, y: 5, repeat: [3, 2, 1] }] });
  assert.equal(lv.tiles.length, 12); assert.ok(lv.tiles.every((r) => r.length === 24)); assert.equal(lv.draw, undefined); assert.equal(lv.issues, undefined);
  assert.equal(lv.tiles[9], '#####..#################'); assert.equal(lv.tiles[8], '..........J#..12........'); assert.equal(lv.tiles[7], '...........J............'); assert.equal(lv.tiles[5][20], '=');
  assert.deepEqual(lv.ents, [[3, 5], [5, 6], [7, 7]].map(([x, y]) => ({ t: 'coin', x, y })));
  const bad = lintRaw(expandDraw({ ...base, draw: [['#', 0, 9, 24, 11], ['slope', 1, 2, 1, 'Z'], ['##', 1, 1], 'x'], ents: [] }));
  for (const re of [/draw の 1 番目.*外へ出ている/, /draw の 2 番目の坂/, /draw の 3 番目/, /draw の 4 番目/]) assert.ok(has(bad, 'error', re), String(re));
  const huge = expandDraw({ ...base, draw: [['slope', 1, 4, 1, 'J', '#', 1e20]], ents: [] }); // 大きすぎる数でも、すぐ終わる
  assert.equal(huge.tiles[11][1], '#'); assert.ok(has(lintRaw(huge), 'error', /下に敷く行/));
  // 並べる数が多くても、黙って減らさない
  const many = (n) => expandDraw({ ...base, w: 320, draw: [['#', 0, 9, 319, 11]], ents: [{ t: 'coin', x: 5, y: 8, repeat: [n, 1, 0] }] });
  assert.equal(many(300).ents.length, 300); assert.deepEqual(lintRaw(many(300)), []);
  assert.ok(has(lintRaw(many(700)), 'error', /repeat の個数 700/)); assert.ok(has(lintRaw(many(0)), 'error', /repeat の個数 0/));
  assert.ok(has(lintRaw(expandDraw({ ...base, draw: [['#', 0, 9, 23, 11]], ents: Array.from({ length: 5 }, () => ({ t: 'coin', x: 5, y: 8, repeat: [200, 1, 0] })) })), 'error', /置ける物は 600 まで/));
  assert.ok(has(lintRaw(expandDraw({ ...base, w: 500, draw: [['#', 0, 9, 23, 11]], ents: [] })), 'error', /幅 w は/)); assert.ok(has(lintRaw(expandDraw({ ...base, draw: [['slope', 0, 8, 500, 'J']], ents: [] })), 'error', /坂の個数 500/));
  // 前後に説明の文が付いた JSON も、貼り付けて読める
  const text = `できました。\n\`\`\`json\n${JSON.stringify({ ...base, draw: [['#', 0, 9, 23, 11]], ents: [{ t: 'start', x: 1, y: 8 }] })}\n\`\`\`\n遊んでみてください。`;
  const read = await decodeShare(text); assert.equal((read.level || read).tiles[9], '#'.repeat(24));
});

test('鍵と扉がたくさんあっても、行けると分かる。多すぎるときは、調べられないと言う', async () => {
  const hall = (n) => normalizeLevel(expandDraw({ version: 2, name: '扉', theme: 'harbor', w: 8 + n * 4, h: 12, draw: [['#', 0, 9, 7 + n * 4, 11], ...Array.from({ length: n }, (_, i) => ['K', 6 + i * 4, 0, 6 + i * 4, 8])],
    ents: [{ t: 'start', x: 1, y: 8 }, { t: 'key', x: 4, y: 8, repeat: [n, 4, 0] }, { t: 'goal', x: 5 + n * 4, y: 8 }] }));
  assert.ok((await checkStage(hall(16))).reach.ok);
  const many = await checkStage(hall(27)); assert.ok(has(many.items, 'warn', /調べられない/)); assert.ok(!many.items.some((i) => i.lv === 'error'));
});

test('AI向けの手引きの数字とカタログが、いまのコードと同じ', async () => {
  const r = await node(['tools/make-stage-guide.mjs', '--check']); assert.equal(r.code, 0, r.out);
});
