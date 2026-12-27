// 読み込みの失敗の検査： node --test tools/boot.test.mjs
//   index.html の頭の見張り（モジュール・CSS が読めないとき）、src/retry.js のやり直し、待ちの画面（tools/boot-play.mjs を画面なしのゲームで回す）
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { retry, fetchJson } from '../src/retry.js';
import { stampIndex } from './make-site.mjs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('window.__boot'));
const settle = async () => { for (let i = 0; i < 20; i += 1) await null; };

// 見張りだけを、代用品のページで動かす。store：タブの間だけ残る記憶（読み直しをまたいで渡す）
function page({ store = new Map(), online = true, noStore = false } = {}) {
  const timers = [], on = {}, docOn = {}, p = { store, online, reloads: 0, timers, applied: null };
  const make = (tag) => ({ tagName: tag.toUpperCase(), style: {}, kids: [], attrs: {}, textContent: '', setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, focus() { p.focus = this; },
    appendChild(c) { this.kids.push(c); c.parentNode = this; }, removeChild(c) { this.kids = this.kids.filter((x) => x !== c); c.parentNode = null; }, replaceChild(n) { p.swapped = n; n.parentNode = this; } });
  const root = make('html');
  const w = {
    document: { documentElement: root, createElement: make, addEventListener: (t, f) => { docOn[t] = f; } },
    sessionStorage: { getItem: (k) => { if (noStore) throw new Error('no'); return store.has(k) ? store.get(k) : null; }, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    location: { pathname: '/', reload() { p.reloads += 1; } }, Event: class { constructor(t) { this.type = t; } }, Date, Promise,
    setTimeout: (f, ms) => { timers.push({ f, ms }); }, addEventListener: (t, f) => { on[t] = f; }, dispatchEvent() {},
    fetch: async () => { if (!p.online) throw new Error('offline'); return { ok: true }; },
  };
  w.window = w; vm.runInNewContext(code, w);
  p.w = w; p.box = () => root.kids[0] || null;
  p.text = () => (p.box() ? p.box().kids.map((k) => (k.style.display === 'none' ? '' : k.textContent)).join('|') : '');
  p.button = () => p.box().kids[2];
  p.moduleFails = () => on.error({ target: { tagName: 'SCRIPT', type: 'module' } });
  p.moduleRan = () => docOn.load({ target: { tagName: 'SCRIPT', type: 'module' } });
  p.cssFails = (href) => { const l = make('link'); l.rel = 'stylesheet'; l.attrs.href = href; l.parentNode = root; on.error({ target: l }); return l; };
  p.run = async (max = 10000) => { const list = timers.splice(0).filter((t) => t.ms <= max || (timers.push(t), false)); for (const t of list) t.f(); await settle(); return list.map((t) => t.ms); };
  return p;
}

test('モジュールが読めないと、2回まで自動で読み直し、だめなら文と「もう一度」を出す', async () => {
  const store = new Map();
  for (const n of [1, 2]) {
    const p = page({ store }); p.moduleFails();
    assert.match(p.text(), /^読みこみなおしています\|/); assert.equal(p.reloads, 0);
    await p.run(); assert.equal(p.reloads, 1, `${n}回目`);
  }
  const p = page({ store }); p.moduleFails();
  assert.match(p.text(), /^読みこみに 失敗しました\|.*もう一度.*\|もう一度$/s); assert.equal(p.focus, p.button());
  await p.run(); assert.equal(p.reloads, 0); // 押すまでは、読み直さない
  p.button().onclick(); await settle(); assert.equal(p.reloads, 1);
  // 押したら、また自動で2回ためせる
  const q = page({ store }); q.moduleFails(); assert.match(q.text(), /^読みこみなおしています/);
});

test('題名まで来たら、回数を忘れる。プログラムが動いただけでは忘れない（途中で止まるたびに、いつまでも読み直さない）', async () => {
  const store = new Map();
  const a = page({ store }); a.moduleFails(); await a.run();
  const b = page({ store }); b.w.__boot.ok(); b.moduleRan(); assert.equal(b.text(), ''); assert.equal(store.size, 1);
  b.w.__boot.fail('start'); await b.run();
  const c = page({ store }); c.w.__boot.ok(); c.w.__boot.fail('start'); assert.match(c.text(), /^ゲームを はじめられませんでした/);
  const d = page({ store }); d.w.__boot.ok(); d.w.__boot.done(); assert.equal(store.size, 0); assert.equal(d.text(), '');
});

test('読めたのに動かないとき（中身の食いちがいなど）も、受ける', () => {
  const p = page(); p.moduleRan(); assert.match(p.text(), /^読みこみなおしています/);
});

test('つながらない間は、ページを読み直さない（ブラウザの「開けません」にしない）', async () => {
  const p = page({ online: false }); p.moduleFails();
  await p.run(); await p.run(); assert.equal(p.reloads, 0); assert.match(p.text(), /^読みこみに 失敗しました/);
  p.button().onclick(); await settle();
  assert.equal(p.reloads, 0); assert.match(p.text(), /いまは つながりません/); assert.equal(p.button().disabled, false);
  p.online = true; p.button().onclick(); await settle(); assert.equal(p.reloads, 1);
});

test('回数を覚えられない端末では、自動で読み直さない（くり返しを止められないため）', async () => {
  const p = page({ noStore: true }); p.moduleFails(); assert.match(p.text(), /^読みこみに 失敗しました/);
  p.button().onclick(); await settle(); assert.equal(p.reloads, 1);
});

test('新しい版が出ていれば、読み直しは、そちらへ', async () => {
  const p = page(); let to = null; p.w.__za = { latest: { build: 'abc' }, apply: (j) => { to = j; } };
  p.moduleFails(); await p.run(); assert.equal(to.build, 'abc'); assert.equal(p.reloads, 0);
});

test('CSS は、その場で3回やり直す。ゲームの CSS がだめなら文を出し、工房の CSS は無しで進む', async () => {
  const p = page(); let ready = false;
  p.cssFails('css/game.css?v=1'); p.w.__boot.css().then(() => { ready = true; });
  await p.run(); assert.match(p.swapped.href, /^css\/game\.css\?v=1&r=\d+$/); assert.equal(ready, false);
  p.swapped.onload(); await settle(); assert.equal(ready, true); assert.equal(p.text(), '');
  for (const [href, want] of [['css/game.css', /^読みこみに 失敗しました/], ['css/editor.css', /^$/]]) {
    const q = page(); q.cssFails(href);
    for (let i = 0; i < 3; i += 1) { await q.run(); q.cssFails(q.swapped.getAttribute('data-src')); }
    assert.match(q.text(), want); assert.equal(q.reloads, 0);
  }
});

test('なかなか始まらないときは文を出し、始まったら消す', async () => {
  const p = page(); await p.run(30000); assert.match(p.text(), /^読みこみに 時間がかかっています\|.*\|もう一度$/s);
  p.w.__boot.ok(); assert.equal(p.text(), '');
  const q = page(); q.w.__boot.ok(); await q.run(30000); assert.equal(q.text(), '');
});

test('見張りは CSS より前にあり、公開用に組んでも残る。ブラウザのダイアログは使わない', () => {
  for (const h of [html, stampIndex(html, 'abcdef0123')]) { const i = h.indexOf('window.__boot = {'); assert.ok(i > 0 && i < h.indexOf('<link rel="stylesheet"')); }
  assert.ok(!/\b(alert|confirm|prompt)\s*\(/.test(code));
  const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /boot\.ok\(\)/); assert.match(main, /boot\.done\(\)/); assert.match(main, /boot\.fail\('start'\)/);
});

test('retry：読めるまで、毎回ちがうアドレスで読む。読めたらやめ、だめなら null', async (t) => {
  const seen = [];
  assert.equal(await retry(async (u) => { seen.push(u); return seen.length === 3 ? 'ok' : null; }, 'a.png?v=1', [1, 1, 1]), 'ok');
  assert.equal(seen[0], 'a.png?v=1'); assert.equal(new Set(seen).size, 3); assert.match(seen[1], /^a\.png\?v=1&r=\d+$/);
  let n = 0; assert.equal(await retry(async () => { n += 1; throw new Error('x'); }, 'b', [1, 1]), null); assert.equal(n, 3);
  const res = [{ ok: false }, { ok: true, json: async () => { throw new Error('こわれている'); } }, { ok: true, json: async () => ({ a: 1 }) }];
  t.mock.method(globalThis, 'fetch', async () => res.shift());
  assert.deepEqual(await fetchJson('c.json', [1, 1]), { a: 1 });
});

const game = (fail, file, ...more) => new Promise((done) => { execFile(process.execPath, ['tools/headless-duel.mjs', '--fail', fail, '--run', file, ...more], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }, (e, a, b) => done(e ? `${a}\n${b}` : a)); });
const play = (...more) => game('\\.(png|jpg|webp)$', 'tools/boot-play.mjs', ...more);
test('画面：絵が読めないとき、待ちの画面が聞く。欠けたまま進んでも、どの場面も止まらない', async () => {
  const [a, b] = await Promise.all([play(), play('--skip')]);
  assert.equal((a.match(/^ok /gm) || []).length, 3, a);
  assert.equal((b.match(/^ok /gm) || []).length, 6, b);
});
test('画面：選んでいるキャラの絵だけが読めないとき、だまって残念院さんにせず、かえて進むかを聞く。動く人と記録の付く人が、いつも同じ', async () => {
  const a = await game('hanabi/p-attack', 'tools/art-play.mjs');
  assert.equal((a.match(/^ok /gm) || []).length, 8, a);
});
