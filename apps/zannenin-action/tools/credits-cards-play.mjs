// クレジットの画面（1人＝1枚のカード）を、本物のゲームで通す（画面は出さない）。tools/credits.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ
// 単独なら：node tools/headless-duel.mjs --run tools/credits-cards-play.mjs [--touch]
// 見る事：原本（src/credits.js）の、この画面に出してよい名前とリンクが、欠けず・増えずに出る／名前を押しても開かない／指は2回目で開く／リンクの無い人にボタンが無い／当たりが重ならない
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { MAKERS } = await import('/src/credits.js'), { CHARACTERS } = await import('/src/characters.js'), { BTN_R } = await import('/src/credits-scene.js');
  const { TOUCH_CAPABLE } = await import('/src/input.js');
  const app = window.__app, tick = window.__tick, ok = (name) => console.log(`ok ${name}`);
  const opened = []; window.open = (u) => { opened.push(u); return {}; };
  const settle = async () => { for (let i = 0; i < 30; i += 1) { await new Promise((r) => setTimeout(r, 5)); tick(1); } };
  // 描いた字と、ボタンの丸（大きさで見分ける）
  const look = () => {
    const texts = [], dots = [], keep = {};
    app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s, x, y) => texts.push({ s: String(s), x, y }) : k === 'arc' ? (x, y, r) => { if (r === BTN_R) dots.push({ x, y }); } : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: [...String(s)].reduce((n, c) => n + (/[ -~]/.test(c) ? 0.6 : 1), 0) * Number(/(\d+)px/.exec(o.font)?.[1] || 16) }) : /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop() {} }) : k === 'canvas' ? { width: 1280, height: 720 } : () => {}), set: (o, k, v) => { o[k] = v; return true; } }));
    return { texts: texts.map((t) => t.s), at: texts, dots };
  };
  // 画面の部品の代わり（headless-duel.mjs）は、イベントを受けない。クレジットの画面が付ける受け口だけを、ここで受ける
  const hear = {}; app.canvas.addEventListener = (n, f) => { (hear[n] ??= new Set()).add(f); }; app.canvas.removeEventListener = (n, f) => { hear[n]?.delete(f); };
  const event = (type, x, y, pointerType) => Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: 1, button: 0, pointerType });
  const send = (type, x, y, pointerType) => {
    const e = event(type, x, y, pointerType); window.dispatchEvent(e);
    if (type === 'pointermove') Object.assign(app.pointer, { x, y, moved: true });
    if (type === 'pointerdown') { for (const f of hear.pointerdown || []) f(e); Object.assign(app.pointer, { x, y, clicked: true, down: true }); }
  };
  const press = async (x, y, type, shake = 0, wait = true) => { send('pointerdown', x, y, type); tick(1); if (shake) { send('pointermove', x + shake, y, type); tick(1); } send('pointerup', x + shake, y, type); if (wait) await settle(); };
  const mid = (q) => [q.x + q.w / 2, q.y + q.h / 2];
  const cell = (id) => app.scene.cells.find((c) => c.id === id), btn = (id, label) => cell(id).btns.find((b) => b.label === label);
  const enter = (at) => { app.go('home'); app.go('credits', { at }); tick(60); opened.length = 0; };

  // 1. 原本と突き合わせる（credits-list.js・creditOf を通さず、MAKERS をじかに読む）
  enter();
  const want = new Map();
  for (const m of MAKERS) for (const r of m.roles) for (const id of r.of) {
    const may = (x) => m.consent.state === 'ok' && x.on.includes('credits'), names = may(m.name) && m.name.text ? [m.name.text] : [], links = m.links.filter(may).map((l) => `${l.label} ${l.url}`);
    if (names.length || links.length) want.set(id, { names, links });
  }
  for (const c of CHARACTERS) if (c.fanwork && !want.has(c.id)) want.set(c.id, { names: [], links: [] }); // 明記の要るキャラは、いつも出る
  const cells = app.scene.cells, seen = look();
  assert.deepEqual(cells.map((c) => c.id).sort(), [...want.keys()].sort(), 'カードが、原本と合わない');
  for (const c of cells) {
    const w = want.get(c.id), who = CHARACTERS.find((x) => x.id === c.id);
    assert.deepEqual(c.btns.map((b) => `${b.label} ${b.url}`), w.links, `${c.name}：リンク`);
    assert.deepEqual(c.lines, [...w.names.map((n) => `制作：${n}`), ...(who.fanwork ? [who.fanwork] : [])], `${c.name}：活動名・明記`);
    for (const s of [c.name, ...c.lines]) assert.equal(seen.texts.filter((t) => t === s).length, 1, `「${s}」が、画面に1回だけ出ていない`);
  }
  const all = cells.flatMap((c) => c.btns), offs = all.map((b) => mid(b.hit).map(Math.round).join()).sort();
  assert.equal(app.scene.scroll.max, 0, 'いまの人数なら、送らずに全部見える');
  assert.deepEqual(seen.dots.map((d) => [d.x, d.y].map(Math.round).join()).sort(), offs, '描いた丸と、押せるボタンが合わない');
  assert.deepEqual(cells.filter((c) => !c.btns.length).map((c) => c.id), [...want].filter(([, w]) => !w.links.length).map(([id]) => id), 'リンクの無い人にボタンがある');
  assert.ok(seen.texts.includes('制作者から「載せてよい」と返事をもらった物だけを、載せています。'), '画面のことわり書き');
  assert.ok(!seen.texts.some((t) => /を開く$/.test(t))); assert.equal(seen.texts.filter((t) => t === '外部サイト').length, 1, '外のページの印は、下の1行だけ');
  assert.deepEqual(cell('fio').btns.map((b) => b.mark), ['x', 'x', 'globe', 'play']); assert.deepEqual(cell('non').btns.map((b) => b.mark), ['x', 'globe', 'chain']);
  ok('原本と同じ名前・リンクだけが出る');

  // 2. 当たり：88四方以上で、重ならず、自分のカードと枠から出ない。「もどる」とも重ならない
  const hits = [...cells.flatMap((c) => c.btns.map((b) => ({ ...b.hit, name: `${c.name} ${b.label}`, card: c }))), { ...app.scene.backHit, name: 'もどる' }];
  for (const [i, a] of hits.entries()) {
    assert.ok(a.w >= 88 && a.h >= 88 && a.y + a.h <= 720, `${a.name} の当たりが小さい`);
    if (a.card) assert.ok(a.x >= a.card.x && a.x + a.w <= a.card.x + a.card.w && a.y >= a.card.y && a.y + a.h <= a.card.y + a.card.h, `${a.name} の当たりが、カードから出る`);
    for (const b of hits.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.name} と ${b.name} の当たりが重なる`);
  }
  if (TOUCH_CAPABLE) for (const c of [...cells, app.scene.backHit]) assert.ok(c.x + c.w <= 1166, '右上の全画面のボタンに掛かる'); // スマホの横持ち 640×360 で x 1172〜1260
  ok('ボタンの当たり');

  // 3. 名前・顔・カードの空き・リンクの無いカードを押しても、何も開かない
  for (const type of ['mouse', 'touch']) {
    enter();
    for (const c of app.scene.cells) {
      const t = look().at.find((x) => x.s === c.name), pts = [[t.x + 10, t.y - 8], [c.x + 64, c.y + c.h / 2], [c.x + c.w - 12, c.y + 12]];
      for (const [x, y] of pts) for (let i = 0; i < 2; i += 1) await press(x, y, type, 0, false);
    }
    await settle();
    assert.deepEqual(opened, [], `${type}：ボタンでない所を押して、ページが開く`); assert.equal(app.sceneName, 'credits');
  }
  window.tapk('Enter'); await settle(); assert.equal(opened.length, 1);
  enter('nike'); assert.deepEqual(app.scene.cur, { back: false, id: 'nike', label: '' }); window.tapk('Enter'); await settle(); assert.deepEqual(opened, [], 'リンクの無いカードで、決定');
  ok('開くのは、ボタンだけ');

  // 4. 指：1回目は選ぶだけ（下に行き先）、同じボタンの2回目で開く。はじめから選ばれているボタンでも、指が少しゆれても同じ
  for (const [id, label, url, host] of [['erise', 'キャラページ', 'https://zanneninsan.github.io/CharactorCameoPJ/erise-vooga/', ''], ['fio', 'X @Fio_DOLL', 'https://x.com/Fio_DOLL', 'x.com'], ['fio', 'YouTube @fio_doll', 'https://www.youtube.com/@fio_doll', 'www.youtube.com']]) {
    enter(); const [x, y] = mid(btn(id, label).hit);
    await press(x, y, 'touch', 6); assert.deepEqual(opened, [], `${label}：指の1回目で開く`); assert.deepEqual(app.scene.cur, { back: false, id, label });
    const t = look().texts; for (const s of [label, '外部サイト', 'もう一度押すと開きます', host].filter(Boolean)) assert.ok(t.includes(s), `下の行に「${s}」が無い`);
    await press(x, y, 'touch', 6); assert.deepEqual(opened, [url], `${label}：指の2回目で開かない`);
  }
  enter(); { const a = mid(btn('fio', 'X @Ludi_uni').hit), b = mid(btn('fio', 'X @Fio_DOLL').hit); for (const q of [a, b, a]) await press(...q, 'touch'); assert.deepEqual(opened, [], 'ちがうボタンを1回ずつ押して、開く'); await press(...a, 'touch'); assert.deepEqual(opened, ['https://x.com/Ludi_uni']); }
  ok('指は、2回目で開く');

  // 5. マウス：乗せると行き先、1回で開く
  enter(); { const q = mid(btn('non', '公式サイト').hit); send('pointermove', ...q, 'mouse'); tick(1); assert.deepEqual(app.scene.cur, { back: false, id: 'non', label: '公式サイト' }); assert.ok(look().texts.includes('non-diary.pages.dev')); assert.deepEqual(opened, []); await press(...q, 'mouse'); assert.deepEqual(opened, ['https://non-diary.pages.dev/']); }
  // 開けなかったときの知らせ
  window.open = () => null; window.tapk('Enter'); await settle(); assert.ok(app.scene.msg && look().texts.includes(app.scene.msg), '開けなかった知らせが出ない');
  ok('マウス');

  // 6. キー：右・下だけで、すべてのボタンへ行ける。いちばん下の次は「もどる」。「もどる」は、決定・マウス・指のどれでも戻る
  enter(); { const got = new Set(); for (let r = 0; r < 6 && !app.scene.cur.back; r += 1) { for (let i = 0; i < 10; i += 1) window.tapk('ArrowLeft'); for (let i = 0; i < 12; i += 1) { got.add(`${app.scene.cur.id} ${app.scene.cur.label}`); window.tapk('ArrowRight'); } window.tapk('ArrowDown'); }
    for (const c of app.scene.cells) for (const l of c.btns.length ? c.btns.map((b) => b.label) : ['']) assert.ok(got.has(`${c.id} ${l}`), `キーで行けない：${c.name} ${l}`); assert.ok(app.scene.cur.back); }
  window.tapk('ArrowUp'); assert.ok(!app.scene.cur.back); window.tapk('ArrowDown'); window.tapk('Enter'); assert.equal(app.sceneName, 'home');
  for (const type of ['mouse', 'touch']) { enter(); await press(...mid(app.scene.backHit), type); assert.equal(app.sceneName, 'home'); }
  ok('キーと「もどる」');
  assert.ok(Object.values(hear).every((s) => !s.size), '画面を出たあとも、受け口が残る');
  assert.deepEqual(errors, []);
  console.log('ぜんぶ ok');
}
