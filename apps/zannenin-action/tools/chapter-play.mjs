// 章（src/chapters.js）を、本物のゲームで通す（画面は出さない）。tools/chapters.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/chapter-play.mjs
// 1. 開く前：第一章の途中の人に、話の名前が出ない（話えらびの札は出る。中は「第一章を終えると開く」の1行）
// 2. デバッグの行き先から遊んで終えても、第二章の番号が記録に残らない（この端末の保存・クラウドへ送る物の両方）
// 3. 開いたあと：話えらびの章の札（押す・←→・くわしい画面から戻る）、ホームのカードとひとこと、結果の「つぎの話へ」
import assert from 'node:assert/strict';

import { charList } from './stage-play.mjs';

export default async function run(errors) {
  const { save, cleanRecord } = await import('/src/save.js'), { STAGES, stageLevel } = await import('/src/levels.js'), { CHAPTER2 } = await import('/src/chapter2.js'), { setChar } = await import('/src/characters.js');
  const C = await import('/src/chapters.js'), { outline } = await import('/src/cloud.js');
  const app = window.__app, tick = window.__tick, W = window.W, ok = (name) => console.log(`ok ${name}`);
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  const ids = STAGES.map((s) => s.id), text = () => {
    const out = [], keep = {};
    app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'fillText' || k === 'strokeText' ? (s) => { if (k === 'fillText') out.push(String(s)); } : k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 16 }) : /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop() {} }) : k === 'getTransform' ? () => ({ a: 1, d: 1, e: 0, f: 0 }) : k === 'canvas' ? { width: 1280, height: 720 } : () => {}), set: (o, k, v) => { o[k] = v; return true; } }));
    return out;
  };
  const labels = () => (window.__menu ? window.__menu.items.map((r) => `${r.label} ${typeof r.sub === 'string' ? r.sub : ''}`) : []);
  const names = CHAPTER2.map((c) => stageLevel(c.id).name.split('　')[1]), leak = (l) => l.filter((s) => /c2s/.test(s) || names.some((n) => s.includes(n)));
  const give = (n) => { const d = Object.fromEntries(ids.slice(0, n).map((i) => [i, true])); save.data = cleanRecord({ doctor: true, by: { zannenin: { cleared: d, best: Object.fromEntries(ids.slice(0, n).map((i) => [i, { time: 50, maxCombo: 9, rank: 'A' }])), seals: {}, ending: n >= 19 } } }); save.store(); };
  const pick = (head) => { const m = window.__menu, i = m.items.findIndex((r) => r.label.startsWith(head)); assert.ok(i >= 0, `行が無い：${head}（${labels().join(' / ')}）`); m.index = i; window.tapk('Enter'); };

  // 1. 開く前
  for (const n of [0, 18]) {
    give(n);
    for (const s of ['title', 'home', 'select', 'challenge', 'tricks', 'chars', 'shop', 'coinshop', 'dex', 'medals', 'gachabox', 'gachalist', 'history', 'credits', 'profile', 'rank', 'userlevels']) {
      app.go(s); assert.equal(app.sceneName, s); tick(20);
      assert.deepEqual(leak([...text(), ...labels()]), [], `${s}（${n}話を終えた人）に、第二章の話の名前が出る`);
    }
    app.go('select'); tick(2); assert.equal(app.scene.chapter, 1); assert.deepEqual(app.scene.tabs.map((b) => b.c.name), ['第一章', '第二章']);
    window.tapk('ArrowRight'); assert.equal(app.scene.chapter, 2); assert.deepEqual(window.__menu.items.map((r) => r.label), ['第二章', 'もどる']); assert.equal(window.__menu.items[0].sub, C.LOCKED_NOTE);
    assert.deepEqual(leak(text()), [], '開く前に、話の名前が見える'); window.tapk('ArrowDown'); window.tapk('Enter'); assert.equal(app.sceneName, 'home', 'もどるで戻れない');
  }
  ok('開く前：話の名前は、どの画面にも出ない。札の中は1行だけ');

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

  // 3. 開いたあと。話えらび：つぎの話のある章が開く。札を押すか、←→ で替わる。選んだ章は、画面を離れても覚えている
  give(19); app.go('select'); tick(2); const sel = () => app.scene, M = () => window.__menu;
  assert.equal(sel().chapter, 2); assert.equal(M().items[0].label, stageLevel('c2s1').name.replace('第二章 ', '')); assert.equal(M().index, 0); assert.ok(text().some((s) => s.startsWith('話 0/9') && s.includes('金の印 0/27')));
  const press = (i) => { const b = sel().tabs[i]; Object.assign(app.pointer, { x: b.x + 9, y: b.y + 9, clicked: true, moved: true }); tick(1); };
  press(0); assert.equal(sel().chapter, 1); assert.match(M().items[1].label, /^第一話/); assert.ok(text().some((s) => s.startsWith('話 19/19'))); window.tapk('ArrowLeft'); assert.equal(sel().chapter, 1);
  app.go('home'); app.go('select'); tick(2); assert.equal(sel().chapter, 1, '選んだ章を忘れた'); window.tapk('ArrowRight'); assert.equal(sel().chapter, 2); window.tapk('ArrowRight'); assert.equal(sel().chapter, 2);
  // くわしい画面へ行って、戻る：同じ章・同じ行・同じ送り。はじめると、その話を記録つきで遊ぶ
  M().index = 8; M().scroll = 3; window.tapk('Enter'); assert.equal(app.sceneName, 'storyinfo'); tick(20); assert.ok(text().includes(stageLevel('c2s9').name)); window.tapk('Escape'); assert.deepEqual([app.sceneName, sel().chapter, M().index, M().scroll], ['select', 2, 8, 3]);
  press(0); M().index = 1; window.tapk('Enter'); tick(20); window.tapk('Escape'); assert.deepEqual([sel().chapter, M().index], [1, 1], '第一章の話から戻ると、章が替わった');
  press(1); M().index = 0; window.tapk('Enter'); tick(20); window.tapk('Enter'); until(() => app.sceneName === 'play', 3000); assert.equal(W().level.name, stageLevel('c2s1').name); assert.ok(!W().dbg);
  ok('章の札');
  // ホーム：カードはつぎの話のある章の数。第二章のはじめでも、「はじめまして」とは言わない。全部終えたら、全部の章の数
  const { HOME_LINES } = await import('/src/home-lines.js');
  app.go('home'); tick(20); let l = text(); assert.ok(l.includes('第二章 第一話') && l.includes('つづきから') && l.some((s) => s.startsWith(`0 / ${CHAPTER2.length} 話`))); assert.ok(!HOME_LINES.zannenin.start.some((s) => l.includes(s)) && !HOME_LINES.zannenin.done.some((s) => l.includes(s)));
  { const d = Object.fromEntries([...ids, ...CHAPTER2.map((c) => c.id)].map((i) => [i, true])); save.data = cleanRecord({ doctor: true, by: { zannenin: { cleared: d } } }); app.go('home'); tick(20); l = text(); assert.ok(l.includes('全28話、終えました') && l.some((s) => s.startsWith('28 / 28 話')), l.join(' / ')); }
  give(19); ok('ホーム');
  // 結果の画面の「つぎの話へ」：同じ章の、つぎの話へ行く。章の最後では出さない（第一章の最後は「エンディングへ」）
  const all = [...ids, ...CHAPTER2.map((c) => c.id)], end = new Set([ids.at(-1), CHAPTER2.at(-1).id]);
  for (const id of ['s1', 's18', ...ids.slice(-1), ...CHAPTER2.map((c) => c.id)]) {
    app.go('result', { stats: { name: '', time: 60, kills: 0, maxCombo: 0, coins: 0, deaths: 0 }, from: 'story', stageId: id, retry() {}, back: 'select' }); until(() => false, 400);
    const go = labels().filter((l) => /つぎの話へ|エンディングへ/.test(l)).map((l) => l.trim());
    assert.deepEqual(go, end.has(id) ? (id === 's19' ? ['エンディングへ'] : []) : ['つぎの話へ'], `${id} のあとの案内`);
    if (go[0] === 'つぎの話へ') { pick('つぎの話へ'); until(() => app.sceneName === 'play', 3000); assert.equal(W().level.name, stageLevel(all[all.indexOf(id) + 1]).name, `${id} のつぎ`); }
  }
  app.go('home'); ok('結果の「つぎの話へ」');

  // 4. すべり台日和（c2s1）の見せ場。検査（src/stage-check.js）は、すべった勢いを数えないので、ここで見る
  //    すべって飛び出せば上の道、歩けば下の道。まとめの坂は、右を押すだけでもゴールへ着く
  const { warpTo } = await import('/src/debug.js'), { debug } = await import('/src/debug.js'), { assets } = await import('/src/assets.js'), { normalizeLevel } = await import('/src/level.js');
  for (const ch of charList('all')) {
    if (ch.key) await assets.loadChar(ch.key);
    setChar(ch.id); debug.show(true); debug.set('inv', true);
    const ride = (x, y, slide, end, max) => {
      app.go('play', { level: normalizeLevel(structuredClone(stageLevel('c2s1'))), from: 'editor', onExit: () => app.go('title') }); const w = W(); until(() => w.introT <= 0 && w.player.onGround, 400); warpTo(w, x, y); until(() => w.player.onGround, 60);
      window.kd('ArrowRight'); let n = 0, set = 0; for (; n < max && !end(w); n += 1) { const s = slide && w.player.onGround && w.terrain.gradeAt(w.player) ? 1 : 0; if (s !== set) { (s ? window.kd : window.ku)('ArrowDown'); set = s; } tick(1); }
      if (set) window.ku('ArrowDown'); window.ku('ArrowRight'); return [w, n];
    };
    const road = (slide) => { const [w] = ride(79, 20, slide, (q) => q.player.x / 64 > 103 && q.player.onGround, 900); return Math.round(w.player.y / 64); };
    assert.equal(road(true), 32, `${ch.name}：すべっても、上の道へ届かない`); assert.equal(road(false), 40, `${ch.name}：歩いて、下の道へ行かない`);
    for (const slide of [true, false]) { const [w, n] = ride(138, 8, slide, (q) => q.cleared, 1500); assert.ok(w.cleared && !w.deaths, `${ch.name}：まとめの坂を${slide ? 'すべって' : '歩いて'}、ゴールへ着かない（${n}コマ・x${(w.player.x / 64).toFixed(1)}）`); }
  }
  setChar('zannenin'); debug.show(false); app.go('title');
  ok('すべり台日和：すべれば上の道、歩けば下の道。まとめの坂は、だれでもゴールへ着く');

  // 5. 乗ったのは だれ（c2s6）：敵が板に乗ったまま進む道。検査とボットは、敵が板を踏むことを数えない（敵を全部たおしたときの道だけを見る）ので、ここで見る
  const lit = (w, c) => { const g = w.gim.peek(); return g.tog[c] !== (g.held[c] > 0); };
  for (const ch of charList('all')) {
    setChar(ch.id); debug.show(true); debug.set('inv', true);
    const at = (x, y) => { app.go('play', { level: normalizeLevel(structuredClone(stageLevel('c2s6'))), from: 'editor', onExit: () => app.go('title') }); const w = W(); until(() => w.introT <= 0 && w.player.onGround, 400); warpTo(w, x, y); until(() => w.player.onGround, 60); return w; };
    const X = (w) => w.player.x / 64, row = (w) => Math.round(w.player.y / 64);
    // 自分で踏む赤い板は、だれも踏んでいない（はじめの壁が消えていない）
    { const w = at(8, 13); for (let i = 0; i < 1500; i += 1) { tick(1); assert.ok(!lit(w, 'r'), `${ch.name}：赤い板を、敵が踏んでいる`); } }
    // ふじつぼ砲が生きていれば、橋を歩いて渡れる。たおすと橋が消え、玉で出し直せる
    { const w = at(91, 13); assert.ok(lit(w, 'a')); window.kd('ArrowRight'); until(() => X(w) > 106, 400); window.ku('ArrowRight'); assert.ok(X(w) > 106 && row(w) === 14, `${ch.name}：ふじつぼ砲の橋を渡れない`);
      const foe = w.enemies.find((e) => e.type === 'turret'); assert.ok(foe); foe.dead = true; tick(30); assert.ok(!lit(w, 'a'), `${ch.name}：たおしても、橋が消えない`);
      warpTo(w, 81, 9); until(() => w.player.onGround, 60); window.tapk('ArrowRight'); for (let i = 0; i < 6 && !lit(w, 'a'); i += 1) { window.tapk('KeyC'); tick(40); } assert.ok(lit(w, 'a'), `${ch.name}：玉で、橋を出し直せない`); }
    // 貝が乗っている間の風で、崖の上へ
    { const w = at(122, 13); let n = 0; for (; n < 60 * 20 && !(w.player.y < 7 * 64 + 6); n += 1) tick(1); window.kd('ArrowRight'); until(() => X(w) > 126.5, 200); window.ku('ArrowRight'); assert.ok(row(w) === 7 && X(w) > 126, `${ch.name}：風で、崖の上へ行けない（${X(w).toFixed(1)}, ${row(w)}）`); }
    // 三つの橋：入れかわった直後に走り出して、3マスの切れ目を跳べば、次の柱へ着く
    for (const [edge, want, end] of [[140, true, 147], [150, false, 157], [160, true, 171]]) {
      const w = at(edge - 2, 6); let was = lit(w, 'y'), n = 0; for (; n < 60 * 25; n += 1) { tick(1); const v = lit(w, 'y'); if (v !== was && v === want) break; was = v; }
      window.kd('ArrowRight'); let jump = 0; for (let i = 0; i < 400 && !(w.player.onGround && X(w) > end + 0.3) && w.player.y < 9 * 64; i += 1) { if (!jump && w.player.x > edge * 64 - 34) { jump = i; window.kd('KeyZ'); } if (jump && i === jump + 16) window.ku('KeyZ'); tick(1); }
      window.ku('KeyZ'); window.ku('ArrowRight'); assert.ok(row(w) === 7 && X(w) > end, `${ch.name}：x${edge} の橋を渡れない（${X(w).toFixed(1)}, ${row(w)}）`); assert.ok(n < 60 * 20, `${ch.name}：x${edge} の橋を ${(n / 60).toFixed(0)} 秒 待つ`);
    }
  }
  setChar('zannenin'); debug.show(false); app.go('title');
  ok('乗ったのは だれ：敵が板に乗ったままでも、だれでも進める。たおしたら、玉で直せる');
  if (errors.length) { console.log('エラー', errors.slice(0, 3)); process.exitCode = 1; return; }
  console.log('すべて通った');
}
