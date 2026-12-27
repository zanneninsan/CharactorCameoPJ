// 章（src/chapters.js）を、本物のゲームで通す（画面は出さない）。tools/chapters.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/chapter-play.mjs
// 1. 伏せている間：第一章を終えた人・はじめての人のどちらでも、どの画面にも第二章の字が出ない
// 2. デバッグの行き先から遊んで終えても、第二章の番号が記録に残らない（この端末の保存・クラウドへ送る物の両方）
// 3. 出したとき：話えらびの章の札（押す・←→）、開く前の1行、ホームのカード
import assert from 'node:assert/strict';

import { charList } from './stage-play.mjs';

export default async function run(errors) {
  const { save, cleanRecord } = await import('/src/save.js'), { STAGES, stageLevel } = await import('/src/levels.js'), { CHAPTER2 } = await import('/src/chapter2.js');
  const C = await import('/src/chapters.js'), { outline } = await import('/src/cloud.js');
  const app = window.__app, tick = window.__tick, W = window.W, ok = (name) => console.log(`ok ${name}`);
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  const ids = STAGES.map((s) => s.id), text = () => {
    const out = [], keep = {};
    app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' || k === 'strokeText' ? (s) => { if (k === 'fillText') out.push(String(s)); } : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 16 }) : /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop() {} }) : k === 'getTransform' ? () => ({ a: 1, d: 1, e: 0, f: 0 }) : k === 'canvas' ? { width: 1280, height: 720 } : () => {}), set: (o, k, v) => { o[k] = v; return true; } }));
    return out;
  };
  const labels = () => (window.__menu ? window.__menu.items.map((r) => `${r.label} ${typeof r.sub === 'string' ? r.sub : ''}`) : []);
  const names = CHAPTER2.map((c) => stageLevel(c.id).name.split('　')[1]), leak = (l) => l.filter((s) => /第二章|c2s/.test(s) || names.some((n) => s.includes(n)));
  const give = (n) => { const d = Object.fromEntries(ids.slice(0, n).map((i) => [i, true])); save.data = cleanRecord({ doctor: true, by: { zannenin: { cleared: d, best: Object.fromEntries(ids.slice(0, n).map((i) => [i, { time: 50, maxCombo: 9, rank: 'A' }])), seals: {}, ending: n >= 19 } } }); save.store(); };
  const pick = (head) => { const m = window.__menu, i = m.items.findIndex((r) => r.label.startsWith(head)); assert.ok(i >= 0, `行が無い：${head}（${labels().join(' / ')}）`); m.index = i; window.tapk('Enter'); };

  // 1. 画面の字
  for (const n of [0, 19]) {
    give(n);
    for (const s of ['title', 'home', 'select', 'challenge', 'tricks', 'chars', 'shop', 'dex', 'medals', 'gachabox', 'gachalist', 'history', 'credits', 'profile', 'rank', 'userlevels']) {
      app.go(s); assert.equal(app.sceneName, s); tick(20);
      assert.deepEqual(leak([...text(), ...labels()]), [], `${s}（${n}話を終えた人）に、第二章が出る`);
    }
    app.go('select'); tick(2); assert.equal(app.scene.tabs.length, 0); for (const k of ['ArrowRight', 'ArrowLeft']) { window.tapk(k); assert.equal(app.scene.chapter, 1); }
  }
  ok('どの画面にも、第二章の字が出ない');

  // 2. デバッグの行き先から：遊べる。終えても、記録は1文字も変わらない
  give(19); const was = localStorage.getItem('zanact.save.v1');
  const until = (fn, max = 1500) => { for (let i = 0; i < max && !fn(); i += 1) tick(1); return fn(); };
  for (const c of CHAPTER2) {
    app.go('home', { open: 'settings' }); if (!labels().some((l) => l.startsWith('デバッグ'))) for (const k of ['Left', 'Right', 'Left', 'Left', 'Right', 'Right', 'Left', 'Right']) window.tapk(`Arrow${k}`);
    pick('デバッグ'); pick('行き先'); pick(stageLevel(c.id).name); assert.equal(app.sceneName, 'play'); tick(5);
    const w = W(); assert.ok(w.dbg, '記録する回になっている'); assert.equal(w.seals.length, 3); assert.equal(w.level.name, stageLevel(c.id).name);
    until(() => w.introT <= 0 && !w.entry && w.player.onGround);
    const { warpTo } = await import('/src/debug.js'), seal = w.seals[0], goal = w.props.find((p) => p.t === 'goal');
    warpTo(w, Math.floor(seal.x / 64), Math.floor(seal.y / 64) + 1); assert.ok(until(() => seal.got, 60), `${c.id}：印にさわっても取れない`);
    warpTo(w, Math.floor(goal.x / 64), Math.floor(goal.y / 64) - 1); assert.ok(until(() => w.cleared, 200), `${c.id}：ゴールにさわっても終わらない`);
    until(() => { if (app.sceneName === 'gacha') { tick(60); if (app.sceneName === 'gacha') window.tapk('Enter'); } return app.sceneName === 'result'; }); assert.equal(app.sceneName, 'result'); tick(60);
    app.go('home'); tick(5);
    assert.equal(localStorage.getItem('zanact.save.v1'), was, `${c.id}：記録が変わった`); assert.ok(!/c2s/.test(JSON.stringify(save.data)) && !/c2s/.test(JSON.stringify(outline(save.data))), `${c.id} が記録に残った`);
  }
  ok('デバッグの行き先から遊べて、記録には残らない');

  // 3. 出したとき
  C.showChapter2(true);
  try {
    give(3); app.go('select'); tick(2); assert.equal(app.scene.chapter, 1); assert.equal(app.scene.tabs.length, 2);
    window.tapk('ArrowRight'); assert.equal(app.scene.chapter, 2); assert.deepEqual(window.__menu.items.map((r) => r.label), ['第二章', 'もどる']); assert.equal(window.__menu.items[0].sub, C.LOCKED_NOTE);
    assert.equal(names.filter((x) => text().some((s) => s.includes(x))).length, 0, '開く前に、話の名前が見える'); window.tapk('ArrowDown'); window.tapk('Enter'); assert.equal(app.sceneName, 'home', 'もどるで戻れない');
    give(19); app.go('home'); tick(20); assert.ok(text().some((s) => s.includes('第二章 第一話'))); assert.ok(text().some((s) => s.startsWith(`0 / ${CHAPTER2.length} 話`)));
    app.go('select'); tick(2); assert.equal(app.scene.chapter, 2); assert.equal(window.__menu.items[0].label, stageLevel('c2s1').name.replace('第二章 ', '')); assert.equal(window.__menu.index, 0); tick(2); text();
    const b = app.scene.tabs[0]; Object.assign(app.pointer, { x: b.x + 9, y: b.y + 9, clicked: true, moved: true }); tick(1); assert.equal(app.scene.chapter, 1); assert.match(window.__menu.items[1].label, /^第一話/);
    app.go('home'); app.go('select'); assert.equal(app.scene.chapter, 1, '選んだ章を忘れた'); window.tapk('ArrowRight');
    window.__menu.index = 0; window.tapk('Enter'); assert.equal(app.sceneName, 'play'); assert.equal(W().level.name, stageLevel('c2s1').name); assert.ok(!W().dbg);
  } finally { C.showChapter2(false); app.go('home'); }
  ok('出したとき：章の札・開く前の1行・ホームのカード');

  // 4. すべり台日和（c2s1）の見せ場。検査（src/stage-check.js）は、すべった勢いを数えないので、ここで見る
  //    すべって飛び出せば上の道、歩けば下の道。まとめの坂は、右を押すだけでもゴールへ着く
  const { warpTo } = await import('/src/debug.js'), { debug } = await import('/src/debug.js'), { assets } = await import('/src/assets.js'), { normalizeLevel } = await import('/src/level.js');
  for (const ch of charList('all')) {
    if (ch.key) await assets.loadChar(ch.key);
    save.data.char = ch.id === 'zannenin' ? '' : ch.id; debug.show(true); debug.set('inv', true);
    const ride = (x, y, slide, end, max) => {
      app.go('play', { level: normalizeLevel(structuredClone(stageLevel('c2s1'))), from: 'editor', onExit: () => app.go('title') }); const w = W(); until(() => w.introT <= 0 && w.player.onGround, 400); warpTo(w, x, y); until(() => w.player.onGround, 60);
      window.kd('ArrowRight'); let n = 0, set = 0; for (; n < max && !end(w); n += 1) { const s = slide && w.player.onGround && w.terrain.gradeAt(w.player) ? 1 : 0; if (s !== set) { (s ? window.kd : window.ku)('ArrowDown'); set = s; } tick(1); }
      if (set) window.ku('ArrowDown'); window.ku('ArrowRight'); return [w, n];
    };
    const road = (slide) => { const [w] = ride(79, 20, slide, (q) => q.player.x / 64 > 103 && q.player.onGround, 900); return Math.round(w.player.y / 64); };
    assert.equal(road(true), 32, `${ch.name}：すべっても、上の道へ届かない`); assert.equal(road(false), 40, `${ch.name}：歩いて、下の道へ行かない`);
    for (const slide of [true, false]) { const [w, n] = ride(138, 8, slide, (q) => q.cleared, 1500); assert.ok(w.cleared && !w.deaths, `${ch.name}：まとめの坂を${slide ? 'すべって' : '歩いて'}、ゴールへ着かない（${n}コマ・x${(w.player.x / 64).toFixed(1)}）`); }
  }
  save.data.char = ''; debug.show(false); app.go('title');
  ok('すべり台日和：すべれば上の道、歩けば下の道。まとめの坂は、だれでもゴールへ着く');
  if (errors.length) { console.log('エラー', errors.slice(0, 3)); process.exitCode = 1; return; }
  console.log('すべて通った');
}
