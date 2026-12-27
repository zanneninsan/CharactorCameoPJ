// 更新履歴の画面（src/historyscene.js）の、50件ずつの送りの点検（本物のゲーム。画面は出さない）。tools/history.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/history-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const app = window.__app, tick = window.__tick, key = window.tapk;
  const { HISTORY } = await import('/src/version.js');
  const { PER_PAGE, pageCount, pageSpan, pageHit } = await import('/src/historyscene.js');
  const all = HISTORY.slice(), size = (n) => { HISTORY.length = 0; for (let i = 0; i < n; i += 1) HISTORY.push({ v: `9.${n - i}.0`, date: '2026-01-01', notes: ['ためし'] }); };
  // 描いた字と、その場所
  const said = () => { const out = [], keep = {}; app.scene.draw(new Proxy(keep, { get: (t, k) => (k === 'fillText' ? (s, x, y) => out.push([String(s), x, y]) : k in t ? t[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 12 }) : () => ({ addColorStop() {} })) })); return out; };
  const words = () => said().map((q) => q[0]);
  const list = () => said().filter((q) => q[1] === 82 && /^\d+\.\d+\.\d+$/.test(q[0])).map((q) => q[0]); // 一覧に見えている番号（x＝82 は、札の番号の左端）
  const range = () => words().find((s) => /／全\d+件$/.test(s)) || '';
  const badge = () => words().filter((s) => s === 'いまの版').length - 1; // 右の列の見出しの1つを引く
  const open = () => { app.go('history'); tick(2); said(); };
  const bottom = () => { for (let i = 0; i < 80 && words().length; i += 1) key('ArrowRight', 3); tick(60); };
  const press = (d) => { const h = pageHit(d); Object.assign(app.pointer, { x: h.x + h.w / 2, y: h.y + h.h / 2, moved: true, clicked: true }); tick(1); app.pointer.clicked = false; };

  // 切り方
  assert.equal(PER_PAGE, 50);
  const cut = (n) => Array.from({ length: pageCount(n) }, (_, i) => { const s = pageSpan(n, i); return s.to - s.from; });
  assert.deepEqual([108, 101, 100, 51, 50, 1, 0].map(cut), [[50, 50, 8], [50, 50, 1], [50, 50], [50, 1], [50], [1], [0]]);
  assert.deepEqual(pageSpan(108, 2), { from: 100, to: 108 }); console.log('ok 切り方');

  // 108 版：開いた時はいちばん新しい50版。送ると先頭から。端では動かない
  size(108); open();
  assert.equal(range(), '1〜50／全108件'); assert.equal(list()[0], '9.108.0'); assert.equal(badge(), 1);
  assert.ok(words().includes('これまでの更新 108 件'));
  bottom(); assert.equal(list().at(-1), '9.59.0', '1ページめの終わりは、50件め');
  const WAYS = { キーボード: [() => key('ShiftLeft'), () => key('KeyB')], 'マウス・指': [() => press(1), () => press(-1)] };
  const pad = (b) => { navigator.getGamepads = () => [{ connected: true, index: 0, id: 'pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === b, value: i === b ? 1 : 0 })) }]; tick(2); };
  WAYS.パッド = [() => { pad(5); pad(-1); }, () => { pad(4); pad(-1); }];
  for (const [name, [older, newer]] of Object.entries(WAYS)) {
    open(); newer(); assert.equal(range(), '1〜50／全108件', `${name}：いちばん新しい所より前へは行かない`);
    bottom(); older(); assert.equal(range(), '51〜100／全108件', name); assert.equal(list()[0], '9.58.0', `${name}：送ったら、51件めが先頭`); assert.equal(badge(), 0, `${name}：「いまの版」の印は、いちばん新しい版にだけ`);
    tick(30); assert.equal(list()[0], '9.58.0', `${name}：送ったあとに、ずれない`); assert.ok(words().includes('8件'));
    bottom(); assert.equal(list().at(-1), '9.9.0');
    older(); assert.equal(range(), '101〜108／全108件', name); assert.equal(list()[0], '9.8.0');
    older(); assert.equal(range(), '101〜108／全108件', `${name}：いちばん古い所より先へは行かない`);
    bottom(); assert.equal(list().at(-1), '9.1.0'); newer(); newer(); assert.equal(list()[0], '9.108.0'); assert.equal(badge(), 1);
    older(); open(); assert.equal(range(), '1〜50／全108件', `${name}：開き直すと、いちばん新しい所から`); assert.equal(app.sceneName, 'history');
    console.log(`ok ${name}`);
  }
  navigator.getGamepads = () => [];

  // 決定・戻ると同じキーに割り当ててあるときは、そちらが先
  const { keyOpt } = await import('/src/keys.js'); keyOpt.set('dash', 0, 'KeyX');
  open(); const moved = app.audio.sfx, heard = []; app.audio.sfx = (n) => { heard.push(n); }; key('KeyX'); app.audio.sfx = moved; assert.equal(app.sceneName, 'home'); assert.deepEqual(heard, ['ui_cancel'], '送らずに、戻る'); keyOpt.reset(); console.log('ok 割り当て');

  // 50 版以下なら、送りの物を出さない・送れない
  for (const n of [50, 1, 0]) {
    size(n); open(); const t = words(); assert.equal(range(), '', `${n}件`); assert.ok(!t.some((s) => s.includes('◀') || s.includes('▶')), `${n}件`);
    key('ShiftLeft'); press(1); assert.equal(app.sceneName, 'history'); assert.equal(list()[0], n ? `9.${n}.0` : undefined, `${n}件`);
  }
  size(51); open(); assert.equal(range(), '1〜50／全51件'); press(1); assert.deepEqual(list(), ['9.1.0']); console.log('ok 50件以下');

  // 本物の履歴を、はじめから終わりまで送って、全部の版が1回ずつ出るか
  HISTORY.length = 0; HISTORY.push(...all); open(); const seen = new Set();
  for (let i = 0; i < pageCount(all.length); i += 1) { for (let k = 0; k < 400; k += 1) { list().forEach((v) => seen.add(v)); const was = list().join(); key('ArrowRight', 12); if (list().join() === was && k > 2) break; } key('ShiftLeft'); }
  assert.deepEqual(all.filter((h) => !seen.has(h.v)).map((h) => h.v), []); console.log('ok 本物の履歴');
  assert.deepEqual(errors, []);
}
