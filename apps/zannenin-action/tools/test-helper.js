// 動作確認用の補助（ブラウザのコンソールから import して使う）。ゲーム本体からは読み込まない。
// 例: await import('/tools/test-helper.js'); startS('s1'); hold(['ArrowRight'], 60); snap(); showSnaps();
window.__freeze = true;
const kd = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
const ku = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
window.kd = kd; window.ku = ku;
window.hold = (keys, n) => { keys.forEach(kd); window.__tick(n); keys.forEach(ku); window.__tick(1); };
window.tapk = (k, after = 1) => { kd(k); window.__tick(2); ku(k); window.__tick(after); };
window.W = () => window.__app.scene.world;
const levels = await import('/src/levels.js');
window.startS = (id, skip = 150) => {
  window.__app.go('play', { level: levels.stageLevel(id), from: 'story', stageId: id, onExit: () => window.__app.go('select') });
  window.__tick(skip);
};
const snaps = [];
window.__pushSnap = (c) => snaps.push(c);
window.snap = (label = '') => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 360;
  const g = c.getContext('2d'); g.drawImage(document.getElementById('game'), 0, 0, 640, 360);
  g.fillStyle = '#000'; g.fillRect(0, 0, 200, 20); g.fillStyle = '#0f0'; g.font = '14px sans-serif'; g.fillText(label, 4, 15);
  snaps.push(c);
};
window.clearSnaps = () => { snaps.length = 0; const o = document.getElementById('__snaps'); if (o) o.remove(); };
window.showSnaps = (cols = 2) => {
  let o = document.getElementById('__snaps');
  if (!o) { o = document.createElement('canvas'); o.id = '__snaps'; o.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:9999;background:#222'; document.body.appendChild(o); }
  const rows = Math.ceil(snaps.length / cols);
  o.width = cols * 640; o.height = Math.max(1, rows) * 360;
  o.style.objectFit = 'contain';
  const g = o.getContext('2d');
  snaps.forEach((c, i) => g.drawImage(c, (i % cols) * 640, Math.floor(i / cols) * 360));
  return snaps.length;
};
// 自機を指定の位置へ動かす（タイル座標）
window.warp = (tx, ty) => { const w = window.W(); w.player.x = tx * 64 + 32; w.player.y = ty * 64; w.player.vx = 0; w.player.vy = 0; w.camX = Math.max(0, w.player.x - 640); window.__tick(20); };

// 自動で遊ぶ簡単なボット。steps ステップ進め、snapEvery ごとに画面を記録する。
window.bot = (steps, snapEvery = 600) => {
  const down = new Set();
  const set = (k, v) => { if (v && !down.has(k)) { kd(k); down.add(k); } else if (!v && down.has(k)) { ku(k); down.delete(k); } };
  let err = null;
  for (let i = 0; i < steps; i += 1) {
    const w = window.W(); if (!w) break;
    const p = w.player;
    let near = null, nd = 1e9;
    for (const e of w.enemies) { if (e.dead) continue; const d = Math.abs(e.x - p.x); if (d < nd && Math.abs(e.y - p.y) < 260) { nd = d; near = e; } }
    const fight = near && nd < 190 + (near.isBoss ? 160 : 0);
    const dir = fight ? Math.sign(near.x - p.x) || 1 : 1;
    set('ArrowRight', dir > 0 && !(fight && nd < 90)); set('ArrowLeft', dir < 0 && !(fight && nd < 90));
    set('KeyX', fight && i % 9 < 3);
    set('KeyC', !fight && near && nd < 600 && i % 30 < 3);
    set('KeyV', near && nd < 500 && p.gauge >= 100 && p.gauge < 300 && i % 120 < 3);
    set('KeyB', near && p.gauge >= 300 && i % 20 < 3);
    const tx = Math.floor((p.x + p.facing * 50) / 64), ty = Math.floor((p.y + 10) / 64);
    const hole = !w.solidOrPlat(tx, ty) && !w.solidOrPlat(tx, ty + 1) && !w.solidOrPlat(tx, ty + 2);
    const wall = p.hitWall !== 0;
    set('KeyZ', (hole || wall || (!p.onGround && p.vy < 0) || (fight && near.y < p.y - 80)) && i % 40 < 30);
    set('ShiftLeft', !fight && i % 97 === 0);
    try { window.__tick(1); } catch (e) { err = String(e && e.stack || e); break; }
    if (window.__app.sceneName !== 'play') break;
    if (i % snapEvery === snapEvery - 1) window.snap(`t=${Math.round(i / 60)}s x=${Math.round(p.x / 64)}`);
  }
  for (const k of [...down]) ku(k);
  const w = window.W();
  return JSON.stringify({ scene: window.__app.sceneName, err, x: w ? Math.round(w.player.x / 64) : null, lw: w ? w.level.w : null, hp: w ? Math.round(w.player.hp) : null, deaths: w ? w.deaths : null, kills: w ? w.kills : null, combo: w ? w.maxCombo : null, t: w ? Math.round(w.time) : null });
};

// 自機のまわりだけを等倍で記録する
window.snapP = (label = '', cw = 520, ch = 390) => {
  const w = window.W(); const p = w.player;
  const c = document.createElement('canvas'); c.width = 640; c.height = 360;
  const g = c.getContext('2d');
  const sx = Math.max(0, Math.min(1280 - cw, p.x - w.camX - cw / 2 + p.facing * 80)), sy = Math.max(0, Math.min(720 - ch, p.y - w.camY - ch + 60));
  g.drawImage(document.getElementById('game'), sx, sy, cw, ch, 0, 0, 640, 480 * (ch / 390) * (360 / 480));
  g.fillStyle = '#000'; g.fillRect(0, 0, 220, 20); g.fillStyle = '#0f0'; g.font = '14px sans-serif'; g.fillText(label, 4, 15);
  window.__pushSnap(c);
};
window.allSkills = async () => { const m = await import('/src/save.js'); for (const s of m.SKILLS) m.save.data.skills[s.id] = s.max; };

// 生き残り戦用のボット：いちばん近い敵へ寄って戦う。波が変わるたびに記録を残す。
window.sbot = (steps) => {
  const down = new Set();
  const set = (k, v) => { if (v && !down.has(k)) { kd(k); down.add(k); } else if (!v && down.has(k)) { ku(k); down.delete(k); } };
  let err = null; const log = [];
  let lastWave = -1;
  for (let i = 0; i < steps; i += 1) {
    const w = window.W(); if (!w || window.__app.sceneName !== 'play') break;
    const p = w.player;
    if (w.survival && w.survival.wave !== lastWave) { lastWave = w.survival.wave; log.push(`w${lastWave}@${Math.round(w.time)}s hp${Math.round(p.hp)} n${w.enemies.length}`); }
    let near = null, nd = 1e9;
    for (const e of w.enemies) { if (e.dead) continue; const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y) * 0.5; if (d < nd) { nd = d; near = e; } }
    const dx = near ? near.x - p.x : 0;
    const fight = near && Math.abs(dx) < 190 && Math.abs(near.y - p.y) < 200;
    set('ArrowRight', near && dx > 70); set('ArrowLeft', near && dx < -70);
    set('KeyX', fight && i % 9 < 3);
    set('KeyC', near && !fight && i % 30 < 3);
    set('KeyV', near && p.gauge >= 100 && p.gauge < 300 && i % 120 < 3);
    set('KeyB', near && p.gauge >= 300 && i % 20 < 3);
    set('KeyZ', near && near.y < p.y - 100 && Math.abs(dx) < 260 && i % 50 < 30);
    try { window.__tick(1); } catch (e) { err = String(e && e.stack || e); break; }
  }
  for (const k of [...down]) ku(k);
  const w = window.W();
  return JSON.stringify({ scene: window.__app.sceneName, err, log, hp: w ? Math.round(w.player.hp) : null, kills: w ? w.kills : null, t: w ? Math.round(w.time) : null });
};

// ---- スペシャルステージ（ライバル） ----
// 相手の絵を読んでから入る。near：true なら、広間の手前まで自機を運ぶ。which：1＝対バン（エリセ・ヴーガ）、2＝対戦（夜桜はなび）、3＝第一章のラスボス（うーぱ。第十九話）。
window.startSpecial = async (near = true, skip = 30, which = 1) => {
  const A = await import('/src/assets.js');
  await A.assets.loadChar(which === 3 ? 'upa/' : (which === 2 ? 'hanabi/' : 'erise/'));
  if (which === 3) window.__app.go('play', { level: levels.stageLevel('s19'), from: 'story', stageId: 's19', par: levels.stagePar('s19'), onExit: () => window.__app.go('select') });
  else if (which === 2) window.__app.go('play', { level: levels.special2Level(), from: 'challenge', stageId: 'special2', par: levels.SPECIAL2_PAR, ambient: 'none', onExit: () => window.__app.go('challenge') });
  else window.__app.go('play', { level: levels.specialLevel(), from: 'challenge', stageId: 'special1', par: levels.SPECIAL_PAR, onExit: () => window.__app.go('challenge') });
  window.__tick(skip);
  // 第十九話は、道中に穴がある。先に中間の鐘を鳴らしておく（やられたとき、道中からでなく、鐘から戻るように）
  if (near && which === 3) { window.warp(33, 12); window.__tick(5); }
  if (near) window.warp(which === 3 ? 37 : 18, 12);
  return 'ok';
};
// ライバル戦のボット。skill（0〜1）：危ない合図を見て、よけられる割合。steps ステップ進める。snapEvery ごとに画面を残す。
// 返すもの：かかった秒数、やられた回数、受けた傷、相手の残り体力、相手が選んだ行動の回数（acts）、自機が当てた回数。
window.duelBot = (steps, skill = 0.6, snapEvery = 0) => {
  const down = new Set();
  const set = (k, v) => { if (v && !down.has(k)) { kd(k); down.add(k); } else if (!v && down.has(k)) { ku(k); down.delete(k); } };
  let err = null; const acts = {}; let lastAct = '';
  let dodge = 0, jumpT = 0, dashT = 0, awakeAt = null, ultAt = null, ultStopped = 0, ultFired = 0, minHpPct = 1;
  const seen = new WeakSet();
  let awayDir = 0, awayOn = false, duckT = 0;
  let i = 0;
  for (; i < steps; i += 1) {
    const w = window.W(); if (!w || window.__app.sceneName !== 'play') break;
    const p = w.player, b = w.enemies.find((e) => e.rv);
    if (!b) break;
    const R = b.rv, upa = b.variant === 'boss7', hanabi = b.variant === 'boss6' || upa;
    if (R.act !== lastAct) { acts[R.act] = (acts[R.act] || 0) + 1; if (R.act === 'ult') ultAt = Math.round(w.time); if (lastAct === 'ult' && R.act === 'dizzy') ultStopped += 1; if (R.act === 'ultfire') ultFired += 1; lastAct = R.act; }
    if (R.phase >= 2 && awakeAt == null) awakeAt = Math.round(w.time);
    minHpPct = Math.min(minHpPct, p.hp / p.maxHp);
    if (w.cleared || b.dead) { window.__tick(1); if (w.cleared && w.clearT > 1) break; continue; }
    const dx = b.x - p.x, d = Math.abs(dx), dir = Math.sign(dx) || 1;
    // 危ない合図（見てから、skill の割合でよける）
    let wantJump = false, wantDash = false, wantAway = 0;
    for (const s of w.eshots) {
      // 火の粉は、下の「しだれ花火の下」で見る。戻ってくるカードは、行きとは別に見る（cue：その弾のよけ方。rival-hanabi.js）。
      if (s.kind === 'ember') continue;
      const key = s.back ? (s.bk || (s.bk = {})) : s;
      if (seen.has(key)) continue;
      const toward = Math.sign(s.vx) === Math.sign(p.x - s.x), ds = Math.abs(s.x - p.x);
      if (!toward || ds > (s.kind === 'sonic' ? 250 : (s.cue === 'dash' ? 210 : 170)) || (hanabi && Math.abs(s.y - (p.y - 80)) > 260)) continue;
      seen.add(key);
      if (Math.random() < skill) { if (s.cue === 'dash') wantDash = true; else if (s.cue === 'duck') duckT = 14; else wantJump = true; }
    }
    if ((R.act === 'windup' || (R.move && R.moveT < 0.05)) && d < 240 && !seen.has(R.o)) { seen.add(R.o); if (Math.random() < skill * 0.6) wantDash = true; }
    for (const m of R.marks) if (!m.hit && !m.w && Math.abs(m.x - p.x) < 80) wantAway = Math.sign(p.x - m.x) || 1;
    // 幅のある予告（花火の輪。m.w）：いちばん近い、輪の外へ。となりの輪とつながっていれば、まとめてよける。
    // しだれ花火の下（R.zones）：相手がその中にいなければ、入らない。
    {
      const bad = R.marks.filter((m) => !m.hit && m.w).map((m) => [m.x - m.w - 34, m.x + m.w + 34]);
      for (const z of R.zones || []) if (Math.abs(b.x - z.x) > z.w + 150) bad.push([z.x - z.w - 20, z.x + z.w + 20]);
      if (bad.some(([a, c]) => p.x > a && p.x < c)) {
        let l = p.x, r = p.x;
        for (let n = 0; n < 8; n += 1) for (const [a, c] of bad) { if (l > a && l <= c) l = a; if (r >= a && r < c) r = c; }
        wantAway = p.x - l < r - p.x ? -1 : 1;
      }
    }
    if (!upa && R.act === 'ult' && R.t > R.o.dur - 0.12 && Math.random() < skill) wantDash = true;
    if (upa) {
      // しっぽのなぎ払い：払う直前に跳ぶ。大波：近づいたら跳ぶ。手下のスライム：目の前なら跳ばずにたたく（下の fight）
      if (R.act === 'sweep' && d < 215 && R.t > R.o.tell - 0.12 && !seen.has(R.o)) { seen.add(R.o); if (Math.random() < skill) wantJump = true; }
      for (const v of R.tides) if (v.on && !seen.has(v) && Math.abs(v.x - p.x) < 170 && Math.sign(p.x - v.x) === v.dir) { seen.add(v); if (Math.random() < skill) wantJump = true; }
    }
    if (wantJump && p.onGround) jumpT = 14;
    if (wantDash) dashT = 3;
    const fight = d < 185 && Math.abs(b.y - p.y) < 190;
    const low = p.hp < p.maxHp * 0.3;
    let mx = 0;
    // よける向きは、数コマごとに決め直す（コマごとに決めると、よけきれない）
    if (wantAway !== awayDir) { awayDir = wantAway; awayOn = wantAway !== 0 && Math.random() < skill + 0.3; if (hanabi && awayOn) dashT = 3; }
    if (wantAway && (hanabi ? awayOn : Math.random() < skill + 0.3)) mx = wantAway;
    else if (!fight) mx = dir;
    else if (d < 70) mx = 0;
    if (duckT > 0 && !wantAway) mx = 0; // しゃがんで、高い札をくぐる間は動かない
    set('ArrowRight', mx > 0); set('ArrowLeft', mx < 0);
    set('KeyX', fight && i % 9 < 3 && dashT <= 0 && !(hanabi && awayOn && wantAway));
    set('KeyC', !fight && d < 700 && i % 34 < 3);
    set('KeyV', d < 620 && p.gauge >= 100 && p.gauge < 300 && Math.abs(b.y - p.y) < 60 && i % 90 < 3);
    set('KeyB', p.gauge >= 300 && i % 20 < 3);
    set('KeyZ', jumpT > 0 || (b.y < p.y - 120 && d < 200 && i % 50 < 20));
    set('ShiftLeft', dashT > 0);
    set('ArrowDown', duckT > 0 && jumpT <= 0);
    if (duckT > 0) duckT -= 1;
    if (jumpT > 0) jumpT -= 1;
    if (dashT > 0) dashT -= 1;
    try { window.__tick(1); } catch (e) { err = String(e && e.stack || e); break; }
    if (snapEvery && i % snapEvery === snapEvery - 1) window.snap(`t=${Math.round(i / 60)}s ${R.act} hp=${Math.round((b.hp / b.maxHp) * 100)}%`);
  }
  for (const k of [...down]) ku(k);
  const w = window.W(); const b = w && w.enemies.find((e) => e.rv);
  return JSON.stringify({ scene: window.__app.sceneName, err, sec: Math.round(i / 60), t: w ? Math.round(w.time) : null, cleared: !!(w && w.cleared), deaths: w ? w.deaths : null, lives: w ? w.lives : null, dmg: w ? Math.round(w.dmgTaken) : null, php: w ? Math.round(w.player.hp) : null, pmax: w ? w.player.maxHp : null, minHpPct: Math.round(minHpPct * 100), boss: b ? `${Math.round(b.hp)}/${b.maxHp}` : null, awakeAt, ultAt, ultStopped, ultFired, combo: w ? w.maxCombo : null, acts });
};
// ライバル戦の内訳：相手の行動ごとの時間と、その間に相手が受けた傷の割合（どこで削れているかを見る）。
window.duelDiag = async (skill = 0.6, maxSec = 400, which = 1) => {
  await window.startSpecial(true, 30, which);
  const frames = {}, lost = {};
  const orig = window.__tick;
  window.__tick = (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      const w = window.W(); const b = w && w.enemies.find((e) => e.rv);
      const act = b ? (b.rv.move ? 'move' : b.rv.act) : '?', hp0 = b ? b.hp : 0;
      orig(1);
      if (b) { frames[act] = (frames[act] || 0) + 1; if (hp0 > b.hp) lost[act] = (lost[act] || 0) + hp0 - b.hp; }
    }
  };
  let r;
  try { r = JSON.parse(window.duelBot(60 * maxSec, skill, 0)); } finally { window.__tick = orig; }
  const tot = Object.values(frames).reduce((a, c) => a + c, 0), totL = Object.values(lost).reduce((a, c) => a + c, 0) || 1;
  const rows = Object.keys(frames).sort((a, c) => frames[c] - frames[a]).filter((k) => frames[k] > 30).map((k) => `${k} ${(frames[k] / 60).toFixed(1)}s/${Math.round((100 * frames[k]) / tot)}%/傷${Math.round((100 * (lost[k] || 0)) / totL)}%`);
  return JSON.stringify({ skill, t: r.t, cleared: r.cleared, scene: r.scene, deaths: r.deaths, dmg: r.dmg, pmax: r.pmax, boss: r.boss, awakeAt: r.awakeAt, ultAt: r.ultAt, ultStopped: r.ultStopped, ultFired: r.ultFired, err: r.err, rows: rows.join(' | ') });
};

// 画面を原寸（1280×720）で記録して、frame-receiver（node tools/frame-receiver.mjs <出力フォルダ>）へ送る。
// ブラウザの枠が狭くて showSnaps の画面が読めないときに使う。1コマ1秒の動画（<名前>.mp4）になるので、
// ffmpeg -i <名前>.mp4 -vf tile=2x2 t%02d.jpg のように並べて見る。
window.__shots = [];
window.shot = (label = '') => {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
  const g = c.getContext('2d'); g.drawImage(document.getElementById('game'), 0, 0, 1280, 720);
  g.fillStyle = '#000'; g.fillRect(0, 0, 360, 30); g.fillStyle = '#0f0'; g.font = '20px sans-serif'; g.fillText(label, 6, 22);
  window.__shots.push(c);
};
window.sendShots = async (name, base = 'http://127.0.0.1:4899') => {
  let r = await fetch(`${base}/start?name=${encodeURIComponent(name)}&fps=1`, { method: 'POST' });
  if (!r.ok) return JSON.stringify(await r.json());
  for (const c of window.__shots) {
    const b = await new Promise((res) => c.toBlob(res, 'image/png'));
    const fr = await fetch(`${base}/frame`, { method: 'POST', body: b, headers: { 'content-type': 'image/png' } });
    if (!fr.ok) { await fetch(`${base}/end`, { method: 'POST' }); return JSON.stringify(await fr.json()); }
  }
  r = await fetch(`${base}/end`, { method: 'POST' });
  const n = window.__shots.length; window.__shots = [];
  return JSON.stringify({ n, end: await r.json() });
};
