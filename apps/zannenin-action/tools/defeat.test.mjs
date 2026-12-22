import { save } from '../src/save.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assets } from '../src/assets.js';
import { blankLevel } from '../src/level.js';
import { createPlayScene } from '../src/play.js';
import { drawDefeatCutin, RESPAWN_DELAY } from '../src/defeat.js';

globalThis.window = {};
globalThis.document = { createElement: () => ({ getContext: canvas }) };
const image = { width: 1672, height: 941 };
function canvas() {
  const calls = [], stack = [];
  const g = new Proxy({
    calls, globalAlpha: 1,
    save() { stack.push(this.globalAlpha); },
    restore() { this.globalAlpha = stack.pop(); },
    drawImage(img, ...rect) { if (img === image) calls.push([this.globalAlpha, ...rect]); },
    measureText() { return { width: 80 }; },
  }, { get: (obj, key) => key in obj ? obj[key] : () => ({addColorStop() {}}) });
  return g;
}

test('fade, coverage and canvas restore', () => {
  const g = canvas();
  drawDefeatCutin(g, null, 1);
  for (const t of [0, 0.18, RESPAWN_DELAY, 2]) drawDefeatCutin(g, image, t);
  assert.equal(g.calls.length, 0);
  for (const t of [0.27, 0.8, 1.58]) drawDefeatCutin(g, image, t);
  assert.deepEqual(g.calls.map(([a]) => Math.round(a*100)), [50,100,50]);
  const [, x, y, w, h] = g.calls[1];
  assert.ok(x <= 0 && y <= 0 && w >= 1280 && h >= 720);
  assert.equal(g.globalAlpha, 1);
});

for (const [char, loaded] of [['', true], ['erise', false], ['erise', true]]) {
  test(`defeat for ${char || 'default'}, art loaded: ${loaded}`, () => {
    const enabled = char === 'erise' && loaded;
    save.data.char = char;
    assets.charState['erise/'] = { done: true };
    let next;

    const scene = createPlayScene({
      go(name) { next = name; },
      audio: { stopBgm() {}, bgm() {}, sfx() {} },
      input: { setMouse() {}, setUltReady() {}, byMouse: () => false, down: () => false, pressed: () => false, released: () => false, axisX: () => 0 },
    });
    if (loaded) assets.images['erise/cutin-defeat'] = image;
    scene.enter({ level: blankLevel() });
    const w = scene.world, p = w.player;
    w.lives = 2;
    function visible() { const g = canvas(); scene.draw(g); return g.calls.length; }
    p.inv = 0;
    p.damage(1, null);
    assert.equal(visible(), 0);
    for (let i = 1; i <= 2; i++) {
      p.inv = 0;
      p.damage(p.hp, null);
      assert.equal(p.hp, 0);
      assert.equal(visible(), 0);
      for (let k = 0; k < 50; k++) scene.update(0.01);
      assert.equal(visible(), Number(enabled));
      w.paused = true;
      scene.update(0.01);
      assert.ok(Math.abs(w.deadT - 0.5) < 1e-6);
      w.paused = false;
      for (let k = 50; k < 169; k++) scene.update(0.01);
      assert.equal(p.dead, true);
      scene.update(0.01); scene.update(0.01);
      assert.equal(w.deaths, i);
      assert.equal(p.hp, p.maxHp);
      assert.equal(w.deadT, 0);
      assert.equal(visible(), 0);
    }
    p.inv = 0;
    p.damage(p.hp, null);
    for (let k = 0; k < 50; k++) scene.update(0.01);
    assert.equal(visible(), Number(enabled));
    for (let k = 0; k < 140; k++) scene.update(0.01);
    assert.equal(visible(), 0);
    assert.equal(next, undefined);
    for (let k = 0; k < 110 && !next; k++) scene.update(0.01);
    assert.equal(next, 'gameover');
    delete assets.images['erise/cutin-defeat'];
  });
}
