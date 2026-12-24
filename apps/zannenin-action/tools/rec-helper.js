// 音つきでプレイ画面を録る補助（確認用。ゲーム本体からは読み込まない）。
// 使い方：ページを開いた直後（まだ何も押していない状態）にコンソールで
//   await import('/tools/rec-helper.js');
// を実行し、画面を1回クリックして音を有効にしてから runDemo(受け取り先のURL)。
// 録画（webm）は、その URL へ POST で送る。終わると window.__demo.done が true になる。
// 録っている間は、このページを表に出したままにする。画面が隠れるとゲームが音を止め（src/audio.js の visibilitychange）、
// その区間は録画に音が入らない。録ったあとは、音のデータが全区間にあるかを ffprobe で数えて確かめる。
// ゲームは実時間で進める（タブが裏でも止まらないよう、Worker の時計で1/60秒ずつ進める）。

// 音の出口（スピーカー行き）へつながる音を、録音用の出口にも分ける
const origConnect = AudioNode.prototype.connect;
AudioNode.prototype.connect = function (dest, ...a) {
  if (dest instanceof AudioDestinationNode) {
    const ctx = this.context;
    if (!ctx.__rec) { ctx.__rec = ctx.createMediaStreamDestination(); window.__recCtx = ctx; }
    origConnect.call(this, ctx.__rec);
  }
  return origConnect.call(this, dest, ...a);
};

window.__freeze = true;
const kd = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
const ku = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
const levels = await import('/src/levels.js');
const saveMod = await import('/src/save.js');
const app = window.__app;
const W = () => (app.sceneName === 'play' ? app.scene.world : null);
const P = () => W().player;

// 実時間の進行
let stepCount = 0, perStep = null;
const waiters = [];
const worker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),4)'], { type: 'text/javascript' })));
let last = performance.now(), acc = 0;
const STEP = 1 / 60;
worker.onmessage = () => {
  const now = performance.now();
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  let n = 0;
  while (acc >= STEP && n < 4) {
    acc -= STEP; n += 1;
    if (!app.scene) continue;
    try { if (perStep) perStep(stepCount); window.__tick(1); } catch (e) { window.__recErr = String((e && e.stack) || e); }
    stepCount += 1;
    for (let i = waiters.length - 1; i >= 0; i -= 1) if (waiters[i].at <= stepCount) { waiters[i].r(); waiters.splice(i, 1); }
  }
  if (acc > STEP * 4) acc = 0;
};
const wait = (n) => new Promise((r) => waiters.push({ at: stepCount + n, r }));
const until = async (fn, max = 900) => { for (let i = 0; i < max; i += 2) { if (fn()) return true; await wait(2); } return false; };
const press = async (keys, n = 3, after = 1) => { keys.forEach(kd); await wait(n); keys.forEach(ku); await wait(after); };

// 自動で遊ぶ（test-helper.js の bot と同じ考え方を、1ステップごとに呼ぶ形にしたもの）
const down = new Set();
const set = (k, v) => { if (v && !down.has(k)) { kd(k); down.add(k); } else if (!v && down.has(k)) { ku(k); down.delete(k); } };
const releaseAll = () => { for (const k of [...down]) ku(k); down.clear(); };
const botStep = (i) => {
  const w = W(); if (!w) return;
  const p = w.player;
  let near = null, nd = 1e9;
  for (const e of w.enemies) { if (e.dead) continue; const d = Math.abs(e.x - p.x); if (d < nd && Math.abs(e.y - p.y) < 260) { nd = d; near = e; } }
  const fight = near && nd < 190 + (near.isBoss ? 160 : 0);
  const dir = fight ? Math.sign(near.x - p.x) || 1 : 1;
  set('ArrowRight', dir > 0 && !(fight && nd < 90)); set('ArrowLeft', dir < 0 && !(fight && nd < 90));
  set('KeyX', (fight || p.hitWall !== 0) && i % 9 < 3);
  set('KeyC', !fight && near && nd < 600 && i % 30 < 3);
  set('KeyV', near && nd < 500 && p.gauge >= 100 && p.gauge < 300 && i % 120 < 3);
  set('KeyB', near && p.gauge >= 300 && i % 20 < 3);
  const tx = Math.floor((p.x + p.facing * 50) / 64), ty = Math.floor((p.y + 10) / 64);
  const hole = !w.solidOrPlat(tx, ty) && !w.solidOrPlat(tx, ty + 1) && !w.solidOrPlat(tx, ty + 2);
  const wall = p.hitWall !== 0;
  set('KeyZ', (hole || (wall && i % 120 > 60) || (!p.onGround && p.vy < 0) || (fight && near.y < p.y - 80)) && i % 40 < 30);
  set('ShiftLeft', !fight && i % 97 === 0);
};
// いちばん近い敵のそばまで歩く
const approachStep = () => {
  const w = W(); if (!w) return;
  const p = w.player;
  let near = null, nd = 1e9;
  for (const e of w.enemies) { if (e.dead) continue; const d = Math.abs(e.x - p.x); if (d < nd) { nd = d; near = e; } }
  if (!near) { set('ArrowRight', false); set('ArrowLeft', false); return; }
  const dir = Math.sign(near.x - p.x) || 1;
  set('ArrowRight', dir > 0 && nd > 120); set('ArrowLeft', dir < 0 && nd > 120);
};
const approach = async (max = 240) => {
  perStep = approachStep;
  await until(() => { const w = W(); const p = w.player; return w.enemies.some((e) => !e.dead && Math.abs(e.x - p.x) <= 125); }, max);
  perStep = null; releaseAll(); await wait(2);
};
const idle = () => until(() => { const w = W(); return !w || (!w.cutin.active && !P().locked()); }, 600);

// 録画
let mr = null, chunks = [];
window.recStart = (bps = 8e6) => {
  const canvas = document.getElementById('game');
  const vs = canvas.captureStream(60);
  const ctx = window.__recCtx;
  const tracks = [...vs.getVideoTracks(), ...(ctx ? ctx.__rec.stream.getAudioTracks() : [])];
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  mr = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: bps, audioBitsPerSecond: 192000 });
  chunks = [];
  mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  mr.start(1000);
  return JSON.stringify({ mime, audioTracks: tracks.length - 1, ctx: ctx ? ctx.state : 'なし', canvas: [canvas.width, canvas.height] });
};
window.recStop = async (url) => {
  await new Promise((r) => { mr.onstop = r; mr.stop(); });
  const blob = new Blob(chunks, { type: 'video/webm' });
  const res = await fetch(url, { method: 'POST', body: blob, headers: { 'content-type': 'application/octet-stream' } });
  return JSON.stringify({ size: blob.size, res: await res.json() });
};
window.recWait = wait;

// 見せる流れ：題名 → 第一話 → 修行場で技を順に → ボス戦
window.__demo = { done: false, log: [] };
window.runDemo = async (uploadUrl) => {
  const D = window.__demo; D.done = false; D.log = [];
  if (uploadUrl) D.rec = window.recStart();
  const mark = (s) => D.log.push(`${(stepCount / 60).toFixed(1)}s ${s}`);
  const t0 = stepCount;
  try {
    for (const s of saveMod.SKILLS) saveMod.save.data.skills[s.id] = s.max;
    saveMod.save.data.lv = 8;
    mark('title');
    await wait(150);
    await press(['ArrowDown'], 3, 24); await press(['ArrowDown'], 3, 24); await press(['ArrowUp'], 3, 24); await press(['ArrowUp'], 3, 40);
    app.go('select'); mark('select');
    await wait(40); await press(['ArrowDown'], 3, 24); await press(['ArrowUp'], 3, 40);

    // 第一話
    app.go('play', { level: levels.stageLevel('s1'), from: 'story', stageId: 's1', skipEntry: true, onExit: () => app.go('select') });
    mark('s1');
    await wait(150);
    perStep = botStep; await wait(60 * 22); perStep = null; releaseAll();
    await idle();

    // 修行場：技を順に
    app.go('play', { level: levels.trainingLevel(), from: 'training', onExit: () => app.go('select') });
    mark('training');
    await wait(160);
    P().damage = () => false; // 技を順に見せる間は、やられ動作で入力が流れないようにする
    await approach();
    mark('combo');
    for (let k = 0; k < 4; k += 1) await press(['KeyX'], 3, 13);
    await wait(30); await approach(120);
    mark('launcher');
    await press(['ArrowUp', 'KeyX'], 4, 16);
    await press(['KeyZ'], 12, 6);
    for (let k = 0; k < 3; k += 1) await press(['KeyX'], 3, 10);
    await until(() => P().onGround, 180); await wait(20);
    mark('shot');
    for (let k = 0; k < 3; k += 1) await press(['KeyC'], 3, 20);
    await approach(180);
    mark('wave');
    P().gauge = 300; await press(['KeyV'], 4, 10); await idle(); await wait(50);
    await approach(180);
    mark('pillar');
    P().gauge = Math.max(P().gauge, 100); await press(['ArrowUp', 'KeyV'], 4, 10); await idle(); await wait(50);
    mark('tea');
    P().hp = Math.max(20, P().maxHp * 0.4);
    P().gauge = Math.max(P().gauge, 100); await press(['ArrowDown', 'KeyV'], 4, 10); await idle(); await wait(40);
    await approach(240);
    mark('ultimate');
    P().gauge = 300; await press(['KeyB'], 4, 10); await idle(); await wait(110);

    // ボス戦（第六話の奥。2体目のボス）
    app.go('play', { level: levels.stageLevel('s6'), from: 'story', stageId: 's6', skipEntry: true, onExit: () => app.go('select') });
    mark('s6');
    await wait(165);
    { const w = W(); const b = w.boss || w.enemies.find((e) => e.isBoss); const p = w.player;
      if (b) { p.x = b.x - 700; p.y = b.floorY || b.y; p.vx = 0; p.vy = 0; w.camX = Math.max(0, p.x - 640); } }
    mark('boss');
    let sawBoss = false;
    perStep = (i) => { const w = W(); if (w) { const p = w.player; if (p.hp < p.maxHp * 0.3 && !p.dead) p.hp = p.maxHp * 0.6; if (w.boss) sawBoss = true; } botStep(i); };
    await wait(240);
    if (W()) P().gauge = 300;
    await until(() => app.sceneName !== 'play', 60 * 55);
    perStep = null; releaseAll();
    mark(`end scene=${app.sceneName} sawBoss=${sawBoss}`);
    await wait(['result', 'gacha'].includes(app.sceneName) ? 420 : 60);
  } catch (e) { D.err = String((e && e.stack) || e); }
  perStep = null; releaseAll();
  D.sec = (stepCount - t0) / 60;
  if (uploadUrl) { try { D.upload = await window.recStop(uploadUrl); } catch (e) { D.err = String(e); } }
  D.done = true;
};
