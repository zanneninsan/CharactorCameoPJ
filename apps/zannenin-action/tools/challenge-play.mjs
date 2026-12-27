// うでだめしの画面で、対戦相手（スペシャルステージのゲスト）の絵を読む時機を、本物のゲームで通す（画面は出さない）。tools/challenge.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ
// 単独なら：node tools/headless-duel.mjs --run tools/challenge-play.mjs [--touch]
//   見る物：開いただけ・通りすぎただけでは読まない。とどまったら立ち姿だけ。選んだら待つ1行を出し、そろったらそのまま始まる。とりやめ・読めないとき
import assert from 'node:assert/strict';

export default async function run(errors) {
  const app = window.__app, tick = window.__tick, key = window.tapk, sc = app.scenes.challenge;
  const { assets } = await import('/src/assets.js'), { charById } = await import('/src/characters.js');
  const rest = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (name) => { assert.deepEqual(errors.splice(0), [], name); console.log(`ok ${name}`); };
  const until = async (fn, what) => { for (let i = 0; i < 1500 && !fn(); i += 1) { tick(1); await rest(2); } assert.ok(fn(), what); };
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await rest(10);
  assert.ok(app.heavyReady, '絵がそろわない');

  const ROW = { erise: /対バン/, hanabi: /夜桜はなび/ }, KEYS = ['erise/', 'hanabi/'], WAIT = '相手の絵を読み込み中… そろったら、このまま進みます';
  const stores = () => [assets.sheets, assets.images, assets.cuts, assets.lazy, assets.charState];
  // 相手の絵を、まだ読んでいないことにする
  const forget = () => { for (const s of stores()) for (const n of Object.keys(s)) if (KEYS.some((k) => n.includes(k))) delete s[n]; };
  const got = () => [...Object.keys(assets.sheets), ...Object.keys(assets.images)].filter((n) => KEYS.some((k) => n.startsWith(k))).sort();
  const asked = () => Object.keys(assets.lazy).filter((n) => KEYS.some((k) => n.includes(k)));
  const words = () => { const out = [], keep = {}; sc.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s) => out.push(String(s)) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 16 }) : /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } })); return out; };
  const to = (id) => { window.__menu.index = window.__menu.items.findIndex((x) => ROW[id].test(x.label)); assert.ok(window.__menu.index >= 0, id); };

  // 1. 開いただけ・ほかの行にいる・通りすぎただけ
  forget(); app.go('challenge'); assert.equal(app.sceneName, 'challenge'); tick(180); await rest(60); assert.deepEqual(asked(), [], '開いただけで、相手の絵を読む');
  for (let i = 0; i < window.__menu.items.length; i += 1) { window.__menu.index = i; tick(4); } window.__menu.index = 0; tick(4); await rest(60); assert.deepEqual(asked(), [], '通りすぎただけで、相手の絵を読む');
  ok('開いただけ・通りすぎただけでは、相手の絵を読まない');

  // 2. とどまる：立ち姿だけ。画面を離れたら、先へは読まない。0.8秒とどまったら、残りも少しずつ
  to('erise'); tick(1); assert.ok(words().includes('読み込み中…')); await until(() => got().length, '立ち姿を読まない'); tick(10); await rest(60);
  assert.deepEqual(got(), ['erise/p-idle'], '立ち姿のほかも読んでいる'); assert.ok(!words().includes('読み込み中…')); app.go('home'); tick(90); await rest(60); assert.deepEqual(got(), ['erise/p-idle'], '画面を離れたあとも読む');
  app.go('challenge'); to('erise'); tick(80); await until(() => assets.charReady('erise/'), 'とどまっても、先読みしない'); assert.equal(sc.waiting, null); assert.equal(app.sceneName, 'challenge'); assert.ok(!got().some((n) => n.startsWith('hanabi/')));
  ok('とどまった相手だけ、立ち姿、そのあと残り');

  // 3. 選ぶ：待つ1行を出す。カーソルを動かす・「戻る」でとりやめ。とりやめたら、そろっても始まらない
  forget(); app.go('home'); tick(2); app.go('challenge'); to('erise'); tick(1); key('Enter'); assert.ok(sc.waiting && words().includes(WAIT), '待つ1行が出ない');
  key('ArrowDown'); tick(1); assert.ok(!sc.waiting && !words().includes(WAIT), 'カーソルを動かしても、とりやめない');
  forget(); to('hanabi'); tick(1); key('Enter'); assert.ok(sc.waiting); key('Escape'); tick(1); assert.equal(app.sceneName, 'challenge', '待っている間の「戻る」で、画面を出てしまう'); assert.equal(sc.waiting, null);
  await rest(120); tick(5); assert.equal(app.sceneName, 'challenge', 'とりやめたのに、始まってしまう'); key('Escape'); assert.equal(app.sceneName, 'home');
  ok('待つ1行と、とりやめ');

  // 4. 選んだら、そろうのを待って、そのまま始まる。相手の絵は欠けない。もう一度押さなくてよい
  for (const id of ['erise', 'hanabi']) {
    forget(); app.go('challenge'); to(id); tick(1); key('Enter'); assert.ok(sc.waiting); await until(() => app.sceneName !== 'challenge', 'そろっても、始まらない');
    if (app.sceneName !== 'play') await until(() => app.sceneName === 'play', `${app.sceneName} で止まった`);
    const c = charById(id); for (const n of [...assets.charJobs(c.key).names]) assert.ok(assets.sheet(c.key + n), `始まったのに、${c.key}${n} が無い`);
    assert.ok(!got().some((n) => !n.startsWith(c.key)), 'もう1人の絵も読んでいる'); tick(30);
    app.go('challenge'); to(id); tick(1); key('Enter'); assert.notEqual(app.sceneName, 'challenge', '読めているのに、待たせる');
  }
  ok('そろったら、そのまま始まる');

  // 5. 読めないとき：始めずに知らせて、もう一度えらべる（やり直しの待ちは、縮めて試す）
  forget(); const real = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => real(f, Math.min(ms, 3), ...a); window.__fail = /erise\/p-attack\.json/;
  // その行に触れずに、いきなり選んだとき（クリック・タップ。行が移るのと決まるのが、同じコマ）も、知らせは出たまま
  for (const straight of [false, true]) {
    forget(); app.go('challenge'); if (straight) tick(5); to('erise'); if (straight) window.__menu.items[window.__menu.index].onPick(); else { tick(1); key('Enter'); } await until(() => !sc.waiting, '読めないのに、待ちつづける'); assert.equal(app.sceneName, 'challenge');
    assert.ok(words().some((s) => /絵を読み込めなかった/.test(s)), '読めなかったと知らせない'); tick(30); assert.ok(words().some((s) => /絵を読み込めなかった/.test(s)), '読めなかった知らせが、すぐ消える');
  }
  errors.length = 0; window.__fail = null; key('Enter'); await until(() => app.sceneName !== 'challenge', '読めるようになっても、始まらない'); globalThis.setTimeout = real;
  ok('読めないときは、知らせて、選び直せる');

  app.go('title'); tick(1); console.log('うでだめしの画面：すべて通った');
}
