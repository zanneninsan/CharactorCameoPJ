// node --test tools/oto.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/assets.js';
import { charStats, CHARACTERS } from '../src/characters.js';
import { readFileSync } from 'node:fs';
import { buildMoves, createPlayer } from '../src/player.js';
import { save, skillsOf } from '../src/save.js';
import { oto } from '../src/oto/character.js';
import { BUS_RATES, busRate } from '../src/oto/ride.js';
import { drawPair } from '../src/oto/poses.js';
import { talkFace, talkName } from '../src/talk.js';

const sprite = name => new URL('../assets/sprites/oto/' + name, import.meta.url);
const sheet = name => JSON.parse(readFileSync(sprite(name + '.json'), 'utf8'));

test('基本8枚のコマ数、配置と実画像の大きさが合う', () => {
  for (const name of ['p-move', 'p-run', 'p-attack', 'p-attack2', 'p-attack3', 'p-special', 'p-idle', 'p-trans']) {
    const { n, cols, cw, ch, bbox } = sheet(name);
    const png = readFileSync(sprite(name + '.png'));
    assert.equal(n, name === 'p-run' ? 6 : 8, name);
    assert.equal(cols * 2, n, name);
    assert.equal(bbox.length, n, name);
    assert.equal(png.readUInt32BE(16), cw * cols, name);
    assert.equal(png.readUInt32BE(20), ch * 2, name);
  }
});

test('地形の幅を保ち、被弾は背丈に合わせる。座ると5コマ目の比まで下がる', t => {
  const prev = save.data.char;
  t.after(() => { save.data.char = prev; });
  t.mock.method(assets, 'charReady', () => true);
  t.mock.method(assets, 'loadLazy', () => {});
  t.mock.method(assets, 'sheet', () => sheet('p-move'));
  save.data.char = 'oto';
  const world = { app: { audio: {} }, fx: {} };
  const p = createPlayer(world, 120, 380);
  assert.equal(p.w, 42);
  assert.equal(p.hurtW, Math.round(oto.standH * .2));
  assert.equal(p.h, Math.round(oto.standH * .7));
  assert.equal(p.crouchH, 89);
  save.data.char = '';
  const base = createPlayer(world, 120, 380);
  assert.equal(base.hurtW, base.w);
});

function setup(t, duo = true) {
  const images = [], contacts = [];
  t.mock.method(assets, 'loadLazy', (key) => { images.push(key); });
  const p = { x: 50, y: 450, facing: 1, onGround: true, atkRects: [], airAtk: 0, inv: 0 };
  const world = {
    camX: 0, camY: 0,
    hitEnemies(rect, spec, set) { contacts.push({ rect, spec, set }); return 0; },
  };
  const stats = charStats(oto), moves = buildMoves(oto, stats);
  const skills = { combo4: Number(duo), launcher: 1, dive: 1 };
  const a = oto.createPartner(p, world, { skill: key => skills[key] || 0 });
  const press = (x = 0, y = 0) => {
    a.queue({ axisX: () => x, down: k => k === 'up' ? y < 0 : y > 0, byMouse: () => false });
    return a.attack(stats.airAtk + a.bonusAir, id => {
      p.moveId = id; p.move = moves[id]; p.moveT = 0; p.hitSets = [new Set()];
      a.start(id, p.move);
    });
  };
  const tick = (n = 11) => {
    for (let i = 0; i < n; i++) { p.moveT += 1/60; a.update(1/60); }
  };
  return { a, p, world, press, tick, contacts, images, skills };
}

test('おとの追加技を基準キャラへ持ち込まない', () => {
  const base = CHARACTERS[0];
  const map = c => buildMoves(c, charStats(c));
  assert.ok(map(oto).through);
  assert.equal(map(base).through, undefined);
  assert.equal(map(base).up.hits[0].box[0], -30);
});

test('地上４段で交代し、５発目は連撃へ入らない', t => {
  const { a, press, tick, p } = setup(t);
  for (let i = 0; i < 4; i++) {
    press(); tick(12);
    assert.equal(p.moveId, 'a' + (i + 1));
    assert.equal(a.shots[i % 2].serial, i + 1);
  }
  assert.equal(press(), false);
});

test('↗ ↘ ← → で古い方だけを現在地から再発射、命中済みの相方は維持', t => {
  const { a, press, tick, p, contacts } = setup(t);
  press(1,-1); tick();
  const first = a.shots[0];
  assert.equal(first.seen, p.hitSets[0]);
  press(1,1); tick();
  const ruka = a.shots[1], enemy = {};
  ruka.seen.add(enemy);
  p.x += 40;
  press(-1); tick(2);
  assert.notEqual(a.shots[0], first);
  assert.equal(a.shots[0].ox, p.x);
  assert.equal(a.shots[0].dir, -1);
  assert.equal(a.shots[1], ruka);
  assert.equal(ruka.dir, 1);
  assert.ok(ruka.seen.has(enemy));
  assert.ok(contacts.every(c => c.spec.enemiesOnly));
  tick(9); press(1);
  assert.equal(a.shots[0].serial, 3);
  assert.equal(a.shots[1].serial, 4);
  tick(28);
  assert.deepEqual(a.shots, [null,null]);
});

for (const duo of [false, true]) test('２人合計の空中上限 ' + (duo ? 4 : 3), t => {
  const { a, press, tick, p } = setup(t, duo);
  p.onGround = false;
  for (let i = 0; i < 6; i++) { press(); tick(10); }
  assert.equal(p.airAtk, duo ? 4 : 3);
  assert.equal(p.moveT > .3, true);
  a.clear();
  assert.deepEqual(a.shots, [null,null]);
});

test('横を押したまま初段が終わった後は、飛行中でも踏み込みからやり直す', t => {
  const { a, p, press, tick } = setup(t, false);
  press(1); tick(19);
  p.move = null; p.moveId = '';
  assert.ok(a.shots[0]);
  press(1);
  assert.equal(p.moveId, 'a1');
  assert.ok(p.move.lunge > 0);
});

test('空中で上へ発射してから斜め下を押すと、るかだけが下へ貫通する', t => {
  for (const dir of [-1, 1]) {
    const { a, p, press, tick } = setup(t);
    p.onGround = false;
    press(dir, -1); tick(11);
    const dolphin = a.shots[0];
    press(dir, 1); tick(12);
    const ruka = a.shots[1];
    assert.equal(p.moveId, 'airThrough');
    assert.equal(a.shots[0], dolphin);
    assert.ok(dolphin.y < dolphin.oy - 92);
    assert.ok((ruka.x - ruka.ox) * dir > 0);
    assert.ok(ruka.y > ruka.oy, '斜め下追撃で足元より下に届く');
  }
});

test('踏みつけ後はいるかが抱え、るかが追う。着地で解除', t => {
  const { a, p, press } = setup(t);
  p.onGround = false;
  press(1,1); assert.equal(p.moveId, 'akick');
  p.move = null; p.vy = 900;
  a.bounce(); a.fall({});
  assert.equal(p.vy, 190); assert.ok(p.inv > 0);
  press();
  assert.equal(a.shots[0], null);
  assert.equal(a.shots[1].id, 'air');
  a.land(); assert.equal(a.carrying, false);
});

test('抽選の境界、必要な画像、追撃の上限、クリア時の中止', t => {
  const { a, contacts, world, images, skills } = setup(t);
  assert.deepEqual(BUS_RATES, [2, 5, 10, 15, 20]);
  assert.ok(!images.includes('oto/bus'));
  for (const [level, pct] of BUS_RATES.entries()) {
    skills.otoBus = level;
    assert.equal(busRate(level), pct);
    a.ride.begin(pct / 100);
    assert.equal(a.ride.damage, 160);
    a.ride.begin((pct - .001) / 100);
    assert.equal(a.ride.rare, true);
  }
  for (let i = 0; i < 90; i++) a.ride.update(i/60);
  assert.equal(contacts.length, 3);
  assert.equal(contacts.reduce((v, c) => v + c.spec.dmg, a.ride.damage), 160);
  assert.ok(contacts.every(c => c.spec.special && c.spec.enemiesOnly && c.spec.quiet));
  a.clear(); a.ride.begin(0); world.cleared = true;
  a.ride.update(1);
  assert.equal(contacts.length, 3);
});

test('必殺技の絵は使う技だけを発動時に読み込む', t => {
  const { a, images } = setup(t);
  const casts = ['oto/beam','oto/pillar','oto/tea'];
  assert.ok(images.every(key => !casts.includes(key)));
  for (const key of casts) {
    const before = images.length;
    a.special(key.slice(4));
    assert.deepEqual(images.slice(before), [key]);
  }
});

test('ぺたん座りはしゃがみ・低い弾に使い、着地と足払いから分離', t => {
  const { a, p } = setup(t);
  const calls = [];
  const sheet = {};
  t.mock.method(assets, 'img', name => name === 'oto/together' ? sheet : null);
  const g = new Proxy({ drawImage: (...args) => calls.push(args) },
    { get: (o, k) => o[k] ?? (() => {}) });
  p.animT = 0;
  p.crouch = true;
  for (const id of ['', 'cshot', 'ctshot']) {
    p.moveId = id;
    assert.equal(a.draw(g), true);
    const [img, x, y] = calls.pop();
    assert.equal(img, sheet);
    assert.deepEqual([x, y], [3*372, 3*338]);
  }
  p.moveId = 'csweep'; a.draw(g);
  p.moveId = ''; p.crouch = false;
  assert.equal(a.draw(g), false);
  assert.equal(calls.length, 0);
});

test('潮の柱は実際の柱に寄せ、左向きでもぬいの足を動かさない', t => {
  const { a, p } = setup(t);
  const calls = [];
  const g = new Proxy({ drawImage: (...args) => calls.push(args) },
    { get: (o, k) => o[k] ?? (() => {}) });
  t.mock.method(assets, 'img', () => ({}));
  for (const dir of [1,-1]) {
    p.facing = dir; p.spec = 'pillar'; p.specT = 20/60;
    a.special('pillar'); a.effects.pillar(p.x+dir*195);
    assert.ok(a.draw(g));
    const [plush, dolphin] = calls.splice(0);
    assert.equal(plush[5], -88*.85);
    assert.equal(dolphin[5], (158-88)*.85+69);
    assert.equal(p.x, 50);
  }
});

test('マウスでは、カーソルの左右だけを見る。高さでは技を変えない', t => {
  const { a, p } = setup(t);
  const moves = buildMoves(oto, charStats(oto));
  for (const [side, sy] of [[1, -1], [1, 1], [-1, -1], [-1, 1]]) {
    a.clear(); p.move = null; p.moveId = ''; p.airAtk = 0; p.facing = -side;
    a.queue({ axisX: () => 0, down: () => false, byMouse: k => k === 'attack', mouseAim: { side, dx: side * 100, dy: sy * 200, x: side * 100, y: sy * 200 } });
    let id = '';
    a.attack(3, k => { id = k; p.moveId = k; p.move = moves[k]; });
    assert.equal(id, 'a1');
    assert.equal(p.facing, side);
  }
});

test('横と上の追撃は壁の手前で止まり、ななめの追撃だけが抜ける', t => {
  const wall = (x) => x >= 200 && x < 264;
  for (const [dir, through] of [[[0, 0], false], [[1, -1], true], [[1, 1], true]]) {
    const { a, world, press, tick } = setup(t);
    world.shotBlocked = wall;
    press(); tick(12); press(); tick(12); // ３段目（いちばん遠くへ届く）の手前まで進めておく
    press(...dir);
    const q = a.shots.find(s => s && s.serial === 3);
    tick(24);
    assert.equal(q.x > 264, through, `${dir}`);
    if (!through) assert.ok(q.x < 200);
  }
});

test('追加技は、もとの技の代わりだと名乗る（おけいこ・対戦相手が見る）。追撃は弾に数えない印を持つ', t => {
  const { press, tick, contacts } = setup(t);
  const moves = buildMoves(oto, charStats(oto));
  assert.deepEqual(['rush', 'through', 'airUp', 'airThrough'].map(k => moves[k].like), ['a1', 'a1', 'up', 'akick']);
  press(0, -1); tick(12);
  assert.ok(contacts.length && contacts.every(c => c.spec.partner === 'up'));
});

test('おとだけの強化は、布教所とデバッグが見る一覧に、おとのときだけ足される', () => {
  assert.equal(skillsOf(oto).at(-1).id, 'otoBus');
  assert.equal(skillsOf(CHARACTERS[0]).some(s => s.id === 'otoBus'), false);
  assert.equal(skillsOf(null).length, skillsOf(CHARACTERS[0]).length);
});

test('足もとの2動作とシャチの6つの姿は、コマ数・配置・実画像の大きさが合う', () => {
  for (const [name, n, rows] of [['p-oto-low', 2, 1], ['p-ruka-strike', 6, 2]]) {
    const s = sheet(name), png = readFileSync(sprite(name + '.png'));
    assert.equal(s.n, n, name);
    assert.equal(s.cols * rows, n, name);
    assert.equal(s.bbox.length, n, name);
    assert.ok(s.bbox.every((b) => b.w > 0 && b.h > 0), name);
    assert.equal(png.readUInt32BE(16), s.cw * s.cols, name);
    assert.equal(png.readUInt32BE(20), s.ch * rows, name);
  }
});

test('足払いとすべりこみは、それぞれの絵で描く。シャチは技ごとの姿で飛び、済んだらもどる姿になる', t => {
  const { p } = setup(t), moves = buildMoves(oto, charStats(oto));
  const cells = [];
  t.mock.method(assets, 'sheet', (key) => ({ ...sheet(key.slice(4)), img: key }));
  t.mock.method(assets, 'img', () => null);
  const g = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : k === 'drawImage' ? (img, sx, sy) => { const s = sheet(img.slice(4)); cells.push(`${img.slice(4)}:${Math.floor(sx / s.cw) + Math.floor(sy / s.ch) * s.cols}`); } : () => {}),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  const low = (id) => { cells.length = 0; Object.assign(p, { moveId: id, move: moves[id], moveT: .1, crouch: true, animT: 0 }); drawPair(g, p, [null, null], false); return cells; };
  assert.ok(low('csweep').includes('p-oto-low:0'));
  assert.ok(low('dslide').includes('p-oto-low:1'));
  const ruka = (id, age) => { cells.length = 0; Object.assign(p, { moveId: '', move: null, crouch: false }); drawPair(g, p, [null, { who: 1, id, age, x: 0, y: 0, dir: 1 }], false); return cells.find((c) => c.startsWith('p-ruka-strike')); };
  assert.equal(ruka('up', .1), 'p-ruka-strike:0');
  assert.equal(ruka('a4', .2), 'p-ruka-strike:1');
  assert.equal(ruka('a4', .3), 'p-ruka-strike:2');
  assert.equal(ruka('through', .1), 'p-ruka-strike:3');
  assert.equal(ruka('a4', .05), 'p-ruka-strike:4');
  assert.equal(ruka('csweep', .1), 'p-ruka-strike:5');
});

test('名前は選ぶ体、名札と丸い顔は話すいるか。書いていないキャラは今までどおり', () => {
  const zan = CHARACTERS.find((c) => c.id === 'zannenin'), img = (key) => ({ key, width: 320 });
  assert.equal(oto.name, '静見おと（ぬい＆いるか）');
  assert.equal(talkName(oto), 'おと（いるか）');
  assert.equal(talkFace(oto, img).im.key, 'oto/talk-face');
  assert.equal(talkFace(oto, img).size, 320);
  assert.equal(talkFace(oto, (k) => (k === 'oto/talk-face' ? null : img(k))).size, 160); // まだ読めていない間は、顔アイコンで出す
  assert.equal(talkName(zan), zan.name);
  assert.equal(talkFace(zan, img).im.key, 'hud-face');
  assert.match(oto.link, /^https:\/\//);
});
