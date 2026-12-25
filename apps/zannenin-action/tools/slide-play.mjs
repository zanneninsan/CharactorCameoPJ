// 坂のすべり（src/slopes.js の SLIDE・slideStep）の、本物のゲームを通した点検。画面は出さない。
// 使い方（apps/zannenin-action で）：node tools/headless-duel.mjs --run tools/slide-play.mjs [--show]（--show：速さ・距離の数字を書き出す）
import assert from 'node:assert/strict';

export default async function run(errors) {
  const app = window.__app, W = window.W, tick = window.__tick, T = 64, show = process.argv.includes('--show');
  const { save, SKILLS } = await import('/src/save.js');
  const { SLIDE } = await import('/src/slopes.js');
  const { CHARACTERS } = await import('/src/characters.js');
  const { assets } = await import('/src/assets.js');
  for (let i = 0; i < 600 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  const ok = (name) => console.log(`ok ${name}`), kd = window.kd, ku = window.ku, D = 'ArrowDown', R = 'ArrowRight', L = 'ArrowLeft';
  const free = () => [D, R, L, 'KeyZ', 'KeyX', 'KeyC'].forEach(ku);
  const go = (level) => { free(); app.go('play', { level, from: 'editor', onExit: () => app.go('title') }); tick(160); return W(); };
  // 坂の並び（列ごとの部品）から、ステージを作る。steps：'J'・'L'・'12'・'34'・'#'（平ら）・' '（穴）の並び。slick：坂のすぐ下を ~ にする
  const make = (steps, { y0 = 12, h = 26, slick = false, ents = [], put = [] } = {}) => {
    const rows = Array.from({ length: h }, () => []), w = steps.reduce((n, s) => n + s.length, 0); let y = y0; // y：床の面の行
    for (const s of steps) {
      const up = s === 'J' || s === '12', top = up ? y - 1 : y;
      for (const c of s) for (let r = 0; r < h; r += 1) rows[r].push(c === ' ' ? '.' : c === '#' ? (r >= y ? '#' : '.') : r === top ? c : r === top + 1 && slick ? '~' : r > top ? '#' : '.');
      if (up) y -= 1; else if (s === 'L' || s === '34') y += 1;
    }
    for (const [x, yy, s] of put) [...s].forEach((c, i) => { rows[yy][x + i] = c; });
    return { version: 2, name: 't', theme: 'cathedral', w, h, tiles: rows.map((r) => r.join('')), ents: [{ t: 'start', x: 1, y: y0 - 1 }, { t: 'goal', x: w - 2, y: y - 1 }, ...ents] };
  };
  const n = (s, k) => Array(k).fill(s);
  const at = (x, y) => { const p = W().player; p.x = x * T; p.y = y * T; p.vx = p.vy = 0; p.slid = 0; p.onGround = false; p.inv = 0; p.hp = p.maxHp; tick(8); return p; };
  // 体が地形に埋まっていないか・坂の面から離れていないか
  const sane = (p, msg) => {
    const w = W(), tr = w.terrain;
    assert.ok(!w.solid(Math.floor(p.x / T), Math.floor((p.y - 30) / T)), `${msg}：足もとが壁の中 (${(p.x / T).toFixed(2)}, ${(p.y / T).toFixed(2)})`);
    assert.ok(!w.solid(Math.floor(p.x / T), Math.floor((p.y - p.h + 4) / T)), `${msg}：頭が壁の中 (${(p.x / T).toFixed(2)}, ${(p.y / T).toFixed(2)})`);
    const s = tr && tr.floorAt(p.x, p.y, 40, 2, { noPlat: true }); assert.ok(s == null || s >= p.y - 1, `${msg}：坂に埋まった (${(p.x / T).toFixed(2)}, ${(p.y / T).toFixed(2)})`);
  };

  for (const c of CHARACTERS) {
    if (c.key) await assets.loadChar(c.key);
    save.data.char = c.id === 'zannenin' ? '' : c.id;
    for (const s of SKILLS) save.data.skills[s.id] = 0;
    const who = c.name, num = {};
    for (const [kind, dn, slick, S] of [['緩い坂', '34', false, SLIDE.soft], ['きつい坂', 'L', false, SLIDE.hard], ['すべる坂（緩い）', '34', true, SLIDE.slick], ['すべる坂（きつい）', 'L', true, SLIDE.slick]]) {
      const len = dn === 'L' ? 14 : 9, lv = (tail) => make(['#', '#', '#', '#', ...n(dn, len), ...tail], { y0: 6, h: 30, slick }), end = 4 + len * dn.length;
      const run2 = n('#', 40);
      // 立っているだけ
      go(lv(run2)); let p = at(6, 7), x0 = p.x; tick(60); const drift = (p.x - x0) / T;
      if (kind === '緩い坂') assert.ok(drift < 0.35 + 1e-6 && p.vx === 0, `${who} ${kind}：立っていて動いた ${drift}`);
      if (kind === 'きつい坂') { assert.ok(drift > 0.5 && drift < 1.1 && Math.abs(p.vx) <= SLIDE.drift + 1, `${who} ${kind}：流れが変 ${drift}`); assert.equal(p.state, 'idle'); assert.equal(p.crouch, false); kd(L); tick(40); assert.ok(p.x < x0, `${who} きつい坂を登れない`); ku(L); }
      // しゃがむ
      go(lv(run2)); p = at(5, 6.5); kd(D); let top = 0, dist = 0, prev = p.vx, x1 = p.x;
      for (let i = 0; i < 400 && p.x < (end + 0.2) * T; i += 1) { tick(1); assert.ok(p.onGround, `${who} ${kind}：すべっていて浮いた i=${i} x=${p.x / T}`); assert.ok(p.crouch, `${who} ${kind}：しゃがんでいない`); sane(p, `${who} ${kind}`); assert.ok(p.vx - prev < S.acc / 60 + 6, '急に速くなった'); prev = p.vx; top = Math.max(top, p.vx); }
      assert.ok(p.x >= end * T && top > 300 && top <= S.max + 1, `${who} ${kind}：すべり方が変 x=${p.x / T} 速さ=${top}`);
      x1 = p.x; for (let i = 0; i < 300 && p.vx > 0; i += 1) tick(1); dist = (p.x - x1) / T; assert.ok(dist > 1.5 && dist < 14 && p.vx === 0, `${who} ${kind}：平らでの止まり方が変 ${dist}`);
      // 立つと、早く止まる
      go(lv(run2)); p = at(5, 6.5); kd(D); while (p.x < (end + 0.2) * T) tick(1); ku(D); x1 = p.x; for (let i = 0; i < 300 && p.vx > 0; i += 1) tick(1); const rise = (p.x - x1) / T; assert.ok(rise < dist && rise > 0.2, `${who} ${kind}：立っても止まらない ${rise}`);
      // 坂の終わりから跳ぶ（走っているときの跳びと比べる）
      const leap = (slide) => { go(lv(run2)); const q = at(slide ? 5 : end + 1, slide ? 6.5 : 6 + len); if (slide) { kd(D); while (q.x < (end - 0.3) * T) tick(1); } else { kd(R); tick(40); } const s = q.x; kd(R); kd('KeyZ'); tick(1); ku(D); tick(1); while (!q.onGround) { tick(1); sane(q, `${who} 跳び`); } free(); return (q.x - s) / T; };
      const j0 = leap(false), j1 = leap(true); assert.ok(j1 > j0 + (S.max - 400) / 400 * 0.8, `${who} ${kind}：すべりながら跳んでも、のびない ${j0.toFixed(1)} → ${j1.toFixed(1)}`);
      num[kind] = `いちばん速い ${Math.round(top)}　平らで ${dist.toFixed(1)}マス（立つと ${rise.toFixed(1)}）　跳び ${j0.toFixed(1)}→${j1.toFixed(1)}マス`;
    }
    if (show) console.log(who, num);

    // 坂の向き・左右を入れたとき
    go(make(['#', '#', '#', '#', ...n('L', 10), ...n('#', 20)], { y0: 6 })); let p = at(6, 8);
    kd(D); kd(L); tick(30); assert.ok(!p.sliding && p.vx < 0, `${who}：坂上へ入れているのに、すべった`); ku(L); ku(D);
    p = at(6, 8); kd(D); kd(R); tick(30); assert.ok(p.sliding && p.vx > 300, `${who}：坂下へのななめで、すべらない`); free();
    // すべりながらのしゃがみ撃ち・下段の攻撃・ダッシュ・傷
    p = at(5, 7); kd(D); tick(20); const v0 = p.vx; window.tapk('KeyC', 6); assert.ok(p.vx > v0, `${who}：しゃがみ撃ちで、すべりが止まった`); tick(4); window.tapk('KeyX', 3); tick(3); assert.equal(p.slid, 0); free(); tick(60);
    p = at(5, 7); kd(D); tick(20); p.inv = 0; p.damage(1, p.x + 50); assert.equal(p.slid, 0); assert.ok(p.vx < 0); free(); tick(80);
    p = at(5, 7); kd(D); tick(20); app.input?.forget?.(); window.dispatchEvent?.(new window.Event('blur')); ku(D); tick(90); assert.ok(p.onGround && Math.abs(p.vx) <= SLIDE.drift + 1, `${who}：キーを離しても、すべりっぱなし ${p.vx}`);

    // 谷・山・坂の終わりで、しゃがみ続けても、いつか止まる。ふるえない
    for (const [name, steps, x, y] of [['谷LJ', [...n('#', 4), ...n('L', 5), ...n('J', 5), ...n('#', 6)], 5, 7], ['谷34-12', [...n('#', 4), ...n('34', 4), ...n('12', 4), ...n('#', 6)], 5, 6.5], ['谷L-12', [...n('#', 4), ...n('L', 5), ...n('12', 5), ...n('#', 6)], 5, 7], ['谷34-J', [...n('#', 4), ...n('34', 5), ...n('J', 5), ...n('#', 6)], 5, 6.5]]) for (const slick of [false, true]) {
      go(make(steps, { y0: 6, slick })); p = at(x, y); kd(D); for (let i = 0; i < 900; i += 1) { tick(1); sane(p, `${who} ${name}`); }
      let lo = p.x, hi = p.x; for (let i = 0; i < 120; i += 1) { tick(1); lo = Math.min(lo, p.x); hi = Math.max(hi, p.x); } assert.ok(hi - lo < 0.5, `${who} ${name}${slick ? '（すべる）' : ''}：谷で止まらない（ゆれ ${(hi - lo).toFixed(1)}px）`); free();
      if (!slick) { p = at(x, y); tick(900); lo = hi = p.x; for (let i = 0; i < 120; i += 1) { tick(1); lo = Math.min(lo, p.x); hi = Math.max(hi, p.x); } assert.ok(hi - lo < 0.5, `${who} ${name}：立っていて、谷でふるえる（${(hi - lo).toFixed(1)}px）`); }
    }
    // がけの縁（坂の下が切れている）：立っているだけでは落ちない。すべれば、いきおいのまま飛び出す
    go(make([...n('#', 4), ...n('L', 5), ...n(' ', 6), ...n('#', 8)], { y0: 6 })); p = at(5, 7); tick(600); assert.ok(p.onGround && p.x < 9.05 * T, `${who}：流されて、がけから落ちた`);
    p = at(5, 7); kd(D); let flew = false; for (let i = 0; i < 90; i += 1) { tick(1); if (!p.onGround && p.vx > 300) flew = true; } assert.ok(flew); free();
    // 頭がつかえる所：坂の上に低い天井
    for (const gap of [2, 3]) { const lv = make([...n('#', 3), ...n('L', 8), ...n('#', 12)], { y0: 6 }); lv.tiles[13 - gap] = lv.tiles[13 - gap].split('').map((ch, i) => (i > 7 && i < 16 && ch === '.' ? '#' : ch)).join(''); go(lv); p = at(4, 7); kd(D); for (let i = 0; i < 240; i += 1) { tick(1); sane(p, `${who} 低い天井${gap}`); } free(); }
    ok(`${who}：緩い坂・きつい坂・すべる坂、いきおい、跳び、谷・がけ・低い天井`);
  }

  // でたらめな坂の上で、しゃがむ・跳ぶ・走る・ダッシュする（動く床・横風・ばねも置く）。埋まらない・エラーが出ない
  let seed = 77; const r = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  let slidT = 0;
  for (let k = 0; k < 36; k += 1) {
    const c = CHARACTERS[k % CHARACTERS.length]; save.data.char = c.id === 'zannenin' ? '' : c.id; for (const s of SKILLS) save.data.skills[s.id] = ['doubleJump', 'airDash'].includes(s.id) ? k % 2 : 0;
    const steps = [...n('#', 4)]; let y = 12; while (steps.length < 40) { const s = ['J', 'L', '12', '34', '#', 'L', 'J'][Math.floor(r() * 7)], m = 1 + Math.floor(r() * 4); for (let i = 0; i < m; i += 1) { const d = s === 'J' || s === '12' ? -1 : s === '#' ? 0 : 1; if (y + d < 7 || y + d > 19) break; y += d; steps.push(s); } } steps.push(...n('#', 5));
    const lv = make(steps, { slick: k % 4 === 3, h: 24 }), top = (x) => { for (let yy = 0; yy < 24; yy += 1) if (lv.tiles[yy][x] !== '.') return yy; return 23; };
    for (const x of [10, 22, 34]) { const t = top(x); lv.ents.push([{ t: 'mover', x, y: t - 3, dx: 5, dy: 1, sec: 3, mode: 'swing', wid: 3 }, { t: 'wind', x, y: t - 1, dir: r() < 0.5 ? 'right' : 'left', len: 8, wid: 3 }, { t: 'spring', x, y: lv.tiles[t][x] === '#' ? t - 1 : t }][Math.floor(r() * 3)]); }
    const w = go(lv), p = w.player; let until = 0, dir = 1, duck = false, hot = 0;
    for (let f = 0; f < 60 * 25; f += 1) {
      if (f >= until) { until = f + 6 + Math.floor(r() * 50); dir = r() < 0.4 ? 0 : r() < 0.6 ? 1 : -1; duck = r() < 0.6; free(); if (dir) kd(dir > 0 ? R : L); if (duck) kd(D); if (r() < 0.35) kd('KeyZ'); if (r() < 0.15) window.tapk('ShiftLeft', 1); if (r() < 0.15) window.tapk('KeyX', 1); }
      tick(1); if (p.sliding) slidT += 1; if (!p.dead && p.y < 24 * T) sane(p, `でたらめ ${k} ${c.name} f=${f}`); if (w.cleared) break; hot += 1;
    }
    free();
  }
  assert.ok(slidT > 3000, `すべった時間が短い ${slidT}`);
  ok(`でたらめな坂 36 面（すべっていた ${Math.round(slidT / 60)} 秒）`);
  assert.equal(errors.length, 0, String(errors[0]));
  app.go('title');
}
