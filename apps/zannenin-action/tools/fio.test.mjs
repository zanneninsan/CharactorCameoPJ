// node --test tools/fio.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/assets.js';
import { createPlayer } from '../src/player.js';
import { save } from '../src/save.js';
import { drawShots } from '../src/play/draw-shots.js';
import { charById } from '../src/characters.js';
import { VOICE_LINES } from './voice-lines.mjs';

const quietInput = { released: () => false, axisX: () => 0, axisY: () => 0, down: () => false, pressed: () => false, byMouse: () => false };
const fx = new Proxy({}, { get: () => () => {} });

function world(enemies, hits, visual = fx) {
  return {
    camX: 0, camY: 0, viewW: 1280, viewH: 720, enemies,
    app: { audio: fx }, fx: visual, hitShots() {}, breakTiles() {}, clearEnemyShots() {}, moveBody() {}, say() {}, shout() {}, onOneWay: () => false,
    cutin: { play() {} },
    hitEnemies(rect, spec, seen) { hits.push({ rect, spec, seen }); return 0; },
  };
}

function enemy(x, y, w = 48, h = 80) { return { dead: false, box: () => ({ x, y, w, h }) }; }

function startUltimate(p) {
  p.gauge = 300;
  p.update(1 / 60, { ...quietInput, pressed: key => key === 'ultimate' });
  // 奥義の最初のコマで予告を立て、その後に本体の判定へ進む。
  p.update(1 / 60, quietInput);
  p.update(0.41, quietInput);
}

test('フィオの観測は、捕捉した画面内の敵それぞれへ固定した縦ビームを落とす', t => {
  const before = save.data.char, hits = [];
  t.after(() => { save.data.char = before; });
  t.mock.method(assets, 'charReady', () => true);
  save.data.char = 'fio';
  const shown = [], visual = new Proxy({
    ring: (...args) => shown.push(['ring', ...args]), windows: (...args) => shown.push(['windows', ...args]), pillar: (...args) => shown.push(['pillar', ...args]),
  }, { get: (target, key) => target[key] || (() => {}) });
  const near = enemy(620, 300), far = enemy(1000, 310), p = createPlayer(world([enemy(2000, 200), far, near], hits, visual), 400, 400);
  p.onGround = true;
  startUltimate(p);
  assert.deepEqual(p.ultimateTargets, [{ x: 1024, y: 390 }, { x: 644, y: 380 }]);
  assert.deepEqual(shown.filter(([kind]) => kind === 'ring').at(-1).slice(1, 3), [644, 320], '照準の輪が捕捉位置に出る');
  assert.deepEqual(shown.filter(([kind]) => kind === 'windows').at(-1).slice(1, 3), [644, 320], '照準のウィンドウが同じ位置に出る');
  p.update(0.42, quietInput);
  assert.equal(hits.length, 2);
  assert.ok(hits[0].seen instanceof Set);
  assert.equal(hits[0].seen, hits[1].seen);
  assert.deepEqual(hits[1].rect, { x: 532, y: -240, w: 224, h: 700 });
  assert.equal(hits[0].spec.ultimate, true);
  assert.equal(hits[0].spec.dmg, 160);
  assert.deepEqual(shown.filter(([kind]) => kind === 'pillar').at(-1).slice(1, 3), [644, 416], '縦ビームが固定した照準位置へ落ちる');
});

test('全画面奥義はフィオ以外で従来どおり全画面に当たる', t => {
  const before = save.data.char, hits = [];
  t.after(() => { save.data.char = before; });
  t.mock.method(assets, 'charReady', () => true);
  save.data.char = 'zannenin';
  const p = createPlayer(world([enemy(620, 300), enemy(1000, 310)], hits), 400, 400);
  p.onGround = true;
  startUltimate(p);
  assert.equal(p.ultimateTargets, undefined);
  assert.equal(hits.length, 1);
  assert.deepEqual(hits[0].rect, { x: -120, y: -200, w: 1520, h: 1200 });
});

function context(calls) {
  return new Proxy({}, {
    get: (target, key) => target[key] || (key === 'drawImage' ? (...args) => calls.push(['drawImage', ...args]) : (...args) => calls.push([key, ...args])),
    set: (target, key, value) => { target[key] = value; return true; },
  });
}

test('うにの専用絵がまだ読めなくても弾を描け、読めれば256:206の比を保つ', t => {
  const p = { char: { key: 'fio/', fx: { shot1: 'uni', shot2: 'window', shot1Color: '#31303a', shot2Color: '#8c78df' } }, crouch: false };
  const shot = { kind: 'nen', x: 80, y: 90, vx: 600, vy: 0, r: 20, rot: 0, big: false };
  t.mock.method(assets, 'img', () => null);
  assert.doesNotThrow(() => drawShots(context([]), { shots: [shot], eshots: [] }, p));
  const calls = [], image = { width: 256, height: 206 };
  t.mock.method(assets, 'img', () => image);
  drawShots(context(calls), { shots: [shot], eshots: [] }, p);
  const draw = calls.find(([kind]) => kind === 'drawImage');
  assert.deepEqual(draw.slice(1, 2), [image]);
  assert.equal(draw[4], 78);
  assert.equal(draw[5], 78 * 206 / 256);
  for (const vx of [-600, 600]) {
    calls.length = 0;
    drawShots(context(calls), { shots: [{ ...shot, vx }], eshots: [] }, p);
    assert.deepEqual(calls.filter(([kind]) => kind === 'scale'), vx < 0 ? [['scale', -1, 1]] : []);
    assert.deepEqual(calls.find(([kind]) => kind === 'rotate'), ['rotate', 0], '左右どちらでも上下は反転しない');
  }
});

test('フィオを選ぶと、通常の8枚とは別にうにのPNGだけを読む', async t => {
  const before = assets.charEffects['fio/'], loaded = [];
  t.after(() => { assets.charEffects['fio/'] = before; });
  assets.charEffects['fio/'] = ['uni'];
  t.mock.method(assets, 'loadSheet', () => Promise.resolve(true));
  t.mock.method(assets, 'loadLazy', (key, url) => { loaded.push([key, url]); return Promise.resolve(true); });
  await Promise.all(assets.charJobs('fio/').run.map((job) => job()));
  assert.deepEqual(loaded.at(-1), ['fio/uni', 'assets/sprites/fio/uni.png']);
  assert.equal(loaded.filter(([key]) => key === 'fio/uni').length, 1);
});

// バックアップ（回復のあとの、1回だけの復元）は、AIニケちゃんと同じ型。印とひとことまで、そのまま出ていた
test('フィオのバックアップは小窓の印で出て、AIニケちゃんの焼き芋・ひとことを出さない', t => {
  const before = save.data.char;
  t.after(() => { save.data.char = before; });
  t.mock.method(assets, 'charReady', () => true);
  const look = (id) => {
    save.data.char = id;
    const texts = [], visual = new Proxy({ text: (x, y, s) => texts.push(s) }, { get: (o, k) => o[k] || (() => {}) });
    const had = save.data.skills.tea; save.data.skills.tea = 1;
    const w = { ...world([], [], visual), comboBreak() {}, time: 0 }, p = createPlayer(w, 400, 400);
    p.onGround = true; p.gauge = 300;
    const down = { ...quietInput, down: key => key === 'down', pressed: key => key === 'special' };
    p.update(1 / 60, down);
    for (let i = 0; i < 90; i += 1) p.update(1 / 60, quietInput);
    const fills = [], g = new Proxy({}, {
      get: (o, k) => o[k] ?? (/^create/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}),
      set: (o, k, v) => { if (k === 'fillStyle') fills.push(v); o[k] = v; return true; },
    });
    p.drawFront(g);
    p.inv = 0; p.damage(99999, 500); save.data.skills.tea = had;
    return { p, texts, fills };
  };
  const fio = look('fio'), nike = look('nike');
  for (const [name, r] of [['フィオ', fio], ['AIニケちゃん', nike]]) assert.ok(r.texts.includes('復元しました！') && !r.p.dead, `${name}：復元していない`);
  assert.ok(fio.fills.includes(fio.p.char.color), 'フィオの色の小窓が出ていない');
  assert.ok(!fio.texts.some((x) => x.includes('記憶')), 'AIニケちゃんのひとことが、フィオに出ている');
  assert.ok(nike.texts.some((x) => x.includes('記憶')) && !nike.fills.includes('#ff7f9f'), 'AIニケちゃんの印・ひとことが変わっている');
});

test('フィオの戦闘ボイス32本の台詞と、必殺技・連撃の表示が対応する', () => {
  const c = charById('fio');
  const entries = VOICE_LINES.filter(l => l.id.startsWith('fio_') && !l.id.startsWith('fio_home_'));
  assert.equal(entries.length, 32);
  assert.deepEqual(entries.map(l => l.id).sort(), Object.values(c.voice).flat().sort());
  const text = key => entries.find(l => l.id === c.voice[key]).line.replace(/。$/, '');
  for (const key of ['beam', 'pillar', 'ultimate']) assert.equal(c.cutin[key].title, text(key));
  assert.equal(c.skillNames.pillar, text('pillar'));
  for (const [count, word] of c.fx.comboWords) assert.equal(word, text('combo' + count));
  assert.equal(c.cutin.tea.title, 'バックアップ');
  assert.equal(text('tea'), 'ひと休みです');
});
