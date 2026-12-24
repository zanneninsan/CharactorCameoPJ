// ドパモード（src/dopa.js）の重さと音の大きさを、ノーマルと同じ場面で測る（ブラウザのコンソール用。ゲームには読み込まない）。
// 使い方（確認用サーバーで開いたページのコンソール）:
//   (await import('/src/tutorial-flag.js')).tutorialFlag.mark('skip');
//   await import('/tools/test-helper.js'); await import('/tools/dopa-bench.js'); window.__freeze = true;
//   await dopaBench('crowd')   敵15体を相手に殴り続ける   dopaBench('boss')   大ぬるぬる戦
//     → 1コマの処理時間（ミリ秒）。update＝進める、draw＝描く、flush＝描いた絵ができるのを待った時間まで入れた1コマ（10コマに1回だけ測る）
//     1場面 20秒ほど。結果は window.dopaResult にも残る
//   await dopaMeter('crowd')   音の大きさ（rms・peak。dBFS）。先に画面を1回クリックして、音を起こしておく。スピーカーへは出さない
// 場面は、乱数の種をそろえて作る。レベル30・技は全部。
// 注意：ドパの演出と満足タイムが、いちばん重なった所を測る（heat と満足度を、はじめから高くしておく）。
import { dopaOpt, DOPA_ITEMS } from '/src/dopa.js';
import { save, SKILLS } from '/src/save.js';
import { audio } from '/src/audio.js';

const seedRandom = (s0) => { let s = s0; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// 場面を作り、1コマずつ進める関数を返す
function setup(scene, on, only) {
  dopaOpt.on = on; dopaOpt.setAll(!only); if (only) for (const k of only) dopaOpt.set(k, true);
  save.data.lv = 30; for (const s of SKILLS) save.data.skills[s.id] = s.max;
  seedRandom(42);
  let foes = [];
  window.startS(scene === 'boss' ? 's3' : 's6', 150);
  const w = window.W(), p = w.player;
  if (scene === 'boss') { window.warp(80, 13); window.__tick(330); foes = w.enemies.filter((e) => e.isBoss); } else {
    for (const e of w.enemies) e.remove = true;
    window.__tick(1);
    for (let i = 0; i < 15; i += 1) foes.push(w.spawnEnemy(['slime', 'octo', 'squid'][i % 3], p.x + 80 + i * 30, p.y));
  }
  for (const e of foes) { e.hp = 1e6; e.maxHp = 1e6; }
  if (w.dopa) w.dopa.boost({ heat: 100, joy: 1000 });
  let f = 0;
  const key = (t, code) => window.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true }));
  return () => {
    f += 1;
    p.hp = p.maxHp; p.inv = 1;
    if (scene === 'boss') { p.x = foes[0].box().x - 40; p.facing = 1; } else foes.forEach((e, i) => { if (i < 6) { e.x = p.x + 80 + i * 24; e.y = p.y; e.vx = 0; e.vy = 0; } });
    if (f % 6 === 1) key('keydown', 'KeyX'); if (f % 6 === 3) key('keyup', 'KeyX');
    // 15体の場面では、ときどき1体を倒して、撃破の演出も出す
    if (scene !== 'boss' && f % 40 === 0) { const e = foes[(f / 40) % 6]; if (!e.dead) e.hp = 1; }
    if (scene !== 'boss') foes.forEach((e, i) => { if (e.remove) { const n = w.spawnEnemy('slime', p.x + 90, p.y); n.hp = 1e6; n.maxHp = 1e6; foes[i] = n; } });
    if (w.dopa && w.dopa.state.fever <= 0) w.dopa.boost({ heat: 100, joy: 1000 });
  };
}
// 絵ができるのを待つための、1画素のキャンバス。本物のキャンバスを直接読むと、ブラウザが遅い描き方に切り替えてしまい、数字がゆがむ
const px = document.createElement('canvas'); px.width = 1; px.height = 1; const pg = px.getContext('2d', { willReadFrequently: true });
const wait = () => { pg.drawImage(document.getElementById('game'), 0, 0, 1, 1); pg.getImageData(0, 0, 1, 1); };
const stat = (a) => { const b = [...a].sort((x, y) => x - y), q = (k) => +b[Math.min(b.length - 1, Math.floor(b.length * k))].toFixed(2); return { mid: q(0.5), p95: q(0.95), max: q(1) }; };

window.dopaBench = async (scene = 'crowd', frames = 240, rounds = 2) => {
  const app = window.__app, out = {};

  const R = { normal: { update: [], draw: [], flush: [] }, dopa: { update: [], draw: [], flush: [] } };
  const rnd0 = Math.random;
  try {
    // ノーマルとドパを交互に測る（はじめの1回は、温めるだけで数えない）
    for (let r = -1; r < rounds; r += 1) for (const m of ['normal', 'dopa']) {
      const next = setup(scene, m === 'dopa'), sc = app.scene, u0 = sc.update, d0 = sc.draw;
      let tu = 0, td = 0;
      sc.update = function (...a) { const t = performance.now(); const v = u0.apply(this, a); tu = performance.now() - t; return v; };
      sc.draw = function (...a) { const t = performance.now(); const v = d0.apply(this, a); td = performance.now() - t; return v; };
      try {
        for (let i = 0; i < frames; i += 1) {
          next();
          const pix = i % 10 === 0; if (pix) wait(); // 前のコマの描き残しを、先に片づける
          const t = performance.now(); window.__tick(1);
          if (pix) wait();
          const all = performance.now() - t;
          if (i % 20 === 19) await new Promise((res) => setTimeout(res, 0)); // 画面を固めない
          if (r < 0) { if (i >= 80) break; continue; }
          R[m].update.push(tu); R[m].draw.push(td); if (pix) R[m].flush.push(all);
        }
      } finally { sc.update = u0; sc.draw = d0; }
      await new Promise((res) => setTimeout(res, 0));
    }
  } finally { Math.random = rnd0; }
  for (const m of ['normal', 'dopa']) out[m] = { update: stat(R[m].update), draw: stat(R[m].draw), flush: stat(R[m].flush) };
  window.dopaResult = { ...window.dopaResult, [scene]: out };
  return out;
};

// どの演出が重いか：1つずつ入れたときの、描き終わるまでの時間（ミリ秒。[中央値, 95%, 最大]）。最後の parts は、全部入れたときの描く段ごと（同じ形）
window.dopaCost = async (scene = 'crowd', frames = 60, ids = ['(なし)', ...DOPA_ITEMS.map((x) => x.id)]) => {
  const app = window.__app, out = {}, rnd0 = Math.random;
  const run = async (only, hook) => {
    const next = setup(scene, true, only), d = window.W().dopa; if (hook) hook(d);
    const sc = app.scene, d0 = sc.draw, ts = [];
    sc.draw = function (...a) { wait(); const t = performance.now(); d0.apply(this, a); wait(); ts.push(performance.now() - t); };
    try { for (let i = 0; i < frames; i += 1) { next(); window.__tick(1); if (i % 10 === 9) await new Promise((res) => setTimeout(res, 0)); } } finally { sc.draw = d0; }
    const v = stat(ts); return [v.mid, v.p95, v.max];
  };
  try {
    for (const id of ids) out[id] = await run(id === '(なし)' ? ['nothing'] : [id]);
    const parts = {};
    out.all = await run(null, (d) => { for (const k of ['drawFar', 'drawBack', 'drawMid', 'drawHud', 'combo']) { const f = d[k]; parts[k] = []; d[k] = (...a) => { wait(); const t = performance.now(); const v = f.apply(d, a); wait(); parts[k].push(performance.now() - t); return v; }; } });
    for (const k of Object.keys(parts)) { const v = stat(parts[k].length ? parts[k] : [0]); parts[k] = [v.mid, v.p95, v.max]; }
    out.parts = parts;
  } finally { Math.random = rnd0; dopaOpt.setAll(true); }
  window.dopaResult = { ...window.dopaResult, cost: out };
  return out;
};

window.dopaMeter = async (scene = 'crowd', sec = 12) => {
  const out = {}, rnd0 = Math.random, db = (v) => (v > 0 ? +(20 * Math.log10(v)).toFixed(1) : -99);
  try {
    for (const m of ['normal', 'dopa']) {
      const next = setup(scene, m === 'dopa');
      audio.meter(true);
      let f = 0, sq = 0, n = 0, peak = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < sec * 1000) {
        const want = Math.floor((performance.now() - t0) * 0.06); // 実際の速さ（1秒60コマ）で進める
        for (let k = 0; f < want && k < 6; k += 1) { next(); window.__tick(1); f += 1; }
        if (f < want - 30) f = want;
        const v = audio.meter(true); if (v) { const e = 10 ** (v.rms / 20), q = 10 ** (v.peak / 20); sq += e * e; n += 1; peak = Math.max(peak, q); }
        await new Promise((res) => setTimeout(res, 12));
      }
      out[m] = { rms: db(Math.sqrt(sq / Math.max(1, n))), peak: db(peak), samples: n };
    }
  } finally { Math.random = rnd0; }
  return out;
};
