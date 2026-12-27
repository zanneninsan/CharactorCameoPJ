// 読み込み画面の検査： node --test tools/loading.test.mjs（README「読み込み画面」）
//   大きさの上限・外のファイルを読まない・動かす物の決まり・置く順番・棒の進み・置き場所・しまい方。見た目は tools/loading-look.mjs で撮って見る
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { stampIndex } from './make-site.mjs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = read('../index.html'), main = read('../src/main.js');
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const mark = html.match(/<div id="load"[\s\S]*?(?=\n\s*<script>)/)[0];
const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('window.__load'));

test('軽い：見た目と線の絵は、合わせて gzip で 3KB まで。外のファイルを読まない', () => {
  const size = zlib.gzipSync(css + mark, { level: 9 }).length;
  assert.ok(size <= 3072, `${size} バイト`);
  for (const s of [css, mark]) assert.ok(!/@import|@font-face|url\((?!#)|\bsrc=|href="(?!#)|data:/i.test(s));
});

test('動かすのは transform と opacity（と stroke-dashoffset）だけ。ぼかしと影は使わない。動きをへらす設定で止まる', () => {
  assert.ok(!/filter|blur|box-shadow|text-shadow/.test(css));
  const ok = /^(transform|opacity|stroke-dashoffset)$/;
  for (const [, body] of css.matchAll(/@keyframes [\w-]+\{((?:[^{}]*\{[^{}]*\})*)\}/g)) for (const [, rule] of body.matchAll(/\{([^{}]*)\}/g)) for (const d of rule.split(';').filter(Boolean)) assert.match(d.split(':')[0].trim(), ok, d);
  for (const [, v] of css.matchAll(/transition:([^;}]*)/g)) for (const t of v.replace(/\([^()]*\)/g, '').split(',')) assert.match(t.trim().split(' ')[0], /^(transform|opacity|stroke-dashoffset|none)$/, v);
  assert.match(css, /prefers-reduced-motion:reduce\)\{#load \*\{animation:none!important/);
});

test('見張り → 読み込み画面 → CSS → ゲーム本体 の順。公開用に組んでも同じ', () => {
  for (const h of [html, stampIndex(html, 'abcdef0123')]) {
    const at = ['window.__boot = {', '<style>', '<div id="load"', 'window.__load = {', '<link rel="stylesheet"', '<div id="stage"', '<script type="module"'].map((s) => h.indexOf(s));
    assert.ok(at.every((v, i) => v > 0 && (!i || v > at[i - 1])), String(at));
  }
});

// 箱が body の書体（css/game.css）を受け継ぐと、字が無くても、書体のファイルを先に落とし始めて、本体が動きだすのが遅れる（4G 相当で1.7秒）
test('箱の書体は、端末の物に決めてある', () => {
  assert.match(css, /#load\{[^}]*font:0\/0 serif/);
});

// 読み込み画面のスクリプトだけを、代用品のページで動かす
function page({ w = 1280, h = 720, coarse = false, reduced = false } = {}) {
  const on = {}, timers = [], p = { timers, watch: null };
  const home = { firstChild: null, removeChild() { el.parentNode = null; }, insertBefore(x) { x.parentNode = home; } };
  const lit = [{ style: {} }, { style: {} }, { style: {} }];
  p.k = () => { const [a, b] = [lit[1], lit[2]].map((x) => (x.style.transform ? Number(/\((-?[\d.e-]+)%/.exec(x.style.transform)[1]) : null)); if (a === null) return 0; assert.ok(Math.abs(a + b) < 1e-9); return Math.round((1 - a / 100) * 1e6) / 1e6; }; // 灯りの高さから読んだ進み
  const el = p.el = { className: '', querySelectorAll: () => lit, parentNode: home, firstChild: { appendChild(x) { p.say = x; } }, style: {} };
  const win = p.win = { innerWidth: w, innerHeight: h, document: { getElementById: () => el, createElement: () => ({}) }, setTimeout: (f, ms) => timers.push({ f, ms }), clearTimeout: (n) => { if (n) timers[n - 1].f = () => {}; }, addEventListener: (t, f) => { on[t] = f; }, matchMedia: (q) => ({ matches: /coarse/.test(q) ? coarse : reduced }),
    PerformanceObserver: class { constructor(f) { p.watch = (names) => f({ getEntries: () => names.map((name) => ({ name })) }); } observe() {} disconnect() {} } };
  win.window = win; vm.runInNewContext(code, win); p.resize = () => on.resize();
  return p;
}

test('棒は、届いた数だけ進み、戻らない。ゲーム本体のファイルの数は、実の数と合っている', () => {
  const p = page(), L = p.win.__load, k = p.k;
  p.watch(['http://x/css/game.css', 'http://x/version.json']); assert.equal(k(), 0);
  p.watch(['http://x/src/main.js', 'http://x/src-0123456789/vanilla/a.js?x']); const a = k(); assert.ok(a > 0 && a < L.HEAD);
  p.watch(Array.from({ length: 500 }, (_, i) => `http://x/src/${i}.js`)); assert.equal(k(), L.HEAD); // 数えすぎても、受け持ちを超えない
  L.set(0.6); L.set(0.4); assert.equal(k(), 0.6); L.set(3); assert.equal(k(), 1);
  const seen = new Set(), base = new URL('../src/main.js', import.meta.url);
  (function go(u) { if (seen.has(u.href)) return; seen.add(u.href); for (const m of fs.readFileSync(u, 'utf8').matchAll(/^\s*(?:import|export)\b[^;]*?from\s*'(\.[^']+)'|^import\s*'(\.[^']+)'/gm)) go(new URL(m[1] || m[2], u)); }(base));
  const n = Number(/MODULES = (\d+)/.exec(code)[1]);
  assert.ok(Math.abs(n - seen.size) <= seen.size * 0.15, `index.html の MODULES（${n}）を、いまの数（${seen.size}）に直す`);
});

test('置き場所は、ゲーム画面（main.js の resize）と同じ。向きや大きさが変わってもずれない', () => {
  const src = main.match(/function resize\(\) \{[\s\S]*?\n\}/)[0];
  for (const [w, h, coarse] of [[1280, 720], [640, 360], [1920, 1080], [1366, 657], [900, 1000], [667, 375, true], [844, 390, true], [390, 844, true], [360, 644, true], [768, 1024, true], [375, 440, true]]) {
    const stage = { style: {} }, canvas = { style: {}, width: 0, height: 0 };
    const win = { innerWidth: w, innerHeight: h, devicePixelRatio: 1, matchMedia: () => ({ matches: !!coarse }) }; win.window = win;
    vm.runInNewContext(`${src}\nresize();`, Object.assign(win, { W: 1280, H: 720, PAD_W: 200, BTNS_W: 220, BTNS_H: 220, viewSize: () => ({ vw: w, vh: h }), app: {}, ui: { style: {} }, stage, canvas, document: { getElementById: () => null } }));
    const p = page({ coarse }); p.win.innerWidth = w; p.win.innerHeight = h; p.resize();
    const [x, y, s] = p.el.style.transform.match(/-?[\d.]+/g).map(Number);
    assert.deepEqual([`${x}px`, `${y}px`, `${Math.round(s * 1280)}px`], [stage.style.left, stage.style.top, canvas.style.width], `${w}×${h}`);
  }
});

test('しまい方：CSS の動きに頼らず、時間で外す。次の画面を描いてからしまい、描くコマが来なくても外れる', () => {
  const p = page(), L = p.win.__load;
  L.off(true); assert.match(p.el.className, / off fly/); assert.ok(p.el.parentNode);
  L.off(); assert.equal(p.timers.length, 1); assert.ok(p.timers[0].ms <= 600); p.timers[0].f(); assert.equal(p.el.parentNode, null);
  const q = page({ reduced: true }); q.win.__load.off(true); assert.match(q.el.className, / off$/);
  const frame = main.match(/function frame\(now\) \{[\s\S]*?\n\}/)[0];
  assert.ok(frame.indexOf('app.scene.draw(g)') > 0 && frame.indexOf('app.scene.draw(g)') < frame.indexOf('shade()')); assert.match(main, /setTimeout\(shade, \d+\)/);
});

test('題名のあとの待ちの画面でも、同じ絵を出し直せる。進みは 0 から。しまう途中でも、消えない', () => {
  const p = page(), L = p.win.__load, k = p.k;
  L.set(1); L.off(true); L.show(0.2, 'あ'); assert.equal(p.el.className, 'on'); assert.equal(p.say.textContent, 'あ'); assert.equal(k(), 0.2);
  for (const t of p.timers) t.f(); assert.ok(p.el.parentNode); // 前の「外す」が残っていて、消してしまわない
  L.show(0.5, 'あ'); assert.equal(k(), 0.5); L.off(); p.timers.at(-1).f(); assert.equal(p.el.parentNode, null);
  L.show(0.1, 'あ'); assert.ok(p.el.parentNode); assert.equal(k(), 0.1);
  // 出すのは、待ちの画面だけ。読めない絵があって聞くとき（menu）は、しまう
  const src = main.match(/function shade\(\) \{[\s\S]*?\n\}/)[0], log = [];
  const run = (sceneName, menu, logo) => vm.runInNewContext(`${src}\nshade();`, { app: { sceneName, scene: { menu, say: 'い' } }, assets: { restK: 0.3, img: () => logo }, load: { show: (...a) => log.push(['show', ...a]), off: (...a) => log.push(['off', ...a]) } });
  run('wait', null); run('wait', {}); run('title', null, {}); run('title', null, null); run('home', {});
  assert.deepEqual(log, [['show', 0.3, 'い'], ['off', false], ['off', true], ['off', false], ['off', false]]);
});
