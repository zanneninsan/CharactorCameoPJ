// 坂とからくり（src/slopes.js・src/gimmicks.js）の、本物のゲームを通した点検。画面は出さない。
// tools/parts.test.mjs が呼ぶ。単独なら：node tools/headless-duel.mjs --run tools/parts-play.mjs
import assert from 'node:assert/strict';

export default async function run(errors) {
  const app = window.__app, W = window.W, tick = window.__tick, T = 64;
  const { save, SKILLS } = await import('/src/save.js');
  const { STAGES, stageLevel } = await import('/src/levels.js');
  const { demoLevel } = await import('/tools/parts-demo.js');
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  for (const s of SKILLS) save.data.skills[s.id] = 0; // 技なし（二段跳びも空中ダッシュも無い）で動くこと
  const ok = (name) => console.log(`ok ${name}`);
  const go = (level) => { app.go('play', { level, from: 'editor', onExit: () => app.go('title') }); tick(160); };
  // rows の下に地面を足した、平らなステージ
  const flat = (put, ents, h = 14) => {
    const rows = Array.from({ length: h }, (_, y) => Array(60).fill(y >= h - 2 ? '#' : '.'));
    for (const [x, y, s] of put) [...s].forEach((c, i) => { rows[y][x + i] = c; });
    return { version: 2, name: 't', theme: 'cathedral', w: 60, h, tiles: rows.map((r) => r.join('')), ents: [{ t: 'start', x: 2, y: h - 3 }, { t: 'goal', x: 57, y: h - 3 }, ...ents] };
  };
  const at = (x, y, f = 1) => { const p = W().player; p.x = x * T; p.y = y * T; p.vx = p.vy = 0; p.facing = f; p.onGround = false; p.inv = 0; p.hp = p.maxHp; tick(12); return p; };

  // 1. いまの話は、坂の計算もからくりも使わない（動きが変わらない）
  for (const s of STAGES) { app.go('play', { level: stageLevel(s.id), from: 'editor', onExit() {} }); assert.equal(W().terrain, null, s.id); assert.equal(W().gim, null, s.id); assert.equal(W().tall, false, s.id); }
  ok('いまの話では、坂もからくりも動かない');

  // 2. 坂：走っても浮かない・止まるとすべらない・跳べる・敵が歩く
  go(demoLevel());
  W().enemies.length = 0;
  let p = at(27, 22);
  window.kd('ArrowRight');
  for (let i = 0; i < 100; i += 1) { tick(1); assert.ok(p.onGround && !p.hitWall, `x=${p.x / T}`); }
  window.ku('ArrowRight');
  p = at(28.5, 21.4); const x0 = p.x, y0 = p.y; tick(200);
  assert.equal(p.x, x0); assert.ok(Math.abs(p.y - y0) < 0.1 && p.onGround);
  window.tapk('KeyZ', 10); assert.ok(!p.onGround && p.y < y0 - 40, '坂から跳べない'); tick(60); assert.ok(p.onGround);
  go(demoLevel());
  const oct = W().enemies.find((e) => e.type === 'octo');
  at(4, 22); let lo = 1e9, hi = -1e9, ymin = 1e9, ymax = -1e9;
  for (let i = 0; i < 60 * 22; i += 1) { tick(1); lo = Math.min(lo, oct.x / T); hi = Math.max(hi, oct.x / T); ymin = Math.min(ymin, oct.y / T); ymax = Math.max(ymax, oct.y / T); }
  assert.ok(ymax - ymin > 1.5 && hi - lo > 12, `タコが坂を歩かない（${lo.toFixed(1)}〜${hi.toFixed(1)}、高さ ${ymin.toFixed(1)}〜${ymax.toFixed(1)}）`);
  ok('坂を走る・止まる・跳ぶ。敵が坂を歩く');

  // 3. すべる坂：急な坂は歩いて登れない。何もしないと下へすべる
  go(flat([[20, 11, 'J~~~~'], [21, 10, 'J~~~'], [22, 9, 'J~~'], [23, 8, 'J~'], [20, 12, '~~~~~']], []));
  p = at(22.5, 9.4); tick(40); assert.ok(p.x < 21.5 * T, `すべらない ${p.x / T}`);
  p = at(17, 12); window.kd('ArrowRight'); let far = 0; for (let i = 0; i < 240; i += 1) { tick(1); far = Math.max(far, p.x / T); } window.ku('ArrowRight');
  assert.ok(far < 23, `急なすべる坂を、歩いて登れてしまう ${far}`);
  ok('すべる坂');

  // 4. 色玉：弾だけ・打撃だけ・時間で戻る。色ブロックが、消える・現れる
  const orbLv = flat([[14, 11, 'r'], [14, 10, 'r'], [14, 9, 'r'], [24, 11, 'A']], [
    { t: 'orb', x: 12, y: 10, color: 'r', by: 'shot' }, { t: 'orb', x: 22, y: 10, color: 'a', by: 'hit', sec: 1 }]);
  go(orbLv); let w = W(); p = at(8, 12);
  assert.ok(w.solid(14, 11)); assert.ok(!w.solid(24, 11));
  window.tapk('KeyC', 40); assert.ok(w.gim.on('r'), '弾で動かない'); assert.ok(!w.solid(14, 11));
  p = at(11.4, 12); tick(30); window.tapk('KeyX', 30); assert.ok(w.gim.on('r'), '弾だけの玉が、打撃で動いた');
  p = at(18, 12); window.tapk('KeyC', 40); assert.ok(!w.gim.on('a'), '打撃だけの玉が、弾で動いた');
  p = at(21.4, 12); window.tapk('KeyX', 20); assert.ok(w.gim.on('a'), '打撃で動かない'); assert.ok(w.solid(24, 11)); tick(80); assert.ok(!w.gim.on('a'), '時間で戻らない');
  // 体が重なっている所には、現れない。離れたら現れる
  p = at(24.5, 12); w.gim.tog.a = true; tick(3); assert.ok(!w.solid(24, 11), '体の中にブロックが現れた'); p = at(27, 12); assert.ok(w.solid(24, 11));
  ok('色玉と色ブロック');

  // 5. ふみ板：乗っている間だけ。降りて sec 秒で戻る
  go(flat([[20, 11, 'y']], [{ t: 'plate', x: 10, y: 11, color: 'y', sec: 1 }])); w = W();
  p = at(10.5, 12); assert.ok(w.gim.on('y') && !w.solid(20, 11)); p = at(14, 12); assert.ok(w.gim.on('y')); tick(70); assert.ok(!w.gim.on('y') && w.solid(20, 11));
  // 坂の上のふみ板・ワープの輪も、坂の面の高さで効く
  for (const [i, c] of ['J', 'L', '1', '4'].entries()) {
    const x = 10 + i * 10;
    go(flat([[x, 11, c]], [{ t: 'plate', x, y: 11, color: 'a', sec: 0 }])); w = W();
    p = at(x + 0.5, 11.3); assert.ok(p.onGround && w.gim.on('a'), `坂 ${c} の上のふみ板が効かない`);
    go(flat([[x, 11, c]], [{ t: 'warp', x, y: 11, id: 1 }, { t: 'warp', x: 55, y: 11, id: 1 }])); p = at(x + 0.5, 11.3); assert.ok(p.x > 50 * T, `坂 ${c} の上の輪が効かない`);
  }
  ok('ふみ板');
  // 工房の「ここから」：坂のマスから始めても、坂の面に立つ
  for (const c of ['J', 'L', '1', '2', '3', '4']) {
    app.go('play', { level: flat([[10, 11, c]], []), from: 'editor', startAt: { x: 10, y: 11 }, onExit() {} }); tick(30);
    p = W().player; assert.ok(p.onGround && p.y < 12 * T, `坂 ${c} の「ここから」で落ちる（${p.y / T}）`);
  }
  ok('坂の上から始める');

  // 6. 動く床：ななめ・乗ると動く・回る・色で止まる。乗ったまま運ばれる
  for (const mode of ['swing', 'ride', 'circle', 'circleL']) {
    go(flat([], [{ t: 'mover', x: 20, y: 8, dx: 6, dy: 3, sec: 3, mode, wid: 3 }], 20)); w = W();
    const l = w.lifts[0]; p = w.player; p.x = l.x; p.y = l.y - 2; p.vy = 0; p.vx = 0; for (let i = 0; i < 90 && p.ride !== l; i += 1) tick(1);
    assert.equal(p.ride, l, mode); const s = [l.x, l.y]; let moved = 0;
    for (let i = 0; i < 200; i += 1) { tick(1); assert.ok(p.ride === l && Math.abs(p.y - l.y) < 1, `${mode} で落ちた i=${i}`); moved = Math.max(moved, Math.hypot(l.x - s[0], l.y - s[1])); }
    assert.ok(moved > 4 * T, `${mode} が動かない ${moved}`);
    if (mode === 'ride') { assert.ok(Math.abs(l.x - s[0] - 6 * T) < 2 && Math.abs(l.y - s[1] + 3 * T) < 2, '行き先がずれた'); at(3, 18); tick(60 * 6); assert.ok(Math.hypot(l.x - s[0], l.y - s[1]) < 2, '戻らない'); }
  }
  go(flat([], [{ t: 'mover', x: 20, y: 8, dx: 6, dy: 0, sec: 3, link: 'R' }])); w = W(); let lx = w.lifts[0].x; tick(60); assert.equal(w.lifts[0].x, lx); w.gim.tog.r = true; tick(60); assert.ok(w.lifts[0].x > lx + 20);
  ok('動く床');

  // 7. 風：上へ持ち上がる。追い風で、跳べる幅がのびる
  go(flat([], [{ t: 'wind', x: 10, y: 17, dir: 'up', len: 10, wid: 2 }], 20)); p = at(11, 18); let top = 1e9; for (let i = 0; i < 180; i += 1) { tick(1); top = Math.min(top, p.y / T); } assert.ok(top < 9, `上がらない ${top}`);
  const jump = (ents) => { go(flat([], ents)); p = at(6, 12); window.kd('ArrowRight'); tick(30); const s = p.x; window.kd('KeyZ'); tick(2); while (!p.onGround) tick(1); window.ku('KeyZ'); window.ku('ArrowRight'); return (p.x - s) / T; };
  const plain = jump([]), wind = jump([{ t: 'wind', x: 5, y: 11, dir: 'right', len: 20, wid: 8 }]);
  assert.ok(wind > plain + 2, `追い風 ${plain} → ${wind}`);
  ok(`風（ひと跳び ${plain.toFixed(1)} マス → 追い風 ${wind.toFixed(1)} マス）`);

  // 8. 鍵と扉・ワープ・時間の床
  go(flat([[20, 11, 'K'], [20, 10, 'K'], [20, 9, 'K'], [30, 11, 't'], [32, 11, 'T']], [{ t: 'key', x: 10, y: 11 }, { t: 'warp', x: 24, y: 11, id: 2 }, { t: 'warp', x: 50, y: 11, id: 2 }])); w = W();
  p = at(19.65, 12); assert.ok(w.solid(20, 11), '鍵なしで開いた'); at(10.5, 12); assert.equal(w.gim.keys, 1); at(19.65, 12); assert.ok(!w.solid(20, 11) && !w.solid(20, 9), '扉が開かない'); assert.equal(w.gim.keys, 0);
  p = at(24.5, 12); assert.ok(Math.abs(p.x / T - 50.5) < 0.1, `ワープしない ${p.x / T}`); tick(60); assert.ok(Math.abs(p.x / T - 50.5) < 0.1, '行ったり来たりする'); at(52, 12); p = at(50.5, 12); assert.ok(Math.abs(p.x / T - 24.5) < 0.1);
  at(40, 12); const seen = new Set(); for (let i = 0; i < 240; i += 1) { tick(1); assert.notEqual(w.solid(30, 11), w.solid(32, 11)); seen.add(w.solid(30, 11)); } assert.equal(seen.size, 2);
  ok('鍵・ワープ・時間の床');

  // 9. やられて戻ったとき、色の状態は、鐘を鳴らしたときのものへ戻る
  go(flat([], [{ t: 'checkpoint', x: 10, y: 11 }, { t: 'orb', x: 20, y: 10, color: 'r' }])); w = W();
  w.gim.tog.r = true; at(10.5, 12); w.gim.tog.r = false; w.player.inv = 0; w.player.damage(9999, null); assert.ok(w.player.dead); tick(60 * 5); assert.ok(!w.player.dead); assert.ok(w.gim.on('r'));
  ok('やられたあとの、色の状態');

  assert.deepEqual(errors, []);
}
