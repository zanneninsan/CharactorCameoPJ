// キャラクターの画面と「実績の板」を、本物のゲームで通す（画面は出さない）。tools/chars.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ
// 単独なら：node tools/headless-duel.mjs --run tools/chars-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { CHARACTERS, charById } = await import('/src/characters.js');
  const { FEATS } = await import('/src/feats.js');
  const { BOARD, CLOSE, CLOSE_HIT } = await import('/src/feats-board.js');
  const { COLS, BACK } = await import('/src/char-tiles.js');
  const { save } = await import('/src/save.js');
  const { TOUCH_CAPABLE } = await import('/src/input.js');
  const { keyOpt } = await import('/src/keys.js');
  const { padOpt } = await import('/src/pad.js');
  const { watchDevice, menuButton } = await import('/src/ctltext.js');
  const app = window.__app, tick = window.__tick, ok = (name) => console.log(`ok ${name}`), key = window.tapk;
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  const sc = app.scenes.chars, n = FEATS.length;
  // いま出ている字と、その大きさ・濃さ
  const look = () => {
    const out = [], keep = { globalAlpha: 1 };
    sc.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s, x, y) => out.push({ s: String(s), x, y, font: o.font, fill: o.fillStyle, alpha: o.globalAlpha }) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 16 }) : /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop() {} }) : k === 'canvas' ? { width: 1280, height: 720 } : () => {}), set: (o, k, v) => { o[k] = v; return true; } }));
    return out;
  };
  const onBoard = () => look().filter((x) => x.x >= BOARD.x), px = (f) => +/(\d+)px/.exec(f)[1];
  const onlyBoard = () => look().some((x) => x.s === FEATS[0].name); // 板が出ているか（閉じている間は、右に名前と立ち姿が出る）
  const cur = () => window.__menu.items[window.__menu.index];
  // 上下左右のキーだけで、そのキャラのタイルへ
  const walk = (id) => { const m = window.__menu, i = CHARACTERS.findIndex((c) => c.id === id), r = (v) => Math.floor(v / COLS); for (let n = 0; n < 9 && (m.index >= CHARACTERS.length || r(m.index) !== r(i)); n += 1) key('ArrowDown'); for (let n = 0; n < 9 && m.index !== i; n += 1) key('ArrowRight'); assert.equal(m.index, i, `キーで行けない：${id}`); };
  const COLOR = 'ShiftLeft'; // 「ダッシュ」のボタン
  const click = (x, y) => { Object.assign(app.pointer, { x, y, clicked: true, moved: true }); tick(1); app.pointer.clicked = false; };
  const row = () => look().find((x) => x.s === '実績' && x.x < BOARD.x);
  save.data.feats = { erise: { st: { s1: true, s2: true }, kills: 63, combo: 18, boss: 1, s: true, nd: true } };

  // 0. 読む絵の分け方（README「キャラクターの画面で読む絵」）。いま読めている、ほかのキャラの絵の名前で見る
  {
    const { assets } = await import('/src/assets.js'), { currentChar, colorsOf } = await import('/src/characters.js'), { playerScale } = await import('/src/player-look.js');
    const rest = (ms) => new Promise((r) => setTimeout(r, ms)), others = CHARACTERS.filter((c) => c.key), keys = others.flatMap((c) => [c.key, ...colorsOf(c).map((x) => x.key)]);
    const got = () => [...Object.keys(assets.sheets), ...Object.keys(assets.images)].filter((n) => keys.some((k) => n.startsWith(k))).sort(), loading = () => look().some((x) => x.s === '読み込み中…');
    const until = async (fn, what) => { for (let i = 0; i < 600 && !fn(); i += 1) { tick(1); await rest(2); } assert.ok(fn(), what); };
    const to = (id) => { window.__menu.index = CHARACTERS.findIndex((c) => c.id === id); }, WAIT = '絵を読み込み中… そろったら、このまま進みます', waits = () => look().some((x) => x.s === WAIT);
    const idles = [...others.map((c) => `${c.key}p-idle`), 'erise-2p/p-idle'].sort(), feats0 = save.data.feats;
    save.data.feats = { erise: { ...feats0.erise, kills: 9999, combo: 99, st: { s1: true, s2: true, s3: true } } }; // エリセの色ちがいだけ、解放してある
    // 開いてすぐ閉じる：読みはじめた1体より先へは進まない
    app.go('chars'); tick(2); app.go('home'); await rest(60); assert.ok(got().length <= 1, `閉じたあとも読みつづける：${got()}`);
    // 開いたまま待つ：全員と、解放してある色の、待機の絵だけ。だれも「遊べる」にはならない
    app.go('chars'); await until(() => got().length >= idles.length, '待機の絵がそろわない'); await rest(60); assert.deepEqual(got(), idles);
    assert.ok(others.every((c) => !assets.charReady(c.key))); const sizes = {};
    for (const c of others) { to(c.id); tick(1); assert.ok(!loading(), `${c.name}の立ち姿が出ない`); sizes[c.id] = playerScale('p-idle', c); assert.ok(sizes[c.id] !== 0.45, '背丈の倍率が決まっていない'); }
    // 決める：待つ1行を出し、カーソルを動かす・「戻る」でとりやめ。そろったら、そのまま進んで、そのキャラで遊べる
    to('hanabi'); tick(1); key('Enter'); assert.ok(sc.waiting && waits(), '待つ1行が出ない'); key('ArrowDown'); tick(1); assert.ok(!sc.waiting && !waits(), 'カーソルを動かしても、とりやめない');
    to('nike'); tick(1); key('Enter'); if (sc.waiting) key('Escape'); assert.equal(app.sceneName, 'chars', '待っている間の「戻る」で、画面を出てしまう'); assert.equal(save.data.char, '');
    await rest(80); tick(3); assert.equal(app.sceneName, 'chars', 'とりやめたのに、進んでしまう');
    to('erise'); tick(1); while (!look().some((x) => /2P/.test(x.s) && /カラー：/.test(x.s))) key(COLOR); key('Enter'); await until(() => app.sceneName !== 'chars', 'そろっても、進まない');
    let me = currentChar(assets); assert.deepEqual([me.id, me.skey], ['erise', 'erise-2p/']);
    for (const n of [...assets.charJobs('erise/').names]) assert.ok(assets.sheet(`erise/${n}`) && assets.sheet(`erise-2p/${n}`), `決めたのに、${n} が無い`);
    for (const n of ['hud-face', 'cutin-special', 'result-clear', ...(charById('erise').stills || [])]) assert.ok(assets.img(`erise/${n}`), `決めたのに、${n} が無い`);
    assert.equal(playerScale('p-idle', charById('erise')), sizes.erise, '絵がそろうと、大きさが変わる');
    // どのキャラを決めても、手元にある絵は欠けない。ふれていないキャラの絵は、増えない
    assert.ok(!got().some((x) => /^(mahou|niku|vanilla|non|oto)\//.test(x) && !x.endsWith('p-idle')), '決めていないキャラの絵を読んでいる');
    // 読めないとき：進まず、知らせて、もう一度えらべる（やり直しの待ちは、縮めて試す）
    const real = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => real(f, Math.min(ms, 3), ...a); window.__fail = /niku\/p-attack\.json/;
    app.go('chars', { char: 'niku' }); await until(() => !loading(), '立ち姿が出ない'); key('Enter'); await until(() => !sc.waiting, '読めないのに、待ちつづける');
    assert.equal(app.sceneName, 'chars'); assert.ok(look().some((x) => /絵を読み込めなかった/.test(x.s))); assert.equal(save.data.char, 'erise'); window.__fail = null;
    key('Enter'); await until(() => app.sceneName !== 'chars', '読めるようになっても、進まない'); assert.equal(currentChar(assets).id, 'niku'); globalThis.setTimeout = real;
    for (const c of others) { app.go('chars', { char: c.id }); tick(1); key('Enter'); await until(() => app.sceneName !== 'chars', `${c.name}を決められない`); me = currentChar(assets); assert.equal(me.id, c.id); const has = [...assets.charJobs(c.key).names, ...(c.optSheets || [])].filter((n) => !assets.sheet(c.key + n)); assert.deepEqual(has, [], c.name); }
    save.data.char = ''; save.data.colors = {}; save.data.feats = feats0; assert.deepEqual(errors.splice(0), []);
    ok('見るための絵と、遊ぶための絵');
  }

  // 1. 一覧は、キャラと「もどる」だけ。実績だけの場面は、もう無い
  app.go('home', { at: 'chars' }); tick(40); key('Enter'); assert.equal(app.sceneName, 'chars');
  assert.deepEqual(window.__menu.items.map((x) => x.label), [...CHARACTERS.map((c) => c.name), 'もどる']); assert.equal(app.scenes.feats, undefined);
  assert.equal(sc.board, false); assert.ok(!onlyBoard()); assert.ok(look().some((x) => x.s === `0 / ${n}`)); assert.ok(look().some((x) => x.s === '見る'));
  ok('ふだんの形');

  // 2. 奥義のボタンで、開く・閉じる。場面は替わらない。12個ぜんぶの名前と条件が、読める大きさ・濃さで出る
  key('KeyB'); assert.equal(sc.board, true); assert.equal(app.sceneName, 'chars'); tick(20);
  for (const f of FEATS) for (const [s, min] of [[f.name, 20], [f.desc, 16]]) { const t = onBoard().find((x) => x.s === s); assert.ok(t, `出ていない：${s}`); assert.ok(px(t.font) >= min, `小さい：${s}（${t.font}）`); const a = /rgba\(.*,([\d.]+)\)/.exec(t.fill); assert.ok(t.alpha * (a ? +a[1] : 1) >= 0.8, `薄い：${s}`); }
  key('KeyB'); assert.equal(sc.board, false); tick(20); assert.ok(!onlyBoard());
  ok('ボタンで開け閉め');

  // 3. 開いたままカーソルを動かすと、板の中身が替わる。数と進み、色ちがいの数の印
  key('KeyB'); tick(20); assert.ok(onBoard().some((x) => x.s === CHARACTERS[0].name)); assert.ok(!onBoard().some((x) => /カラー/.test(x.s)), '色ちがいの無いキャラに、数の印が出る');
  walk('erise');
  assert.equal(sc.board, true); const t = onBoard().map((x) => x.s), col = charById('erise').colors[0];
  for (const s of ['エリセ・ヴーガ', `4 / ${n}`, `${col.label}カラー あと${col.need - 4}つ`, '話 2/3', '敵 63/100', '連撃の最高 18/30', 'ボス 1/1']) assert.ok(t.includes(s), `板に無い：${s}`);
  save.data.feats.erise.combo = 45; assert.ok(onBoard().some((x) => x.s === `${col.label}カラー 解放ずみ`)); assert.ok(onBoard().some((x) => x.s === '連撃の最高 30/30'), '取れた物の進みが、要る数を超える');
  // カラーのボタンは、板が開いていても効く。左右では替わらない。左の札の、ことわり書きも残る
  const color = () => save.data.colors?.erise || ''; assert.equal(color(), ''); key(COLOR); assert.equal(color(), '2p'); assert.equal(sc.board, true); key('ArrowRight'); key('ArrowLeft'); assert.equal(cur().c.id, 'erise'); assert.equal(color(), '2p', '左右で、色が替わる'); key(COLOR); assert.equal(color(), '');
  walk('nike'); assert.ok(look().some((x) => x.s === charById('nike').notice && x.x < BOARD.x));
  ok('キャラを替えると、中身も替わる');

  // 4. 戻るは2段（板を閉じる → 画面を出る）。決定は、いままでどおりキャラを決める
  key('Escape'); assert.equal(app.sceneName, 'chars'); assert.equal(sc.board, false); key('Escape'); assert.equal(app.sceneName, 'home');
  app.go('chars', { char: 'erise', feats: true }); tick(1); assert.equal(sc.board, true, '開いた形で入れない'); assert.equal(cur().c.id, 'erise');
  let was = ''; while (cur().c) { was = cur().c.name; key('ArrowDown'); } assert.ok(onBoard().some((x) => x.s === was), '「もどる」へ来ると、板が空になる');
  key('Enter'); assert.equal(sc.board, false); assert.equal(app.sceneName, 'chars'); key('Enter'); assert.equal(app.sceneName, 'home');
  app.go('chars'); tick(1); key('KeyB'); const i0 = window.__menu.index; key('Enter'); assert.notEqual(app.sceneName, 'chars', `決定で、キャラが決まらない（${i0}）`);
  ok('戻るは2段、決定はそのまま');

  // 5. マウス・指：実績の行、「とじる」。押せる範囲は、88 以上。押せる範囲の端でも効く
  app.go('chars', { char: 'erise' }); tick(1); const r = row(), mid = 370;
  assert.ok(CLOSE_HIT.w >= 88 && CLOSE_HIT.h >= 88); for (const [a, b] of [[CLOSE.x, CLOSE.y], [CLOSE.x + CLOSE.w, CLOSE.y + CLOSE.h]]) assert.ok(a >= CLOSE_HIT.x && a <= CLOSE_HIT.x + CLOSE_HIT.w && b >= CLOSE_HIT.y && b <= CLOSE_HIT.y + CLOSE_HIT.h);
  assert.ok(CLOSE_HIT.y + CLOSE_HIT.h <= 720);
  let up = 0, down = 0;
  for (let d = 0; d < 100; d += 2) { app.go('chars', { char: 'erise' }); tick(1); click(mid, r.y - d); if (!sc.board) break; up = d; }
  for (let d = 0; d < 100; d += 2) { app.go('chars', { char: 'erise' }); tick(1); click(mid, r.y + d); if (!sc.board) break; down = d; }
  assert.ok(up + down >= 86, `実績の行の、押せる高さが ${up + down}`);
  app.go('chars', { char: 'erise' }); tick(1); click(mid, r.y); assert.equal(sc.board, true); click(mid, r.y); assert.equal(sc.board, false, '行をもう一度押しても、閉じない');
  for (const [x, y] of [[CLOSE_HIT.x + 2, CLOSE_HIT.y + 2], [CLOSE_HIT.x + CLOSE_HIT.w - 2, CLOSE_HIT.y + CLOSE_HIT.h - 2]]) { click(mid, r.y); assert.equal(sc.board, true); click(x, y); assert.equal(sc.board, false); }
  // 板が開いている間：ほかのタイルを押すと、選ぶだけ。選んでいるタイルをもう一度押すと、決まる
  click(mid, r.y); const m = window.__menu, tap = (i) => { const q = m.place().rect(i); click(q.x + q.w / 2, q.y + q.h / 2); };
  for (let i = 0; i < CHARACTERS.length; i += 1) { if (i === m.index) continue; tap(i); assert.equal(m.index, i); assert.equal(app.sceneName, 'chars', '押しただけで、決まってしまう'); assert.equal(sc.board, true); }
  tap(m.index); assert.ok(sc.waiting || app.sceneName !== 'chars', 'もう一度押しても、決まらない');
  // 「もどる」：板が開いていれば閉じる、もう一度で出る。押せる範囲の角でも効く
  assert.ok(BACK.hit.w >= 88 && BACK.hit.h >= 88); app.go('chars', { char: 'erise', feats: true }); tick(1);
  click(BACK.hit.x + 1, BACK.hit.y + BACK.hit.h - 1); assert.equal(sc.board, false); assert.equal(app.sceneName, 'chars'); click(BACK.hit.x + BACK.hit.w - 1, BACK.hit.y + 1); assert.equal(app.sceneName, 'home');
  ok('マウス・指');

  // 6. スティックと丸い「決定」「戻る」は、横持ちでは消す（格子と札に重なる）。縦持ちでは残す
  app.go('chars'); tick(1); const tall = app.portrait; for (const v of [false, true]) { app.portrait = v; for (let i = 0; i < 2; i += 1) { assert.equal(sc.touchHide(), v ? '' : 'cine'); key('KeyB'); } } app.portrait = tall; assert.equal(sc.board, false);
  // ボタンの名前：キーで動かしていれば、そのキー。割り当てを変えたら、その名前とキーで開く
  assert.ok(look().some((x) => x.s === 'B'), 'ボタンの名前が出ない'); assert.equal(TOUCH_CAPABLE, process.argv.includes('--touch'));
  keyOpt.set('ultimate', 0, 'KeyG', 'g'); assert.ok(look().some((x) => x.s === 'G')); key('KeyG'); assert.equal(sc.board, true); key('KeyG'); assert.equal(sc.board, false);
  // メニューの「決定」と同じキーに割り当てたときは、決定が勝つ（板は開かない）
  keyOpt.set('ultimate', 0, 'KeyZ', 'z'); key('KeyZ'); assert.equal(sc.board, false); assert.notEqual(app.sceneName, 'chars'); keyOpt.reset();
  // パッド：さいごに触ったのがパッドなら、パッドのボタンの名前
  app.go('chars'); tick(1); app.input.padHeld = [4]; watchDevice(app.input); assert.equal(menuButton('ultimate'), padOpt.label(4)); app.input.padHeld = []; app.input._keys.add('F9'); watchDevice(app.input); app.input._keys.delete('F9'); assert.equal(menuButton('ultimate'), 'B');
  ok('ボタンの出し分け');

  // 7. 色を替えたら、「決定」を押さずに出ても残る（0.25.8）。替え方（キー・色の行を押す）× 出方（右クリック・Esc・「もどる」を押す）の全部で
  {
    const { assets } = await import('/src/assets.js'), { setChar } = await import('/src/characters.js'), { homeSheets } = await import('/src/home.js'), { storyParams } = await import('/src/debug-menu.js');
    const all = { kills: 9999, combo: 99, st: { s1: true, s2: true, s3: true } }, kept = () => JSON.parse(localStorage.getItem('zanact.save.v1')).colors || {}, me = () => charById(save.data.char).id;
    const until = async (fn, what) => { for (let i = 0; i < 600 && !fn(); i += 1) { tick(1); await new Promise((r) => setTimeout(r, 2)); } assert.ok(fn(), what); };
    const press = () => { const x = look().find((v) => /カラー：/.test(v.s)); click(x.x, x.y - 6); };
    // 右クリックは、メニューの「戻る」の印になる（src/input.js の mousedown）。「もどる」は、乗せるのと押すのが同じコマ（タップの順番）
    const right = () => { app.input._menuLatch.add('cancel'); tick(2); }, last = () => click(BACK.x + 60, BACK.y + BACK.h / 2);
    save.data.feats = { erise: { ...all }, hanabi: { ...all } }; save.data.colors = {};
    for (const [how, change] of [['キー', () => key(COLOR)], ['色の行を押す', press]]) for (const [exit, out] of [['右クリック', right], ['Esc', () => key('Escape')], ['「もどる」を押す', last]]) {
      const what = `${how} → ${exit}`; setChar('erise'); save.data.colors = {}; save.store(); app.go('chars'); tick(2);
      assert.equal(cur().c.id, 'erise'); change(); out(); assert.equal(app.sceneName, 'home', `${what}：出ない`);
      assert.deepEqual([save.data.colors, kept(), me()], [{ erise: '2p' }, { erise: '2p' }, 'erise'], `${what}：色が残らない`); assert.equal(homeSheets()[0], 'erise-2p/p-idle');
      app.go('chars'); tick(1); assert.ok(look().some((x) => /カラー：2P/.test(x.s)), `${what}：開きなおすと、元の色`); change(); out(); assert.deepEqual(kept(), {}, `${what}：元の色へ戻したのが、残らない`);
      // 選んでいないキャラの色：覚えるだけ。選んでいるキャラは替わらず、進むのも待たせない
      setChar(''); app.go('chars'); tick(2); walk('hanabi'); change(); out(); assert.deepEqual([kept(), me()], [{ hanabi: '2p' }, 'zannenin'], `${what}：選んでいないキャラ`); assert.equal(app.heavyReady, true);
    }
    // 絵がそろう前に始めようとしたら、待ってから、その色で始まる（だまって元の色で始めない）
    setChar('erise'); save.data.colors = {}; save.store(); await until(() => app.heavyReady, 'そろわない'); app.go('chars'); tick(2); key(COLOR); delete assets.charState['erise-2p/'];
    const go = () => app.go('play', { ...storyParams('s1', () => app.go('home')), skipOpening: true, skipEntry: true });
    right(); assert.equal(app.sceneName, 'home'); assert.equal(app.heavyReady, false, '色の絵が無いのに、進んでよいことになっている'); go(); assert.equal(app.sceneName, 'wait');
    await until(() => app.sceneName === 'play', 'そろっても、進まない'); assert.deepEqual([window.W().player.char.id, window.W().player.char.skey], ['erise', 'erise-2p/']);
    // 「決定」を待っている間の「戻る」は、キャラの切り替えだけを とりやめる。替えた色は残る
    setChar(''); save.data.colors = {}; save.store(); app.go('chars'); tick(2); walk('hanabi'); key(COLOR); delete assets.charState['hanabi-2p/']; key('Enter'); assert.ok(sc.waiting, '待たない'); right();
    assert.deepEqual([app.sceneName, !!sc.waiting, me(), kept()], ['chars', false, 'zannenin', { hanabi: '2p' }]); right(); assert.equal(app.sceneName, 'home'); assert.equal(me(), 'zannenin');
    save.data.colors = {}; save.data.feats = {}; save.store();
    ok('替えた色は、戻っても残る');
  }

  app.go('title'); tick(1); assert.deepEqual(errors, []);
  console.log('キャラクターの画面：すべて通った');
}
