// チュートリアルの通し確認（ブラウザのコンソール用。ゲーム本体からは読み込まない）。
// 例: await import('/tools/test-helper.js'); await import('/tools/tutorial-run.js'); __app.go('play', ...) でチュートリアルへ入ってから tutRun()
// キーボードの既定の割り当て（矢印・Z・X・C・V・B・Shift・Enter・Esc）で、段を1つずつ進める。段ごとの結果を文字で返す。
const T = () => window.W().tutorial;
const P = () => window.W().player;
const st = () => T().state;
const tick = (n) => window.__tick(n);
const kd = (k) => window.kd(k), ku = (k) => window.ku(k);
const tap = (k, after = 1) => window.tapk(k, after);
const tg = () => window.W().enemies.filter((e) => e.tut && !e.dead);
const goX = (x, tol = 10) => { const p = P(); let n = 0; while (Math.abs(p.x - x) > tol && n < 500) { const k = p.x < x ? 'ArrowRight' : 'ArrowLeft'; kd(k); tick(1); ku(k); n += 1; } tick(8); };
const face = (d) => { const k = d > 0 ? 'ArrowRight' : 'ArrowLeft'; kd(k); tick(2); ku(k); tick(3); };
const sideOf = (x) => (P().x < x ? 1 : -1);
const until = (fn, max = 600) => { let n = 0; while (!fn() && n < max) { tick(1); n += 1; } return n < max; };
const label = () => `${st().L.id}:${st().phase}:${st().count}/${st().need || 0}`;

const STEPS = {
  pick() { tap('Enter', 4); },
  stand() { until(() => st().phase !== 'run', 400); },
  stand2() { until(() => st().phase !== 'run', 700); },
  move() { for (let i = 0; i < 2 && st().phase === 'run'; i += 1) { const m = st().s.marks[st().s.k]; if (m) goX(m.x, 20); tick(4); } },
  jump() { for (const o of st().s.orbs) { if (o.got) continue; goX(o.x); kd('KeyZ'); tick(36); ku('KeyZ'); until(() => P().onGround, 120); tick(6); } },
  crouch() { kd('ArrowDown'); until(() => st().phase !== 'run', 900); ku('ArrowDown'); },
  dash() {
    for (let i = 0; i < 12 && st().phase === 'run'; i += 1) {
      const near = () => (st().s.walls || []).find((c) => !c.judged && (P().x - c.x) * c.dir > 0 && Math.abs(c.x - P().x) < 150);
      const ok = until(() => st().phase !== 'run' || !!near(), 400);
      const c = near(); if (!ok || st().phase !== 'run' || !c) break;
      const side = c.dir > 0 ? 'ArrowLeft' : 'ArrowRight';
      face(-c.dir); kd(side); tap('ShiftLeft', 30); ku(side); tick(10);
    }
  },
  attack() {
    for (let i = 0; i < 6 && st().phase === 'run'; i += 1) { const d = tg()[0]; if (!d) { tick(20); continue; } const s = sideOf(d.x); goX(d.x - s * 100); face(s); for (let k = 0; k < 3; k += 1) { tap('KeyX', 14); } tick(50); }
  },
  air() {
    for (let i = 0; i < 9 && st().phase === 'run'; i += 1) { const t = tg()[0]; if (!t) { tick(30); continue; } const s = sideOf(t.x); goX(t.x - s * 70); face(s); kd('KeyZ'); tick(14); ku('KeyZ'); tap('KeyX', 40); until(() => P().onGround, 120); tick(30); }
  },
  dup() {
    for (let i = 0; i < 8 && st().phase === 'run'; i += 1) { const t = tg()[0]; if (!t) { tick(30); continue; } const s = sideOf(t.x); const side = s > 0 ? 'ArrowRight' : 'ArrowLeft'; goX(t.x - s * 80); kd(side); kd('ArrowUp'); tick(2); tap('KeyX', 30); ku('ArrowUp'); ku(side); tick(40); }
  },
  akick() {
    for (let i = 0; i < 8 && st().phase === 'run'; i += 1) { const t = tg()[0]; if (!t) { tick(30); continue; } const s = sideOf(t.x); const side = s > 0 ? 'ArrowRight' : 'ArrowLeft'; goX(t.x - s * 230); face(s); kd('KeyZ'); tick(16); ku('KeyZ'); kd(side); kd('ArrowDown'); tick(2); tap('KeyX', 50); ku('ArrowDown'); ku(side); until(() => P().onGround, 120); tick(40); }
  },
  sweep() {
    for (let i = 0; i < 8 && st().phase === 'run'; i += 1) { const t = tg()[0]; if (!t) { tick(30); continue; } const s = sideOf(t.x); goX(t.x - s * 90); kd('ArrowDown'); tick(8); tap('KeyX', 30); ku('ArrowDown'); tick(40); }
  },
  slide() {
    for (let i = 0; i < 8 && st().phase === 'run'; i += 1) { const t = tg()[0]; if (!t) { tick(30); continue; } const s = sideOf(t.x); const side = s > 0 ? 'ArrowRight' : 'ArrowLeft'; goX(t.x - s * 300); face(s); kd(side); tap('ShiftLeft', 5); tap('KeyX', 40); ku(side); tick(40); }
  },
  shot() {
    for (let i = 0; i < 8 && st().phase === 'run'; i += 1) { const t = tg()[0]; if (!t) { tick(30); continue; } const s = sideOf(t.x); if (Math.abs(P().x - t.x) < 200) goX(t.x - s * 300); face(s); tap('KeyC', 70); tick(30); }
  },
  aim() {
    for (let i = 0; i < 12 && st().phase === 'run'; i += 1) {
      const t = tg()[0]; if (!t) { tick(30); continue; }
      if (t.label === '上') { goX(t.x); kd('ArrowUp'); tick(3); tap('KeyC', 50); ku('ArrowUp'); }
      else { const s = sideOf(t.x); goX(t.x - s * 260); face(s); kd('ArrowDown'); tick(6); tap('KeyC', 50); ku('ArrowDown'); }
      tick(30);
    }
  },
  special() {
    for (let i = 0; i < 4 && st().phase === 'run'; i += 1) { const t = tg()[0]; if (!t) { tick(30); continue; } until(() => P().gauge >= 100, 200); const s = sideOf(t.x); if (Math.abs(t.x - P().x) > 260) goX(t.x - s * 200); face(sideOf(t.x)); tap('KeyV', 160); }
  },
  ultimate() {
    for (let i = 0; i < 3 && st().phase === 'run'; i += 1) { until(() => P().gauge >= 300, 200); tap('KeyB', 300); }
  },
  pause() { tap('Escape', 10); tap('Enter', 10); },
  free() {},
  grad() {},
  fin() {},
};

// 段を順に進める。from：始める段（省くと、いまの段から）。返り値：段ごとの「id:phase:数/要る数」。
window.tutRun = (stopAt = 'free') => {
  const log = [];
  const was = window.__freeze; window.__freeze = true;
  try {
    for (let guard = 0; guard < 24; guard += 1) {
      const id = st().L.id;
      if (id === stopAt) { log.push(label()); break; }
      tick(20);
      STEPS[id]();
      const done = id === 'pick' ? st().L.id !== 'pick' : st().phase === 'done' || st().L.id !== id;
      log.push(id === 'pick' ? `pick→${st().L.id}` : (st().L.id !== id ? `${id}:done` : label()) + (done ? '' : ' ✗'));
      if (!done) break;
      until(() => st().L.id !== id, 480); // ほめ言葉を言い終わるまで待つ
    }
  } catch (e) { log.push(`ERR ${e && e.stack ? e.stack : e}`); }
  window.__freeze = was;
  return log.join(' | ');
};

// 自習の段から、修了式 →「完」→ 出る、まで進める。返り値：通った段と、目印（zanact.tutorial.v1）の中身。
window.tutGrad = () => {
  const log = [];
  const flag = () => { try { return localStorage.getItem('zanact.tutorial.v1'); } catch { return 'ERR'; } };
  const was = window.__freeze; window.__freeze = true;
  try {
    log.push(`${st().phase} flag=${flag()}`);
    tap('Enter', 30); log.push(`${st().phase} flag=${flag()}`);
    tap('Enter', 30); log.push(`${st().phase}`);
  } catch (e) { log.push(`ERR ${e && e.stack ? e.stack : e}`); }
  window.__freeze = was;
  return log.join(' | ');
};
