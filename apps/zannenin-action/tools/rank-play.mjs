// ランキング（src/rank-scene.js）とプロフィール（src/profile-scene.js）の、本物のゲームを通した点検。画面は出さない。雲は偽物（tools/cloud-fake.js）。tools/rank.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/rank-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { cloud } = await import('/src/cloud.js');
  const { save, cleanRecord } = await import('/src/save.js');
  const { CHARACTERS } = await import('/src/characters.js');
  const { tutorialFlag } = await import('/src/tutorial-flag.js');
  const fake = await import('/tools/cloud-fake.js');
  const app = window.__app, tick = window.__tick, key = window.tapk;
  const ok = (name) => console.log(`ok ${name}`);
  const labels = () => window.__menu.items.map((r) => r.label);
  const pick = (head) => { if (app.sceneName === 'rank' && app.scene.focus !== 'menu') key('Enter'); const i = labels().findIndex((l) => l.startsWith(head)); assert.ok(i >= 0, `行が無い：${head}（${labels().join(' / ')}）`); window.__menu.index = i; key('Enter'); };
  const until = async (f, what) => { for (let i = 0; i < 300; i += 1) { tick(2); if (f()) return; await new Promise((r) => setTimeout(r, 4)); } assert.fail(`${what}（${app.sceneName}：${labels().join(' / ')}）`); };
  const tap = (x, y) => { Object.assign(app.pointer, { x, y, clicked: true, moved: true }); tick(1); Object.assign(app.pointer, { clicked: false, moved: false }); };
  const press = (r) => tap(r.x + r.w / 2, r.y + r.h / 2);
  // 描いた字を集める
  const said = () => { const out = [], keep = {}; app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s) => out.push(String(s)) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 12 }) : () => ({ addColorStop() {} })) })); return out; };
  const home = () => app.scenes.home, has = (k) => home().items.some((i) => i.key === k);
  const read = () => until(() => app.scene.state === 'ok', '読めない');

  // 1. 設定が空なら、ホームに入口が無い
  cloud._use(null, {}); app.go('home'); tick(2); assert.ok(!has('rank') && !has('profile')); ok('設定が空なら、入口が無い');

  // 2. ログインしていない・おけいこがまだの人にも、入口は出る。一覧が見られて、自分は載らない。ルールが前のままなら、案内だけ
  tutorialFlag.clear();
  save.data = cleanRecord({ coins: 40, char: 'erise', grow: { erise: { lv: 5 } } }); save.data.told = ''; save.store(); for (const k of ['zanact.cloud.v1', 'zanact.cloud.rank']) localStorage.removeItem(k);
  const { server, dev } = await fake.show(app, { delay: 1, gap: 0 });
  for (let i = 0; i < 40; i += 1) server.ranks[100 + i] = { name: i ? `人${i}` : '運営', icon: i === 1 ? 'nanika' : 'face-non', lvAll: 300 - i, lv: { oto: 50 - i }, coins: 9000 - i, clears: 900 - i, feats: 60, coll: 50, v: '0.25.0', at: 1 };
  app.go('home'); tick(2); assert.ok(has('rank') && has('profile')); press(home().items.find((i) => i.key === 'rank')); assert.equal(app.sceneName, 'rank'); await read();
  assert.equal(app.scene.data.rows.length, 30); assert.equal(app.scene.data.mine, null); const s0 = said().join(''); assert.ok(s0.includes('人1') && s0.includes('ログインすると、あなたも自動で載る')); assert.ok(!/見られるのも|ログインすると見られる|ログインした人だけ/.test(s0)); assert.deepEqual(labels(), ['ログインする', 'プロフィール', 'もどる']);
  key('ArrowRight'); await read(); assert.equal(app.scene.board, 'lv'); key('ArrowLeft'); await read(); assert.deepEqual(server.log, ['connect', 'ranks', 'ranks']); assert.equal(Object.keys(server.ranks).length, 40); ok('ログインしていない人にも、一覧が見える');
  server.open = false; cloud._use(dev.connect); app.go('home'); tick(2); app.go('rank'); await until(() => app.scene.state === 'closed', '案内が出ない'); const m = server.log.length;
  key('ArrowRight'); key('ArrowLeft'); tick(60); assert.equal(app.scene.state, 'closed'); assert.ok(said().includes('ログインすると見られる')); assert.deepEqual(labels(), ['ログインする', 'プロフィール', 'もどる']); assert.equal(server.log.length, m, 'くり返し読みに行った'); ok('ルールが前のままなら、案内だけ');

  // 3. ログイン：ランキングから入って、戻ってくる。載って、見られる。使えない名前は、そのまま出さない
  pick('ログインする'); assert.equal(app.sceneName, 'account'); await until(() => labels()[0] === 'Google でログイン' && !window.__menu.items[0].disabled, 'つながらない');
  assert.ok(said().join('').includes('ランキングに載り、だれでも見られる'), 'ログインの前に、公開されることが書いていない');
  pick('Google でログイン'); await until(() => labels()[0] === 'いま保存する', 'ログインできない'); await until(() => server.ranks[1], '載らない'); key('Escape'); assert.equal(app.sceneName, 'rank'); await read();
  assert.equal(app.scene.data.rows.length, 30); assert.ok(!labels().includes('ログインする'));
  const t = said(); assert.ok(t.includes('ID 000100'), '使えない名前が、そのまま出た'); assert.ok(!t.includes('運営')); assert.ok(t.includes('人1')); ok('ログインすると、見られて、載る');

  // 4. 種類は左右、キャラは段で。続けて送ると、止まった所だけを読む
  const n = () => server.log.filter((x) => x === 'ranks').length, before = n();
  for (const b of ['lv', 'coins', 'clears', 'feats', 'coll', 'lvAll', 'lv']) { key('ArrowRight'); assert.equal(app.scene.board, b); }
  await read(); assert.equal(n(), before + 1, '通りすぎた種類まで読んだ'); assert.equal(app.scene.field, 'lv.erise', '選んでいるキャラから'); 
  key('ArrowUp'); assert.equal(app.scene.focus, 'chars'); key('ArrowRight'); assert.equal(app.scene.board, 'lv'); assert.notEqual(app.scene.field, 'lv.erise');
  press(app.scene.charHit(CHARACTERS.findIndex((c) => c.id === 'oto'))); assert.equal(app.scene.field, 'lv.oto'); await read(); assert.equal(app.scene.data.rows[0].score, 50);
  press(app.scene.tabHit(2)); assert.equal(app.scene.board, 'coins'); await read(); assert.equal(app.scene.data.mine.rank, 41); assert.ok(said().includes('41'), '上位の外の順位が出ない'); ok('種類とキャラを替える');

  // 5. 下へ送りきると、メニューへ。プロフィールへ行って、名前とアイコンを決めて、戻る
  for (let i = 0; i < 40 && app.scene.focus === 'list'; i += 1) key('ArrowDown'); assert.equal(app.scene.focus, 'menu'); key('ArrowLeft'); assert.equal(app.scene.focus, 'list'); key('Enter'); assert.equal(app.scene.focus, 'menu');
  pick('プロフィール'); assert.equal(app.sceneName, 'profile'); const { askCard } = await import('/src/dialog.js');
  const open = async () => { await new Promise((r) => setTimeout(r, 0)); window.__menu.index = 0; key('Enter'); await until(askCard, '名前の札が出ない'); return askCard(); };
  const name = async (v) => { const c = await open(); c.field.value = v; c.decide(); await new Promise((r) => setTimeout(r, 0)); return c; };
  await name('  たろう '); assert.equal(askCard(), null); assert.equal(save.data.profile.name, 'たろう'); assert.match(app.scene.msg, /「たろう」にした/);
  for (const [v, why] of [['あいうえおかきくけこさ', /10文字まで/], ['運営', /使えない/]]) { const c = await name(v); assert.equal(askCard(), c, 'だめな名前で、札が閉じた'); assert.match(c.error, why); assert.equal(save.data.profile.name, 'たろう'); c.finish(null); }
  await open(); assert.equal(app.scene.focus, 'menu'); key('ArrowRight'); key('KeyX'); assert.equal(app.scene.focus, 'menu', '打っている間に、後ろが動いた'); assert.ok(askCard()); app.go('home'); assert.equal(askCard(), null, '画面が変わったのに、札が残った'); await new Promise((r) => setTimeout(r, 0)); app.go('profile', { back: 'rank' }); tick(1); assert.equal(save.data.profile.name, 'たろう');
  key('ArrowRight'); assert.equal(app.scene.focus, 'icons'); assert.equal(app.scene.list[app.scene.sel].id, 'face-erise'); key('ArrowDown'); key('Enter'); const icon = save.data.profile.icon; assert.ok(icon && icon !== 'face-erise');
  key('Escape'); assert.equal(app.sceneName, 'profile'); assert.equal(app.scene.focus, 'menu'); key('Escape'); assert.equal(app.sceneName, 'rank'); await read(); assert.deepEqual([app.scene.data.mine.name, app.scene.data.mine.icon], ['たろう', icon]);
  await until(() => server.ranks[1].name === 'たろう' && server.ranks[1].icon === icon, 'ランキングの名前が替わらない'); ok('名前とアイコン');

  // 6. 載らないにする → 自分の行が消える
  app.go('account'); await until(() => labels()[0] === 'いま保存する', 'アカウント'); pick('ランキングに載る：はい'); tick(2); assert.equal(labels()[window.__menu.index], 'ランキングに載る：いいえ'); await until(() => !server.ranks[1], '消えない');
  app.go('rank'); await read(); assert.equal(app.scene.data.mine, null); assert.ok(said().join('').includes('ランキングに載る：いいえ')); ok('載らないにする');

  // 7. 読めないとき：場面は止まらず、もう一度ためせる
  server.down = 'unavailable'; cloud._use(dev.connect); app.go('rank'); await until(() => app.scene.state === 'fail', '失敗が出ない'); assert.ok(said().includes('いまは読めない')); key('ArrowRight'); key('ArrowLeft'); await until(() => app.scene.state === 'fail', '失敗が出ない');
  server.down = ''; pick('もう一度読む'); await read(); assert.ok(!labels().includes('もう一度読む')); key('Escape'); assert.equal(app.sceneName, 'home'); assert.equal(home().cur, 'rank'); ok('読めないとき');
  await fake.off(); tutorialFlag.mark('skip'); assert.deepEqual(errors, []);
}
