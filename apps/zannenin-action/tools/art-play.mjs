// 選んでいるキャラの絵が読めないときの、本物のゲームを通した点検。画面は出さない（README「読み込みの失敗」）。tools/boot.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --fail "hanabi/p-attack" --run tools/art-play.mjs
//   見る物：だまって残念院さんで始まらない。「かえて 進む」を選んだら、動く人・体力・記録の付く人が、そろって残念院さんになる。元のキャラの記録は動かない
import assert from 'node:assert/strict';

export default async function run(errors) {
  const app = window.__app, tick = window.__tick, W = window.W, wait = app.scenes.wait;
  const ok = (name) => { assert.deepEqual(errors.splice(0), [], name); console.log(`ok ${name}`); };
  const until = async (fn, what, max = 1500) => { for (let i = 0; i < max && !fn(); i += 1) { tick(1); await new Promise((r) => setTimeout(r, 10)); } assert.ok(fn(), what); };
  const labels = () => wait.menu.items.map((r) => r.label);
  const { save } = await import('/src/save.js'), { assets } = await import('/src/assets.js');
  const { CHARACTERS, charById, setChar, setColor } = await import('/src/characters.js');
  const { goalSpot } = await import('/src/debug.js'), { storyParams } = await import('/src/debug-menu.js');
  const params = () => ({ ...storyParams('s1', () => app.go('home')), skipOpening: true, skipEntry: true });
  const me = () => charById(save.data.char).id, of = (id) => JSON.stringify([save.data.grow[id], save.data.by[id], save.data.feats[id]]);

  await until(() => app.heavyReady, '絵がそろわない');
  setChar('hanabi'); save.data.lv = 8; save.data.exp = 3; save.store(); // 別の端末の記録を受け取ったときなど、絵の読めないキャラに替わった
  assert.equal(app.heavyReady, false);
  app.go('chars'); assert.equal(app.sceneName, 'chars'); // ほかのキャラを選べるように、この画面だけは開く
  app.go('home'); tick(5);
  app.go('play', params()); assert.equal(app.sceneName, 'wait');
  await until(() => wait.menu, '聞く画面が出ない');
  assert.deepEqual(labels(), ['もう一度 読みこむ', '残念院さんに かえて 進む']); assert.equal(me(), 'hanabi');
  ok('選んでいるキャラの絵が無いと、だまって始めずに聞く');

  const before = of('hanabi'), clears = save.data.total.clears;
  wait.menu.index = 1; window.tapk('Enter'); await until(() => app.sceneName === 'play', '進まない');
  const p = W().player; tick(30);
  assert.equal(me(), 'zannenin'); assert.equal(p.char.id, 'zannenin'); assert.equal(p.maxHp, save.maxHp()); assert.equal(save.data.lv, 1);
  const lv = [save.data.lv, save.data.exp].join(), s = W().seals.find((x) => !x.got);
  for (let i = 0; i < 60 && !s.got; i += 1) { p.x = s.x; p.y = s.y + 20; p.vy = 0; tick(1); }
  assert.ok(s.got, '金の印が取れない'); assert.notEqual([save.data.lv, save.data.exp].join(), lv);
  const g = goalSpot(W().level); window.warp(g.x, g.y + 1);
  for (let i = 0; i < 1200 && save.data.total.clears === clears; i += 1) window.hold(['ArrowRight'], 1);
  assert.equal(save.data.total.clears, clears + 1, '終わらない');
  assert.ok(save.runOf('zannenin').cleared.s1 && save.runOf('zannenin').seals.s1 && save.data.feats.zannenin.st.s1);
  assert.equal(of('hanabi'), before);
  ok('かえて進むと、動く人・体力・経験値・金の印・クリア・実績が、同じキャラにそろう');

  // キャラクターの画面で決めてから進む道。絵が読めなければ、替えずに知らせる。ほかのキャラに決めれば、待ちの画面をはさまずに、そのキャラで始まる
  setChar('hanabi'); app.go('home'); tick(5); app.go('chars'); tick(2);
  const on = () => window.__menu.items.filter((x) => (x.sub || '').startsWith('えらんでいる')).map((x) => x.c.id), take = (id) => { window.__menu.index = CHARACTERS.findIndex((x) => x.id === id); tick(1); window.tapk('Enter'); };
  assert.deepEqual(on(), ['hanabi'], '「えらんでいる」が、記録のキャラに付いていない');
  take('hanabi'); await until(() => !app.scenes.chars.waiting, '読めないのに、待ちつづける'); assert.equal(app.sceneName, 'chars'); assert.equal(me(), 'hanabi');
  take('nike'); await until(() => app.sceneName !== 'chars', '決めても、進まない'); assert.equal(me(), 'nike'); assert.equal(app.heavyReady, true);
  app.go('chars'); tick(2); take('hanabi'); await until(() => !app.scenes.chars.waiting, '読めないのに、待ちつづける'); assert.equal(me(), 'nike', '読めなかったのに、替わっている');
  app.go('play', params()); assert.equal(app.sceneName, 'play', '待ちの画面をはさんだ'); assert.equal(W().player.char.id, 'nike'); assert.equal(of('hanabi'), before);
  ok('キャラクターの画面で決めたら、待ちの画面をはさまず、決めたキャラで始まる。読めないキャラには替わらない');

  app.go('home'); tick(5); window.__fail = null; setChar('hanabi');
  app.go('play', params()); assert.equal(app.sceneName, 'wait');
  await until(() => app.sceneName === 'play', '読めるのに、進まない'); assert.equal(W().player.char.id, 'hanabi');
  ok('読めるようになっていれば、聞かずに、選んだキャラで始まる');

  const [a, b, c] = ['mahou', 'erise', 'nike'].map((id) => CHARACTERS.find((x) => x.id === id));
  for (const x of [a, b, c]) delete assets.charState[x.key]; // キャラクターの画面で読んだ分を、まだ読んでいないことにする
  app.go('home'); tick(5); setChar(a.id); app.go('play', params()); setChar(b.id); // 読んでいる間に、また替わった
  await until(() => app.sceneName === 'play', '進まない'); assert.equal(W().player.char.id, b.id);
  ok('読んでいる間に替わったら、替わったあとのキャラを待つ');

  // 足りないのが敵などの絵だけなら、キャラは替えずに、欠けたまま進める
  const foe = Object.keys(assets.sheets).find((n) => !n.includes('/') && !n.startsWith('p-')); app.go('home'); tick(5);
  delete assets.sheets[foe]; assets.rest = null; app.restOk = false; window.__fail = new RegExp(`/${foe}\\.`); app.heavyFailed = true;
  app.go('play', params()); await until(() => wait.menu, '聞く画面が出ない'); assert.deepEqual(labels(), ['もう一度 読みこむ', 'このまま 進む']);
  wait.menu.index = 1; window.tapk('Enter'); await until(() => app.sceneName === 'play', '進まない'); assert.equal(W().player.char.id, b.id); assert.equal(me(), b.id);
  ok(`敵の絵（${foe}）だけが無いときは、キャラを替えずに進む`);

  // 色ちがいの絵だけが無い：だまって元の色で始めずに聞く。戻して進んだら、選んでいる色も本当に元の色になる。読めるようになっていれば、その色で始まる
  const key = b.colors[0].key, dress = () => { app.go('home'); tick(5); save.data.feats[b.id] = { kills: 9999, combo: 99, st: { s1: true, s2: true, s3: true } }; delete assets.charState[key]; delete assets.sheets[`${key}p-attack`]; setColor(b, b.colors[0].id); };
  window.__fail = new RegExp(`${key}p-attack`); dress(); app.go('play', params()); assert.equal(app.sceneName, 'wait', '色ちがいの絵が無いのに、始まる'); await until(() => wait.menu, '聞く画面が出ない');
  assert.deepEqual(labels(), ['もう一度 読みこむ', '元の色に もどして 進む']); wait.menu.index = 1; window.tapk('Enter'); await until(() => app.sceneName === 'play', '進まない');
  assert.deepEqual([W().player.char.id, W().player.char.skey, save.data.colors[b.id]], [b.id, b.key, undefined]);
  dress(); app.go('play', params()); await until(() => wait.menu, '聞く画面が出ない'); window.__fail = null; wait.menu.index = 0; window.tapk('Enter'); await until(() => app.sceneName === 'play', '進まない');
  assert.deepEqual([W().player.char.id, W().player.char.skey], [b.id, key]);
  ok('色ちがいの絵だけが無いときは、だまって元の色で始めずに聞く');

  // 遊びの中で、絵の無いキャラになったら（待ちの画面を通らない道ができたら）、コンソールのエラーで分かる
  save.data.char = c.id; app.scenes.play.enter(params());
  assert.equal(W().player.char.id, 'zannenin'); assert.ok(errors.length === 1 && errors[0].includes(c.id), errors.join()); errors.length = 0;
  ok('さいごの守りへ来たら、エラーが出る');
}
