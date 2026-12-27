// ホーム（src/home.js）の、本物のゲームを通した点検。画面は出さない。tools/home.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/home-play.mjs
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { save } = await import('/src/save.js');
  const { STAGES } = await import('/src/levels.js');
  const { tutorialFlag } = await import('/src/tutorial-flag.js');
  const { itemAt } = await import('/src/home-layout.js');
  const { news } = await import('/src/news.js');
  const { HOME_LINES, homeVoices, voiceOfLine } = await import('/src/home-lines.js');
  const { CHARACTERS, colorsOf } = await import('/src/characters.js');
  const { assets } = await import('/src/assets.js');
  const app = window.__app, tick = window.__tick, home = app.scenes.home;
  const ok = (name) => console.log(`ok ${name}`);
  const until = (fn, max = 1500) => { for (let i = 0; i < max && !fn(); i += 1) tick(1); return fn(); };
  const tap = (x, y) => { Object.assign(app.pointer, { x, y, clicked: true, moved: true }); tick(1); };
  const press = (key) => { const i = home.items.find((x) => x.key === key); tap(i.x + i.w / 2, i.y + i.h / 2); };
  // カーソルを、上下左右のキーだけで動かす（道は、置き場所の表から探す）
  const { moveFrom } = await import('/src/home-layout.js');
  const walk = (key) => {
    const from = new Map([[home.cur, null]]), todo = [home.cur];
    while (todo.length && !from.has(key)) { const k = todo.shift(); for (const d of ['left', 'right', 'up', 'down']) { const n = moveFrom(home.items, k, d); if (!from.has(n)) { from.set(n, [k, d]); todo.push(n); } } }
    const path = []; for (let k = key; from.get(k); [k] = from.get(k)) path.unshift(from.get(k)[1]);
    for (const d of path) window.tapk(`Arrow${d[0].toUpperCase()}${d.slice(1)}`);
    assert.equal(home.cur, key, `キーで ${key} へ行けない`);
  };

  // 1. 題名の1枚 → ホーム → 題名
  app.go('title'); tick(5); window.tapk('Enter'); assert.equal(app.sceneName, 'home'); tick(60);
  window.tapk('Escape'); assert.equal(app.sceneName, 'title');
  tap(1000, 600); assert.equal(app.sceneName, 'home', '題名は、どこを押しても始まる'); ok('題名とホームの行き来');
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));

  // 2. 全部の行き先へ、キーで行って戻る／じかに押して行って戻る。戻ると、カーソルは同じ所
  const DEST = { credits: 'credits', profile: 'profile', rank: 'rank', news: 'history', pick: 'select', challenge: 'challenge', shop: 'shop', chars: 'chars', gacha: 'gachabox', list: 'gachalist', dex: 'dex', medals: 'medals', prologue: 'prologue', user: 'userlevels', editor: 'editor' };
  app.scenes.editor = { enter() {}, exit() {}, update() {}, draw() {} }; // 工房は、画面の部品（DOM）が要るので、ここでは入る所まで（中はブラウザで見る）
  for (const how of ['キー', '指']) for (const [key, scene] of Object.entries(DEST)) {
    if (how === 'キー') { walk(key); window.tapk('Enter'); } else press(key);
    assert.equal(app.sceneName, scene, `${how}：${key} で ${scene} へ行かない`);
    tick(40); if (scene === 'editor') app.go('home', { at: 'editor' }); else window.tapk('Escape');
    assert.ok(until(() => app.sceneName === 'home', 300), `${how}：${scene} から、ホームへ戻らない（${app.sceneName}）`);
    assert.equal(home.cur, key, `${scene} から戻ったのに、カーソルが ${home.cur}`);
  }
  ok('全部の行き先へ行って戻る');

  // 2の2. 成績と金の印がキャラごとになった知らせ：1度だけ出る。出ている間は、下のボタンを押せない。キャラを替えると、話の数が替わる（金貨は共通）
  { const was = JSON.stringify(save.data);
    save.data = JSON.parse(JSON.stringify({ lv: 5, coins: 77, cleared: { s1: true, s2: true }, best: {}, seals: { s1: 3 }, char: 'erise' })); save.store();
    app.go('title'); tick(5); assert.ok(!home.told); app.go('home'); assert.equal(home.told.id, 'erise'); assert.ok(home.busy && !home.quick());
    // 札の文：達成率は、全体の物とキャラごとの物がある（0.23.2）。「全員で1つ」と書くのは、全体のほうだけ
    const said = [], keep = {}; home.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s) => said.push(String(s)) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 12 }) : () => ({ addColorStop() {} })) }));
    const one = said.filter((s) => s.includes('全員で1つ')); assert.equal(one.length, 1, '札に、共通のままの物の行が無い'); assert.match(one[0], /全体の達成率/, `札の「${one[0]}」が、キャラごとの達成率と合わない`);
    assert.ok(said.some((s) => /^ほかのキャラは、終えた話の「済」だけ残り/.test(s)), '札に、ほかのキャラに残る物の行が無い');
    assert.deepEqual(window.__menu.items.map((i) => i.label), ['このままでよい', '引きつぎ先を えらぶ']); assert.equal(window.__menu.index, 0);
    tick(3); window.tapk('Enter'); assert.ok(home.told, '出た直後の一押しで閉じた'); tick(60); press('shop'); assert.equal(app.sceneName, 'home', '札の下のボタンが押せた'); assert.ok(!home.told && !home.busy);
    app.go('title'); save.load(); app.go('home'); assert.ok(!home.told, '2度めも出た');
    assert.deepEqual([save.data.coins, home.info.done, home.info.all], [77, 2, 2]); save.data.char = 'hanabi'; app.go('home'); assert.deepEqual([save.data.coins, home.info.done, home.info.all], [77, 0, 2]);
    ok('キャラごとになった知らせと、キャラを替えたときの数');
    // プレイ時間は、ホームに出さない（2026-12-27 ユーザー指定）。左下の権利の一言は、残す
    save.data.char = 'nike'; app.go('home'); tick(60); said.length = 0;
    home.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s) => said.push(String(s)) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 12 }) : () => ({ addColorStop() {} })) }));
    assert.ok(!said.some((s) => s.includes('プレイ時間')), 'ホームに、プレイ時間が出ている');
    assert.ok(said.includes(CHARACTERS.find((c) => c.id === 'nike').fanwork), '左下の権利の一言が無い');
    save.data = JSON.parse(was); save.store(); app.go('home'); tick(60); ok('ホームにプレイ時間を出さず、権利の一言は出す'); }

  // 2の2の2. 金貨が1つに戻った知らせ：0.23.2〜0.23.5 の形の記録で1度だけ。引きつぎの札と重なる人には1枚にまとめる
  { const was = JSON.stringify(save.data), lines = () => { const said = [], keep = {}; home.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s) => said.push(String(s)) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 12 }) : () => ({ addColorStop() {} })) })); return said.join('／'); };
    const old = (o = {}) => { save.data = { lv: 5, exp: 0, char: 'hanabi', grow: { hanabi: { lv: 5, exp: 0, skills: {} } }, seals: { s1: 3 }, told: '', prologue: { 'by:hanabi': true, 'raised:st': true }, by: { hanabi: { coins: 30, cleared: { s1: true }, best: {}, ending: false }, erise: { coins: 47, cleared: { s2: true }, best: {}, ending: false } }, ...o }; save.store(); app.go('title'); app.go('home'); tick(60); };
    old(); assert.equal(save.data.coins, 77); assert.equal(home.told.id, 'hanabi'); assert.ok(home.busy && !home.quick()); assert.deepEqual(window.__menu.items.map((i) => i.label), ['わかった']);
    let s = lines(); assert.match(s, /金貨は、全員で1つに戻りました/); assert.match(s, /布教所で使う金貨は、全員の分を合わせて 77枚です/); assert.match(s, /話ごとに3つある 金の印が、キャラごとになりました/); assert.match(s, /いまの金の印は、「夜桜はなび」が持っています/); assert.ok(!s.includes('記録の引っこし'), '引きつぎ先が無い人に、行の場所を書いた');
    window.tapk('Enter'); assert.ok(!home.told && !home.busy); app.go('title'); save.load(); app.go('home'); assert.ok(!home.told, '2度めも出た');
    old({ seals: {} }); s = lines(); assert.ok(!s.includes('いまの金の印は'), '印が無い人に、持ち主を書いた'); window.tapk('Escape'); assert.equal(save.data.moved, '');
    old({ prologue: { 'by:hanabi': true, 'raised:st': true, 'heir:erise#1': true } }); assert.equal(home.told.id, 'erise'); s = lines(); assert.match(s, /「エリセ・ヴーガ」が持っています/); assert.match(s, /記録の引っこし/); window.tapk('Enter');
    old({ told: 'erise', prologue: { 'by:hanabi': true, 'raised:st': true, 'heir:erise#0': true } }); s = lines(); assert.match(s, /クリアの記録と金の印が、キャラごとになりました/); assert.match(s, /布教所で使う金貨は、全員の分を合わせて、1つに戻りました（77枚）/); assert.match(s, /話ごとに3つある 金の印も、「エリセ・ヴーガ」が持っています/); assert.equal(window.__menu.items.length, 2); window.tapk('Enter'); app.go('title'); app.go('home'); assert.ok(!home.told, '1枚にまとまっていない');
    save.data = JSON.parse(was); save.store(); app.go('home'); tick(60); ok('金貨が1つに戻った知らせ'); }

  // 2の3. 引きつぎ先を選びなおす：札から／設定の「記録の引っこし」から。一覧 → 確かめ（「やめる」が先頭）→ 済んだ知らせ。やめる・もどる・自分を選ぶでは、何も変わらない
  { const was = JSON.stringify(save.data), M = () => window.__menu, on = (label) => { const m = M(); m.index = m.items.findIndex((i) => i.label === label); assert.ok(m.index >= 0, label); window.tapk('Enter'); };
    const now = () => ['erise', 'hanabi', 'niku'].map((id) => `${save.runOf(id).seals.s1 || 0}/${Object.keys(save.runOf(id).cleared).length}`).join(' '), talk = () => home.settings.talk.join('');
    save.data = JSON.parse(JSON.stringify({ lv: 5, coins: 77, cleared: { s1: true, s2: true }, best: {}, seals: { s1: 3 }, char: 'erise' })); save.store();
    app.go('title'); app.go('home'); tick(60); window.tapk('ArrowDown'); assert.equal(M().index, 1); window.tapk('Enter'); assert.ok(!home.told && home.busy && !home.quick(), '札から、一覧が開かない'); assert.equal(save.data.told, '');
    assert.deepEqual(M().items.map((i) => i.label), [...CHARACTERS.map((c) => c.name), 'もどる']); assert.equal(M().items[M().index].label, 'エリセ・ヴーガ'); assert.match(M().items[M().index].sub, /^いまの引きつぎ先.*話 2\/19　金の印 2$/); assert.ok(M().items.slice(0, -1).every((i) => i.subShort));
    on('夜桜はなび'); assert.deepEqual([M().index, ...M().items.map((i) => i.label)], [0, 'やめる', '入れかえる']); assert.equal(talk(), '「エリセ・ヴーガ」と「夜桜はなび」の、クリアの記録と金の印を入れかえます。レベル・技・実績と、全員で1つの金貨・称号などは、そのままです。');
    window.tapk('Enter'); assert.equal(M().items.length, CHARACTERS.length + 1); assert.equal(now(), '3/2 0/0 0/0', '「やめる」で変わった'); on('夜桜はなび'); window.tapk('Escape'); assert.equal(now(), '3/2 0/0 0/0');
    on('夜桜はなび'); on('入れかえる'); assert.equal(now(), '0/0 3/2 0/0'); assert.equal(talk(), '「夜桜はなび」が、クリアの記録と金の印を引きつぎました。'); assert.equal(M().items[M().index].label, 'もどる'); assert.equal(home.info.done, 0, 'ホームの数が、数え直されていない');
    window.tapk('Enter'); assert.ok(!home.busy && app.sceneName === 'home', '札から来たときは、「もどる」でホームへ'); app.go('title'); save.load(); app.go('home'); assert.ok(!home.told); assert.equal(now(), '0/0 3/2 0/0');
    app.go('home', { open: 'settings', at: '記録の引っこし' }); on('記録の引っこし'); assert.equal(M().items.find((i) => i.label === '引きつぎ先を えらぶ').sub, 'いまは 夜桜はなび'); on('引きつぎ先を えらぶ'); on('夜桜はなび'); assert.equal(M().items[M().index].label, '引きつぎ先を えらぶ', '自分を選んだら、前の段へ戻る'); assert.equal(now(), '0/0 3/2 0/0');
    on('引きつぎ先を えらぶ'); on('大鹿ニク'); on('入れかえる'); assert.equal(now(), '0/0 0/0 3/2'); window.tapk('Escape'); assert.equal(M().items[M().index].label, '引きつぎ先を えらぶ'); assert.equal(talk(), '', '一覧の文が、ほかの段に残った');
    save.reset(); app.go('home', { open: 'settings', at: '記録の引っこし' }); on('記録の引っこし'); assert.ok(!M().items.some((i) => i.label === '引きつぎ先を えらぶ'), '引きついだ物が無い人にも、行が出た');
    save.data = JSON.parse(was); save.store(); app.go('home'); tick(60); ok('引きつぎ先を選びなおす'); }

  // 3. 設定：開く → もどる。中から開いた画面は、設定の同じ行へ戻る
  const pick = (label) => { const m = window.__menu; m.index = m.items.findIndex((i) => i.label === label); assert.ok(m.index >= 0, label); window.tapk('Enter'); };
  walk('settings'); window.tapk('Enter'); assert.ok(home.busy); assert.equal(app.sceneName, 'home');
  for (const [row, scene, up] of [['更新履歴', 'history'], ['クレジット', 'credits'], ['操作の設定', '', [['キーの割り当て', 'keys'], ['パッドの割り当て', 'pad']]]]) {
    pick(row);
    for (const [r, s] of up || [[row, scene]]) { if (up) pick(r); assert.equal(app.sceneName, s); tick(5); window.tapk('Escape'); assert.equal(app.sceneName, 'home'); assert.ok(home.busy, `${s} から、設定へ戻らない`); assert.equal(window.__menu.items[window.__menu.index].label, r); }
    if (up) window.tapk('Escape');
  }
  window.tapk('Escape'); assert.ok(!home.busy); assert.equal(home.cur, 'settings'); assert.equal(app.sceneName, 'home'); ok('設定');
  // 記録を書き出す：コピーに失敗したら文字の窓を出す。失敗が届く前に設定を閉じていたら、出さない
  { const nav = navigator, had = nav.clipboard, prompt = window.prompt; let shown = 0, fail; window.prompt = () => { shown += 1; return null; };
    nav.clipboard = { writeText: () => new Promise((_, no) => { fail = no; }) };
    const go = async (leave) => { app.go('home', { open: 'settings' }); pick('記録の引っこし'); pick('記録を書き出す'); if (leave) app.go('home'); fail(new Error('x')); await new Promise((r) => setTimeout(r, 200)); };
    await go(false); assert.equal(shown, 1, '開いている間は、文字の窓を出す'); await go(true); assert.equal(shown, 1, '閉じたあとに、文字の窓が開いた');
    nav.clipboard = had; window.prompt = prompt; app.go('home'); ok('記録の書き出し'); }

  // 4. ものがたりのカード：まだ終えていない最初の話。やめるとホームへ。終えると、つぎの話へ
  const next = STAGES.find((s) => !save.data.cleared[s.id]);
  save.data.doctor = true; // 1度だけ出る博士は、もう見たことにする
  const start = () => { walk('story'); window.tapk('Enter'); assert.ok(until(() => { if (app.sceneName === 'prologue') { tick(40); window.tapk('Escape'); } return app.sceneName === 'play'; }, 60), app.sceneName); tick(5); };
  start(); assert.equal(window.W().level.name.slice(0, 2), '第一'); assert.equal(next.id, 's1');
  window.tapk('Escape'); { const m = window.__menu; m.index = m.items.length - 1; window.tapk('Enter'); } assert.equal(app.sceneName, 'home', 'やめると、ホームへ戻らない');
  save.data.cleared.s1 = true; app.go('home'); start(); assert.equal(window.W().level.name.slice(0, 2), '第二');
  // 結果の「つぎの話へ」で続けても、戻り先はホームのまま
  const { storyParams } = await import('/src/menus.js');
  assert.equal(storyParams(app, 's2', 'home').back, 'home'); assert.equal(storyParams(app, 's2').back, 'select');
  // 全部終えた人は、カードが話えらびになる
  const keep = save.data.cleared; save.data.cleared = Object.fromEntries(STAGES.map((s) => [s.id, true]));
  app.go('home'); assert.ok(!home.items.some((i) => i.key === 'pick')); walk('story'); window.tapk('Enter'); assert.equal(app.sceneName, 'select');
  save.data.cleared = keep; app.go('home'); ok('ものがたりのカード');

  // 5. ひとこと：キャラを押すと替わる。どのキャラでも、全部の文が出る
  for (const c of CHARACTERS) {
    await assets.loadChar(c.key); save.data.char = c.id; app.go('home'); tick(20);
    const said = new Set(); for (let i = 0; i < 12; i += 1) { const was = home.line; press('char'); tick(30); assert.notEqual(home.line, was, `${c.id}：押しても替わらない`); said.add(home.line); }
    assert.ok(HOME_LINES[c.id].lines.every((l) => said.has(l)), `${c.id}：出ない文がある`);
  }
  save.data.char = ''; ok('ひとこと');

  // 5の2. ひとことの声：人が押したときだけ鳴る。つぎの1本だけを先に読む。続けて押すと、前の声を止める。声の無いキャラ・音量0では鳴らない。出るときに、止めて手放す
  { const a = app.audio, names = ['voice', 'voiceReady', 'voiceLeft', 'stopVoice', 'warmVoices', 'dropVoices'], real = names.map((n) => a[n]), vol = a.getVolume('voice');
    let log = [], warm = [], drop = [], left = -9; const has = (n) => /^(zannenin|mahou)_home_/.test(n);
    Object.assign(a, { voice(n) { log.push(n); left = 4; return true; }, voiceReady: has, voiceLeft: () => left, stopVoice() { if (left > 0) log.push('止'); left = -9; }, warmVoices(l) { warm.push(...l); }, dropVoices(l) { drop.push(...l); } });
    a.setVolume('voice', 0.8);
    const into = (id) => { app.go('title'); save.data.char = id; log = []; warm = []; drop = []; left = -9; app.go('home'); tick(60); };
    for (const id of ['zannenin', 'mahou']) {
      into(id); assert.deepEqual(log, [], `${id}：入っただけで声が鳴った`); assert.equal(warm.length, 1, `${id}：先に読むのは1本だけ（${warm}）`);
      const first = warm[0]; press('char'); tick(5); assert.deepEqual(log, [first], '先に読んだ声と、鳴った声がちがう'); assert.equal(first, voiceOfLine(id, home.line)); assert.ok(first.startsWith(`${id}_home_`));
      press('char'); tick(5); assert.deepEqual(log, [first, '止', voiceOfLine(id, home.line)], '続けて押しても、前の声が止まらない');
      app.go('select'); assert.equal(log.at(-1), '止', 'ホームを出ても、声が止まらない'); assert.deepEqual(drop, homeVoices(id).map(([v]) => v));
    }
    into('zannenin'); left = 3; app.go('select'); assert.deepEqual(log, [], '押していないのに、ほかの声を止めた');
    into('nike'); press('char'); tick(200); assert.deepEqual(log, []); assert.ok(home.line);
    a.setVolume('voice', 0); into('zannenin'); press('char'); tick(200); assert.deepEqual([log, warm], [[], []], 'ボイスの音量が 0 なのに、鳴らした・読んだ'); assert.ok(home.line);
    a.setVolume('voice', vol); names.forEach((n, i) => { a[n] = real[i]; }); save.data.char = ''; app.go('home'); tick(5); ok('ひとことの声'); }

  // キャラの大きさ：全キャラが、ゲームの中（playerScale）の同じ倍（HOME_ZOOM）で立つ。差は2%まで。コマの間の比は、コマごとの倍率（frameRel）を足しても同じ
  const { homeScale, homeSheets, bubbleAt, HOME_ZOOM, BUBBLE, FEET } = await import('/src/home.js'), { playerScale } = await import('/src/player.js');
  for (const c0 of CHARACTERS) for (const more of [{}, { frameRel: { 'p-idle': { 0: 0.9, 2: 1.1 } } }]) {
    const c = { ...c0, skey: c0.key, ...more }, sh = assets.sheet(`${c.key}p-idle`), near = (a, b, d, what) => assert.ok(Math.abs(a / b - 1) < d, `${c.id}：${what}（${a} と ${b}）`);
    for (let f = 0; f < sh.n; f += 1) near(homeScale(c, sh, f) / homeScale(c, sh), playerScale('p-idle', c, f) / playerScale('p-idle', c), 1e-9, `${f}コマ目の比`);
    if (more.frameRel) continue;
    near(homeScale(c, sh), playerScale('p-idle', c) * HOME_ZOOM, 0.02, '全体の大きさ');
    // 頭は上の帯（y 96 まで）に入らず、足もとは台の上（絵の足の線から2px まで）。息と跳ねの前の、置いた形で見る。色ちがいも同じ
    for (const name of [`${c.key}p-idle`, ...colorsOf(c).map((x) => `${x.key}p-idle`)]) {
      await assets.loadHome(name); const s = assets.sheet(name); assert.ok(s, name);
      s.bbox.forEach((b, f) => { const k = homeScale(c, s, f), top = FEET.y + (b.y - s.ay) * k, foot = (b.y + b.h - s.ay) * k;
        assert.ok(top >= 96, `${name} ${f}：頭が、上の帯に入る（${top}）`); assert.ok(Math.abs(foot) <= 2, `${name} ${f}：足もとが、台から ${foot} ずれる`); });
      // 吹き出し（名札は上へ20、しっぽは左へ20）：上の帯・右の列・下の列に掛からない。しっぽの先は、頭と腰の間の高さで、体のすぐ右
      const p = bubbleAt(c, s), b = s.bbox[0], k = homeScale(c, s), tall = b.h * k, tip = p.y + BUBBLE.tail - (FEET.y - tall), gap = p.x - 20 - (FEET.x + (b.x + b.w - s.ax) * k);
      assert.ok(p.y - 20 >= 96 && p.x + BUBBLE.w <= 812 && p.y + BUBBLE.h <= 600, `${name}：吹き出しが、ほかの物に掛かる（${p.x}, ${p.y}）`);
      assert.ok(tip > 0 && tip < tall / 2 && gap > -10 && gap < 60, `${name}：吹き出しが、顔から離れている（高さ ${tip}、間 ${gap}）`);
    }
  }
  assert.deepEqual(homeSheets(CHARACTERS[0]), [`${CHARACTERS[0].key}p-idle`]); ok('キャラの大きさと、吹き出しの位置');

  // 6. サブメニュー：札（押せる範囲は、見た目より広い）と、必殺技のキー。開いている間は、ホームが動かない
  app.go('home'); tick(5); assert.equal(itemAt(home.items, { x: 640, y: 14 }), null); tap(640, 14); assert.equal(window.__menu.items[0].label, 'キャラクター'); const at = home.cur;
  window.tapk('ArrowDown'); assert.equal(home.cur, at); window.tapk('Escape'); assert.equal(app.sceneName, 'home'); ok('サブメニュー');

  // 7. 更新履歴の印：はじめての人には出さない。見ていない版があれば出て、更新履歴を開くと消える
  localStorage.setItem('zanact.news.v1', '0.0.1'); assert.equal(news.unread, true); app.go('history'); tick(2); assert.equal(news.unread, false); ok('更新履歴の印');

  // 8. はじめての人：題名 → ホーム → 先へ進むと、操作のおけいこ → 行こうとした先
  localStorage.setItem('zanact.news.v1', '0.0.1'); tutorialFlag.clear(); app.go('title'); tick(2); window.tapk('Enter'); assert.equal(app.sceneName, 'home'); assert.equal(news.unread, false);
  press('settings'); assert.ok(home.busy, '設定は、おけいこの前に触れる'); window.tapk('Escape');
  const real = app.scenes.play; let got = null; app.scenes.play = { enter(p) { got = p; }, exit() {}, update() {}, draw() {} }; // おけいこの札は、画面の部品（DOM）なので、ここでは渡る所まで
  press('shop'); assert.equal(app.sceneName, 'play'); assert.equal(got.from, 'tutorial', 'おけいこへ回らない');
  tutorialFlag.mark('skip'); got.onExit(); assert.equal(app.sceneName, 'shop', 'おけいこのあと、行こうとした先へ行かない');
  app.scenes.play = real; app.go('home'); assert.equal(news.unread, false, 'おけいこのあとに、更新履歴の印が出る'); ok('はじめての人');

  tick(5); assert.deepEqual(errors, []);
  console.log('ホームの通し：すべて通った');
}
