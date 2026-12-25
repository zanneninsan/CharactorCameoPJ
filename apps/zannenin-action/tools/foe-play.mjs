// 話のステージの敵が、置いた所でふつうに動けるか（坂に埋まらない・穴へ落ちない・壁の中へ入らない）を、本物のゲームで見る。画面は出さない。
// 自機を、敵の近くへ順に連れて行き（無敵）、しばらく動かす。
// 使い方（apps/zannenin-action で）：node tools/headless-duel.mjs --run tools/foe-play.mjs [--stage s4,s5] [--mode lunatic]（増援も出る） [--sec 6]
const opt = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
export default async function run(errors) {
  const app = window.__app, tick = window.__tick, T = 64;
  const { STAGES, stageLevel } = await import('/src/levels.js'), { debug } = await import('/src/debug.js'), { save } = await import('/src/save.js');
  const mode = opt('mode', 'normal'); save.data.diff = mode;
  for (let i = 0; i < 600 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  const ids = String(opt('stage', STAGES.map((s) => s.id).join(','))).split(','), sec = Number(opt('sec', 6)); let bad = 0, seen = 0, fell = 0;
  for (const id of ids) {
    debug.show(true); debug.set('inv', true);
    app.go('play', { level: stageLevel(id), stageId: id, from: mode === 'lunatic' ? 'challenge' : 'editor', onExit: () => app.go('title') });
    const w = window.W(), p = w.player; for (let i = 0; i < 400 && w.introT > 0; i += 1) tick(1);
    const foes = w.enemies.filter((e) => !e.boss && !String(e.type).startsWith('boss')), told = new Set(), say = (e, t, soft) => { if (told.has(e)) return; told.add(e); if (soft) fell += 1; else bad += 1; console.log(`${soft ? '・' : '✖'} ${id} ${e.type} 置き場 ${(e.sx0 / T).toFixed(1)}：${t}（いま ${(e.x / T).toFixed(1)}, ${(e.y / T).toFixed(1)}）`); };
    for (const e of foes) { e.sx0 = e.x; seen += 1; }
    const near = [...foes].sort((a, b) => a.x - b.x);
    for (let k = 0; k < near.length; k += 1) {
      const e = near[k]; if (e.dead) continue;
      for (let f = 0; f < sec * 60; f += 1) {
        // 敵の左右 3.5 マスに立つ（弾の間合い）
        const side = f < sec * 30 ? -1 : 1, x = Math.max(T, Math.min(w.level.w * T - T, e.x + side * 3.5 * T));
        if (f % 30 === 0) { let y = 0; for (let ty = 2; ty < w.level.h; ty += 1) if (w.solid(Math.floor(x / T), ty) && !w.solid(Math.floor(x / T), ty - 1) && !w.solid(Math.floor(x / T), ty - 2) && ty * T > e.y - 5 * T) { y = ty * T; break; } if (y) { p.x = x; p.y = y - 40; p.vx = p.vy = 0; } }
        tick(1);
        for (const q of foes) {
          if (q.dead || told.has(q) || Math.abs(q.x - p.x) > 14 * T) continue;
          if (q.y > w.level.h * T + 40) { say(q, '穴に落ちた', true); continue; } // 跳ねて穴へ落ちる敵は、平らなステージにも居る（数だけ見る）
          if (q.fly) continue;
          const tx = Math.floor(q.x / T), my = q.y - Math.min(20, (q.h || 40) / 2);
          if (w.solid(tx, Math.floor(my / T)) && !'BGK'.includes(w.level.tiles[Math.floor(my / T)]?.[tx])) say(q, '地面の中');
          else if (w.terrain && w.terrain.inside(q.x, q.y - 10)) say(q, '坂の中');
        }
      }
    }
    app.go('title');
  }
  if (errors.length) { console.log('エラー', errors.slice(0, 3)); bad += 1; }
  console.log(`${ids.length} 話・敵 ${seen} 体：おかしな所 ${bad}・穴へ落ちた ${fell}（${mode}）`);
  process.exitCode = bad ? 1 : 0;
}
