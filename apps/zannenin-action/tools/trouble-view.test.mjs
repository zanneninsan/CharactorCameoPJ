// 遊んでいる途中のエラーの知らせと立て直し（README「遊んでいる途中のエラー」）の検査。表示なしの本物のブラウザ（Chrome か Edge）で、わざとエラーを起こす。
//   知らせ → タイトル → もう一度遊べる、記録が変わらない、報告の文、2度めの知らせ、画面を開けないとき、描く・入力がこわれたとき、パッド、スマホの幅
// 使い方：node --test tools/trouble-view.test.mjs（ブラウザが無ければ、飛ばして知らせる）　写し：node tools/trouble-view.test.mjs --shots フォルダ
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
const shots = process.argv.includes('--shots') ? path.resolve(process.argv[process.argv.indexOf('--shots') + 1]) : '';
if (shots) fs.mkdirSync(shots, { recursive: true });
let br = null, why = '';
try { br = await launch(); await br.close(); } catch (e) { if (!/見つからない/.test(e.message)) throw e; why = `飛ばした：${e.message}`; console.log(why); }
const port = await new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port: n } = s.address(); s.close(() => ok(n)); }); });
const server = br && spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port)], { stdio: 'ignore', windowsHide: true });
for (let i = 0; server && i < 100; i += 1) { try { await fetch(`http://localhost:${port}/version.json`); break; } catch { await nap(50); } }
after(() => { if (server) server.kill(); });

const open = []; // 途中で落ちても、終わりに閉じる（残すと、検査が終わらない）
after(() => Promise.all(open.map((b) => b.close())));
const NAME = 'まんぞくたろう';
async function game(w, h) {
  const touch = w < 1000, own = await launch(), p = await own.page(); // 同じブラウザに2枚開くと、後ろのページの描くコマが止まるので、組ごとに別に開く
  open.push(own);
  await p.to('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
  await p.to('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
  await p.open(`http://localhost:${port}/`, { 'zanact.tutorial.v1': '{"done":true,"how":"skip"}', 'zanact.save.v1': JSON.stringify({ lv: 3, coins: 100, cleared: { s1: true }, seals: { s1: 1 }, profile: { name: NAME } }) });
  await p.until("window.__app && window.__app.sceneName === 'title' && window.__app.heavyReady", 60000, '絵がそろわない');
  await p.ev(`Promise.all(['save', 'trouble-card', 'debug-menu', 'debug', 'input'].map((n) => import('/src/' + n + '.js'))).then(([s, c, m, d, i]) => {
    window.S = s.save; window.C = c.troubleCard; window.I = i.input; window.asked = 0; for (const k of ['prompt', 'alert', 'confirm']) window[k] = () => { window.asked += 1; return null; };
    window.play = () => { __app.go('play', m.storyParams('s1', () => __app.go('home'))); const w = __app.scene.world; w.entry?.skip?.(); }; // 話のはじめから
    const real = performance.now.bind(performance); window.skew = 0; performance.now = () => real() + skew; // 時計を進める（「立て直してすぐ」の間を、待たずに終わらせる）
    window.copied = null; window.deny = false; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => (window.deny ? Promise.reject(new Error('no')) : (window.copied = t, Promise.resolve())) }, configurable: true });
    window.kept = () => { const d = JSON.parse(localStorage.getItem('zanact.save.v1')); return { coins: d.coins, all: d }; }; })`);
  const g = {
    p,
    size: async (x, y) => { [w, h] = [x, y]; await p.to('Emulation.setDeviceMetricsOverride', { width: x, height: y, deviceScaleFactor: 1, mobile: touch }); await nap(200); },
    later: () => p.ev('skew += 61000; __app.trouble.reset(); deny = false; copied = null'),
    see: () => p.ev(`(() => { const c = C(), a = __app; return { card: c && c.id, at: c && c.at, buttons: c && c.buttons.map((b) => b.id).join(), text: c ? c.root.innerText : '', scene: a.sceneName, time: a.scene && a.scene.world ? a.scene.world.time : null, total: a.trouble.total, asked, left: document.querySelectorAll('#trouble').length }; })()`),
    card: async (id) => { await p.until(`C() && C().id === '${id}'`, 8000, `「${id}」の知らせが出ない`); await nap(800); }, // 出た直後の一押しは受けない
    start: async () => { await p.ev('play()'); await p.until('__app.scene.world.time > 0.3', 20000, '話が進まない'); },
    push: async (id) => { const [x, y] = await p.ev(`(() => { const r = C().buttons.find((b) => b.id === '${id}').el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); if (!touch) { await p.click(x, y); return; } await p.to('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await nap(50); await p.to('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(80); },
    shot: async (name) => { if (!shots) return; const { data } = await p.to('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(shots, name), Buffer.from(data, 'base64')); },
  };
  return g;
}

describe('エラーの知らせ', { concurrency: 2, skip: why || false }, () => {
  describe('PC：知らせと立て直し', { concurrency: 1 }, () => {
    let g; before(async () => { g = await game(1280, 720); });
test('PC：1回では出ない → 続くと出る → タイトルへ → もう一度遊べる。記録はそのまま、手に入れた分は残る', async () => {
  const { p } = g; await g.start();
  const was = (await p.ev('S.store(), kept()')).all;
  await p.ev('__app.trouble.fakes = 1'); await p.until('__app.trouble.total >= 1', 4000, '起こしたエラーが、集め口に入らない'); await nap(400);
  let s = await g.see(); assert.deepEqual([s.card, s.total], [null, 1], '1回だけのエラーで、知らせが出た'); const at = s.time; await nap(200); assert.ok((await g.see()).time > at, '1回だけのエラーで、止まった');

  await p.ev('S.data.coins += 7; S.store(); __app.trouble.fakes = 200'); await p.until('!!C()', 6000, '続くエラーで、知らせが出ない');
  await p.tap('Enter'); assert.equal((await g.see()).card, 'first', '出た直後の一押しで、選んでしまった'); await nap(800);
  s = await g.see(); assert.deepEqual([s.scene, s.buttons, s.at, s.asked], ['play', 'title,copy', 'title', 0]); assert.match(s.text, /うまく 動かなくなりました/); assert.match(s.text, /金貨・金の印・経験値は、持ち帰れます/); await nap(200); assert.equal((await g.see()).time, s.time, '知らせの後ろで、ゲームが進んでいる');
  await g.shot('trouble-pc.png');

  // 報告用の情報：要る物が入り、個人の物が入らない
  await p.tap('ArrowRight'); assert.equal((await g.see()).at, 'copy'); await p.tap('Enter'); await p.until("C().say === 'コピーしました。'", 3000, 'コピーできない');
  const text = await p.ev('copied'); for (const re of [/版：\d+\.\d+\.\d+/, /画面：play/, /ステージ：story s1/, /キャラ：zannenin/, /難しさ・演出：normal・ノーマル/, /端末：/, /画面の大きさ：1280×720/, /画面の順：.*play/, /\[play を進める\] Error: わざと起こしたエラー/, /trouble\.js:\d+/, /時刻：\d{4}-\d\d-\d\dT/]) assert.match(text, re);
  assert.ok(!text.includes(NAME) && !/localhost|https?:|@/.test(text), text); assert.ok(text.length < 1500, `長すぎる（${text.length}字）`);

  await p.tap('ArrowLeft'); await p.tap('Enter'); await p.until("!C() && __app.sceneName === 'title'", 4000, 'タイトルへ戻らない'); await nap(200);
  s = await g.see(); assert.deepEqual([s.scene, s.left], ['title', 0], '決めた Enter が、題名まで届いた');
  const kept = (await p.ev('kept()')).all; assert.equal(kept.coins, 107); for (const d of [was, kept]) { delete d.coins; delete d.time; delete d.by.zannenin.time; delete d.by.zannenin.coins; } assert.deepEqual({ ...kept, dex: 0 }, { ...was, dex: 0 }, '記録が変わった');
  // もう一度、ふつうに遊べて、ふつうに途中でやめた扱いになる
  await g.start(); await p.ev('S.data.coins += 5'); await nap(300); assert.equal((await g.see()).card, null); await p.ev("__app.go('home')"); assert.equal((await p.ev('kept()')).coins, 107);
  const out = await p.ev("performance.getEntriesByType('resource').map((r) => r.name).filter((n) => !n.startsWith(location.origin) && !/^(data|blob):/.test(n))"); assert.deepEqual(out, [], 'ゲームの外へ通信した');
  assert.ok(p.errors.every((e) => /わざと起こした/.test(e)), p.errors.join('\n'));
});

test('パッドで選べる。押しっぱなしは数えない', async () => {
  await g.later(); const { p } = g; await g.start();
  await p.ev("window.pad = { axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })), id: 'x', index: 0, connected: true }; navigator.getGamepads = () => [pad]");
  const hit = async (i) => { await p.ev(`pad.buttons[${i}].pressed = true`); await nap(80); await p.ev(`pad.buttons[${i}].pressed = false`); await nap(80); };
  await p.ev('pad.buttons[0].pressed = true; __app.trouble.fakes = 200'); await g.card('first'); assert.equal((await g.see()).card, 'first', '押しっぱなしの A で、決まった'); await p.ev('pad.buttons[0].pressed = false'); await nap(80);
  await hit(15); assert.equal((await g.see()).at, 'copy'); await hit(0); assert.equal(await p.ev('C().say'), 'コピーしました。'); await hit(14); await p.ev('pad.buttons[0].pressed = true'); await p.until("!C() && __app.sceneName === 'title'", 3000, 'A で戻らない'); await nap(300); assert.equal((await g.see()).scene, 'title', '押しっぱなしの A が、題名まで届いた');
});
  });
  describe('PC：こわれ方', { concurrency: 1 }, () => {
    let g; before(async () => { g = await game(1280, 720); });
test('画面を開けない・描けない・入力がこわれた・題名も開けない：どれも知らせが出て、押せる', async () => {
  const { p } = g, back = "__app.sceneName === 'title' && !C()";
  // 次の話を作る所で落ちる。1回で知らせる
  await p.ev("(() => { const c = __app.scenes.chars, was = c.enter; c.enter = () => { throw new Error('開けない'); }; setTimeout(() => { try { __app.go('chars'); } catch { /* 前と同じく、上へ投げる */ } c.enter = was; }, 0); })()");
  await g.card('first'); let s = await g.see(); assert.deepEqual([s.scene, s.total], ['chars', 1]); assert.match(s.text, /保存してある記録は、そのままです/); await g.push('title'); await p.until(back, 3000, '戻らない');
  // 描く所が、ずっとこわれている（戻ってすぐなので、2度めの知らせ。題名へも戻れる）
  await p.ev("(() => { const h = __app.scenes.home; window.d = h.draw; h.draw = () => { throw new Error('描けない'); }; __app.go('home'); })()"); await g.card('again'); s = await g.see(); assert.equal(s.buttons, 'reload,title,stay,copy'); await p.ev('__app.scenes.home.draw = d'); await g.push('title'); await p.until(back, 3000, '戻らない');
  // 入力を読む所がこわれている：毎コマの外側で落ちる。知らせのボタンは押せる
  await p.ev("__app.go('home'); window.st = I.step; I.step = () => { throw new Error('入力'); }"); await g.card('again');
  // こわれたまま題名へ戻ろうとすると、切りかえの途中（画面を開く前）で落ちる。知らせが消えたまま固まらず、出口が残る
  await p.ev('window.first = C()'); await g.push('title'); await p.until('C() && C() !== first', 3000, '切りかえの途中で落ちたら、知らせが消えたまま固まった'); await nap(800); assert.equal((await g.see()).buttons, 'reload,stay,copy');
  await p.ev('I.step = st'); await g.push('stay'); await nap(200); assert.equal((await g.see()).card, null);
  // 遊びの片づけの途中で落ちても、記録の控えが残らない（残ると、そのあとの保存が効かない）
  await g.start(); await p.ev("__app.scene.world.live = { destroy() { throw new Error('片づけ'); }, busy: false, update: () => false, draw() {} }; S.data.coins += 9; __app.go('home')"); assert.deepEqual(await p.ev('[S.data.coins, S.tripGain(), S.hold, !!__app.scenes.play.world]'), [100, null, false, false]);
  // 題名そのものが開けない：出口が残る
  await p.ev("window.te = __app.scenes.title.enter; __app.scenes.title.enter = () => { throw new Error('題名'); }; __app.trouble.stop('x', new Error('z'))"); await g.card('again'); await p.ev('window.first = C()'); await g.push('title'); await p.until('C() && C() !== first', 3000, '題名を開けないときに、知らせが出ない'); await nap(800); assert.match((await g.see()).buttons, /^reload,stay,copy$/); assert.equal((await g.see()).left, 1);
  await p.ev('__app.scenes.title.enter = te'); await g.push('stay');
});

test('立て直しても続くとき：2度めの知らせから、読みこみ直す・このまま続ける を選べる。共有のステージは、くり返さない', async () => {
  await g.later(); const { p } = g; await g.start(); await p.ev("history.replaceState(null, '', '#lv=abc'); __app.trouble.fakes = Infinity");
  await g.card('first'); await g.push('title'); await g.card('again'); let s = await g.see(); assert.deepEqual([s.scene, s.buttons], ['title', 'reload,stay,copy']); assert.equal(await p.ev('location.hash'), '');
  await p.ev('window.was = __app.trouble.total'); await g.push('stay'); await p.ev('__app.trouble.fakes = 90'); await p.until('__app.trouble.total >= was + 60', 8000, '続けたあと、動いていない'); assert.equal((await g.see()).card, null, '「このまま 続ける」のあとに、また出た');
  await p.ev('__app.trouble.fakes = 0; __app.trouble.stop("x", new Error("y"))'); await g.card('again'); await p.ev('window.old = true'); await g.push('reload'); await p.until("!window.old && window.__app && window.__app.sceneName === 'title'", 60000, '読みこみ直さない');
  assert.equal(await p.ev("JSON.parse(localStorage.getItem('zanact.save.v1')).coins"), 100);
});
  });
  describe('スマホ', { concurrency: 1 }, () => {
    let g; before(async () => { g = await game(360, 644); });
for (const [w, h] of [[360, 644], [640, 360], [844, 390]]) test(`タッチ ${w}×${h}：はみ出さない。コピーできない端末では、選べる文が出る`, async () => {
  const { p } = g; await g.size(w, h); await g.later(); await g.start(); await p.ev('S.data.coins += 7; deny = true; document.execCommand = () => false; __app.trouble.fakes = 200'); await g.card('first'); await g.shot(`trouble-${w}x${h}.png`);
  const fit = async (what) => { const r = await p.ev(`(() => { const v = document.querySelector('#trouble .ask-view'), box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }; return { wide: v.scrollWidth - v.clientWidth, tall: v.scrollHeight - v.clientHeight, parts: Object.fromEntries([['見出し', v.querySelector('h2')], ...C().buttons.map((b) => [b.label, b.el])].map(([k, e]) => [k, [...box(e), e.scrollWidth - e.clientWidth]])), size: parseFloat(getComputedStyle(v.querySelector('.ask-notes')).fontSize) }; })()`);
    assert.equal(r.wide, 0, `${what}：横へはみ出した`); assert.ok(r.size >= 14, `${what}：字が小さい（${r.size}px）`);
    for (const [k, [x0, y0, x1, y1, over]] of Object.entries(r.parts)) assert.ok(x0 >= 0 && x1 <= w && over <= 0 && (r.tall > 0 || (y0 >= 0 && y1 <= h)), `${what}：${k} が、はみ出した（${[x0, y0, x1, y1]}）`); return r; };
  assert.equal((await fit('はじめ')).tall, 0, '送らないと、ボタンが見えない');
  await g.push('copy'); await nap(100); const s = await p.ev("(() => { const t = C().text; return { say: C().say, open: !t.hidden, on: document.activeElement === t, all: t.selectionEnd - t.selectionStart === t.value.length, size: parseFloat(getComputedStyle(t).fontSize), pick: getComputedStyle(t).userSelect }; })()");
  assert.match(s.say, /コピーできませんでした/); assert.deepEqual([s.open, s.on, s.all, s.pick], [true, true, true, 'text']); assert.ok(s.size >= 16, 'iOS が拡大する'); await fit('コピーできないとき'); await g.shot(`trouble-${w}x${h}-text.png`);
  await p.ev("C().buttons[0].el.scrollIntoView({ block: 'nearest' })"); await g.push('title'); await p.until("!C() && __app.sceneName === 'title'", 3000, '指で戻れない'); assert.equal(await p.ev("getComputedStyle(document.getElementById('touch')).visibility"), 'visible', 'スティックとボタンが戻らない');
});
  });
});
