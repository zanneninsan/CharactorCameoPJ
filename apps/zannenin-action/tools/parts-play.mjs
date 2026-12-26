// 坂とからくり（src/slopes.js・src/gimmicks.js）の、本物のゲームを通した点検。画面は出さない。
// tools/parts.test.mjs が呼ぶ。単独なら：node tools/headless-duel.mjs --run tools/parts-play.mjs
import assert from 'node:assert/strict';

export default async function run(errors) {
  const app = window.__app, W = window.W, tick = window.__tick, T = 64;
  const { save, SKILLS } = await import('/src/save.js');
  const { STAGES, stageLevel, trainingLevel, rushLevel, survivalLevel } = await import('/src/levels.js');
  const { demoLevel } = await import('/tools/parts-demo.js');
  const { CHARACTERS } = await import('/src/characters.js');
  const { assets } = await import('/src/assets.js');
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

  // 1. ものがたりの話は、坂だけを使う（からくりは無い。画面の見え方も変わらない）。坂の無いステージ（修行場など）では、坂の計算は動かない
  for (const s of STAGES) { app.go('play', { level: stageLevel(s.id), from: 'editor', onExit() {} }); assert.ok(W().terrain, s.id); assert.equal(W().gim, null, s.id); assert.equal(W().tall, false, s.id); }
  for (const lv of [trainingLevel(), rushLevel(), survivalLevel()]) { app.go('play', { level: lv, from: 'editor', onExit() {} }); assert.equal(W().terrain, null, lv.name); assert.equal(W().gim, null, lv.name); }
  ok('ものがたりは坂だけ、うでだめし・修行場は坂も無し');

  // 2. 坂：走っても浮かない・止まると、緩い坂では動かず、きつい坂では下へ流れてふもとで止まる・跳べる・敵が歩く
  go(demoLevel());
  W().enemies.length = 0;
  let p = at(27, 22);
  window.kd('ArrowRight');
  for (let i = 0; i < 100; i += 1) { tick(1); assert.ok(p.onGround && !p.hitWall, `x=${p.x / T}`); }
  window.ku('ArrowRight');
  p = at(16.9, 21.4); let x0 = p.x, y0 = p.y; tick(200);
  assert.equal(p.x, x0, '緩い坂で、立っているのに動く'); assert.ok(Math.abs(p.y - y0) < 0.1 && p.onGround);
  p = at(28.9, 21); x0 = p.x; tick(200);
  assert.ok(p.x < x0 - 20 && p.x > 27.5 * T && p.onGround, `きつい坂で、ふもとまで流れて止まらない ${x0 / T} → ${p.x / T}`); y0 = p.y;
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

  // 坂も、固いマスと同じに、運ばれる体を通さない（上へ・横へ・速い床で下へ）。頭の高さに浮いた坂へは、歩いて入れない
  const board = (put, m) => { go(flat(put, [{ t: 'mover', sec: 3, mode: 'ride', wid: 3, ...m }], 24)); const q = W().player, l = W().lifts[0]; q.x = l.x; q.y = l.y - 2; q.vx = q.vy = 0; for (let i = 0; i < 60 && q.ride !== l; i += 1) tick(1); assert.equal(q.ride, l); return q; };
  for (const c of '#JL1234') {
    let v = 1e9; p = board([[8, 10, c.repeat(5)]], { x: 9, y: 16, dx: 0, dy: 10 }); for (let i = 0; i < 240; i += 1) { tick(1); v = Math.min(v, p.y - p.h); } assert.ok(v >= 11 * T - 1, `${c} の裏を、上へ抜けた ${v / T}`);
    for (const d of [1, -1]) {
      const past = () => (d > 0 ? p.x > 20 * T : p.x < 21 * T);
      p = board([[20, 12, c]], { x: d > 0 ? 14 : 25, y: 14, dx: 10 * d, dy: 0 }); for (let i = 0; i < 200 && p.y < 14.2 * T; i += 1) { tick(1); assert.ok(!past(), `${c} の横を、運ばれて抜けた`); }
      go(flat([[20, 20, c]], [], 24)); p = at(d > 0 ? 17 : 24, 22); window.kd(d > 0 ? 'ArrowRight' : 'ArrowLeft'); tick(60); window.ku(d > 0 ? 'ArrowRight' : 'ArrowLeft'); assert.ok(!past(), `${c} が頭の高さにあるのに、歩いて入った`);
    }
    v = 0; p = board([[5, 14, c.repeat(12)], [30, 21, 'J']], { x: 9, y: 8, dx: 0, dy: -11, sec: 1 }); for (let i = 0; i < 100; i += 1) { tick(1); v = Math.max(v, p.y); } assert.ok(v <= 15 * T + 1, `${c} の面を、速い床で下へ抜けた ${v / T}`);
  }
  ok('運ばれても、坂を抜けない');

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

  const special = (q, kind) => {
    q.gauge = 300; const arrow = { pillar: 'ArrowUp', tea: 'ArrowDown' }[kind];
    if (arrow) window.kd(arrow); window.tapk(kind === 'ultimate' ? 'KeyB' : 'KeyV', 3); if (arrow) window.ku(arrow);
    assert.equal(q.spec, kind, `${q.char.id} ${kind} が出ない`); tick(60); for (let i = 0; i < 1200 && !(q.onGround && !q.spec); i += 1) tick(1); // 技が終わって、降りてくるまで
  };
  // 9b. 穴に落ちて・やられて戻る所：あとから固いマスが現れる所のすぐ下（床の上に、出たり消えたりする床が重なる）でも、埋まらず・抜けずに立てる。坂のある面と無い面で、当たりの計算が違うので、両方見る
  const lidded = (ch, slope, rest = '.') => { // 列3〜5・16〜18：床の上に ch、列6〜15：穴、列19から：rest が '#' なら、ふつうの地面
    const rows = Array.from({ length: 14 }, (_, y) => Array.from({ length: 40 }, (_, x) => (y >= 12 && (x < 6 || (x > 15 && (x < 19 || rest === '#'))) ? '#' : (y === 11 || y === 10) && ((x > 2 && x < 6) || (x > 15 && x < 19)) ? ch : '.')));
    if (slope) { rows[4][30] = 'J'; rows[5][30] = '#'; } // 使わない坂。1つでもあると、坂の計算になる
    if (rest !== '#') for (const y of [10, 11]) for (let x = 0; x < 3; x += 1) rows[y][x] = ch;
    return { version: 2, name: 't', theme: 'cathedral', w: 40, h: 14, tiles: rows.map((r) => r.join('')), ents: [{ t: 'start', x: 4, y: 11 }, { t: 'goal', x: 38, y: 11 }] };
  };
  const stands = (what) => {
    const q = W().player; assert.ok(!q.dead, what);
    for (let i = 0; i < 260; i += 1) { // 時間の床が、2回入れかわる間
      for (let y = Math.floor((q.y - q.h + 1) / T); y <= Math.floor((q.y - 1) / T); y += 1) assert.ok(!W().solid(Math.floor(q.x / T), y), `${what}：固いマスに埋まった（${(q.x / T).toFixed(1)}, ${(q.y / T).toFixed(1)}）${i} コマ目`);
      tick(1); assert.ok(q.onGround && q.y <= 12 * T + 1, `${what}：立てていない（${(q.x / T).toFixed(1)}, ${(q.y / T).toFixed(1)}）${i} コマ目`);
    }
  };
  const loadAs = async (id) => { const c = CHARACTERS.find((v) => v.id === id); if (c.key) await assets.loadChar(c.key); save.data.char = id === 'zannenin' ? '' : id; };
  for (const id of ['zannenin', CHARACTERS.reduce((a, c) => (c.body.h < a.body.h ? c : a)).id, CHARACTERS.reduce((a, c) => (c.body.h > a.body.h ? c : a)).id]) {
    await loadAs(id);
    for (const slope of [false, true]) for (const ch of ['T', 't']) for (const out of [true, false]) {
      const what = (s2) => `${id}・坂${slope ? 'あり' : 'なし'}・${ch}・床が${out ? '出て' : '消えて'}いる：${s2}`;
      const begin = (rest) => { go(lidded(ch, slope, rest)); const q = W().player; for (let i = 0; i < 260 && W().solid(17, 11) !== out; i += 1) { q.x = 25.5 * T; q.y = 3 * T; q.vy = 0; tick(1); } assert.equal(W().solid(17, 11), out); q.hp = q.maxHp; q.inv = 0; return q; };
      const fall = (x) => { const q = W().player; W().lastSafe = { x: x * T, y: 12 * T }; q.x = 10.5 * T; q.y = 14 * T + 200; q.vy = 0; tick(1); };
      begin('#'); fall(16.5); stands(what('穴に落ちた'));
      begin('#'); fall(15.8); if (!out) assert.ok(W().player.x > 19 * T || W().player.x < 3 * T, what('ほかの地面があるのに、出たり消えたりする床の下へ戻した')); stands(what('床の端から落ちた'));
      if (!out) { begin('.'); fall(15.8); stands(what('ほかに地面が無い')); } // ほかに無ければ、いま空いている所へ
      begin('#'); W().player.hp = 1; W().player.damage(999, null); assert.ok(W().player.dead); for (let i = 0; i < 400 && W().player.dead; i += 1) tick(1); stands(what('やられて、スタートへ'));
    }
  }
  save.data.char = '';
  ok('穴に落ちて・やられて戻る所で、埋まらない');

  // 10. どのキャラでも：坂を走る・玉に弾と打撃が届く・ふみ板・動く床に乗る・鍵・輪。必殺技を、坂の上と動く床の上で使っても、地面を抜けない
  for (const c of CHARACTERS) {
    if (c.key) await assets.loadChar(c.key);
    save.data.char = c.id === 'zannenin' ? '' : c.id;
    for (const s of SKILLS) save.data.skills[s.id] = ['pillar', 'tea'].includes(s.id) ? 1 : 0; // 技の記録は、キャラごと
    go(demoLevel()); W().enemies.length = 0; p = at(27, 22); assert.equal(p.char.id, c.id);
    window.kd('ArrowRight'); for (let i = 0; i < 80; i += 1) { tick(1); assert.ok(p.onGround && !p.hitWall, `${c.id} 坂 x=${p.x / T}`); } window.ku('ArrowRight');
    go(flat([[14, 11, 'r'], [14, 10, 'r'], [14, 9, 'r'], [40, 11, 'K']], [{ t: 'orb', x: 12, y: 9, color: 'r', by: 'shot' }, { t: 'orb', x: 22, y: 10, color: 'a', by: 'hit' }, { t: 'plate', x: 28, y: 11, color: 'y', sec: 0 }, { t: 'key', x: 34, y: 11 }, { t: 'warp', x: 46, y: 11, id: 1 }, { t: 'warp', x: 52, y: 11, id: 1 }])); w = W();
    // 弾の出る高さはキャラでちがう。床の行から3つ上の玉には、どのキャラの弾も当たる
    at(8, 12); window.tapk('KeyC', 60); assert.ok(w.gim.on('r'), `${c.id} の弾が、玉に届かない`);
    at(21.2, 12); window.tapk('KeyX', 30); assert.ok(w.gim.on('a'), `${c.id} の打撃が、玉に届かない`);
    at(28.5, 12); assert.ok(w.gim.on('y'), `${c.id} ふみ板`);
    at(34.5, 12); assert.equal(w.gim.keys, 1, `${c.id} 鍵`); at(39.6, 12); assert.ok(!w.solid(40, 11), `${c.id} 扉`);
    p = at(46.5, 12); assert.ok(p.x > 51 * T, `${c.id} 輪`);
    for (const kind of ['beam', 'pillar', 'tea', 'ultimate']) {
      // 坂の上（右下がりの急な坂。22 列目の面の高さは、10 マス目の途中）
      go(flat([[20, 9, 'L'], [20, 10, '#L'], [20, 11, '##L']], [])); p = at(21.5, 10.4); assert.ok(p.onGround, `${c.id} 坂に立てない`);
      special(p, kind);
      assert.ok(p.onGround && p.y <= 12 * T + 1 && !p.dead, `${c.id} ${kind} で、坂を抜けた（${(p.x / T).toFixed(1)}, ${(p.y / T).toFixed(1)}）`);
      // 動く床の上
      go(flat([], [{ t: 'mover', x: 20, y: 8, dx: 6, dy: 3, sec: 3, mode: 'swing', wid: 5 }], 20)); w = W();
      const l = w.lifts[0]; p = w.player; p.x = l.x; p.y = l.y - 2; p.vx = p.vy = 0; for (let i = 0; i < 90 && p.ride !== l; i += 1) tick(1);
      special(p, kind);
      assert.ok(p.onGround && p.y <= 18 * T + 1 && !p.dead, `${c.id} ${kind} で、床を抜けた`);
    }
    console.log(`   ${c.name}`);
  }
  save.data.char = '';
  ok(`${CHARACTERS.length}キャラとも、坂とからくりが使える`);

  assert.deepEqual(errors, []);
}
