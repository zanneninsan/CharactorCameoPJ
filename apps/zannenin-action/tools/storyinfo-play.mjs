// 話えらびの右の字（だれが終えたか）と、話のくわしい画面を、本物のゲームで通す（画面は出さない）。tools/storyinfo.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ
// 単独なら：node tools/headless-duel.mjs --run tools/storyinfo-play.mjs [--touch]
import assert from 'node:assert/strict';
import fs from 'node:fs';

export default async function run(errors) {
  const app = window.__app, tick = window.__tick, key = window.tapk;
  const { save, cleanRecord } = await import('/src/save.js'), { setChar, CHARACTERS, HIDDEN_CHARS } = await import('/src/characters.js'), { STAGES } = await import('/src/levels.js'), { counted } = await import('/src/chapters.js');
  const { STORY_NOTES, noteOf, bossesOf } = await import('/src/story-notes.js'), { startStory } = await import('/src/prologue.js'), { storyParams } = await import('/src/story-params.js'), { TALES } = await import('/src/prologue-lines.js'), { assets } = await import('/src/assets.js'), { THEMES } = await import('/src/level.js');
  const ok = (name) => { assert.deepEqual(errors.splice(0), [], name); console.log(`ok ${name}`); };
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  const M = () => window.__menu, GUARD = 18; // 0.25秒より少し長いコマ数
  const words = (wide = () => 12) => { const out = [], keep = {}; app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s) => out.push(String(s)) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * wide(o) }) : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } })); return out; };
  const line = (id) => M().items.find((i) => i.id === id), at = () => [M().items[M().index].id, M().scroll];
  const tap = (i) => { const r = M().place().rect(i - M().scroll); Object.assign(app.pointer, { x: r.x + r.w / 2, y: r.y + r.h / 2, moved: true, clicked: true }); tick(1); };
  // by：{ キャラのID: { cleared, best, seals } }
  const rec = (by = {}, more = {}) => { save.data = cleanRecord({}); setChar('zannenin'); for (const [id, r] of Object.entries(by)) save.data.by[id] = { cleared: {}, best: {}, ending: false, seals: {}, ...r }; Object.assign(save.data, more); };
  const info = (id) => { app.go('storyinfo', { id }); tick(GUARD); return words(); };
  // 遊ぶキャラを替える（その人の絵がそろうまで待つ。そろう前は、話えらびの前に待ちの画面がはさまる）
  const be = async (id) => { setChar(id); app.loadHeavy(); for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10)); assert.ok(app.heavyReady, id); };
  // 話を始めたときの行き先と、渡した物（始めずに、書きとめるだけ）
  const started = (f) => { const real = app.go, log = []; app.go = (...a) => { log.push(JSON.stringify(a)); }; try { f(); } finally { app.go = real; } return log; };

  // 1. 概要の文
  assert.deepEqual(Object.keys(STORY_NOTES).filter((id) => !STAGES.some((s) => s.id === id)), [], '無い話の概要');
  // 出してある章の話ぜんぶ（第二章は、出したときから要る）
  for (const s of counted()) { const n = noteOf(s); assert.ok(n.length >= 1 && n.length <= 2, `${s.id}：概要が無いか、3行以上`); for (const l of n) { assert.ok([...l].length <= 22, `${s.id}：22字を超えた（${l}）`); assert.ok(!/うーぱ|うぱ/.test(l), `${s.id}：第十九話の相手を書いた`); } }
  ok('概要の文');

  // 2. 右の字：選んでいるキャラで済／他キャラだけ済／だれもまだ。キャラを替えると、替わる
  const best = { s1: { time: 62, maxCombo: 1, rank: 'A' }, s2: { time: 70, maxCombo: 1, rank: 'S', hard: true }, s3: { time: 80, maxCombo: 1, rank: 'B', hard: true, luna: true } };
  rec({ zannenin: { cleared: { s1: true, s2: true, s3: true, s4: true }, best }, erise: { cleared: { s1: true, s5: true }, best: { s5: { time: 99, maxCombo: 1, rank: 'C' } } } });
  const subs = () => ['s1', 's2', 's3', 's4', 's5', 's6', 's19'].map((id) => line(id).sub), shorts = () => ['s1', 's2', 's4', 's5', 's6'].map((id) => line(id).subShort);
  app.go('select'); tick(2);
  assert.deepEqual(subs(), ['ランクA　1:02', '苦行　ランクS　1:10', '荒行　ランクB　1:20', '済', '他キャラでクリア済', '未クリア', '未クリア']);
  assert.deepEqual(shorts(), ['ランクA', '苦行S', '済', '他キャラ済', '未クリア']);
  await be('erise'); app.go('select'); tick(2);
  assert.deepEqual(subs(), ['済', '他キャラでクリア済', '他キャラでクリア済', '他キャラでクリア済', 'ランクC　1:39', '未クリア', '未クリア']);
  rec(); app.go('select'); tick(2); assert.ok(STAGES.every((s) => line(s.id).sub === '未クリア')); ok('話えらびの右の字');

  // 2'. せまい画面では、短い字にする行が1つでもあれば、全部の行を短い字に（まざると、別の意味に見える）。どこまで送っても同じ
  rec({ zannenin: { cleared: { s1: true, s2: true }, best }, erise: { cleared: Object.fromEntries(STAGES.map((s) => [s.id, true])) } }); app.go('select'); tick(2);
  const px = (o) => Number((/(\d+)px/.exec(o.font) || [0, 12])[1]), zone = Object.getOwnPropertyDescriptor(app, 'padZone'); // 字の幅を、字の大きさから
  for (const narrow of [false, true]) {
    Object.defineProperty(app, 'padZone', { configurable: true, enumerable: true, get: () => (narrow ? { x: 150, y: 560, r: 110, hit: 130 } : null) }); // スティックが重なると、行が狭くなる
    for (let k = 0; k + M().maxRows <= M().items.length; k += 1) { M().scroll = k; M().index = k; const w = words(px); assert.deepEqual([w.includes('他キャラ済'), w.includes('他キャラでクリア済')], narrow ? [true, false] : [false, true], `送り ${k}：長い字と短い字`); if (k < 2) assert.ok(w.includes(narrow ? '苦行S' : '苦行　ランクS　1:10')); }
  }
  Object.defineProperty(app, 'padZone', zone);
  ok('短い字をそろえる');

  // 3. 行を選ぶと、くわしい画面。「はじめる」で、前と同じ話が、同じ物を渡して始まる
  for (const id of ['s1', 's2', 's19']) {
    app.go('select'); tick(2); M().index = M().items.findIndex((i) => i.id === id); key('Enter'); assert.equal(app.sceneName, 'storyinfo', `${id}：くわしい画面が開かない`); assert.ok(words().includes(STAGES.find((s) => s.id === id).make().name));
    tick(GUARD); assert.deepEqual(M().items.map((i) => i.label), ['はじめる', 'もどる']); assert.equal(M().index, 0);
    const now = started(() => key('Enter')), want = started(() => startStory(app, id, storyParams(app, id))); assert.equal(now.length, 1, id); assert.deepEqual(now, want, `${id}：渡す物が違う`);
  }
  for (const label of ['操作のおけいこ', '修行場', '布教所（強化）', 'もどる']) { app.go('select'); tick(2); M().index = M().items.findIndex((i) => i.label === label); assert.ok(!started(() => key('Enter'))[0].includes('storyinfo'), `${label}：くわしい画面が、はさまった`); }
  ok('くわしい画面から始める');

  // 4. もどる：行・戻るキーのどちらでも、元の行と送りの位置のまま
  for (const [id, scroll, how] of [['s8', 6, () => key('Escape')], ['s8', 2, () => { key('ArrowDown'); key('Enter'); }], ['s19', 14, () => tap(1)], ['s1', 1, () => key('Escape')]]) {
    app.go('select'); tick(2); M().index = M().items.findIndex((i) => i.id === id); M().scroll = scroll; const was = at(); key('Enter'); assert.equal(app.sceneName, 'storyinfo'); tick(GUARD); how(); assert.equal(app.sceneName, 'select'); assert.deepEqual(at(), was); tick(2); assert.deepEqual(at(), was, `${id}：行か送りがずれた`);
  }
  ok('もどると、元の行');

  // 5. 開いた直後の押しは受けない（決定の押しっぱなし・二度押し・同じ所の二度タップ）
  app.go('select'); tick(2); M().index = 2; window.kd('Enter'); tick(2); assert.equal(app.sceneName, 'storyinfo'); assert.deepEqual(started(() => tick(60)), [], '押しっぱなしで始まった'); window.ku('Enter'); tick(1);
  for (const f of [() => key('Enter'), () => key('Escape'), () => tap(0), () => tap(1)]) { app.go('storyinfo', { id: 's2' }); tick(1); assert.deepEqual(started(f), [], '開いた直後の押しを受けた'); tick(GUARD); assert.deepEqual([app.sceneName, M().index], ['storyinfo', 0]); }
  ok('開いた直後の押し');

  // 6. マウス・指：行が移るのと、決まるのが同じコマでも、押した行の話になる
  app.go('select'); tick(2); M().index = 1; M().scroll = 0; tap(4); assert.equal(app.sceneName, 'storyinfo'); assert.ok(words().includes(STAGES[3].make().name));
  tick(GUARD); assert.deepEqual(started(() => tap(0)), started(() => startStory(app, 's4', storyParams(app, 's4')))); tick(1); tap(1); assert.deepEqual([app.sceneName, at()[0]], ['select', 's4']); ok('マウス・指');

  // 7. ボス：有無はステージの中身から。名前は、知っている人にだけ。第十九話は、終えるまで伏せる
  assert.deepEqual(STAGES.filter((s) => bossesOf(s.make()).length).map((s) => s.id), ['s3', 's6', 's12', 's15', 's19']);
  rec(); assert.ok(info('s1').includes('なし')); assert.ok(info('s3').includes('あり　？？？')); save.data.dex.boss = 1; assert.ok(info('s3').includes('あり　大ぬるぬる')); setChar('erise'); assert.ok(info('s3').includes('あり　大ぬるぬる'), '図鑑は全員で1つ');
  rec(); save.data.met.boss7 = true; save.data.dex.boss7 = 1; let t = info('s19'); assert.ok(t.includes('あり　？？？')); assert.ok(!t.join('').includes('うーぱ'), '第十九話の相手の名前が、終える前に出た');
  rec({ erise: { cleared: { s19: true } } }); assert.ok(info('s19').includes('あり　うーぱ'), '終えた記録があるのに、伏せたまま'); ok('ボス');

  // 8. ほかの字：小話・難しさ（サブメニューで替えたら、替わる）・だれが終えたか・公式の明記
  rec({ nike: { cleared: { s2: true }, best: { s2: { time: 65, maxCombo: 1, rank: 'S' } } } });
  for (const s of STAGES) assert.equal(info(s.id).includes('小話あり'), Object.hasOwn(TALES, s.id), `${s.id}：小話の印`);
  t = info('s2'); for (const w of ['未クリア', '他キャラでクリア済', '最速記録：1:05（AIニケちゃん）', '最高ランク：S（AIニケちゃん）', 'AIニケちゃんの非公式ファンメイド作品', 'ふつう（残機2）']) assert.ok(t.includes(w), w);
  assert.ok(!info('s3').includes('他キャラでクリア済')); info('s2');
  // 自分だけが終えた話を、「他キャラ」に数えない（はじめのキャラは、記録の上の名前が空）
  for (const id of ['zannenin', 'erise']) {
    rec({ [id]: { cleared: { s1: true } } }); await be(id); t = info('s1'); assert.ok(t.includes('クリア済') && t.includes('他キャラは まだ未クリア') && !t.includes('他キャラでクリア済'), `${id}：自分だけが終えた話`);
  }
  rec({ nike: { cleared: { s2: true }, best: { s2: { time: 65, maxCombo: 1, rank: 'S' } } } }); await be('zannenin'); info('s2');
  key('KeyV'); key('ArrowDown'); key('Enter'); key('KeyV'); assert.ok(words().some((w) => w.startsWith('むずかしい（')), '替えた難しさが出ない'); assert.equal(app.sceneName, 'storyinfo');
  // サブメニューからキャラを替えて戻ると、同じ話のまま、その人の記録になる
  key('KeyV'); key('Enter'); assert.equal(app.sceneName, 'chars'); await be('nike'); tick(2); key('Escape'); for (let i = 0; i < 200 && app.sceneName !== 'storyinfo'; i += 1) { tick(1); await new Promise((r) => setTimeout(r, 2)); }
  assert.equal(app.sceneName, 'storyinfo'); t = words(); assert.ok(t.includes(STAGES[1].make().name)); assert.ok(t.includes('クリア済') && t.includes('1:05')); ok('ほかの字と、サブメニュー');

  // 9. 終えたのに成績が無い人：「記録なし」と、残し方の1行。未クリアの「―」と分ける
  const HINT = 'もう一度クリアすると 記録が残る', count = (w) => words().filter((x) => x === w).length;
  // 起こる道1：キャラごとに分ける前の記録。残念院さんの成績と、エリセの実績の印から、エリセには済の印だけが起きる（save.js の raiseCleared）
  const old = { char: '', cleared: { s4: true }, best: { s4: { time: 30, maxCombo: 1, rank: 'S' } }, feats: { erise: { st: { s4: true } } } };
  save.data = cleanRecord(old); assert.deepEqual([save.data.by.erise.cleared.s4, save.data.by.erise.best.s4], [true, undefined], '見本の記録が、済だけになっていない');
  await be('erise'); const kept = JSON.stringify(save.data); t = info('s4');
  assert.ok(t.includes('クリア済') && t.includes(HINT)); assert.deepEqual([count('記録なし'), count('―')], [2, 0], '成績の無いクリア済'); assert.ok(t.includes('最速記録：0:30（残念院さん）') && t.includes('最高ランク：S（残念院さん）')); assert.equal(JSON.stringify(save.data), kept, '見せるだけなのに、記録を書きかえた');
  // 道2：成績の欄がこわれていて、読むときに落とした記録。道3：ランクの無い、古い成績（時間は出す）
  save.data = cleanRecord({ by: { erise: { cleared: { s4: true }, best: { s4: { rank: 'S' } } } }, char: 'erise' }); t = info('s4'); assert.deepEqual([count('記録なし'), t.includes(HINT), t.includes('最速記録：記録なし'), t.includes('最高ランク：記録なし')], [2, true, true, true]);
  save.data = cleanRecord({ by: { erise: { cleared: { s4: true }, best: { s4: { time: 30 } } } }, char: 'erise' }); t = info('s4'); assert.deepEqual([count('記録なし'), t.includes(HINT), t.includes('0:30')], [1, true, true]);
  t = info('s5'); assert.deepEqual([t.includes('未クリア'), count('―'), count('記録なし'), t.includes(HINT), t.includes('最速記録：―')], [true, 2, 0, false, true], '未クリア');
  rec({ erise: { cleared: { s4: true }, best: { s4: { time: 30, maxCombo: 1, rank: 'A' } } } }); setChar('erise'); t = info('s4'); assert.ok(!t.includes(HINT) && !count('記録なし'), '成績のある人に、記録なしが出た'); ok('成績の無いクリア済');

  // 10. 最速記録・最高ランク：全員（選んでいるキャラも）の中でいちばんの人。同じなら、一覧で先の人。済だけの人・かくしキャラ・知らない名前は数えない
  const run = (time, rank) => ({ cleared: { s2: true }, best: { s2: { time, maxCombo: 1, rank } } }), tops = () => words().filter((w) => /^最(速|高)/.test(w));
  rec({ zannenin: { cleared: { s2: true } }, non: run(50, 'A'), erise: run(50, 'B'), hanabi: run(70, 'A'), [HIDDEN_CHARS[0].id]: run(1, 'S'), dareka: run(1, 'S') }); setChar('erise'); info('s2');
  const first = (...ids) => CHARACTERS.find((c) => ids.includes(c.id)).name; assert.deepEqual(tops(), [`最速記録：0:50（${first('non', 'erise')}）`, `最高ランク：A（${first('non', 'hanabi')}）`]);
  // どの名前でも、字をつぶさずに収まる（全角は字の大きさ、半角は6割で数える）
  for (const c of CHARACTERS) { rec({ [c.id]: run(3599, 'S') }); info('s2'); assert.ok(tops()[0].endsWith(`（${c.name}）`)); for (const w of tops()) assert.ok([...w].reduce((n, ch) => n + (ch < '\u0100' ? 12 : 20), 0) <= 492, `はみ出す：${w}`); } ok('最速記録・最高ランク');

  // 11. うしろの絵：その話の場面の絵。読めるまでは舞台の背景、それも無ければ、ほかの画面と同じ背景。どのときも、始められる
  const drawn = () => { const out = [], keep = {}; app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'drawImage' ? (im) => out.push(im) : k in o ? o[k] : k === 'measureText' ? () => ({ width: 9 }) : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } })); return out; };
  const { SPOTS } = await import('./make-story-shots.mjs'); assert.deepEqual(Object.keys(SPOTS), counted().map((s) => s.id), '場面を決めていない話か、無い話の場面');
  for (const s of counted()) {
    const file = `assets/story/${s.id}.webp`; assert.ok(fs.existsSync(file), `${file} が無い（node tools/make-story-shots.mjs ${s.id}）`); assert.ok(fs.statSync(file).size < 250000, `${file} が重い`);
    info(s.id); assert.ok(await assets.loadLazy(`story/${s.id}`, file)); tick(30); assert.equal(drawn()[0], assets.img(`story/${s.id}`), `${s.id}：場面の絵でない`); assert.ok(!drawn().includes(assets.img(THEMES[s.make().theme].bg)), '下の絵が残った');
  }
  const real = assets.loadLazy, had = { ...assets.images }, asked = []; assets.loadLazy = (...a) => { asked.push(a); return Promise.resolve(false); }; delete assets.images['story/s10'];
  const begins = () => assert.deepEqual(started(() => key('Enter')), started(() => startStory(app, 's10', storyParams(app, 's10'))), 'うしろの絵が読めないと、始められない');
  try {
    info('s10'); assert.deepEqual(asked.filter(([n]) => !n.startsWith('icon/')), [['story/s10', 'assets/story/s10.webp']], 'その話の1枚だけを、読みにいく'); assert.equal(drawn()[0], had['bg-harbor'], '場面の絵が読めないとき'); begins();
    delete assets.images['bg-harbor']; info('s10'); assert.equal(drawn()[0], had['title-kv'], '舞台の背景も無いとき'); begins();
    assets.images['bg-harbor'] = had['bg-harbor']; info('s10'); assets.images['story/s10'] = had['story/s10']; tick(3); assert.deepEqual(drawn().slice(0, 2), [had['bg-harbor'], had['story/s10']], '途中で読めたら、重ねて替える'); tick(30); assert.equal(drawn()[0], had['story/s10']);
  } finally { assets.loadLazy = real; Object.assign(assets.images, had); }
  ok('場面の絵');

  // 知らない話・何も渡さないときも、落ちない
  app.go('storyinfo'); tick(2); assert.ok(words().includes(STAGES[0].make().name)); app.go('storyinfo', { id: 'nai' }); tick(2); words(); ok('知らない話');
  console.log('すべて通った');
}
