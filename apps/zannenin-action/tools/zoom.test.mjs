// 画面の拡大を防ぐ・戻す（src/zoom.js）の検査： node --test tools/zoom.test.mjs（README「画面の拡大を防ぐ・戻す」）
//   本物のブラウザの拡大は、ここでは起こせない。ブラウザの代用品で、止める出来事・待つ時間・合わせる式・元へ戻す事を見る
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const BASE = read('../index.html').match(/<meta name="viewport" content="([^"]*)"/)[1];
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.01, `${what}：${a}（${b} のはず）`);

let no = 0;
// 代用のページ。fix：viewport を書き直すと1倍へ戻るブラウザか。scale・x・y を変えて zoom() を呼ぶと、拡大された事になる
async function page({ coarse = true, fix = false, w = 844, h = 390, scale = 1, x = 0, y = 0 } = {}) {
  const hear = () => { const on = {}; return { on, add: (t, f, o) => { (on[t] ||= []).push({ f, o }); }, fire: (t, e = {}) => (on[t] || []).forEach((l) => l.f(e)) }; };
  const doc = hear(), view = hear(), timers = [], frames = [];
  const p = { metas: [], resized: 0, focus: 'BODY', doc, frames };
  const vv = p.vv = { scale, offsetLeft: x, offsetTop: y, addEventListener: view.add };
  let content = BASE;
  const meta = { get content() { return content; }, set content(v) { content = v; p.metas.push(v); if (fix) Object.assign(vv, { scale: 1, offsetLeft: 0, offsetTop: 0 }); } };
  p.meta = meta;
  const body = p.body = { style: { transform: '', transformOrigin: '' } };
  globalThis.document = { body, documentElement: { clientWidth: w, clientHeight: h }, querySelector: (q) => (/viewport/.test(q) ? meta : null), addEventListener: doc.add, get activeElement() { return { tagName: p.focus }; } };
  // 拡大されている間の innerWidth は、見えている範囲の大きさになる（そうならないブラウザもある）
  globalThis.window = { get innerWidth() { return w / vv.scale; }, get innerHeight() { return h / vv.scale; }, visualViewport: vv, matchMedia: (q) => ({ matches: /coarse/.test(q) && coarse }), dispatchEvent: (e) => { if (e.type === 'resize') p.resized++; } };
  globalThis.requestAnimationFrame = (f) => frames.push(f);
  const keep = [globalThis.setTimeout, globalThis.clearTimeout];
  p.time = (f) => { globalThis.setTimeout = (g, ms) => timers.push({ g, ms }); globalThis.clearTimeout = (n) => { if (n) timers[n - 1].g = null; }; try { return f(); } finally { [globalThis.setTimeout, globalThis.clearTimeout] = keep; } };
  // 待ちを1回ぶん進める（進めた待ちの長さを返す。無ければ 0）
  p.tick = () => p.time(() => { const t = timers.find((q) => q.g); if (!t) return 0; const g = t.g; t.g = null; g(); return t.ms; });
  p.flush = () => { for (let i = 0; i < 9 && p.tick(); i++) frames.splice(0).forEach((f) => f()); };
  p.zoom = (s, ox = 0, oy = 0, ev = 'resize') => { Object.assign(vv, { scale: s, offsetLeft: ox, offsetTop: oy }); p.time(() => view.fire(ev)); };
  p.blur = () => p.time(() => doc.fire('focusout'));
  p.mod = await import(`../src/zoom.js?${no++}`); // 中に覚えている値を、毎回はじめから
  p.time(() => p.mod.initZoom());
  return p;
}

test('拡大されていなければ、何も変えない', async () => {
  const p = await page();
  p.flush(); p.zoom(1); p.flush();
  assert.deepEqual(p.metas, []); assert.equal(p.body.style.transform, ''); assert.equal(p.resized, 0);
  assert.deepEqual(p.mod.viewSize(), { vw: 844, vh: 390 });
});

test('拡大されたら、まず viewport を書き直す。それで1倍へ戻れば、縮めない。書き直しは、元の指定へ戻す', async () => {
  const p = await page({ fix: true });
  p.zoom(1.4, 229, 99); p.flush();
  assert.equal(p.metas.length, 2);
  assert.notEqual(p.metas[0], BASE, '同じ文を入れても、書き直しにならない');
  assert.equal(p.meta.content, BASE);
  assert.equal(p.body.style.transform, '');
});

test('書き直しても戻らなければ、見えている範囲へ、ぜんぶを縮めて合わせる。1倍へ戻ったら、外す', async () => {
  const p = await page();
  p.zoom(1.4, 229, 99); p.flush();
  assert.equal(p.meta.content, BASE);
  const [, x, y, s] = /^translate\(([\d.]+)px, ([\d.]+)px\) scale\(([\d.]+)\)$/.exec(p.body.style.transform).map(Number);
  // 画面の左上と右下が、見えている範囲の左上と右下に来る
  near(x, 229, '左'); near(y, 99, '上'); near(x + 844 * s, 229 + 844 / 1.4, '右'); near(y + 390 * s, 99 + 390 / 1.4, '下');
  assert.equal(p.body.style.transformOrigin, '0 0');
  assert.equal(p.resized, 1, '置き場所を測り直していない');
  assert.deepEqual(p.mod.viewSize(), { vw: 844, vh: 390 }, '拡大されていない大きさで並べる');
  // 縮めたあとに測った部品の場所を、縮める前の px へ戻せるか
  const r = p.mod.rectOf({ getBoundingClientRect: () => ({ left: x + 700 * s, right: x + 800 * s, top: y + 300 * s, bottom: y + 350 * s, width: 100 * s, height: 50 * s }) });
  for (const [k, v] of Object.entries({ left: 700, right: 800, top: 300, bottom: 350, width: 100, height: 50 })) near(r[k], v, k);
  // 見えている範囲がずれたら、ついていく
  p.zoom(1.4, 100, 20, 'scroll'); p.flush();
  assert.match(p.body.style.transform, /^translate\(100px, 20px\)/);
  p.zoom(1); p.flush();
  assert.equal(p.body.style.transform, ''); assert.equal(p.body.style.transformOrigin, ''); assert.equal(p.resized, 3);
});

test('読み込みの間に拡大されていても、合わせる', async () => {
  const p = await page({ scale: 1.4, x: 50, y: 40 });
  p.flush();
  assert.match(p.body.style.transform, /^translate\(50px, 40px\)/);
});

test('指が動いている間は待つ。文字を打っている間は触らず、終わってから合わせる', async () => {
  const p = await page();
  p.zoom(1.1); p.zoom(1.2); p.zoom(1.4);
  assert.deepEqual(p.metas, [], '拡大の途中で動いた');
  p.focus = 'INPUT'; p.flush();
  assert.deepEqual(p.metas, []); assert.equal(p.body.style.transform, '');
  p.focus = 'BODY'; p.blur(); p.flush();
  assert.match(p.body.style.transform, /scale\(0\.714/);
});

test('止めるのは、拡大のしぐさだけ。指1本の送りと、押す・離すは止めない', async () => {
  const p = await page();
  const hit = (type, e = {}) => { let n = 0; p.doc.fire(type, { cancelable: true, preventDefault: () => n++, ...e }); return n; };
  assert.equal(hit('gesturestart'), 1); assert.equal(hit('gesturechange'), 1);
  assert.equal(hit('touchmove', { touches: [1, 2] }), 1);
  assert.equal(hit('touchmove', { touches: [1] }), 0);
  for (const t of ['gesturestart', 'gesturechange', 'touchmove']) assert.equal(p.doc.on[t][0].o.passive, false, `${t}：passive だと、止められない`);
  for (const t of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'pointermove', 'click']) assert.ok(!p.doc.on[t], t);
});

test('PC では、何もしない', async () => {
  const p = await page({ coarse: false, scale: 1.5 });
  p.flush();
  assert.deepEqual(Object.keys(p.doc.on), []); assert.deepEqual(p.metas, []); assert.equal(p.body.style.transform, '');
});

// iOS の Safari は、中を送れる部品の touch-action を「自動」へ戻す。書いていない部品の上だけ、指で拡大できてしまう
test('中を送れる部品は、どれも touch-action を書いてある。読み込み画面の間も、拡大させない', () => {
  const css = ['../css/game.css', '../css/editor.css'].map(read).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].split(',').map((s) => s.trim()), body: m[2] }));
  const last = (s) => s.split(/\s+/).pop();
  const safe = new Set(rules.filter((r) => /touch-action:\s*(none|pan-x pan-y|pan-[xy])\s*(;|$)/.test(r.body)).flatMap((r) => r.sel.map(last)));
  const roll = [...new Set(rules.filter((r) => /overflow(-[xy])?:[^;]*(auto|scroll)/.test(r.body)).flatMap((r) => r.sel.map(last)))];
  assert.ok(roll.length >= 5, `送れる部品が見つからない：${roll}`);
  assert.deepEqual(roll.filter((s) => !safe.has(s)), [], 'css/game.css の touch-action の行に足す');
  assert.ok(safe.has('textarea'));
  for (const r of rules) assert.ok(!/touch-action:\s*(auto|manipulation|[^;]*pinch-zoom)/.test(r.body), r.sel.join());
  assert.match(read('../index.html').match(/<style>([\s\S]*?)<\/style>/)[1], /^\s*html\{[^}]*touch-action:none/);
});

test('ゲーム本体が、読み込みのときに始めて、画面の大きさを拡大に左右されずに測る', () => {
  const main = read('../src/main.js');
  assert.match(main, /^initZoom\(\);/m);
  assert.match(main, /function resize\(\) \{\n\s*const \{ vw, vh \} = viewSize\(\);/);
});
