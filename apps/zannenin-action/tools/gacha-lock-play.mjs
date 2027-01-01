// 景品の錠（src/gacha-lock.js）の、本物のゲームを通した点検。画面は出さない。tools/gacha-lock.test.mjs が呼ぶ。単独なら：node tools/headless-duel.mjs --run tools/gacha-lock-play.mjs
// 画面ごとに、描いた字・描いた絵の名前・読みにいった絵を全部集めて、伏せる物の名前・絵の場所が1つも無いかを見る。
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { save, cleanRecord } = await import('/src/save.js');
  const { PRIZES, NEEDS, needFill, needHides, needHint } = await import('/src/gacha-prizes.js');
  const { GENRES, typeOf } = await import('/src/gacha-types.js');
  const { genreCount } = await import('/src/gacha.js');
  const { lockOf, viewOf } = await import('/src/gacha-lock.js');
  const { tabHit, drawGachaNote } = await import('/src/gacha-scene.js');
  const { HIDDEN_CHARS } = await import('/src/characters.js');
  const { assets } = await import('/src/assets.js');
  const app = window.__app, list = app.scenes.gachalist, sc = app.scenes.gacha, p = app.pointer;
  const tick = (n = 1) => window.__tick(n), key = (c) => window.tapk(c), rest = () => new Promise((r) => { setTimeout(r, 5); });
  const tap = (r) => { Object.assign(p, { x: r.x + r.w / 2, y: r.y + r.h / 2, clicked: true, moved: true, down: false }); tick(1); };
  const ok = (name) => { assert.deepEqual(errors.splice(0), [], name); console.log(`ok ${name}`); };
  for (let i = 0; i < 600 && !app.heavyReady; i += 1) await new Promise((r) => { setTimeout(r, 10); });

  const locked = PRIZES.filter((q) => q.need), hide = locked.filter((q) => needHides(q.need)), show = locked.filter((q) => !needHides(q.need));
  // 描いた物と、読みにいった物を集める
  (await import('/src/news.js')).news.see(); // 更新履歴の NEW と、取りちがえないように
  let seen = []; const lazy = assets.loadLazy, realImg = assets.img;
  const g = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'fillText' || k === 'strokeText' ? (s) => { seen.push(`字 ${s}`); } : k === 'drawImage' ? (im) => { seen.push(`絵 ${im && im.__src}`); } : k === 'measureText' ? (s) => ({ width: [...String(s)].length * 14 }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  assets.loadLazy = function (name, url, ...o) { seen.push(`読む ${name} ${url}`); return lazy.call(this, name, url, ...o); };
  assets.img = function (name) { seen.push(`引く ${name}`); return realImg.call(this, name); };
  const look = (fn) => { seen = []; fn(); app.scene.draw(g); return seen.join('\n'); };
  const names = HIDDEN_CHARS.map((c) => c.name), ids = HIDDEN_CHARS.map((c) => c.id);
  // 伏せる物だと分かる字。名前のうち、ほかの景品と同じ物（「力尽きて」など）は、それだけでは見分けられないので除く
  const common = new Set(PRIZES.filter((q) => !hide.includes(q)).flatMap((q) => [q.name, q.who]));
  const words = [...new Set([...names, ...ids, ...hide.flatMap((q) => [q.name, q.who, q.data.img, q.data.url, q.data.icon].filter((x) => x && !common.has(x)))])];
  assert.ok(names.includes('うーぱ') && words.length > hide.length);
  const clean = (text, where) => { for (const w of words) assert.ok(!text.includes(w), `${where}：「${w}」が先に見える`); };
  const fresh = (got = PRIZES, o = {}) => { save.data = cleanRecord(null); Object.assign(save.data, o); save.data.gacha.got = Object.fromEntries(got.map((q) => [q.id, 1])); app.go('home'); tick(1); };

  // 1. まっさらな記録：数の分母は、景品の総数。伏せる物は、一覧・出るもの・ホームに出ない
  fresh([]); app.go('gachalist', {}); tick(2);
  for (const k of ['movie', 'music', 'art']) assert.equal(genreCount(k), `0 / ${PRIZES.filter((q) => typeOf(q).genre === k).length}`);
  assert.equal(genreCount('all'), `0 / ${PRIZES.length}`); assert.equal(genreCount('rest'), `残り ${PRIZES.length}`);
  const sweep = (where) => { for (const [i] of GENRES.entries()) { tap(tabHit(i)); for (let n = 0; n < Math.ceil(list.order.length / 6) + 1; n += 1) { const text = look(() => tick(20)); clean(text, `${where}・${GENRES[i].name}`); key('ArrowDown'); } } };
  sweep('一覧（まだ持っていない）');
  const odds = () => { app.go('gachabox', {}); tick(2); window.__menu.index = window.__menu.items.findIndex((x) => x.label === '出るもの'); const a = look(() => key('Enter')); return a.includes('字 40%') ? a : look(() => key('Enter')); }; // もう一度押すと閉じるので、開いたほう
  { const text = odds(); clean(text, '出るもの'); assert.ok(!text.includes('ラスボス'), '「出るもの」に、先に知れる文が出る'); for (let r = 0; r < 4; r += 1) assert.ok(text.includes(`0 / ${PRIZES.filter((q) => q.r === r).length}`), '「出るもの」の分母が、総数でない'); }
  { const text = look(() => { app.go('home'); tick(2); }); clean(text, 'ホーム'); assert.ok(text.includes(`0 / ${PRIZES.length}`)); }
  ok('まっさらな記録の数と、伏せる物');

  // 2. 全部引いたが、条件は1つも満たしていない人：一覧・引いたとき（1つ・10回・演出あり）・結果の画面の札
  fresh(); assert.ok(locked.every((q) => lockOf(q))); app.go('gachalist', {}); tick(2);
  sweep('一覧（錠つき）');
  const one = async (q, fast) => { app.go('gacha', { results: [{ id: q.id, isNew: true, dup: false, coins: 0 }], fast, next: () => app.go('home') }); await rest(); for (let i = 0; i < 900 && sc.phase !== 'show'; i += 1) tick(1); tick(60); assert.equal(sc.phase, 'show'); };
  for (const q of hide) {
    seen = []; await one(q, true); const before = seen.join('\n'), text = look(() => {}); clean(before, `${q.id} を引く`); clean(text, `${q.id} が出た`);
    assert.ok(text.includes('字 ？？？') && text.includes(`字 ${needHint(q.need)}`), `${q.id}：「？？？」か、条件が出ない`);
    seen = []; drawGachaNote(g, { mode: 'show', results: [{ id: q.id, isNew: true }] }, 9); clean(seen.join('\n'), `${q.id} の、結果の札`);
  }
  seen = []; await one(hide[0], false); clean(seen.join('\n'), '演出あり');
  for (const q of show) { await one(q, true); const text = look(() => {}); assert.ok(text.includes(`字 ${q.name}`) && text.includes(`字 ${needHint(q.need)}`) && text.includes(q.data.img), `${q.id}：名前・止め絵・条件のどれかが出ない`); assert.ok(!text.includes('コレクションで、いつでも流せる')); }
  const mix = [...hide.slice(0, 5), ...show.slice(0, 5)];
  seen = []; app.go('gacha', { results: mix.map((q, i) => ({ id: q.id, isNew: i % 2 === 0, dup: i % 2 === 1, coins: 40 })), fast: true, next: () => {} }); await rest(); tick(120);
  { const text = look(() => {}); clean(seen.join('\n'), '10回まとめて'); assert.ok(text.includes('錠の付いた物は') && text.includes(`字 ${show[0].name}`)); }
  ok('錠つきで出たとき');

  // 3. 錠つきは、開けない：流れない・大きくならない。条件の文だけが出て、閉じると一覧へ
  app.go('gachalist', {}); tick(2);
  const pick = (q) => { tap(tabHit(0)); const i = list.order.indexOf(q); assert.ok(i >= 0); list.show(i); return i; };
  const fills = [];
  for (const q of locked) {
    pick(q); assert.ok(list.shut, `${q.id}：条件の札が出ない`); assert.equal(list.big, null, `${q.id}：大きく見えてしまう`); assert.equal(list.mov, null, `${q.id}：流れてしまう`);
    const text = look(() => tick(20)); assert.ok(text.includes(`字 ${needHint(q.need)}`), q.id); if (needHides(q.need)) clean(text, `${q.id} の条件の札`); else assert.ok(text.includes(`字 ${q.name}`));
    key('ArrowRight'); assert.ok(list.shut); key(fills.length % 2 ? 'Escape' : 'Enter'); fills.push(q); assert.equal(list.shut, null, '閉じない'); assert.equal(list.mov, null); assert.equal(app.sceneName, 'gachalist');
  }
  // 決定・押すでも同じ。閉じた一押しで、また開かない
  { tap(tabHit(2)); assert.ok(list.views[0].lock); key('Enter'); assert.ok(list.shut && !list.mov && !list.big); tick(20); Object.assign(p, { x: 640, y: 660, clicked: true }); tick(1); assert.equal(list.shut, null); tick(5); assert.equal(list.shut, null); }
  // 大きく見ている間のとなりは、錠つきを飛ばす
  { tap(tabHit(0)); const i = list.order.findIndex((q, n) => !q.need && list.order[n + 1] && list.order[n + 1].need); assert.ok(i >= 0); list.show(i); key('ArrowRight'); assert.ok(list.big && !lockOf(list.big), '錠つきが、となりへの送りで開く'); key('Escape'); }
  ok('錠つきは、見られない');

  // 4. 条件を満たすと、そのまま見られる。ほかの条件の物は、錠のまま。ホームと一覧に、知らせが出る
  for (const k of Object.keys(NEEDS)) {
    fresh(); assert.ok(!look(() => { app.go('home'); tick(2); }).includes('字 NEW'), '錠つきを持っているだけで、知らせが出る'); needFill(k, save.data); const mine = locked.filter((q) => q.need === k);
    assert.ok(mine.length && mine.every((q) => !lockOf(q) && viewOf(q) === q) && locked.every((q) => q.need === k || lockOf(q)), `条件「${k}」`);
    assert.ok(look(() => { app.go('home'); tick(2); }).includes('字 NEW'), `条件「${k}」：ホームに、知らせが出ない`);
    tap(tabHit(2)); app.go('gachalist', {}); assert.ok(mine.includes(list.order[list.sel]), '見られるようになった物の所から始まらない'); assert.ok(look(() => tick(2)).includes('字 見られる！'), '一覧に、印が出ない');
    pick(mine[0]); assert.equal(list.shut, null); assert.equal(list.big, mine[0]); key('Escape');
    app.go('home'); tick(1); app.go('gachalist', {}); tick(2); assert.ok(!look(() => {}).includes('字 見られる！'), '知らせが、ずっと残る');
  }
  fresh(); for (const k of Object.keys(NEEDS)) needFill(k, save.data); assert.ok(odds().includes('ラスボスとの場面'));
  ok('条件を満たしたとき');

  // 5. 知らせは、はじめから見られた物・持っていない物には出ない
  fresh([]); for (const k of Object.keys(NEEDS)) needFill(k, save.data); assert.ok(!look(() => { app.go('home'); tick(2); }).includes('字 NEW')); ok('知らせの出すぎ');
  assets.loadLazy = lazy; assets.img = realImg;
}
