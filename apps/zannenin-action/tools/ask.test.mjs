// 文字を打つ札（src/dialog.js の askText）の検査：表示なしの本物のブラウザ（Chrome か Edge）で、プロフィールの名前と、自作ステージの貼り付けを通す。
// 使い方：node --test tools/ask.test.mjs（ブラウザが無ければ、飛ばして知らせる）
// 見ない物：本物の IME とソフトキーボード（変換の出来事と、見えている範囲の代用品を流す）、iPhone・Android の実機。画面の写しは node tools/rank-look.mjs --only ask,askbad,askempty,askshare
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
let br = null, why = '';
try { br = await launch(); } catch (e) { if (!/見つからない/.test(e.message)) throw e; why = `飛ばした：${e.message}`; console.log(why); }
const port = await new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port: n } = s.address(); s.close(() => ok(n)); }); });
const server = br && spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port)], { stdio: 'ignore', windowsHide: true });
for (let i = 0; server && i < 100; i += 1) { try { await fetch(`http://localhost:${port}/version.json`); break; } catch { await nap(50); } } // 配りはじめるまで待つ
test.after(async () => { if (br) await br.close(); if (server) server.kill(); });

async function game(w, h) {
  const touch = w < 1000, p = await br.page();
  await p.to('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
  await p.to('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
  await p.open(`http://localhost:${port}/`, { 'zanact.tutorial.v1': '{"done":true,"how":"skip"}' });
  await p.until("window.__app && window.__app.sceneName === 'title' && window.__app.heavyReady", 60000, '絵がそろわない');
  await p.until("getComputedStyle(document.getElementById('touch')).visibility === 'visible'", 10000, '読み込み画面がしまわれない'); // 出ている間は、#touch も隠れている（index.html）
  await p.ev(`Promise.all([import('/src/dialog.js'), import('/src/save.js')]).then(([d, s]) => { window.D = d; window.S = s.save; window.asked = 0; for (const k of ['prompt', 'alert', 'confirm']) window[k] = () => { window.asked += 1; return null; }; })`);
  // 本物のキー。text：入力欄に入る字。vk 229：変換の途中のキー
  const VK = { Enter: 13, Escape: 27, Tab: 9, Space: 32, ArrowRight: 39, ArrowDown: 40, KeyZ: 90, KeyX: 88 };
  const key = (type, code, { text = '', vk = VK[code], repeat = false } = {}) => p.to('Input.dispatchKeyEvent', { type, code, key: text || code, text, windowsVirtualKeyCode: vk, autoRepeat: repeat });
  const hit = async (code, o) => { await key(o?.text ? 'keyDown' : 'rawKeyDown', code, o); await key('keyUp', code); await nap(40); };
  const press = async (x, y) => {
    if (!touch) { await p.click(x, y); await nap(60); return; }
    await p.to('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await nap(60);
    await p.to('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(60);
  };
  const g = {
    p, key, hit, press,
    // いまのようす。moved：ゲームの側で「押している」になっている動作
    see: () => p.ev(`(() => { const c = D.askCard(), a = __app; return { open: !!c, value: c && c.field.value, num: c && c.num, error: c && c.error, focus: !!c && document.activeElement === c.field, scene: a.sceneName, on: a.scene.focus, msg: a.scene.msg, row: __menu.index,
      moved: Object.keys(a.input.now).filter((k) => a.input.now[k]).join(), name: S.data.profile.name, asked, left: document.querySelectorAll('#ask').length }; })()`),
    // 札の部品・メニューの行を、本物の指かマウスで押す
    tap: async (part) => { const r = await p.ev(`(() => { const r = D.askCard()['${part}'].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await press(...r); },
    row: async (label) => { const r = await p.ev(`(() => { const m = __menu, i = m.items.findIndex((x) => x.label.startsWith('${label}')), c = __app.canvas.getBoundingClientRect(), k = c.width / 1280; return [c.x + (m.x + 60) * k, c.y + (m.y + (i + 0.4) * m.lineH) * k]; })()`); await press(...r); await p.until('!!D.askCard()', 4000, `「${label}」を押しても、札が出ない`); },
    go: async (scene) => { await p.ev(`__app.go('${scene}')`); await nap(80); },
    type: (text) => p.to('Input.insertText', { text }),
    clear: () => p.ev(`(() => { const f = D.askCard().field; f.value = ''; f.dispatchEvent(new Event('input')); })()`),
    shut: () => p.until('!D.askCard()', 2000, '札が閉じない'),
  };
  return g;
}

test('PC：開く・打つ・直させる・やめる・決める。打っている間、後ろは動かない', { skip: why || false }, async () => {
  const g = await game(1280, 720), { p } = g;
  await g.go('profile'); await g.row('名前を決める');
  let s = await g.see(); assert.deepEqual([s.asked, s.focus, s.num, s.value], [0, true, '0/10', ''], 'ブラウザの窓が出た、または入力欄に入っていない');

  // ゲームで使うキーが、字になり、後ろの画面を動かさない
  for (const [code, text] of [['KeyZ', 'z'], ['KeyX', 'x'], ['Space', ' ']]) { await g.key('keyDown', code, { text }); await nap(50); assert.equal((await g.see()).moved, '', `${code} が、ゲームへ届いた`); await g.key('keyUp', code); }
  for (const code of ['ArrowDown', 'ArrowRight']) { await g.key('rawKeyDown', code); await nap(50); assert.equal((await g.see()).moved, ''); await g.key('keyUp', code); }
  s = await g.see(); assert.deepEqual([s.value, s.num, s.scene, s.on, s.row], ['zx ', '2/10', 'profile', 'menu', 0]);
  // パッド・タッチの部品・マウスの動作も届かない
  const ghost = await p.ev(`(async () => { const real = navigator.getGamepads; navigator.getGamepads = () => [{ axes: [0, 1], buttons: Array.from({ length: 16 }, () => ({ pressed: true })) }]; __app.input._touchLatch.add('cancel'); await new Promise((r) => setTimeout(r, 80)); const v = Object.values(__app.input.now).some(Boolean); navigator.getGamepads = real; return v; })()`);
  assert.equal(ghost, false); assert.equal((await g.see()).open, true);

  // 日本語の変換：途中は数えず、Enter でも Esc でも閉じない
  await g.clear(); await p.to('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 });
  s = await g.see(); assert.deepEqual([s.value, s.num], ['にほん', '0/10'], '変換の途中で数えた');
  await g.key('rawKeyDown', 'Enter'); await g.key('keyUp', 'Enter'); await g.key('rawKeyDown', 'Escape'); await g.key('keyUp', 'Escape'); assert.equal((await g.see()).open, true, '変換の途中の Enter か Esc で、閉じた');
  await g.type('日本'); s = await g.see(); assert.deepEqual([s.value, s.num], ['日本', '2/10']);
  await g.key('rawKeyDown', 'Enter', { vk: 229 }); await g.key('keyUp', 'Enter'); assert.equal((await g.see()).open, true, '変換を決める Enter（229。Safari は、変換が終わったあとに届く）で、閉じた');

  // 長すぎる・使えない言葉：閉じずに、わけを出す。直しはじめたら消える
  await g.clear(); await g.type('あいうえおかきくけこさ'); assert.equal((await g.see()).num, '11/10'); await g.hit('Enter');
  s = await g.see(); assert.deepEqual([s.open, s.focus, s.value, s.name], [true, true, 'あいうえおかきくけこさ', '']); assert.match(s.error, /10文字まで（いま 11文字）/);
  await g.type('し'); assert.equal((await g.see()).error, ''); await g.clear(); await g.type('運営'); await g.tap('ok'); s = await g.see(); assert.ok(s.open); assert.match(s.error, /使えない/);
  // 札の外を押しても、閉じない・入力欄から外れない。Tab は札の中だけを回る
  await g.press(40, 700); s = await g.see(); assert.deepEqual([s.open, s.focus, s.scene], [true, true, 'profile']);
  const at = []; for (let i = 0; i < 3; i += 1) { await g.hit('Tab'); at.push(await p.ev("document.activeElement.className")); } assert.deepEqual(at, ['ask-no', 'ask-ok', 'ask-field']);
  // Esc：札だけが閉じる（後ろの画面は、戻らない）
  await g.key('rawKeyDown', 'Escape'); await nap(80); for (let i = 0; i < 3; i += 1) { await g.key('rawKeyDown', 'Escape', { repeat: true }); await nap(30); } await g.key('keyUp', 'Escape');
  s = await g.see(); assert.deepEqual([s.open, s.left, s.scene, s.name, s.asked], [false, 0, 'profile', '', 0], 'Esc が、後ろの画面まで届いた');

  // 押しっぱなし：開いた Enter・決めた Enter を押しつづけても、つぎの物にならない
  const hold = async () => { for (let i = 0; i < 4; i += 1) { await g.key('rawKeyDown', 'Enter', { repeat: true }); await nap(40); } };
  await g.key('rawKeyDown', 'Enter'); await p.until('!!D.askCard()', 4000, 'Enter で開かない'); await hold(); assert.equal((await g.see()).open, true, '開いた Enter の押しっぱなしで、決まった'); await g.key('keyUp', 'Enter');
  await g.type(' たろう '); await g.key('rawKeyDown', 'Enter'); await g.shut(); await hold(); await nap(100); await g.key('keyUp', 'Enter');
  s = await g.see(); assert.deepEqual([s.open, s.name, s.msg], [false, 'たろう', '名前を「たろう」にした'], '決めた Enter の押しっぱなしで、また開いた');
  await g.hit('ArrowRight'); assert.equal((await g.see()).on, 'icons', '閉じたあと、キーが効かない');

  // 空で決めると、名前なし。画面が変わったら、札も閉じる
  await g.go('profile'); await g.row('名前を変える'); assert.equal((await g.see()).value, 'たろう'); await g.clear(); await g.tap('ok'); await g.shut(); await nap(50); s = await g.see(); assert.deepEqual([s.name, s.msg], ['', '名前を消した']);
  await g.row('名前を決める'); await g.go('home'); s = await g.see(); assert.deepEqual([s.open, s.left], [false, 0]);

  // 自作ステージの貼り付け。空は閉じずに知らせ、読めない文字は、今までどおり下に知らせる
  await g.go('userlevels'); await g.row('共有コードを'); assert.equal((await g.see()).num, ''); await g.tap('ok'); assert.match((await g.see()).error, /まだ何も/); await g.type('こわれた文字'); await g.tap('ok'); await g.shut(); s = await g.see(); assert.deepEqual([s.scene, s.asked], ['userlevels', 0]);
  await g.row('共有コードを'); await g.tap('no'); await g.shut();
  assert.deepEqual(p.errors, []); await p.close();
});

test('全画面のまま、打てる', { skip: why || false }, async () => {
  const g = await game(1280, 720), full = () => g.p.ev('!!document.fullscreenElement');
  await g.p.to('Runtime.evaluate', { expression: 'document.documentElement.requestFullscreen()', userGesture: true, awaitPromise: true }); assert.ok(await full());
  await g.go('profile'); await g.row('名前を'); await g.type('たろう'); assert.ok(await full()); assert.ok(await g.p.ev('document.fullscreenElement.contains(D.askCard().field)')); await g.hit('Enter'); await g.shut(); assert.ok(await full(), '全画面が解けた'); assert.equal((await g.see()).name, 'たろう'); await g.p.close();
});

for (const [w, h, board] of [[844, 390, 190], [640, 360, 160], [360, 644, 300]]) test(`タッチ ${w}×${h}：はみ出さない・キーボードが出ても、入力欄と「決定」が見える`, { skip: why || false }, async () => {
  const g = await game(w, h), { p } = g;
  // 部品が、見えている範囲（上 top から height）に入っているか。字の大きさと、横のはみ出し
  const fit = async (what, all) => {
    const r = await p.ev(`(() => { const c = D.askCard(), v = visualViewport, q = (s) => c.root.querySelector(s), box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
      return { seen: [0, v.offsetTop, innerWidth, v.offsetTop + v.height], parts: Object.fromEntries(Object.entries({ 見出し: q('h2'), 入力欄: c.field, わけ: q('.ask-err'), やめる: c.no, 決定: c.ok, ...(${all} && { 注意: q('.ask-notes'), 札: c.form }) }).map(([k, e]) => [k, box(e)])),
        card: box(c.form), end: box(q('.ask-view'))[3], size: parseFloat(getComputedStyle(c.field).fontSize), wide: q('.ask-view').scrollWidth - q('.ask-view').clientWidth }; })()`);
    for (const [k, [x0, y0, x1, y1]] of Object.entries(r.parts)) {
      assert.ok(x0 >= 0 && x1 <= r.seen[2] && y0 >= r.seen[1] && y1 <= r.seen[3], `${what}：${k} が、見えている範囲の外（${[x0, y0, x1, y1].map(Math.round)}／${r.seen}）`);
      assert.ok(x0 >= r.card[0] && x1 <= r.card[2] && y1 <= r.card[3], `${what}：${k} が、札からはみ出した`);
    }
    const list = Object.entries(r.parts).filter(([k]) => k !== '札');
    for (const [i, [a, A]] of list.entries()) for (const [b, B] of list.slice(i + 1)) assert.ok(A[0] >= B[2] - 0.5 || B[0] >= A[2] - 0.5 || A[1] >= B[3] - 0.5 || B[1] >= A[3] - 0.5, `${what}：${a} と ${b} が重なった`);
    assert.ok(r.size >= 16, `入力欄の字 ${r.size}px：iOS が拡大する`); assert.equal(r.wide, 0, '横へはみ出した'); assert.ok(r.end <= r.seen[3], `${what}：札の置き場が、キーボードの裏まである（あふれたとき、送れない）`);
  };
  const shown = () => p.ev("getComputedStyle(document.getElementById('touch')).visibility");
  await p.ev(`(() => { const v = Object.assign(new EventTarget(), { scale: 1, offsetTop: 0, offsetLeft: 0, width: innerWidth, height: innerHeight }); Object.defineProperty(window, 'visualViewport', { value: v, configurable: true }); window.board = (n, top = 0) => { v.height = innerHeight - n; v.offsetTop = top; v.dispatchEvent(new Event('resize')); }; })()`);
  for (const [scene, label] of [['profile', '名前を決める'], ['userlevels', '共有コードを']]) {
    await g.go(scene); assert.equal(await shown(), 'visible', 'はじめから、スティックとボタンが無い'); const x = await p.ev('__menu.x'), pad = await p.ev("document.querySelector('#touch .pad').offsetWidth"); await g.row(label); await nap(60);
    assert.deepEqual(await p.ev("[__menu.x, document.querySelector('#touch .pad').offsetWidth]"), [x, pad], '札を出したら、後ろのメニューが並び直した');
    assert.equal(await shown(), 'hidden', 'スティックとボタンが残っている'); await fit(`${scene}・キーボードなし`, true);
    await g.tap('ok'); if (scene === 'userlevels') { assert.ok((await g.see()).error); await g.type('x'); } else { assert.equal((await g.see()).open, false, '空で決めても、閉じない'); await g.row(label); await g.type('あいうえおかきくけこさ'); await g.tap('ok'); assert.ok((await g.see()).error); }
    await p.ev(`board(${board})`); await fit(`${scene}・キーボードあり`, false);
    await p.ev(`board(${board}, 60)`); await fit(`${scene}・キーボードあり、ページがずれたとき`, false);
    await g.press(w / 2, h - 6); assert.equal((await g.see()).open, true, '札の外を押したら、閉じた');
    await g.tap('no'); await g.shut(); await nap(250); await p.ev('board(0)'); await nap(60);
    const s = await g.see(); assert.deepEqual([s.scene, s.moved, s.left, s.name, s.asked], [scene, '', 0, '', 0]); assert.equal(await shown(), 'visible', 'スティックとボタンが戻らない');
  }
  await g.go('profile'); await g.row('名前を決める'); await g.type('まんぞく'); await g.tap('ok'); await g.shut(); await nap(250); const s = await g.see(); assert.deepEqual([s.name, s.open, s.scene], ['まんぞく', false, 'profile']);
  // 画面の拡大（src/zoom.js）の合わせが、残っていない
  assert.deepEqual(await p.ev("[document.body.style.transform, scrollX, scrollY, document.activeElement.tagName]"), ['', 0, 0, 'BODY']); assert.deepEqual(p.errors, []); await p.close();
});
