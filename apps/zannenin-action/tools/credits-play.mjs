// 制作者クレジットの表示を、本物のゲームで通す（画面は出さない）。tools/credits.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ
// 単独なら：node tools/headless-duel.mjs --run tools/credits-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { MAKERS } = await import('/src/credits.js');
  const { CHARACTERS } = await import('/src/characters.js');
  const { TRICKS, trickParams } = await import('/src/trick-levels.js');
  const { STAGES } = await import('/src/levels.js');
  const { save } = await import('/src/save.js');
  const { setRivals } = await import('/src/dex-rivals.js');
  const app = window.__app, tick = window.__tick, ok = (name) => console.log(`ok ${name}`);
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  // いま出ている字と、字の場所
  const look = () => {
    const out = [], keep = {};
    app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' ? (s, x, y) => out.push({ s: String(s), x, y }) : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 16 }) : /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop() {} }) : k === 'canvas' ? { width: 1280, height: 720 } : () => {}), set: (o, k, v) => { o[k] = v; return true; } }));
    return out;
  };
  const has = (s) => look().some((t) => t.s.includes(s)), cards = () => app.scene.cells.map((c) => c.name);
  const opened = []; window.open = (u) => { opened.push(u); return {}; };
  const settle = async () => { for (let i = 0; i < 30; i += 1) { await new Promise((r) => setTimeout(r, 5)); tick(1); } };
  // クレジットの画面で、矢印のキーだけを使って、そのキャラの（label のリンクの）ボタンまで動く
  const to = (id, label = '') => {
    const n = app.scene.cells.findIndex((c) => c.id === id); assert.ok(n >= 0, `カードが無い：${id}（${cards().join(' / ')}）`);
    const now = () => app.scene.cells.findIndex((c) => c.id === app.scene.cur.id && !app.scene.cur.back), here = () => now() === n && (!label || app.scene.cur.label === label);
    for (let i = 0; i < 20 && now() >> 1 !== n >> 1; i += 1) window.tapk(now() > n || now() < 0 ? 'ArrowUp' : 'ArrowDown');
    for (const k of ['ArrowLeft', 'ArrowRight']) for (let i = 0; i < 12 && !here(); i += 1) window.tapk(k);
    assert.ok(here(), `キーで行けない：${id} ${label}（いま ${JSON.stringify(app.scene.cur)}）`);
  };
  const click = (x, y) => { Object.assign(app.pointer, { x, y, clicked: true, moved: true }); tick(1); };

  // 1. ホームの左上 → クレジット → もどる。設定 → クレジット → もどる。今日出してよい物だけ
  app.go('home', { at: 'credits' }); tick(40); assert.equal(app.scene.cur, 'credits'); window.tapk('Enter'); assert.equal(app.sceneName, 'credits');
  window.tapk('Escape'); assert.equal(app.sceneName, 'home'); assert.equal(app.scene.cur, 'credits'); assert.equal(app.scene.busy, false);
  app.go('home', { open: 'settings', at: 'クレジット' }); tick(2); window.tapk('Enter'); assert.equal(app.sceneName, 'credits');
  // カードの中身・押し方のくわしい検査は tools/credits-cards-play.mjs
  assert.deepEqual(cards(), ['エリセ・ヴーガ', 'AIニケちゃん', '静見おと（ぬい＆いるか）', 'ノン', 'フィオ']);
  assert.deepEqual(app.scene.cur, { back: false, id: 'erise', label: 'キャラページ' });
  assert.ok(has('AIニケちゃんの非公式ファンメイド作品')); assert.ok(has('is/Non'), 'ノンの作者の活動名が出ない'); assert.ok(has('外部サイト'), '下の行に、外のページの印が無い');
  window.tapk('Enter'); await settle(); assert.deepEqual(opened, ['https://zanneninsan.github.io/CharactorCameoPJ/erise-vooga/']);
  to('nike'); window.tapk('Enter'); await settle(); assert.equal(opened.length, 1, 'ニケちゃんのカードで、ページが開く');
  assert.equal(app.sceneName, 'credits');
  window.tapk('Escape'); assert.equal(app.sceneName, 'home'); assert.equal(app.scene.busy, true); assert.equal(window.__menu.items[window.__menu.index].label, 'クレジット');
  ok('クレジットの画面');

  // 2. キャラ選びの札：出す物があるのは、おと（1つの札）と、ノン（活動名とリンク3つ）と、フィオ（リンク4つ）だけ
  const visit = async (id) => { app.go('chars', { char: id }); tick(2); look(); await settle(); };
  for (const c of CHARACTERS) {
    await visit(c.id); const t = look();
    assert.equal(t.some((x) => /を開く$/.test(x.s)), c.id === 'oto', c.name); assert.equal(t.some((x) => /^制作：/.test(x.s)), c.id === 'non', c.name);
    assert.equal(t.some((x) => x.s === c.notice), !!c.notice);
    assert.equal(t.some((x) => x.s === '外部サイト'), c.id === 'oto', `${c.name}：外部サイトの印`);
    assert.equal(t.some((x) => x.s === '外部サイトが、別のタブで開きます'), ['non', 'fio'].includes(c.id), `${c.name}：せまい札の、ことわり`);
  }
  for (const [label, url] of [['X', 'https://x.com/is_r05'], ['公式サイト', 'https://non-diary.pages.dev/'], ['紹介ページ', 'https://non-diary.pages.dev/about/']]) {
    await visit('non'); assert.ok(look().some((x) => x.s === '制作：is/Non')); const q = look().find((x) => x.s === label); assert.ok(q, `ノンの札：${label}`); opened.length = 0;
    click(q.x, q.y - 6); await settle(); assert.deepEqual(opened, [url]);
  }
  await visit('oto'); const b = look().find((x) => x.s === 'キャラページを開く'); opened.length = 0;
  click(b.x, b.y - 6); await settle(); assert.deepEqual(opened, ['https://zanneninsan.github.io/CharactorCameoPJ/shizumi-oto/']);
  // フィオ：札には2つと「ほか」。「ほか」からクレジットの画面へ行くと、4つとも開ける
  for (const [label, url] of [['X @Ludi_uni', 'https://x.com/Ludi_uni'], ['X @Fio_DOLL', 'https://x.com/Fio_DOLL']]) {
    await visit('fio'); const q = look().find((x) => x.s === label); assert.ok(q, `フィオの札：${label}`); opened.length = 0;
    click(q.x, q.y - 6); await settle(); assert.deepEqual(opened, [url]);
  }
  const rest = look().find((x) => x.s === 'ほか'); click(rest.x, rest.y - 6); assert.equal(app.sceneName, 'credits'); assert.equal(app.scene.cur.id, 'fio');
  for (const [label, url] of [['X @Ludi_uni', 'https://x.com/Ludi_uni'], ['X @Fio_DOLL', 'https://x.com/Fio_DOLL'], ['doll-project.com', 'https://doll-project.com/'], ['YouTube @fio_doll', 'https://www.youtube.com/@fio_doll']]) {
    opened.length = 0; to('fio', label); window.tapk('Enter'); await settle(); assert.deepEqual(opened, [url]);
  }
  window.tapk('Escape'); assert.equal(app.sceneName, 'chars'); assert.equal(window.__menu.items[window.__menu.index].label, 'フィオ', '戻ると、キャラ選びの同じキャラ');
  ok('キャラ選びの札');

  // 3. 見本の制作者を足す：活動名・リンク4つを、色ちがいのあるキャラ・ことわり書きのあるキャラ・何も無いキャラへ
  const all = ['credits', 'card', 'dex', 'work'];
  const links = ['X', '公式サイト', 'ブログ', '作品集'].map((label, i) => ({ kind: i ? 'other' : 'x', label, url: `https://x.com/sample${i}`, on: all }));
  const sample = { id: 'sample', name: { text: 'みほんの人', on: all }, links, roles: [{ role: 'character', of: ['erise', 'nike', 'vanilla', 'upa'] }, { role: 'stage', of: ['t1', 's3'] }, { role: 'story', of: ['s4'] }], consent: { state: 'ok', date: '2026-12-26', at: '見本' } };
  MAKERS.push(sample);
  save.data.dex = {}; setRivals(2, save.data);
  for (const id of ['erise', 'nike', 'vanilla']) {
    await visit(id); const t = look(), c = CHARACTERS.find((x) => x.id === id);
    assert.ok(t.some((x) => x.s === '制作：みほんの人'), c.name); if (c.notice) assert.ok(t.some((x) => x.s === c.notice), 'ことわり書きが消えた');
    const row = t.filter((x) => ['X', '公式サイト', 'ほか', 'キャラページ'].includes(x.s)); assert.equal(row.length, 3, c.name);
    const feats = t.find((x) => x.s === '実績'); assert.ok(row.every((x) => x.y >= feats.y + 24 && x.x < 650), `${c.name}：行が重なる`);
    assert.ok(t.some((x) => x.s === '外部サイトが、別のタブで開きます'), `${c.name}：せまい札の、ことわり`);
    opened.length = 0; const x = row.find((q) => q.s === 'X'); click(x.x, x.y - 6); await settle(); assert.deepEqual(opened, ['https://x.com/sample0'], c.name);
  }
  // 「ほか」→ クレジットの画面の、そのキャラのカード → 戻ると、キャラ選びの同じキャラ
  const more = look().find((x) => x.s === 'ほか'); click(more.x, more.y - 6); assert.equal(app.sceneName, 'credits'); assert.equal(app.scene.cur.id, 'vanilla');
  assert.ok(app.scene.scroll.max > 0, '長い一覧で試す'); tick(40);
  // 選んだカードは、いつも枠の中に全部見える。上下のキーだけで、端から端まで行ける
  const seen = new Set(), inBox = () => { const { cells, cur, box } = app.scene, c = cur.back ? null : cells.find((x) => x.id === cur.id); if (!c) return; assert.ok(c.y >= box.y - 1 && c.y + c.h <= box.y + box.h + 1, `選んだカードが見えない：${c.name}`); seen.add(cells.indexOf(c)); look(); };
  inBox(); for (const k of ['ArrowDown', 'ArrowUp']) for (let i = 0; i < 12; i += 1) { window.tapk(k); tick(40); inBox(); }
  assert.ok(seen.has(0) && seen.size >= 5, `上下のキーで行けない段がある（${[...seen]}）`); to('vanilla', '作品集'); opened.length = 0;
  window.tapk('Enter'); await settle(); assert.deepEqual(opened, ['https://x.com/sample3']);
  window.tapk('Escape'); assert.equal(app.sceneName, 'chars'); assert.equal(window.__menu.items[window.__menu.index].label, 'バニラ');
  // まだ会っていない相手役の名前は、先に見せない
  app.go('credits'); assert.ok(cards().includes('うーぱ')); setRivals(0, save.data); app.go('credits'); assert.ok(!cards().includes('うーぱ') && !has('うーぱ'), '会う前に名前が出る');
  ok('見本の制作者（札・一覧）');

  // 4. 「作：」：からくりの一覧、ステージ名の帯の下、小話の1コマ目。該当しない所には出ない
  app.go('tricks', { at: 't1' }); tick(1); assert.ok(has('作：みほんの人')); app.go('tricks', { at: 't2' }); tick(1); assert.ok(!has('作：'));
  const start = (id) => { app.go('play', { level: STAGES.find((s) => s.id === id).make(), from: 'story', stageId: id, onExit: () => app.go('title') }); tick(20); return has('作：みほんの人'); };
  assert.ok(start('s3')); assert.ok(!start('s2'));
  app.go('play', trickParams(TRICKS[0], () => app.go('title'))); tick(20); assert.ok(has('作：みほんの人'));
  app.go('prologue', { stageId: 's4', onExit: () => app.go('title') }); tick(5); assert.ok(has('作：みほんの人')); app.go('prologue', { stageId: 's7', onExit: () => app.go('title') }); tick(5); assert.ok(!has('作：'));
  ok('「作：」');
  MAKERS.splice(MAKERS.indexOf(sample), 1);
  app.go('title'); tick(1);
  assert.deepEqual(errors, []);
  console.log('ぜんぶ ok');
}
