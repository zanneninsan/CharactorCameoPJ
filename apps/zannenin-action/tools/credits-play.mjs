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
  const has = (s) => look().some((t) => t.s.includes(s)), labels = () => window.__menu.items.map((r) => r.label);
  const opened = []; window.open = (u) => { opened.push(u); return {}; };
  const settle = async () => { for (let i = 0; i < 30; i += 1) { await new Promise((r) => setTimeout(r, 5)); tick(1); } };
  const to = (label) => { const i = labels().indexOf(label); assert.ok(i >= 0, `行が無い：${label}（${labels().join(' / ')}）`); window.__menu.index = i; tick(1); };
  const click = (x, y) => { Object.assign(app.pointer, { x, y, clicked: true, moved: true }); tick(1); };

  // 1. ホームの左上 → クレジット → もどる。設定 → クレジット → もどる。今日出してよい物だけ
  app.go('home', { at: 'credits' }); tick(40); assert.equal(app.scene.cur, 'credits'); window.tapk('Enter'); assert.equal(app.sceneName, 'credits');
  window.tapk('Escape'); assert.equal(app.sceneName, 'home'); assert.equal(app.scene.cur, 'credits'); assert.equal(app.scene.busy, false);
  app.go('home', { open: 'settings', at: 'クレジット' }); tick(2); window.tapk('Enter'); assert.equal(app.sceneName, 'credits');
  assert.deepEqual(labels(), ['キャラクター', 'エリセ・ヴーガ', 'AIニケちゃん', '静見おと（ぬい＆いるか）', 'ノン', '　Xを開く', '　公式サイトを開く', '　紹介ページを開く', 'フィオ', '　X @Ludi_uniを開く', '　X @Fio_DOLLを開く', '　doll-project.comを開く', '　YouTube @fio_dollを開く', 'もどる']);
  assert.equal(window.__menu.items[window.__menu.index].label, 'エリセ・ヴーガ', '見出しの行に止まる');
  assert.ok(has('AIニケちゃんの非公式ファンメイド作品')); assert.ok(has('is/Non'), 'ノンの作者の活動名が出ない');
  // 一覧は6行ずつ（長いので送る）。はじめの6行＝エリセ・おと・ノン・ノンのX、いちばん下まで送ると＝おと・ノンの3つ
  const marks = () => look().filter((x) => x.s === '外部サイト').length;
  assert.equal(marks(), 4, '外のページを開く行（エリセ・おと・ノン・ノンのX）に、印が無い');
  for (let i = 0; i < 12 && window.__menu.items[window.__menu.index].label !== 'もどる'; i += 1) window.tapk('ArrowDown');
  assert.equal(marks(), window.__menu.items.slice(window.__menu.scroll).filter((r) => r.ext).length); assert.ok(marks() >= 3, 'ノンのリンク3つに、印が無い'); to('エリセ・ヴーガ');
  assert.equal(app.scene.touchHide(), 'pad');
  window.tapk('Enter'); await settle(); assert.deepEqual(opened, ['https://zanneninsan.github.io/CharactorCameoPJ/erise-vooga/']);
  to('AIニケちゃん'); window.tapk('Enter'); await settle(); assert.equal(opened.length, 1, 'ニケちゃんの行で、ページが開く');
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
  const rest = look().find((x) => x.s === 'ほか'); click(rest.x, rest.y - 6); assert.equal(app.sceneName, 'credits'); assert.equal(window.__menu.items[window.__menu.index].label, 'フィオ');
  for (const [label, url] of [['X @Ludi_uni', 'https://x.com/Ludi_uni'], ['X @Fio_DOLL', 'https://x.com/Fio_DOLL'], ['doll-project.com', 'https://doll-project.com/'], ['YouTube @fio_doll', 'https://www.youtube.com/@fio_doll']]) {
    opened.length = 0; to(`　${label}を開く`); window.tapk('Enter'); await settle(); assert.deepEqual(opened, [url]);
  }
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
  // 「ほか」→ クレジットの画面の、そのキャラの行 → 戻ると、キャラ選びの同じキャラ
  const more = look().find((x) => x.s === 'ほか'); click(more.x, more.y - 6); assert.equal(app.sceneName, 'credits'); assert.equal(window.__menu.items[window.__menu.index].label, 'バニラ');
  assert.ok(window.__menu.items.length > window.__menu.maxRows, '長い一覧で試す');
  // 上下のキー・▲▼ のどちらで送っても、見出しに止まらない。すべての行が、いつかは見える
  const seen = new Set(), step = () => { const m = window.__menu; assert.ok(!m.items[m.index].head, '見出しに止まる'); for (let i = m.scroll; i < Math.min(m.items.length, m.scroll + m.maxRows); i += 1) seen.add(i); assert.ok(m.index >= m.scroll && m.index < m.scroll + m.maxRows, '選んでいる行が見えない'); assert.ok(m.scroll >= 0); look(); };
  for (const k of ['ArrowDown', 'ArrowUp']) for (let i = 0; i < window.__menu.items.length; i += 1) { window.tapk(k); step(); }
  assert.equal(seen.size, window.__menu.items.length); seen.clear();
  for (const d of [-1, 1, -1]) for (let i = 0; i < window.__menu.items.length; i += 1) { const m = window.__menu, v = m.navs(m.place()).find((n) => n.d === d); if (!v.on) break; click(v.hit.x + v.hit.w / 2, v.hit.y + v.hit.h / 2); step(); }
  assert.equal(seen.size, window.__menu.items.length, '▲▼ だけで、ぜんぶは見られない');
  opened.length = 0; to('　作品集を開く'); window.tapk('Enter'); await settle(); assert.deepEqual(opened, ['https://x.com/sample3']);
  window.tapk('Escape'); assert.equal(app.sceneName, 'chars'); assert.equal(window.__menu.items[window.__menu.index].label, 'バニラ');
  // まだ会っていない相手役の名前は、先に見せない
  app.go('credits'); assert.ok(labels().includes('うーぱ')); setRivals(0, save.data); app.go('credits'); assert.ok(!labels().includes('うーぱ'), '会う前に名前が出る');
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
