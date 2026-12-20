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
