// 本物のゲームを決まった操作で動かし、1コマごとの「乱数・音・描く命令・世界の値・保存」を、順番どおりに要約して書き出す（画面は出さない）。
// 前の版と並べて比べるのは tools/frame-same.mjs（ふつうはそちらを使う）。単独なら：
//   node tools/headless-duel.mjs --run tools/frame-trace.mjs [--src 別の src] [--only 場面の名前] [--out 結果.json] [--dump コマの番号 か '{"場面の名前":コマの番号}']
//   --touch を付けると、タッチ端末のふりで、タッチの場面だけを動かす
// 要約は「そのコマまでに起きた事の全部」から作るので、一度ちがうと、その組は最後までちがう。はじめてちがったコマが、原因の場所。
// 場面を足すとき：下の scene(名前, 中身) を1つ（メニューの画面の中は tools/frame-menus.mjs）。操作と待ちは step・mash・tap・rest で書く。Math.random は使わない（ゲームの乱数の並びに混ざるため）。
import fs from 'node:fs';
import { menuScenes } from './frame-menus.mjs';

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? '' : process.argv[i + 1]; };
export const KINDS = ['乱数', '描く間の乱数', '音', '描く', '世界', '保存'];

// 値の書き方。小数は4けたまで（前と後で同じ計算なら、ぴったり同じになる）
const num = (v) => (Number.isInteger(v) ? String(v) : Number.isFinite(v) ? v.toFixed(4) : String(v));
const val = (v) => (typeof v === 'number' ? num(v) : typeof v === 'string' ? v : v == null || typeof v === 'boolean' ? String(v) : v.__n ? `#${v.__n}` : v.__src ? `img:${v.__src}` : typeof v === 'object' && 'width' in v ? `cv${v.width}x${v.height}` : 'o');
// 世界の値：数・文字・入／切だけを、欄の名前の順に。中の物は3段まで。大きい物・持ち主へ戻る物は飛ばす
const SKIP = new Set(['app', 'level', 'fx', 'w', 'world', 'char', 'def', 'cutin', 'danmaku', 'dopa', 'live', 'talk', 'entry', 'tutorial', 'map', 'diff', 'menu', 'terrain']);
function flat(v, depth, out) {
  if (v === null || typeof v !== 'object') { if (typeof v !== 'function') out.push(val(v)); return; }
  if (v instanceof Map) { out.push('{'); for (const [k, x] of v) { out.push(String(k)); flat(x, depth - 1, out); } out.push('}'); return; }
  if (v instanceof Set) { out.push(`set${v.size}`); return; }
  if (Array.isArray(v)) { out.push(`[${v.length}`); if (depth > 0) for (const x of v) flat(x, depth - 1, out); return; }
  if (v.getContext || v.__src) { out.push('絵'); return; }
  if (depth <= 0) return;
  for (const k of Object.keys(v).sort()) if (!SKIP.has(k) && typeof v[k] !== 'function') { out.push(k); flat(v[k], depth - 1, out); }
}

export default async function run(errors) {
  const app = window.__app, tick = window.__tick, touch = process.argv.includes('--touch');
  const { save, SKILLS } = await import('/src/save.js'), { assets } = await import('/src/assets.js');
  const { CHARACTERS, charById } = await import('/src/characters.js'), L = await import('/src/levels.js');
  const { demoLevel, tallLevel } = await import('/tools/parts-demo.js'), { dopaOpt } = await import('/src/dopa.js'), { debug } = await import('/src/debug.js');
  const { tutorialParams } = await import('/src/tutorial.js'), { touchOpt } = await import('/src/input.js'), { keyOpt } = await import('/src/keys.js');
  for (let i = 0; i < 800 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));

  // ---- 書きとめる所 ----
  const sum = {}, count = {}, marks = JSON.parse(arg('dump') || '-1'); let dump = -1;
  let n = 0, seed = 1, drawing = false, frames = null, log = null;
  const put = (k, s) => { let h = sum[k]; s = String(s); for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619); sum[k] = Math.imul(h ^ 31, 16777619); count[k] += 1; if (log && n === dump) log.push([k, s]); };
  let clock = 5e6;
  performance.now = () => clock; Date.now = () => 1.8e12 + clock;
  globalThis.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [1.8e12 + clock])); } }; // 日替わりの面と、日付の表示
  Math.random = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; put(drawing ? '描く間の乱数' : '乱数', seed); return seed / 0x7fffffff; };
  for (const k of ['sfx', 'bgm', 'voice', 'stopBgm', 'warmVoices']) { const f = app.audio[k]; app.audio[k] = function (...a) { put('音', `${k} ${JSON.stringify(a)}`); return f.apply(this, a); }; }
  // 保存：端末への書きこみと消しを、欄と中身ごと、順番どおりに
  const { setItem, removeItem } = localStorage;
  localStorage.setItem = (k, v) => { put('保存', `${k} ${v}`); return setItem(k, v); }; localStorage.removeItem = (k) => { put('保存', `${k} （消す）`); return removeItem(k); };
  // 読みこみなどが済むまで待つ（コマは進めない）。動きがあるか、短い待ち（0.1秒まで。待たずに済ませる）が残っている間は、待ちつづける
  let moves = 0; const soon = new Set(), wait = globalThis.setTimeout, stop = globalThis.clearTimeout, idle = () => new Promise((r) => { setImmediate(r); });
  for (const k of ['fetch', 'queueMicrotask']) { const f = globalThis[k]; globalThis[k] = (...a) => { moves += 1; return f(...a); }; }
  globalThis.setTimeout = (f, ms = 0, ...a) => { if (ms > 100) return wait(f, ms, ...a); const id = wait(() => { soon.delete(id); moves += 1; f(...a); }, 1); soon.add(id); return id; };
  globalThis.clearTimeout = (id) => { soon.delete(id); stop(id); };
  const rest = async () => { for (let i = 0, same = 0, was = -1; i < 4000 && same < 6; i += 1) { await idle(); same = was === moves && !soon.size ? same + 1 : 0; was = moves; } };
  const until = async (ok, ms = 8000) => { const end = process.hrtime.bigint() + BigInt(ms) * 1000000n; while (!ok() && process.hrtime.bigint() < end) await new Promise((r) => { wait(r, 1); }); await rest(); };
  // 描く先：命令と、色・太さなどの設定を、順番どおりに
  const made = (k) => (...a) => { put('描く', `${k}(${a.map(val).join()})`); return { __n: k, addColorStop(p, c) { put('描く', `stop ${val(p)} ${c}`); } }; };
  const canvas = (o) => new Proxy(o, {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k !== 'string') return undefined;
      if (k === 'measureText') return (s) => ({ width: String(s).length * 12 });
      if (/^create.*(Gradient|Pattern)$/.test(k)) return made(k);
      if (k === 'getTransform') return () => ({ a: 1, d: 1, e: 0, f: 0 });
      if (k === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(0, w * h * 4)), width: w, height: h });
      return (...a) => { put('描く', `${k}(${a.map(val).join()})`); };
    },
    set(t, k, v) { t[k] = v; put('描く', `${String(k)}=${val(v)}`); return true; },
  });
  const g = canvas({ canvas: { width: 1280, height: 720 } });
  // ゲームが途中で作る紙（まっくらの幕など）へ描く命令も、いっしょに書きとめる
  const make = document.createElement;
  // おけいこの札（HTML）は、中の部品がいつでも見つかる箱で代える
  let html = false;
  const box = () => Object.assign(make('div'), { querySelector: () => box(), offsetHeight: 10 });
  document.createElement = (t) => { if (html && t === 'div') return box(); const el = make(t); if (t === 'canvas') { const c = canvas({ canvas: el }); el.getContext = () => c; } return el; };

  const plain = keyOpt.isDefault;
  const world = () => (app.sceneName === 'play' ? app.scene.world : null);
  const step = (k = 1) => {
    for (let i = 0; i < k; i += 1) {
      clock += 1000 / 60; tick(1);
      drawing = true; app.scene?.draw?.(g); drawing = false;
      const w = world(), out = [app.sceneName]; if (w) flat(w, 3, out); out.push(save.data.exp, save.data.lv, save.data.coins); put('世界', out.join());
      frames.push(KINDS.map((x) => (sum[x] >>> 0).toString(36)).join(' ')); n += 1;
    }
  };

  // ---- 操作 ----
  // mash：場面ごとに決まった並びで、でたらめに押す（ゲームの乱数は使わない）。each：1コマごとの手入れ
  const KEYS = [['ArrowRight', 0.62], ['ArrowLeft', 0.12], ['ArrowUp', 0.12], ['ArrowDown', 0.1], ['KeyZ', 0.35], ['KeyX', 0.45], ['KeyC', 0.25], ['KeyV', 0.1], ['KeyB', 0.08], ['ShiftLeft', 0.1]];
  const mash = (sec, start, each) => {
    let r = start; const down = new Set(), rnd = () => { r = (r * 48271) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < sec * 60 && world(); i += 1) {
      if (i % 12 === 0) for (const [k, odds] of KEYS) { const on = rnd() < odds; if (on === down.has(k)) continue; if (on) { window.kd(k); down.add(k); } else { window.ku(k); down.delete(k); } }
      each?.(world(), i); step();
    }
    for (const k of down) window.ku(k);
  };
  const tap = (k, wait = 2) => { window.kd(k); step(2); window.ku(k); step(wait); };
  // 掛け合いの間だけ、決定を押して送る（ほかの間に押すと、ポーズになる）
  const talk = (w, i) => { if (i % 40 === 0 && (w.live?.busy || w.talk?.busy)) window.kd('Enter'); if (i % 40 === 3) window.ku('Enter'); };
  const at = (w, x, y) => Object.assign(w.player, { x, y, vx: 0, vy: 0 });
  const kill = (w) => { for (const e of [...w.enemies]) if (!e.dead) { Object.assign(e, { veil: 0, inv: 0, invAll: false, hp: 1 }); e.takeHit({ dmg: 1e6, kb: [0, 0], special: true }, 1); } };

  // ---- 場面 ----
  const results = {}, only = arg('only');
  const scene = async (name, f, onTouch = false) => {
    if (onTouch !== touch || (only && !name.includes(only))) return;
    await rest(); for (const k of KINDS) { sum[k] = 0x811c9dc5; count[k] = 0; }
    seed = 12345; n = 0; clock = 5e6; frames = []; dump = typeof marks === 'number' ? marks : marks[name] ?? -1; log = dump >= 0 ? [] : null;
    const t0 = process.hrtime.bigint();
    await f();
    results[name] = { frames, count: { ...count }, sec: Number(process.hrtime.bigint() - t0) / 1e9, ...(log ? { log } : {}) };
    console.log(`${name}　${n}コマ　${results[name].sec.toFixed(1)}秒`);
    app.go('title');
  };
  const who = async (id = '', skills = true) => {
    const c = charById(id); if (c.key) await assets.loadChar(c.key);
    Object.assign(save.data, { char: id, lv: 10, exp: 0, coins: 50, diff: 'normal', dex: {}, seals: {} });
    for (const s of SKILLS) save.data.skills[s.id] = skills ? s.max : 0;
  };
  const play = (o) => app.go('play', { skipEntry: true, skipOpening: true, onExit: () => app.go('title'), ...o });
  const story = (id) => play({ level: L.stageLevel(id), from: 'story', stageId: id });
  const goal = () => { const w = world(), q = w.props.find((x) => x.t === 'goal'); w.boss = null; w.bosses.length = 0; w.enemies.length = 0; at(w, q.x, q.y); w.player.inv = 9; };

  await scene('第一話：立て札・墨の関所・布教所・ゴール', async () => {
    await who('', false); story('s1'); step(150); mash(8, 11, (w) => { w.player.inv = 1; });
    for (const t of ['sign', 'inkpost', 'stall', 'checkpoint']) {
      const w = world(), q = w.props.find((x) => x.t === t);
      at(w, q.x - (t === 'inkpost' ? 400 : t === 'stall' ? -60 : 0), q.y); Object.assign(w.player, { inv: 9, facing: 1 }); step(t === 'inkpost' ? 100 : 40);
      if (t === 'inkpost') for (let i = 0; i < 40; i += 1) tap('KeyC');
      if (t === 'stall') { step(40); tap('Enter', 60); }
    }
    mash(5, 12); goal(); step(260);
  });
  // キャラごと：弾2種（強化つき・3方向）と、技。弾の絵はキャラごとにちがう
  for (const c of CHARACTERS) await scene(`${c.name}：弾と技`, async () => {
    await who(c.id); play({ level: L.trainingLevel(), from: 'training' }); step(40);
    for (let i = 0; i < 8; i += 1) {
      const w = world(), p = w.player; p.gauge = 300; p.ammo = 9; p.inv = 9;
      w.firePlayerShot(i % 2 ? 'tarako' : 'nen', p.x, p.y - 100, i % 3 ? 1 : -1, [null, { y: -1 }, { y: 1, diag: true }][i % 3], i > 3 ? { dmg: 1.5, r: 1.3, pierce: 1 } : null);
      step(12); tap(['KeyC', 'KeyX', 'KeyV', 'KeyB'][i % 4], 26);
    }
  });
  for (const [id, s, rekey] of [['mahou', 's6', 0], ['erise', 's10', 1], ['hanabi', 's14', 0], ['', 's18', 1]]) await scene(`${s}：${charById(id).name}`, async () => {
    await who(id); keyOpt.isDefault = () => !rekey; story(s); step(150);
    mash(14, 21 + s.length + rekey, (w, i) => { const p = w.player; if (i % 300 === 0) p.gauge = 300; if (i % 200 === 0) { p.hp = p.maxHp * (i % 400 ? 0.25 : 1); p.ammo = 9; } });
    if (world()) { const q = world().props.find((x) => x.t === 'sign'); if (q) { at(world(), q.x, q.y); step(40); } } keyOpt.isDefault = plain;
  });
  await scene('大あんこう：まっくら・ボスの話・当たりの表示', async () => {
    await who(); story('s15'); step(130);
    const w = world(), b = w.bosses.find((e) => e.variant === 'boss4') || w.boss || w.spawnEnemy('boss4', w.player.x + 500, w.player.y);
    at(w, b.x - 420, b.y - 40); w.checkpoint = { x: b.x - 420, y: b.y }; w.setDark(3); window.__boxes = true;
    mash(12, 41, (q, i) => { q.player.inv = i % 200 > 60 ? 1 : 0; q.player.hp = q.player.maxHp; if (i === 400) q.setDark(4); });
    window.__boxes = false; if (world()) { kill(world()); step(200); }
  });
  await scene('敵の弾の絵と、地を走る波', async () => {
    await who();
    for (const level of [L.trainingLevel(), demoLevel()]) {
      play({ level, from: 'editor' }); step(40);
      for (const [i, kind] of ['ink', 'needle', 'bubble', 'jet', 'orb', 'note', 'wave', 'sonic', 'note'].entries()) {
        const w = world(), p = w.player, low = kind === 'wave' || kind === 'sonic'; p.inv = i % 2 ? 0 : 9; w.dark = null; if (kind === 'orb') w.setDark(1);
        for (const d of [-1, 1]) w.fireEnemyShot({ kind, x: p.x - d * 320, y: low ? p.y : p.y - 90, vx: d * 260, vy: 0, r: 16, dmg: 6, ...(low || kind === 'note' ? { col: '#ff9fd6', col2: '#ffffff', variant: i % 2 } : {}) });
        step(50); if (i % 3 === 0) tap('KeyX', 20);
      }
      const w = world(); w.prick(5, w.player.x + 10); w.clearEnemyShots(); step(30);
    }
  });
  // しかけの面。坂の無い面と、ある面（地面の計算が2通りある）
  const kit = (slope) => {
    const W = 70, rows = Array.from({ length: 16 }, () => new Array(W).fill('.')), row = (y, x, s) => [...s].forEach((c, i) => { rows[y][x + i] = c; });
    for (let y = 13; y < 16; y += 1) row(y, 0, '#'.repeat(W));
    for (let y = 13; y < 16; y += 1) row(y, 22, '....'); row(13, 34, 'CCC'); row(14, 34, '...'); row(15, 34, '...');
    for (let y = 8; y < 13; y += 1) row(y, 44, 'GG'); row(9, 9, '===='); row(12, 50, '^^'); row(12, 54, 'BB'); row(13, 58, '~~~~'); if (slope) row(12, 3, 'J#L');
    return { version: 2, name: 'しかけ', theme: 'cathedral', w: W, h: 16, tiles: rows.map((r) => r.join('')), ents: [
      { t: 'start', x: 1, y: 12 }, { t: 'goal', x: 67, y: 12 }, { t: 'spring', x: 8, y: 12 }, { t: 'chest', x: 14, y: 12 }, { t: 'geyser', x: 17, y: 12 }, { t: 'geyser', x: 18, y: 12 },
      { t: 'lift', x: 22, y: 12, dist: 3 }, { t: 'liftv', x: 28, y: 12, dist: 3 }, { t: 'checkpoint', x: 32, y: 12 }, { t: 'switch', x: 41, y: 12 }, { t: 'slime', x: 48, y: 12 }, { t: 'sign', x: 57, y: 12, text: '一つ目の行は、ここまで長い。\n二つ目' },
      ...['ramen', 'drink', 'tea', 'tarako', 'kiku', 'coin'].map((t, i) => ({ t, x: 60 + i, y: 12 }))] };
  };
  for (const slope of [false, true]) await scene(`しかけの面（坂${slope ? 'あり' : 'なし'}）`, async () => {
    await who(); play({ level: kit(slope), from: 'editor' }); step(150);
    const T = 64, go = (x, y, f = 60) => { at(world(), (x + 0.5) * T, y * T); world().player.inv = 0; step(f); };
    go(8, 12.5, 90); go(14, 13, 20); world().player.facing = 1; tap('KeyX', 40); go(17, 13, 170); go(18, 13, 60);
    go(23, 11.5, 150); go(29, 11.5, 150); go(32, 13, 30); go(35, 13, 100); go(10, 9, 30); window.kd('ArrowDown'); tap('KeyZ', 30); window.ku('ArrowDown');
    go(40, 13, 10); world().player.facing = 1; tap('KeyX', 70);
    // 門が開いている間に、敵を門の中へ置いて閉める（門の外へずらす）。自機が中にいる間は閉まらない
    for (const x of [44, 26]) { const w = world(); w.gateWant = true; go(x, 13, 6); w.spawnEnemy('slime', 45 * T, 13 * T); w.gateWant = false; step(30); go(x === 44 ? 40 : 30, 13, 30); } world().gateWant = true; step(40);
    go(50, 13, 60); go(53, 13, 10); world().player.facing = 1; tap('KeyX', 30); go(55, 12, 30); go(57, 13, 60); go(58, 13, 10); window.kd('ArrowRight'); step(140); window.ku('ArrowRight'); step(150);
  });
  await scene('戻る場所をさがす（足場が無い・はじまりが無い）', async () => {
    await who();
    for (const tiles of [['..........', '..........', '..........', '....CC....', '..........', '..#.......'], ['..........', '.t........', '.#........', '..........', '..........', '..........'], Array(6).fill('..........')]) {
      play({ level: { version: 2, name: '穴', theme: 'cathedral', w: 10, h: 6, tiles, ents: [{ t: 'slime', x: 5, y: 2 }] }, from: 'editor' }); step(60);
      if (world()) { at(world(), 300, 900); step(90); world().player.damage(1e6, null); step(200); }
    }
  });
  await scene('穴・とげ・残機・ゲームオーバー（ルナティック）', async () => {
    await who(); save.data.diff = 'lunatic'; story('s3'); step(120); mash(8, 5);
    for (let k = 0; k < 8 && world(); k += 1) { const w = world(); w.player.inv = 0; if (k % 2) w.player.y = (w.level.h + 4) * 64; else w.player.damage(1e6, null); step(170); }
  });
  await scene('生き残り戦（ゴール・延長戦・終わり）', async () => {
    await who(); play({ level: L.survivalLevel(), from: 'survival', bgm: 'survival' }); step(60);
    for (let i = 0; i < 60 * 150 && world() && !(world().survival.menu && world().survival.goal); i += 1) { const w = world(); if (w.survival.menu) { step(60); tap('Enter', 5); continue; } w.player.inv = 9; if (i % 40 === 0 && !w.cleared) kill(w); step(); }
    step(120); tap('Enter', 200); if (world()) { world().player.inv = 0; world().player.damage(1e6, null); } step(200);
  });
  await scene('からくりの見本', async () => {
    await who(); play({ level: demoLevel(), from: 'editor' }); step(150);
    mash(18, 77, (w, i) => { w.player.inv = 9; if (i % 180 === 0) at(w, 200 + ((i / 180) * 900) % (w.level.w * 64 - 400), 200); });
  });
  await scene('縦に長い面と、広域マップ', async () => {
    await who(); play({ level: tallLevel({ boss: true }), from: 'editor' }); step(120); mash(8, 51, (w) => { w.player.inv = 9; });
    tap('Escape', 10); tap('Escape', 10); window.kd('ArrowDown'); step(60); window.ku('ArrowDown');
  });
  await scene('修行場・ドパモード・ポーズのメニュー', async () => {
    await who(); dopaOpt.on = true; play({ level: L.trainingLevel(), from: 'training' }); step(60); mash(10, 9); kill(world()); step(150);
    // ポーズの行を、上から1つずつ開いて閉じる（音量・ドパの内わけ・やり直しなど。抜ける行を選んだら、入り直す）
    debug.show(true);
    for (let row = 1; row < 10; row += 1) {
      dopaOpt.on = true;
      if (!world()) { play({ level: L.trainingLevel(), from: 'training' }); step(30); }
      if (!world().paused) tap('Escape', 4);
      for (let i = 0; i < row; i += 1) tap('ArrowDown', 1);
      tap('Enter', 6); if (world()?.paused) { tap('ArrowDown'); tap('Escape', 3); } if (world()?.paused) tap('Escape', 3);
    }
    dopaOpt.on = false; debug.show(false);
  });
  await scene('敵を全部たおすと終わる面', async () => {
    await who(); play({ level: { ...kit(false), ents: [{ t: 'start', x: 1, y: 12 }, { t: 'slime', x: 6, y: 12 }] }, from: 'editor' }); step(60); kill(world()); step(260);
  });
  await scene('うーぱ（第十九話）', async () => {
    await who(); await window.startSpecial(true, 30, 3);
    mash(50, 31, (w, i) => { talk(w, i); if (i % 300 === 0) { w.player.hp = w.player.maxHp; w.player.gauge = 300; } });
  });
  await scene('うーぱに勝つ（勝ったあとの掛け合いと、結果の画面まで）', async () => {
    await who(); await window.startSpecial(true, 30, 3);
    for (let i = 0; i < 2400 && world(); i += 1) {
      const w = world(), b = w.boss; talk(w, i); w.player.inv = 9; if (i % 200 === 199) w.talk.skipTalk();
      if (b && !b.awake && i % 120 === 0) at(w, b.x - 300, b.y);
      if (b?.awake && i % 60 === 30) { if (i % 120 === 30) b.veil = 2; else kill(w); }
      step();
    }
  });
  await scene('対バン（エリセ・ヴーガ）', async () => {
    await who(); await window.startSpecial(true, 30, 1); mash(20, 32, (w, i) => { talk(w, i); if (i % 300 === 0) w.player.hp = w.player.maxHp; });
  });
  await scene('対戦（夜桜はなび）', async () => {
    await who(); await window.startSpecial(true, 30, 2); mash(25, 33, (w, i) => { if (i % 300 === 0) w.player.hp = w.player.maxHp; });
    if (world()) { kill(world()); step(300); }
  });
  // メニューの画面。1つずつ開いて、矢印で動かし、決定と戻るを押す（絵の読みこみを待ってから書きとめる。待つ間は進めないので、早さではぶれない）
  const MENUS = ['home', 'select', 'storyinfo', 'chars', 'shop', 'coinshop', 'userlevels', 'medals', 'dex', 'challenge', 'tricks', 'gachabox', 'gachalist', 'history', 'credits', 'account', 'profile', 'rank', 'keys', 'pad'];
  for (const name of MENUS) await scene(`画面：${name}`, async () => {
    await who(); save.data.coins = 5000; app.go(name); step(2); await rest(); step(40);
    for (const k of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowRight']) tap(k, 8);
    tap('Enter', 40); for (const k of ['ArrowDown', 'ArrowRight', 'Enter', 'Escape', 'Escape']) tap(k, 20);
  });
  html = true; await menuScenes({ app, scene, step, tap, who, rest, until, put, errors, kit, sounds: () => count['音'] }); html = false;
  for (const btns of ['full', 'compact']) await scene(`タッチ：おけいことポーズ（${btns}）`, async () => {
    await who(); touchOpt.btns = btns; html = true; app.go('play', tutorialParams(app, { first: btns === 'full' })); step(60); mash(10, 61);
    tap('Escape', 10); tap('ArrowDown', 4); tap('Enter', 10); tap('ArrowDown'); tap('Escape', 4); tap('Escape', 10);
    if (world()) { world().tutorial.leave = btns === 'full' ? 'skip' : 'quit'; step(20); }
    html = false; story('s1'); step(120); mash(6, 62);
    // 操作の設定（タッチは、ポーズの中にまとまる）
    for (let row = 1; row < 4 && world(); row += 1) { if (!world().paused) tap('Escape', 4); for (let i = 0; i < row; i += 1) tap('ArrowDown', 1); tap('Enter', 8); tap('Escape', 4); if (world()?.paused) tap('Escape', 4); }
    touchOpt.btns = 'full';
  }, true);

  if (errors.length) { console.log(`エラー ${errors.length}件\n${[...new Set(errors)].slice(0, 3).join('\n')}`); process.exitCode = 1; }
  if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(results));
}
