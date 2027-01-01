// コレクション（src/gacha-scene.js の gachalist）と再生の画面（src/gallery-movie.js）の、本物のゲームを通した点検。画面は出さない。
// 動画と音は、時刻だけが進む代用品。tools/gallery.test.mjs が呼ぶ。単独なら：node tools/headless-duel.mjs --run tools/gallery-play.mjs
import assert from 'node:assert/strict';

// 代用品：時刻を動かすと seeking になり、lag 秒たつと落ち着く。wait 秒の間は、届いていない（readyState 2）
class Media {
  static all = []; static deny = false;
  constructor(kind) { Object.assign(this, { kind, _t: 0, len: 100, seeking: false, paused: true, lag: 0.05, left: 0, stuck: 0, seeks: 0, style: {}, videoWidth: 0 }); Media.all.push(this); }
  get duration() { return this.len; }
  get readyState() { return this.stuck > 0 ? 2 : 4; }
  get currentTime() { return this._t; }
  set currentTime(v) { this._t = Math.max(0, Math.min(this.len, v)); this.seeking = true; this.left = this.lag; this.seeks += 1; }
  get ended() { return this._t >= this.len; }
  play() { if (Media.deny) return Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })); this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  removeAttribute() {} load() { this.gone = true; }
  step(dt) { if (this.stuck > 0) { this.stuck -= dt; return; } if (this.seeking) { this.left -= dt; if (this.left <= 0) this.seeking = false; return; } if (!this.paused && !this.ended) this._t = Math.min(this.len, this._t + dt); }
}

export default async function run(errors) {
  const { save } = await import('/src/save.js');
  const { PRIZES, NEEDS, needFill, prizeById } = await import('/src/gacha-prizes.js');
  const { typeOf, GENRES } = await import('/src/gacha-types.js');
  const { ownedCount, genrePrizes, genreCount } = await import('/src/gacha.js');
  const { tabRect, tabHit } = await import('/src/gacha-scene.js');
  const { UI, timeAt, SEEK_STEP } = await import('/src/gallery-movie.js');
  const { STAGES } = await import('/src/levels.js');
  const { VEILS } = await import('/src/movie-veil.js');
  const app = window.__app, list = app.scenes.gachalist, near = (a, b, d = 0.1) => Math.abs(a - b) <= d;
  globalThis.HTMLMediaElement = Media; globalThis.Audio = class extends Media { constructor() { super('audio'); } };
  const make = document.createElement.bind(document); document.createElement = (n) => (n === 'video' ? new Media('video') : make(n));
  const tick = (n = 1) => { for (let i = 0; i < n; i += 1) { for (const m of Media.all) m.step(1 / 60); window.__tick(1); } };
  const flush = () => new Promise((r) => { setTimeout(r, 0); });
  const at = (x, y, o = {}) => Object.assign(app.pointer, { x, y, ...o });
  const tap = (x, y) => { at(x, y, { clicked: true, moved: true, down: false }); tick(1); };
  const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
  const key = (c) => window.tapk(c);
  const ok = (name) => console.log(`ok ${name}`);
  for (let i = 0; i < 600 && !app.heavyReady; i += 1) await new Promise((r) => { setTimeout(r, 10); });
  const media = PRIZES.filter((p) => typeOf(p).play).map((p) => p.id);

  // 1. 何も持たず、条件も満たしていない人：条件つきの物も、数と一覧に入る（錠の中身は gacha-lock-play.mjs）。持っていない物は開かない
  app.go('gachalist', {}); tick(2);
  assert.equal(list.genre, 'all'); assert.equal(list.order.length, PRIZES.length);
  const movies0 = PRIZES.filter((p) => p.type === 'movie').length; assert.equal(genreCount('movie'), `0 / ${movies0}`); assert.equal(genreCount('rest'), `残り ${PRIZES.length}`);
  tap(...mid(tabHit(2))); assert.equal(list.genre, 'movie'); assert.equal(list.order.length, movies0); assert.equal(list.focus, 'list');
  key('Enter'); assert.equal(list.big, null); assert.equal(list.mov, null); assert.equal(list.shut, null); ok('まっさらな記録');

  // 2. 持っている物と、持っていない物がまざった人
  for (const s of STAGES) save.data.cleared[s.id] = true; for (const k of Object.keys(NEEDS)) needFill(k, save.data);
  save.data.gacha.got = Object.fromEntries(PRIZES.filter((p, i) => i % 3 !== 1 || media.includes(p.id)).map((p) => [p.id, 1]));
  app.go('home'); app.go('gachalist', {}); tick(2);
  assert.equal(list.genre, 'movie', 'いったん出ると、見ていたジャンルを忘れる'); assert.equal(list.order.length, PRIZES.filter((p) => p.type === 'movie').length);
  const seen = [];
  for (const [i, q] of GENRES.entries()) {
    tap(...mid(tabHit(i))); assert.equal(list.genre, q.id); assert.equal(list.sel, 0); assert.equal(list.focus, 'list'); tick(3);
    assert.deepEqual(new Set(list.order), new Set(genrePrizes(q.id))); assert.ok(list.order.every((p, k, l) => !k || l[k - 1].r >= p.r), '上の段からの並びが崩れた');
    if (!['all', 'rest'].includes(q.id)) seen.push(...list.order);
  }
  assert.equal(seen.length, PRIZES.length, 'どのジャンルにも入らない景品か、2つに入る景品がある');
  assert.ok(list.order.length && list.order.every((p) => !ownedCount(p.id)), '未所持に、持っている物がある');
  key('Enter'); assert.equal(list.big, null, '未所持の物が、開いてしまう'); ok('5つのジャンル');

  // 3. キー：いちばん上の行から上で札へ、左右で替わる。早道のボタンは、一覧のどこからでも。回りこむ
  key('ArrowUp'); assert.equal(list.focus, 'tabs'); key('ArrowRight'); assert.equal(list.genre, 'all'); assert.equal(list.focus, 'tabs'); key('ArrowRight'); assert.equal(list.genre, 'art');
  key('ArrowDown'); assert.equal(list.focus, 'list'); key('ArrowDown'); key('ArrowRight'); assert.equal(list.sel, 7); key('ArrowUp'); assert.equal(list.focus, 'list'); assert.equal(list.sel, 1);
  key('ShiftLeft'); assert.equal(list.genre, 'movie'); assert.equal(list.sel, 0); assert.equal(list.focus, 'list'); key('KeyB'); assert.equal(list.genre, 'art'); key('KeyB'); key('KeyB'); assert.equal(list.genre, 'rest'); ok('キーと早道のボタン');

  // 4. 大きく見ている間のとなり：いまのジャンルの、持っている物だけを回る
  tap(...mid(tabHit(2))); list.show(0); const movies = new Set([list.big.id]);
  for (let i = 0; i < 12; i += 1) { key('ArrowRight'); movies.add(list.big.id); } for (let i = 0; i < 12; i += 1) { key('ArrowLeft'); movies.add(list.big.id); }
  assert.deepEqual([...movies].sort(), PRIZES.filter((p) => p.type === 'movie').map((p) => p.id).sort(), 'となりへ送ると、ほかのジャンルへ出る'); key('Escape'); assert.equal(list.big, null); ok('となりへ送る範囲');

  // 5. 流す：絵と音が別の MV。棒を押す・なぞる・離す
  const open = (id) => { const i = GENRES.findIndex((q) => q.id === typeOf(prizeById(id)).genre); tap(...mid(tabHit(i))); Media.all = []; const k = list.order.findIndex((p) => p.id === id); for (let n = 0; n < k; n += 1) key('ArrowRight'); key('Enter'); assert.ok(list.mov, id); tick(40); return list.mov; };
  let m = open('mv-encore'); const [v, a] = Media.all; assert.equal(v.kind, 'video'); assert.equal(a.kind, 'audio'); assert.ok(a._t > 0.4 && near(v._t, a._t));
  assert.equal(list.touchHide(), 'cine');
  const x = 700, to = timeAt(x, 100);
  at(300, UI.seek.y, { clicked: true, down: true }); tick(1); assert.ok(near(m.grab, timeAt(300, 100))); assert.ok(a.paused && v.paused, 'なぞっている間に、音が鳴る');
  at(x, UI.seek.y - 200, { moved: true }); tick(30); assert.ok(near(m.grab, to) && near(v._t, to), '絵が、指について来ない'); assert.ok(a._t < 2, 'なぞっている間に、音の時刻が動く');
  tick(60 * 25); assert.equal(m.state, 'play', 'なぞっている間の待ちを、失敗に数えた');
  at(x, 100, { down: false }); tick(1); assert.equal(m.grab, null); tick(30); assert.ok(near(a._t, to, 1) && near(v._t, a._t), `離した所から流れない（音 ${a._t}・絵 ${v._t}）`); assert.ok(!a.paused && !v.paused);
  // 端までなぞっても、すぐには閉じない
  at(1255, UI.seek.y, { clicked: true, down: false }); tick(1); assert.ok(near(a._t, 99) && list.mov, '端を押すと閉じる'); ok('棒');

  // 6. 動かした直後、片方だけが届かないとき：もう片方も待つ。止めたまま動かすと、止まったまま
  v.lag = 1; m.seek(20); tick(20); assert.ok(near(a._t, 20, 0.1), `絵が動き終わる前に、音だけ進む（${a._t}）`); tick(80); assert.ok(a._t > 20.3 && near(v._t, a._t, 0.25)); v.lag = 0.05;
  key('Enter'); assert.ok(m.paused && a.paused && v.paused); tick(60 * 25); assert.equal(m.state, 'play', '止めている間を、失敗に数えた'); const was = a._t; key('ArrowRight'); assert.ok(near(a._t, was + SEEK_STEP, 0.01) && near(v._t, was + SEEK_STEP, 0.01) && a.paused); key('ArrowLeft'); key('ArrowLeft'); assert.ok(near(a._t, was - SEEK_STEP, 0.01));
  key('Enter'); assert.ok(!m.paused); tick(10); assert.ok(!a.paused && !v.paused);
  m.seek(1); key('ArrowLeft'); assert.ok(a._t < 1 && a._t >= 0); ok('一時停止と左右');
  // 絵のほうが短いとき・終わった絵を前へ戻すとき
  v.len = 50; m.seek(80); tick(20); assert.ok(v.ended && a._t > 80 && !a.paused); m.seek(10); tick(20); assert.ok(near(v._t, a._t, 0.25) && !v.paused, '終わった絵が、戻しても流れない'); v.len = 100;
  // 本当に届かないときは、あきらめる
  a.stuck = v.stuck = 1e9; tick(60 * 21); assert.equal(list.mov, null, '進まないのに、あきらめない'); assert.ok(a.gone); ok('届かないとき');

  // 7. 帯の出し入れと、閉じ方：絵を押しても閉じない。「とじる」と「戻る」で閉じる
  m = open('mv-mahou'); assert.equal(Media.all.length, 1); tick(60 * 4); assert.equal(m.bar, 0, '帯が引っこまない');
  tap(...mid(UI.close)); assert.ok(list.mov, '見えていない「とじる」が効く'); assert.ok(m.bar > 0); tap(640, 200); assert.equal(m.bar, 0); tick(60); tap(640, 200); assert.ok(m.bar > 0 && list.mov);
  tap(...mid(UI.play)); assert.ok(m.paused); tick(60 * 6); assert.ok(m.bar > 0, '止めている間に、帯が引っこむ'); tap(...mid(UI.play)); assert.ok(!m.paused);
  tap(...mid(UI.close)); assert.equal(list.mov, null); m = open('mv-mahou'); key('Escape'); assert.equal(list.mov, null);
  // 明滅をやわらげる幕（src/movie-veil.js）は、登場のムービーと同じ設定で、コレクションでも重なる
  { const f = 'assets/entry/erise-short.mp4', [s] = VEILS[f], log = []; m = open('mv-erise'); assert.equal(m.video.src, f);
    Object.assign(m.video, { videoWidth: 1280, videoHeight: 720 }); m.video._t = (s.from + s.to) / 2;
    const g = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'drawImage' ? (im) => { if (im === m.video) log.push('動画'); } : k === 'fillRect' ? () => { if (/^rgba\(0,0,0,/.test(o.fillStyle)) log.push(o.fillStyle); } : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v2) => { o[k] = v2; return true; } });
    m.draw(g); assert.deepEqual(log, ['動画', `rgba(0,0,0,${s.a.toFixed(4)})`], 'コレクションで、幕が重ならない'); key('Escape'); assert.equal(list.mov, null); ok('明滅をやわらげる幕'); }
  m = open('song-frame'); assert.equal(m.video, null); m.seek(50); tick(10); assert.ok(m.main._t > 50); m.seek(99); tick(90); assert.equal(list.mov, null, '終わっても、一覧へ戻らない'); ok('帯と閉じ方、曲');

  // 8. 再生を断られた端末：つぎの一押しで流れる。断られつづけても、「とじる」で出られる
  Media.deny = true; m = open('song-frame'); await flush(); tick(2); assert.ok(m.blocked); tick(60 * 25); assert.equal(m.state, 'play');
  window.dispatchEvent(new Event('pointerdown')); tap(...mid(UI.close)); assert.equal(list.mov, null, '断られていると、「とじる」で出られない');
  m = open('song-frame'); await flush(); Media.deny = false; window.dispatchEvent(new Event('pointerdown')); tap(640, 300); assert.ok(!m.blocked && !m.paused && list.mov); tick(30); assert.ok(m.main._t > 0.3); key('Escape'); window.dispatchEvent(new Event('pointerup')); ok('断られた端末');

  // 9. YouTube：欄のある景品にだけ、札とボタンが出る。開く前に止める
  const opened = [], keep = window.open; window.open = (u) => { opened.push(u); return {}; };
  const settle = async () => { for (let i = 0; i < 12; i += 1) await new Promise((r) => { setTimeout(r, 30); }); };
  m = open('mv-encore'); assert.equal(m.tube, ''); key('KeyV'); tap(...mid(UI.tube)); await settle(); assert.equal(opened.length, 0, '欄が無いのに開いた'); key('Escape');
  const q = prizeById('mv-encore'); q.data.youtube = 'https://youtu.be/kensa'; // 検査用の作り物（表には書かない）
  try {
    m = open('mv-encore'); tap(...mid(UI.tube)); assert.ok(m.paused, '開く前に止まらない'); await settle(); assert.deepEqual(opened, ['https://youtu.be/kensa']); key('Escape');
    m = open('mv-encore'); key('KeyV'); await settle(); assert.equal(opened.length, 2); key('Escape');
    list.show(list.order.indexOf(q)); tick(20); tap(...mid(list.tubeRect)); await settle(); assert.equal(opened.length, 3); assert.equal(list.big, q); assert.equal(list.mov, null);
    tap(...mid(list.tubeRect)); app.go('home'); await settle(); assert.equal(opened.length, 3, '画面を離れたのに、あとから開いた');
  } finally { delete q.data.youtube; window.open = keep; }
  ok('YouTube');

  // 9b. YouTube にだけある物（検査用の作り物。中身を差し替えて見る。絵のある物・無い物）：流さず、札で止まる。決定かボタンで開き、戻るで一覧へ
  const real = {}, swap = (id, data) => { const p = prizeById(id); real[id] = p.data; p.data = data; return p; };
  const mv = swap('mv-mahou', { youtube: 'https://youtu.be/dake-e', img: 'gallery/mv-mahou', url: 'assets/gallery/mv-mahou.jpg' }), song = swap('song-refrain', { youtube: 'https://youtu.be/dake-uta' });
  window.open = (u) => { opened.push(u); return {}; }; opened.length = 0; app.go('gachalist', {}); tick(2);
  const { assets } = await import('/src/assets.js'), lazy = assets.loadLazy, none = []; // 絵の無い物で、無い絵を読みにいかないか
  assets.loadLazy = function (name, url, ...o) { if (!name || !url || /song-refrain/.test(url)) none.push(`${name} ${url}`); return lazy.call(this, name, url, ...o); };
  const pick = (id) => { const i = GENRES.findIndex((g) => g.id === typeOf(prizeById(id)).genre); tap(...mid(tabHit(i))); Media.all = []; const k = list.order.findIndex((p) => p.id === id); assert.ok(k >= 0, `${id} が、ジャンルの一覧に無い`); for (let n = 0; n < k; n += 1) key('ArrowRight'); key('Enter'); };
  try {
    const n = genreCount('movie');
    for (const [p, url] of [[mv, 'https://youtu.be/dake-e'], [song, 'https://youtu.be/dake-uta']]) {
      opened.length = 0; pick(p.id); assert.equal(list.big, p, '札が出ない'); assert.equal(list.mov, null); assert.equal(Media.all.length, 0, '流す物が無いのに、流そうとした'); await settle(); assert.equal(opened.length, 0, '選んだだけで、外のページが開いた');
      tick(20); key('Enter'); await settle(); assert.deepEqual(opened, [url], '決定で開かない'); assert.equal(list.big, p, '開いたあと、札が閉じる');
      const r = list.tubeRect; assert.ok(r.hit.w >= 88 && r.hit.h >= 88 && r.hit.y + r.hit.h <= 645, 'ボタンが小さいか、下の字に掛かる'); tap(...mid(r)); await settle(); assert.equal(opened.length, 2, 'ボタンで開かない');
      key('KeyV'); await settle(); assert.equal(opened.length, 3); key('Escape'); assert.equal(list.big, null); assert.equal(app.sceneName, 'gachalist'); await settle(); assert.equal(opened.length, 3, '戻るで開いた');
      pick(p.id); tick(20); tap(640, 250); assert.equal(list.big, null, '絵を押しても、一覧へ戻らない'); await settle(); assert.equal(opened.length, 3, '絵を押して、外のページが開いた');
    }
    assert.equal(genreCount('movie'), n); assert.ok(genrePrizes('music').includes(song) && !genrePrizes('movie').includes(song));
    // 引いたとき：1つ・10回まとめて・結果の画面の札。どれも落ちずに出て、先へ進む
    const { drawGachaNote } = await import('/src/gacha-scene.js'), g = document.createElement('canvas').getContext('2d');
    for (const ids of [['mv-mahou'], ['song-refrain'], Array.from({ length: 10 }, (_, i) => (i % 2 ? 'mv-mahou' : 'song-refrain'))]) {
      let went = 0; const results = ids.map((id, i) => ({ id, isNew: !i, dup: !!i, coins: 40 }));
      app.go('gacha', { results, fast: true, next: () => { went += 1; app.go('gachalist', {}); } }); await flush(); tick(60 * 3); assert.equal(app.scenes.gacha.phase, 'show', '引いた物が出ない'); key('Enter'); assert.equal(went, 1, '引いたあと、先へ進まない');
      drawGachaNote(g, { mode: 'show', results }, 1);
    }
    assert.deepEqual(none, [], '無い絵を読みにいった');
  } finally { for (const id of Object.keys(real)) prizeById(id).data = real[id]; window.open = keep; assets.loadLazy = lazy; }
  ok('YouTube にだけある物');

  // 10. 全部集めた人：未所持は 0件
  for (const p of PRIZES) save.data.gacha.got[p.id] = 1; app.go('gachalist', {}); tap(...mid(tabHit(4))); assert.equal(list.order.length, 0); assert.equal(genreCount('rest'), '残り 0'); tick(5);
  assert.equal(list.focus, 'tabs', '中身が無いのに、カーソルが一覧にある'); key('Enter'); assert.equal(list.big, null); assert.equal(list.mov, null); key('ArrowDown'); assert.equal(list.focus, 'menu'); key('ArrowUp'); assert.equal(list.focus, 'tabs'); tap(640, 400); assert.equal(app.sceneName, 'gachalist');
  assert.ok(tabRect(0).y >= 98); key('Escape'); assert.equal(app.sceneName, 'home'); ok('全部集めた人');
  assert.deepEqual(errors, []);
}
