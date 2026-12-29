// 前後の比べ（tools/frame-trace.mjs）の、メニューの画面の場面。題名・話えらび・話のくわしい画面・布教所・キャラクター・自作ステージ・結果・称号・図鑑・うでだめしの、枝の1つずつまで通す。
// 記録がうまった形・足りない形、絵を待つ間のとりやめ、読めなかったとき、マウスとタッチを、決まった順に試す。frame-trace.mjs の run から呼ぶ（単独では動かない）。
// 決まり：Math.random は使わない。読みこみなどを待つときは await rest()（待つ間はコマを進めないので、PC の早さで結果がぶれない）。
export async function menuScenes({ app, scene, step, tap, who, rest, until, put, errors, kit, sounds }) {
  const { save, cleanRecord } = await import('/src/save.js'), { assets } = await import('/src/assets.js'), { CHARACTERS } = await import('/src/characters.js');
  const { STAGES } = await import('/src/levels.js'), { MEDALS, DEX } = await import('/src/records.js'), { RIVALS } = await import('/src/dex-rivals.js');
  const { saveUserLevel, encodeShare, userStages } = await import('/src/userlevels.js'), { askCard } = await import('/src/dialog.js'), { TOUCH_CAPABLE: touch } = await import('/src/input.js');
  const { tutorialFlag } = await import('/src/tutorial-flag.js'), { TRICKS } = await import('/src/trick-levels.js');
  const ids = STAGES.map((s) => s.id), last = ids[ids.length - 1], menu = () => window.__menu;
  const some = (list, v) => Object.fromEntries(list.map((id, i) => [id, typeof v === 'function' ? v(i) : v]));
  const best = (list, rank, o = {}) => some(list, (i) => ({ time: 61 + i * 7, maxCombo: 5 + i, rank, ...o }));
  const FEATS = { st: some(ids, true), kills: 999, combo: 99, boss: 9, s: true, nd: true, hard: true, sp: true };

  const DEXED = { dex: some([...DEX.filter((_, i) => i % 3).map((e) => e.id), RIVALS[1].id], (i) => i + 1), met: { [RIVALS[0].id]: true, [RIVALS[1].id]: true } };

  // ---- 用意と操作 ----
  // 何も無い記録から始めて、使うキャラと、要る中身だけを入れる
  const rec = async (id = '', o = {}) => { save.data = cleanRecord({}); await who(id); Object.assign(save.data, { coins: 5000, ...o }); };
  const go = (name, p, k = 12) => { app.go(name, p); step(k); };
  // 行を名前で選ぶ・決める。click・over：画面の場所を押す・乗せる（画面の座標）
  const row = (re) => { const i = menu().items.findIndex((x) => re.test(x.label)); if (i < 0) throw new Error(`行が無い：${re}（${menu().items.map((x) => x.label)}）`); menu().index = i; };
  const pick = (re, k = 12) => { row(re); step(2); tap('Enter', k); };
  const over = (x, y, k = 1) => { Object.assign(app.pointer, { x, y, moved: true }); step(k); };
  const click = (x, y, k = 1) => { Object.assign(app.pointer, { x, y, moved: true, clicked: true }); step(k); };
  const rowAt = (re) => { const m = menu(), r = m.place().rect(m.items.findIndex((x) => re.test(x.label)) - m.scroll); return [r.x + 40, r.y + r.h / 2]; };
  // 話えらびを、第一章の札で開く（第一章を終えた記録では、第二章の札で開くため）
  const first = () => { go('select', undefined, 4); if (app.scene.chapter > 1) tap('ArrowLeft', 4); };
  // 遊びの画面から、ポーズの「やめる」で戻る
  const leave = () => { if (app.sceneName !== 'play') return; step(150); tap('Escape', 6); pick(/^やめる|エディタへ戻る/, 10); if (app.sceneName === 'play') pick(/^持ち帰らずに/, 10); };
  // その絵を、まだ読んでいないことにする／その間だけ読めないことにする（やり直しの待ちは縮める。わざとの失敗は、エラーに数えない）
  const forget = (key) => { for (const s of [assets.sheets, assets.images, assets.cuts, assets.lazy, assets.charState]) for (const n of Object.keys(s)) if (n.includes(key)) delete s[n]; };
  const failing = async (re, f) => {
    const real = globalThis.setTimeout, had = errors.length; globalThis.setTimeout = (g, ms, ...a) => real(g, Math.min(ms || 0, 3), ...a); window.__fail = re;
    try { await f(); } finally { window.__fail = null; globalThis.setTimeout = real; errors.length = had; }
  };
  // ページを開く札：1回おきに、開けた・断られた
  let opened = 0; window.open = (u) => { put('音', `ページを開く ${u}`); opened += 1; return opened % 2 ? {} : null; };
  // ステージ工房は、本物の HTML が要るので、開いた事だけを書きとめる
  const { editor } = app.scenes; app.scenes.editor = { enter() { put('音', '工房を開く'); }, exit() {}, update() {}, draw() {} };
  // 画面いっぱいを、決まった間で、順に乗せて押す。ほかの画面へ移ったら、入り直す。box：押す範囲（ふだんは、サブメニューの札より下）
  const sweep = async (name, p, prep = () => {}, box = null) => {
    const enter = () => { app.go(name, p); prep(); step(2); }; enter();
    const [x0, y0, x1, y1, dx, dy] = box || [60, app.scene.quick ? 100 : 50, 1280, 720, 100, 40];
    for (let y = y0; y < y1; y += dy) {
      for (let x = x0; x < x1; x += dx) { over(x, y); if (app.sceneName === name) click(x, y); if (app.sceneName !== name) enter(); }
      await rest(); step();
    }
  };
  // 横持ちのスマホで、左下のスティックと右下の「決定」「戻る」が画面に重なる形（本物では、HTML の部品の場所から測る）
  const zones = async (f) => {
    const put2 = (k, v) => Object.defineProperty(app, k, { configurable: true, enumerable: true, ...v }), was = ['padZone', 'btnZone'].map((k) => [k, Object.getOwnPropertyDescriptor(app, k)]);
    if (touch) { put2('padZone', { get: () => ({ x: 150, y: 560, r: 110, hit: 130 }) }); put2('btnZone', { get: () => [{ x: 1190, y: 640, r: 56 }, { x: 1080, y: 670, r: 44 }] }); }
    try { await f(); } finally { for (const [k, d] of was) put2(k, d); }
  };

  // ---- 題名・話えらび・布教所 ----
  await scene('画面の中：題名', async () => {
    for (const [id, bare] of [['', false], ['erise', true]]) {
      await rec(id); const { images } = assets, logo = images['logo-title']; if (bare) { delete images['logo-title']; forget(`${id}/title-kv`); }
      go('title', undefined, 80); if (bare) tap('Enter', 20); else click(300, 460, 20);
      images['logo-title'] = logo;
    }
    const was = app.portrait; app.portrait = true; go('title'); app.portrait = was;
  });
  await scene('画面の中：話えらび', async () => {
    // ほかのキャラで済み・苦行・荒行・未着手が混ざった一覧。最初の未着手が終わりのほうだと、ラスボスの絵を先に読む
    const mixed = async (n) => {
      await rec('erise', { cleared: some(ids, true), best: best(ids.slice(0, -1), 'A') }); await who('');
      Object.assign(save.data, { cleared: some(ids.slice(0, n), true), best: { ...best(ids.slice(0, n), 'S'), s2: { time: 90, maxCombo: 3, rank: 'A', hard: true }, s3: { time: 91, maxCombo: 3, rank: 'B', hard: true, luna: true }, s1: { time: 50, maxCombo: 1 } }, seals: { s1: [true, true, true], s2: [true] } });
    };
    await rec(); go('select'); await mixed(3); delete save.data.best.s2; go('select'); await mixed(ids.length - 2); go('select'); await rest(); step(5);
    await mixed(ids.length); const how = Object.getOwnPropertyDescriptor(tutorialFlag, 'how'); Object.defineProperty(tutorialFlag, 'how', { configurable: true, get: () => 'clear' }); go('select'); Object.defineProperty(tutorialFlag, 'how', how);
    for (const re of [/おけいこ/, /エンディング/, /修行場/, /布教所/, /もどる/]) { first(); pick(re, 30); leave(); }
    // 始める前の小話・博士を送る（押さない間を1秒ほど空けないと、送れない場面がある）
    for (const id of ['s1', 's2', 's19']) { first(); row(new RegExp(`^${STAGES.find((s) => s.id === id).make().name}$`)); tap('Enter', 40); await rest(); for (let i = 0; i < 60 && app.sceneName !== 'play'; i += 1) { tap(i % 8 === 7 ? 'Escape' : 'Enter', 60); await rest(); } leave(); }
    go('select', undefined, 4); tap('Escape', 4);
    // 章の札：キー・押す・開く前（第二章の中は、断りの1行だけ）
    first(); for (const k of ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowLeft']) tap(k, 6); for (const t of [...(app.scene.tabs || [])].reverse()) click(t.x + t.w / 2, t.y + t.h / 2, 6);
    await rec(); first(); tap('ArrowRight', 12); tap('Enter', 12);
  });
  await scene('画面の中：話のくわしい画面', async () => {
    const run = (list, rank, o) => ({ cleared: some(list, true), best: best(list, rank, o), ending: false, seals: some(list, (i) => i % 8) });
    // まっさら／自分だけ・ほかのキャラだけ・両方（苦行・荒行・成績の無い済）／全員が終えた／知らない話
    for (const by of [{}, { zannenin: run(ids.slice(0, 3), 'S', { hard: true }), erise: run(ids.slice(2, 6), 'A'), nike: run(ids.slice(2, 4), 'B', { hard: true, luna: true }) }, Object.fromEntries(CHARACTERS.map((c) => [c.id, run(ids, 'A', { hard: true, luna: true })]))]) {
      await rec(); Object.assign(save.data.by, by); delete save.data.best.s2;
      for (const id of ['s1', 's2', 's3', 's4', last]) { go('storyinfo', { id }, 20); await rest(); step(4); }
    }
    Object.assign(save.data, DEXED); go('storyinfo', { id: 'nai' }, 20); go('storyinfo', { id: 's3' }, 4); tap('Enter', 4); tap('Escape', 20);
    // 話えらびから入って、もどる（行・戻るキー）と、元の行
    for (const k of [['Escape'], ['ArrowDown', 'Enter']]) { first(); for (let i = 0; i < 5; i += 1) tap('ArrowDown', 1); tap('Enter', 24); for (const x of k) tap(x, 6); }
    tap('KeyV', 4); tap('ArrowDown', 2); tap('Enter', 4); tap('KeyV', 6);
  });
  await scene('画面の中：布教所', async () => {
    for (const id of ['', 'erise', 'niku']) {
      await rec(id, { coins: 1000 }); save.data.skills = {}; go('shop', { back: 'select' });
      for (let i = 0; i < menu().items.length; i += 1) { menu().index = i; step(2); }
      for (const at of [0, 0, 1, 2, 3, 4]) { menu().index = at; tap('Enter', 6); } save.data.skills = {}; save.data.coins = 1; go('shop', { back: 'select' }); for (const at of [0, 1, 2]) { menu().index = at; tap('Enter', 6); } // 買う・もう1つ・金貨が足りない
      save.data.medals = {}; save.data.coins = 99999; for (let k = 0; k < 4; k += 1) { menu().index = 0; tap('Enter', 6); } menu().index = 0; tap('Enter', 6); pick(/もどる/);
    }
    // 記録を消す：やめる3通りと、消す
    go('shop'); for (const f of [() => tap('Enter', 8), () => tap('Escape', 8), () => pick(/やめる/)]) { pick(/さいしょから/); f(); }
    pick(/さいしょから/); pick(/すべて消す/, 30); tap('Escape', 8);
  });

  // エンディング：帰り道 → 一枚絵 → 終わりまで。早送り・途中でとばす・キャラごとの絵
  await scene('画面の中：エンディング', async () => {
    await rec('', { cleared: some(ids, true), best: best(ids, 'A'), ...DEXED }); go('ending', { back: 'select' }, 60 * 75); for (const k of ['Enter', 'ArrowDown', 'Enter', 'Escape']) { if (app.sceneName === 'ending') tap(k, 120); }
    await rec('erise', { cleared: some(ids, true) }); go('ending', { back: 'home', keep: false }, 200); window.kd('Enter'); step(200); window.ku('Enter'); tap('Escape', 120); if (app.sceneName === 'ending') tap('Escape', 60);
  });

  // ---- キャラクター ----
  const PANEL = [60, 330, 660, 710, 65, 22]; // 左下の、紹介の札と「もどる」
  await scene('画面の中：キャラクター（色・実績の板・立ち姿）', async () => {
    await rec('', { feats: some(CHARACTERS.map((c) => c.id), () => ({ ...FEATS })) }); for (const c of CHARACTERS) if (c.key) forget(c.key);
    go('chars'); await rest(); step(20); await rest();
    for (let i = 0; i <= CHARACTERS.length; i += 1) {
      menu().index = i; step(12); await rest(); step(4); for (const k of ['ShiftLeft', 'ShiftLeft', 'ShiftLeft', 'KeyB', 'ShiftLeft']) tap(k, 5); await rest(); step(10); tap('KeyB', 10);
    }
    menu().index = 1; step(2); tap('KeyB', 10); click(...rowAt(new RegExp(`^${CHARACTERS[2].name}$`)), 4); menu().index = CHARACTERS.length; step(4); tap('Escape', 12); tap('Escape', 12); // 板を閉じる → 出る
    // 上下左右でひと回り・マウスを乗せてとどまる
    go('chars'); for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowUp']) tap(k, 4); over(...rowAt(new RegExp(`^${CHARACTERS[4].name}$`)), 12);
    // 1つも解放していない形・クレジットから戻った形・板を開いた形・来た画面へ戻る形
    save.data.feats = {}; go('chars', { char: 'erise' }); tap('ShiftLeft', 5); go('chars', { feats: true }, 20); tap('Escape', 12);
    go('chars', { back: { scene: 'select', params: {} } }); pick(/もどる/);
  });
  // 制作者の行の、いまは使っていない形（名前だけ・リンク1つ・4つより多い）。この場面の間だけ、作り物の制作者を足す
  await scene('画面の中：キャラクター（制作者の行の形）', async () => {
    const { MAKERS } = await import('/src/credits.js'), link = (i) => ({ kind: 'other', label: `見本${i}`, url: `https://example.com/${i}`, on: ['card'] }), n = MAKERS.length;
    for (const [id, k] of [['nike', 0], ['erise', 1], ['non', 4]]) MAKERS.push({ id: `test-${id}`, name: { text: '見本の名前', on: ['card'] }, links: Array.from({ length: k }, (_, i) => link(i)), roles: [{ role: 'character', of: [id] }], consent: { state: 'ok' } });
    await rec('', { feats: { erise: { ...FEATS } } }); for (const char of ['nike', 'erise', 'non']) await sweep('chars', { char }, undefined, PANEL); MAKERS.length = n;
  });
  for (const on of [false, true]) await scene(`画面の中：キャラクター（決める・待つ・とりやめ・読めない）${on ? '・タッチ' : ''}`, async () => {
    await rec('', { feats: { erise: { ...FEATS } } }); const wait = (id, color) => { forget(`${id}`); app.go('chars', { char: id }); step(3); if (color) tap('ShiftLeft', 3); tap('Enter', 5); };
    for (const k of ['ArrowDown', 'Escape', 'ShiftLeft', 'Enter']) { wait('erise', true); tap(k, 4); await rest(); step(10); }
    wait('erise', true); tap('KeyB', 12); await rest(); step(60); tap('Enter', 60); tap('Escape', 30); // 板を開いて待つ → 決まる → 変身のムービー
    await rest(); app.go('chars'); step(12); tap('Enter', 30); // もう選んでいるキャラ（ムービーなし）
    wait('hanabi'); await rest(); step(120); await rest(); app.go('title'); step(2);
    // 立ち姿が読めない・決めたあとの絵が読めない
    await failing(/niku\//, async () => { forget('niku'); app.go('chars', { char: 'niku' }); step(30); await until(() => false, 60); step(20); });
    await failing(/niku\/p-attack\.json/, async () => { wait('niku'); await until(() => app.scene.waiting?.state === 'bad'); step(20); });
    // とどまっている間の先読みと、色を替えて「戻る」で出たあとの読みこみ
    forget('erise'); app.go('chars', { char: 'erise' }); for (let i = 0; i < 30; i += 1) { step(6); await rest(); } tap('ShiftLeft', 4); tap('Escape', 20);
    save.data.char = 'erise'; save.data.colors = {}; forget('erise-2p'); app.go('chars'); step(4); await rest(); tap('ShiftLeft', 4); for (let i = 0; i < 14; i += 1) { step(6); await rest(); }
    save.data.colors = {}; forget('erise-2p'); app.go('chars'); step(4); tap('ShiftLeft', 4); tap('Escape', 4); await until(() => app.heavyReady); step(10);
  }, on);

  // ---- 自作ステージ ----
  await scene('画面の中：自作ステージ', async () => {
    await rec(); go('userlevels'); const lv = (name, o = {}) => ({ ...kit(false), name, ...o });
    for (const n of [2, 9]) {
      for (let i = 0; i < n; i += 1) saveUserLevel(lv(`作った面${i}`, i === 1 ? { theme: 'どこでもない' } : {}), `u${i}`);
      go('userlevels'); for (let i = 0; i < menu().items.length; i += 1) tap('ArrowDown', 2); pick(/面1/, 40); await rest(); leave();
    }
    // 開いている間に、クラウドの分が届く
    go('userlevels'); menu().index = 3; userStages.apply([userStages.entry('u20', lv('届いた面'), Date.now())], ['u0']); step(6); userStages.owner = 'だれか'; go('userlevels'); userStages.owner = '';
    // 共有コード：やめる・こわれている・だめな所がある・そのまま遊べる・待つ間に出る
    const paste = async (code) => { go('userlevels'); pick(/共有コード/, 4); await rest(); const c = askCard(); if (!c) return; if (code == null) { c.decide(); c.finish(null); await rest(); step(5); return; } c.field.value = code; const was = sounds(), at = app.sceneName; c.decide(); await until(() => app.sceneName !== at || sounds() > was); step(20); };
    const codes = [null, 'これは共有コードではない', JSON.stringify(lv('はじまりが無い', { ents: [] })), await encodeShare(lv('もらった面'))];
    for (const c of codes) { await paste(c); if (c === codes[2]) { tap('Enter', 20); leave(); await paste(c); await paste(c); } } leave();
    go('userlevels'); pick(/共有コード/, 4); await rest(); askCard().field.value = codes[3]; askCard().decide(); for (let i = 0; i < 12; i += 1) await null; app.go('home'); await until(() => false, 60); step(4); // 読みとる間に出る
    go('userlevels'); row(/共有コード/); step(2); tap('Enter', 1); app.go('home'); await rest(); step(4);
    go('userlevels'); pick(/つくる/, 4); await rest(); app.go('title'); step(2); go('userlevels'); pick(/もどる/);
    for (let i = 0; i < 9; i += 1) userStages.apply([], [`u${i}`, 'u20']);
  });

  // ---- 結果 ----
  const stats = (o = {}) => ({ name: '結果の面', time: 83.4, kills: 21, maxCombo: 12, coins: 34, deaths: 1, par: 90, foes: 30, foeKills: 21, seals: { got: 2, all: 3 }, diff: 'normal', ...o });
  const got = (o = {}) => ({ rank: 'B', score: 71, parts: { hurt: 20, lives: 10, fight: 20, time: 21 }, medals: [], feats: [], colors: [], ...o });
  const thing = (n, name) => Array.from({ length: n }, (_, i) => ({ id: `${name}${i}`, name: `${name}${i}`, label: `${i + 2}P`, desc: '' }));
  const RESULTS = [
    ['話・S・全部つき', { from: 'story', stageId: 's3', stats: stats({ diff: 'lunatic', deaths: 0, foes: 0 }), rec: got({ rank: 'S', newBest: true, newRank: true, medals: thing(2, '称号'), feats: thing(3, '実績'), colors: thing(1, '色') }), gacha: { mode: 'stock', tickets: 3 } }],
    ['話・A・実績だけ', { from: 'story', stageId: ids[ids.length - 2], back: 'home', stats: stats({ diff: 'hard' }), rec: got({ rank: 'A', newRank: true, feats: thing(1, '実績') }) }],
    ['話・C・称号だけ・ゴールが最後の話', { from: 'story', stageId: last, stats: stats({ seals: null }), rec: got({ rank: 'C', medals: thing(1, '称号'), parts: { hurt: 0, lives: 0, fight: 40, time: 0 } }) }],
    ['最後の話・記録しない回', { from: 'story', stageId: last, stats: stats(), rec: got({ debug: true }) }],
    ['生き残り戦・ゴール・延長', { from: 'survival', stats: stats({ wave: 24, goal: true, extra: true, seals: null }), rec: got({ rank: 'S', label: '第 24 波まで', newGoal: true, newBest: true, parts: null }) }],
    ['生き残り戦・二度目のゴール', { from: 'survival', stats: stats({ wave: 20, goal: true, seals: null }), rec: got({ parts: null, newBest: true }) }],
    ['知らない難しさ', { from: 'story', stageId: 's1', stats: stats({ diff: 'むかしの難しさ' }), rec: got() }],
    ['生き残り戦・途中', { from: 'survival', stats: stats({ wave: 7, seals: null }), rec: got({ parts: null, newBest: true }) }],
    ['生き残り戦・ゴールの波', { from: 'survival', stats: stats({ wave: 20, seals: null }), rec: got({ parts: null }) }],
    ['工房・ランクなし', { from: 'editor', stats: stats(), rec: null }],
  ];
  const result = (p, bare = false) => app.go('result', { retry: () => app.go('select'), ...(bare ? {} : { onExit: () => app.go('select') }), ...p });
  await scene('画面の中：結果（出る順・早送り・行）', async () => {
    for (const [i, [, p]] of RESULTS.entries()) {
      await rec(['', 'mahou', 'erise', 'oto', 'niku'][i % 5]); result(p); step(i % 2 ? 30 : 260); if (i % 2) { tap(['Enter', 'KeyX', 'Escape'][i % 3], 60); }
      tap('ArrowDown', 3); tap('Escape', 4); tap('Escape', 10);
    }
    await rec(); for (const [name, re] of [[0, /つぎの話/], [0, /布教所/], [0, /もう一度/], [0, /シェア/], [0, /難しさ/], [1, /つぎの話/], [2, /エンディングへ/], [3, /エンディングへ/], [9, /もどる|戻る/]]) {
      result(RESULTS[name][1], name === 9); step(260); await rest(); pick(re, 12); if (/難しさ/.test(re.source)) for (let k = 0; k < 4; k += 1) tap('Enter', 3); await rest(); step(10); tap('Escape', 6);
    }
    // 出している間の連打（出し切るだけで、行は決まらない）。引いた物の札
    result(RESULTS[0][1]); for (let k = 0; k < 20; k += 1) tap('Enter', 2); step(40);
    const { audio } = app, { hasBgm } = audio; audio.hasBgm = () => true; result(RESULTS[3][1]); step(60); audio.hasBgm = hasBgm;
    const { PRIZES } = await import('/src/gacha-prizes.js'), q = PRIZES[0]; for (const r of [{ id: q.id, isNew: true }, { id: q.id, dup: true, coins: 5 }, { id: q.id }]) { result({ ...RESULTS[1][1], gacha: { mode: 'quick', results: [r] } }); step(280); }
    const clear = assets.images['result-clear']; delete assets.images['result-clear']; result(RESULTS[2][1]); step(60); assets.images['result-clear'] = clear;
  });

  // ---- 称号・図鑑・うでだめし ----
  await scene('画面の中：称号', async () => {
    await rec('', { medals: some(MEDALS.filter((_, i) => i % 2).map((m) => m.id), true), cleared: some(ids, true), ...DEXED }); go('medals', undefined, 20); pick(/図鑑/); go('medals'); pick(/もどる/); go('medals'); tap('Escape', 6);
  });
  await scene('画面の中：図鑑', async () => {
    const n = DEX.length, walk = async () => {
      go('dex'); for (let i = 0; i < 8; i += 1) tap('ArrowLeft', 1); for (let i = 0; i < 6; i += 1) tap('ArrowUp', 1);
      for (let r = 0; r < Math.ceil(n / 7); r += 1) { for (let i = 0; i < 7; i += 1) tap(r % 2 ? 'ArrowLeft' : 'ArrowRight', 1); tap('ArrowDown', 1); }
      for (let i = 0; i < RIVALS.length; i += 1) tap('ArrowLeft', 2); for (let i = 0; i < RIVALS.length; i += 1) { tap('Enter', 3); await rest(); step(3); tap('Enter', 3); await rest(); step(4); tap('ArrowRight', 2); }
      tap('ArrowUp', 2); tap('ArrowDown', 2); tap('ArrowDown', 2); for (const k of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown']) tap(k, 2);
    };
    await rec(); await walk(); tap('Enter', 6); await rec('', DEXED); await walk(); tap('ArrowDown', 2); tap('Enter', 6); go('dex'); await rest(); step(4); tap('Escape', 4);
    // 相手役の札の、ページを開く所を押す
    for (let i = 0; i < 3; i += 1) { go('dex', undefined, 2); for (let k = 0; k < 9; k += 1) tap('ArrowDown', 1); while (menu().index >= 0) tap('ArrowUp', 1); for (let k = 0; k < RIVALS.length; k += 1) tap('ArrowLeft', 1); click(1000, 220, 2); await rest(); step(3); }
    const e = DEX[0].sheet, sheet = assets.sheets[e]; delete assets.sheets[e]; go('dex'); assets.sheets[e] = sheet; // 絵が無いとき
    await rec('', { dex: some([...DEX, ...RIVALS].map((e) => e.id), 7) }); go('dex'); await rest(); await walk(); pick(/称号/);
  });
  for (const on of [false, true]) await scene(`画面の中：うでだめし${on ? '・タッチ' : ''}`, async () => {
    const enemy = ['erise', 'hanabi'], open = (at) => go('challenge', at ? { at } : undefined, 4);
    const runs = { ...best(['rush', 'special1', 'special2', ...TRICKS.slice(0, 2).map((x) => x.id)], 'A'), special1: { time: 88, maxCombo: 4 }, daily: { time: 70, rank: 'B', maxCombo: 3, seed: 1 }, survival: { time: 300, maxCombo: 9, rank: 'S', wave: 21 } };
    await rec(); open(); for (let i = 0; i < menu().items.length; i += 1) { menu().index = i; step(4); }
    await rec('erise', { best: runs }); save.data.total.daily = 3; await who(''); open(); await rec('', { best: runs, cleared: { survival: true } }); const { dailySeed } = await import('/src/levels.js'); save.data.best.daily.seed = dailySeed(); open();
    for (const re of [/ボス連戦/, /生き残り/, /日替わり/, /気まぐれ/, /からくり/, /もどる/]) { open(); pick(re, 30); await rest(); leave(); } open(); tap('Escape', 4);
    open('日替わりの道'); { const { now } = Date; Date.now = () => now() + 864e5; const D = globalThis.Date; globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now()])); } }; step(4); globalThis.Date = D; Date.now = now; step(4); }
    // 相手の絵：とどまって読む・待つ間のとりやめ・そろって始まる・読めない
    for (const [i, id] of enemy.entries()) {
      const re = i ? /夜桜/ : /エリセ/, at = () => { forget(`${id}`); open(); row(re); };
      at(); step(20); await rest(); step(10); for (let k = 0; k < 24; k += 1) { step(6); await rest(); }
      for (const k of ['ArrowUp', 'Escape', 'Enter']) { at(); step(2); tap('Enter', 5); tap(k, 5); } await rest(); step(20);
      at(); step(2); tap('Enter', 3); await rest(); step(60); open(); pick(re, 20); leave(); forget(id); open(); const [x, y] = rowAt(re); click(x, y, 1); step(4); await rest(); step(10); leave();
      await failing(new RegExp(`${id}/`), async () => { at(); step(20); await until(() => false, 60); step(10); }); await failing(new RegExp(`${id}/p-attack\\.json`), async () => { at(); step(2); tap('Enter', 3); await until(() => app.scene.waiting?.state === 'bad'); step(20); });
    }
  }, on);

  // ---- マウスとタッチ：画面いっぱいを、順に乗せて押す（タッチでは、スティックとボタンが重なる形で） ----
  const full = async () => {
    await rec('', { feats: some(CHARACTERS.map((c) => c.id), () => ({ ...FEATS })), cleared: some(ids, true), best: best(ids, 'A'), ...DEXED }); for (let i = 0; i < 9; i += 1) saveUserLevel({ ...kit(false), name: `面${i}` }, `u${i}`);
  };
  const SWEEP = [['select'], ['storyinfo', { id: 's3' }, () => step(20)], ['shop'], ['userlevels'], ['medals'], ['dex', undefined, () => { for (let i = 0; i < 8; i += 1) tap('ArrowDown', 1); }], ['challenge'], ['chars'], ['chars', { feats: true }], ...['erise', 'nike', 'oto', 'non'].map((char) => ['chars', { char }, undefined, PANEL]), ['result', { ...RESULTS[0][1], retry: () => app.go('select') }, () => step(260)], ['result', { ...RESULTS[4][1], retry: () => app.go('select') }, () => step(260)]];
  for (const on of [false, true]) for (const [name, p, prep, box] of SWEEP) await scene(`${on ? 'タッチ' : 'マウス'}で押す：${name}${p?.char ? `・${p.char}` : p?.feats ? '・実績の板' : p?.from ? `・${p.from}` : ''}`, () => zones(async () => { await full(); await sweep(name, p, prep, box); }), on);
  app.scenes.editor = editor;
}
