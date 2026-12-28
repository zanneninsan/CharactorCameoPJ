// キャラクターの画面の、顔のタイルの格子を、本物のゲームで通す（画面は出さない）。tools/char-tiles.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ
// 単独なら：node tools/headless-duel.mjs --run tools/tiles-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { CHARACTERS, charById } = await import('/src/characters.js');
  const { BACK, COLS, OK, colorBox, tileLayout } = await import('/src/char-tiles.js');
  const { BOARD } = await import('/src/feats-board.js');
  const { save } = await import('/src/save.js');
  const { TOUCH_CAPABLE } = await import('/src/input.js');
  const { drawFaceTile, faceNote } = await import('/src/icons.js');
  const app = window.__app, tick = window.__tick, key = window.tapk, ok = (name) => console.log(`ok ${name}`), sc = app.scenes.chars;
  const until = async (fn, what) => { for (let i = 0; i < 600 && !fn(); i += 1) { tick(1); await new Promise((r) => setTimeout(r, 5)); } assert.ok(fn(), what); };
  await until(() => app.heavyReady, '絵がそろわない');
  // いま出ている字。置き場所は、拡大・ずらしを足した、画面の座標
  const look = () => {
    const out = [], keep = { globalAlpha: 1 }, stack = []; let m = [1, 0, 0, 1, 0, 0];
    const mul = (a, b, c, d, e, f) => { m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; };
    const own = {
      save: () => stack.push([m, { ...keep }]), restore: () => { const s = stack.pop(); if (s) { m = s[0]; Object.assign(keep, s[1]); } },
      translate: (x, y) => mul(1, 0, 0, 1, x, y), scale: (x, y) => mul(x, 0, 0, y, 0, 0), transform: mul, measureText: (s) => ({ width: String(s).length * 16 }), getTransform: () => ({ a: 1, d: 1 }),
      fillText: (s, x, y, w) => out.push({ s: String(s), x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5], w, px: +/(\d+)px/.exec(keep.font)[1], alpha: keep.globalAlpha }),
    };
    sc.draw(new Proxy(keep, { get: (o, k) => own[k] || (k in o ? o[k] : /^create.*Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } }));
    return out;
  };
  const has = (s) => look().some((x) => (s instanceof RegExp ? s.test(x.s) : x.s === s)), menu = () => window.__menu, cur = () => menu().items[menu().index].c?.id || 'もどる', n = CHARACTERS.length;
  const click = (x, y) => { Object.assign(app.pointer, { x, y, clicked: true, moved: true, down: true }); tick(1); Object.assign(app.pointer, { clicked: false, moved: false, down: false }); };
  const at = (id) => { const r = menu().place().rect(CHARACTERS.findIndex((c) => c.id === id)); return [r.x + r.w / 2, r.y + r.h / 2]; }, tap = (id) => click(...at(id));
  const open = (p) => { app.go('chars', p); tick(1); }, me = () => charById(save.data.char).id, feats = { kills: 9999, combo: 99, st: { s1: true, s2: true, s3: true } };
  const fresh = (id = '') => { save.data.char = id; save.data.colors = {}; save.data.feats = { erise: { ...feats } }; };

  // 1. 全員ぶんのタイル。レベルと「えらび中」。遊べない人・まだ居ない人のことは、出さない
  fresh('hanabi'); open(); let l = look();
  assert.deepEqual(menu().items.map((x) => x.label), [...CHARACTERS.map((c) => c.name), 'もどる']); assert.ok(n >= 10);
  assert.equal(l.filter((x) => /^Lv \d+$/.test(x.s)).length, n, 'レベルの出ないタイルがある');
  const mine = l.filter((x) => x.s === 'えらび中'), box = menu().place().rect(CHARACTERS.findIndex((c) => c.id === 'hanabi')); assert.equal(mine.length, 1); assert.ok(mine[0].x > box.x && mine[0].x < box.x + box.w && mine[0].y > box.y && mine[0].y < box.y + box.h, '「えらび中」が、ほかのタイルに付いている');
  assert.ok(!CHARACTERS.some((c) => /upa/.test(c.id)) && !l.some((x) => /うーぱ|？/.test(x.s)), 'まだ選べない人のことが出ている');
  const face = (c) => { let k = 0; drawFaceTile(new Proxy({}, { get: (o, p) => (p === 'drawImage' ? () => { k += 1; } : p in o ? o[p] : () => {}), set: (o, p, v) => { o[p] = v; return true; } }), c.id, 0, 0, 94); return k; };
  for (const c of CHARACTERS) await until(() => face(c) === 1, `${c.name}の顔が出ない`); // 顔の絵は、出したときに読みはじめる
  ok('タイル');

  // 2. 上下左右で、思った所へ。右に出る名前も替わる。動いたときだけ鳴る
  open({ char: CHARACTERS[0].id }); const id = (i) => CHARACTERS[i]?.id || 'もどる', heard = [], sfx = app.audio.sfx; app.audio.sfx = (s) => heard.push(s);
  const last = (Math.ceil(n / COLS) - 1) * COLS;
  for (const [k, want] of [['ArrowRight', 1], ['ArrowLeft', 0], ['ArrowLeft', COLS - 1], ['ArrowRight', 0], ['ArrowRight', 1], ['ArrowDown', 1 + COLS], ['ArrowUp', 1], ['ArrowUp', n], ['ArrowLeft', n], ['ArrowUp', last + 1], ['ArrowDown', n], ['ArrowDown', 1]]) {
    const was = menu().index; heard.length = 0; key(k); assert.equal(cur(), id(want), `${was} 番から ${k}`); assert.deepEqual(heard, want === was ? [] : ['ui_move']);
    if (want < n) assert.ok(look().some((x) => x.s === CHARACTERS[want].name && x.x > BOARD.x && x.px >= 40), '右の名前が替わらない');
  }
  app.audio.sfx = sfx; ok('上下左右');

  // 3. カラーは、専用のボタンと、カラーの行。左右では替わらない。まだのキャラは、あといくつかだけ
  fresh(); open({ char: 'erise' }); const color = (c = 'erise') => save.data.colors[c] || '';
  key('ArrowRight'); key('ArrowLeft'); assert.equal(color(), '', '左右で、色が替わる'); assert.ok(has(/カラー：1P/));
  key('ShiftLeft'); assert.equal(color(), '2p', 'ボタンで、色が替わらない'); assert.equal(cur(), 'erise'); assert.ok(has(/カラー：2P/)); key('ShiftLeft'); assert.equal(color(), '');
  const b = colorBox(TOUCH_CAPABLE && !app.portrait); for (const [x, y] of [[b.hit.x + 2, b.hit.y + 2], [b.hit.x + b.hit.w - 2, b.hit.y + b.hit.h - 2]]) { const was = color(); look(); click(x, y); assert.notEqual(color(), was, 'カラーの行を押しても、替わらない'); }
  save.data.feats = {}; assert.ok(has(/カラー：実績あと \d+ つで解放/)); key('ShiftLeft'); look(); click(b.x + 9, b.y + 9); assert.equal(color(), ''); assert.equal(app.sceneName, 'chars');
  const { keyOpt } = await import('/src/keys.js'); fresh(); keyOpt.set('dash', 0, 'ArrowRight', 'ArrowRight'); key('ArrowRight'); assert.equal(color(), '', '割り当てが上下左右とぶつかるときは、カーソルが勝つ'); assert.notEqual(cur(), 'erise'); keyOpt.reset();
  ok('カラー');

  // 4. ことわり書き：そのキャラの札に、いつも。タイルに顔が並ぶ間は、公式の明記も、いつも。板を開いても残る
  for (const c of CHARACTERS) for (const f of [false, true]) {
    open({ char: c.id, feats: f }); tick(20); l = look().filter((x) => x.alpha > 0.9); if (c.notice) { const x = l.find((v) => v.s === c.notice); assert.ok(x && x.px >= 15 && x.x < BOARD.x && x.y < 720, `${c.name}：ことわり書きが出ない`); }
    for (const q of CHARACTERS) if (faceNote(q.id)) assert.ok(l.some((x) => x.s.includes(faceNote(q.id)) && x.y < 720), `${q.name}の顔が出ているのに、明記が無い`);
  }
  assert.ok(charById('nike').notice && faceNote('nike'));
  // 知らせ（読みこみ待ち・読めなかった）が出ている間も、明記は残る。知らせ・明記・操作の1行は、重ならない
  const { assets } = await import('/src/assets.js'), real = globalThis.setTimeout, foot = (re) => { const v = look().filter((x) => x.x < BOARD.x && x.y > 640 && x.s !== 'もどる'), must = v.find((x) => x.s.includes(faceNote('nike'))), ys = [...new Set(v.map((x) => x.y))].sort((p, q) => p - q); assert.ok(v.some((x) => re.test(x.s)), `知らせが出ない：${re}`); assert.ok(must && must.alpha > 0.9, '知らせの間、明記が消える'); assert.ok(ys.every((y, i) => !i || y - ys[i - 1] >= 16) && ys.at(-1) <= 712, `下の端の行が重なる：${ys}`); };
  globalThis.setTimeout = (f, ms, ...a) => real(f, Math.min(ms, 3), ...a); window.__fail = /niku\/p-attack\.json/; delete assets.charState['niku/'];
  fresh(); open({ char: 'niku', feats: true }); tick(20); key('Enter'); assert.ok(sc.waiting, '待ちにならない'); foot(/読み込み中/); await until(() => !sc.waiting, '待ちつづける'); foot(/読み込めなかった/); window.__fail = null; globalThis.setTimeout = real;
  ok('ことわり書き');

  // 5. 決定：キーボードとパッド。パッドだけで、動く・色・板・決定・戻る
  fresh(); open(); key('ArrowRight'); const to = cur(); key('Enter'); await until(() => app.sceneName !== 'chars', '決まらない'); assert.equal(me(), to);
  {
    const gp = { connected: true, mapping: 'standard', id: 'pad', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }, real = navigator.getGamepads; navigator.getGamepads = () => [gp];
    const push = (i) => { gp.buttons[i] = { pressed: true, value: 1 }; tick(2); gp.buttons[i] = { pressed: false, value: 0 }; tick(2); };
    const { menuButton } = await import('/src/ctltext.js'), { padOpt } = await import('/src/pad.js'), btn = (a) => Array.from({ length: 16 }, (_, i) => i).find((i) => padOpt.label(i) === menuButton(a));
    fresh(); open(); tick(3); push(15); push(14); const i = CHARACTERS.findIndex((c) => c.id === 'erise'); while (Math.floor(menu().index / COLS) !== Math.floor(i / COLS)) push(13); while (menu().index !== i) push(15);
    assert.ok(btn('dash') >= 0 && btn('ultimate') >= 0, 'パッドのボタンの名前が出ない'); assert.ok(has(new RegExp(`${menuButton('dash')} カラー`)));
    push(btn('dash')); assert.equal(color(), '2p', 'パッドで、色が替わらない'); push(btn('ultimate')); assert.equal(sc.board, true); push(btn('cancel')); assert.equal(sc.board, false); assert.equal(app.sceneName, 'chars');
    push(btn('ok')); await until(() => app.sceneName !== 'chars', 'パッドで、決まらない'); assert.equal(me(), 'erise'); open(); push(btn('cancel')); assert.equal(app.sceneName, 'home'); navigator.getGamepads = real; key('F9');
  }
  ok('キーボードとパッド');

  // 6. マウスは、乗せて（通りすがりでは替わらない）、押して決定。指は、1度めで見て、2度めで決定
  fresh(); open({ char: 'zannenin' });
  if (TOUCH_CAPABLE) {
    tap('fio'); assert.ok(app.sceneName === 'chars' && !sc.waiting, '1度めで、決まってしまう'); assert.equal(cur(), 'fio'); tap('fio'); await until(() => app.sceneName !== 'chars', '2度めで、決まらない'); assert.equal(me(), 'fio');
    // 横持ちは、画面の中の「決定」。縦持ちは、外のボタンがあるので、出さない
    const tall = app.portrait; app.portrait = false; open({ char: 'non' }); assert.ok(has('決定')); click(OK.hit.x + 2, OK.hit.y + 2); await until(() => app.sceneName !== 'chars', '「決定」で、決まらない'); assert.equal(me(), 'non');
    app.portrait = true; open({ char: 'fio' }); assert.ok(!has('決定')); click(OK.hit.x + 2, OK.hit.y + 2); assert.equal(app.sceneName, 'chars'); app.portrait = tall;
  } else {
    const over = (x, y, f) => { Object.assign(app.pointer, { x, y, moved: true }); tick(1); app.pointer.moved = false; tick(f - 1); };
    over(...at('fio'), 3); assert.equal(cur(), 'zannenin', '通りすがりで、替わる'); over(...at('nike'), 12); assert.equal(cur(), 'nike', '乗せても、替わらない');
    key('ArrowLeft'); const kept = cur(); assert.notEqual(kept, 'nike'); tick(60); assert.equal(cur(), kept, '止まっているマウスが、キーのカーソルを引きもどす');
    over(BACK.x + 20, BACK.y + 20, 30); assert.equal(cur(), kept, '「もどる」に乗せただけで、カーソルが動く');
    tap('fio'); await until(() => app.sceneName !== 'chars', '押しても、決まらない'); assert.equal(me(), 'fio');
  }
  ok(TOUCH_CAPABLE ? '指' : 'マウス');

  // 7. 人数が増えても、字が画面の外へ出ない。19体からは、行で送る
  fresh(); const full = CHARACTERS.length;
  for (const many of [18, 25]) {
    while (CHARACTERS.length < many) CHARACTERS.push(CHARACTERS[CHARACTERS.length - full]);
    for (const c of ['zannenin', 'erise', 'nike', 'fio', 'niku']) { open({ char: c }); l = look(); for (const x of l) assert.ok(x.x >= 0 && x.x <= 1280 && x.y > 0 && x.y <= 716, `${many}体・${c}：画面の外「${x.s}」${x.x},${x.y}`); assert.equal(l.filter((x) => /^Lv /.test(x.s)).length, Math.min(many, 18)); }
    open(); for (let i = 0; i < 6; i += 1) { key('ArrowDown'); if (menu().index < many) assert.ok(menu().place().rect(menu().index), `${many}体：カーソルのタイルが見えない`); }
  }
  CHARACTERS.length = full; assert.equal(tileLayout(full).rows, Math.ceil(full / COLS)); ok('人数が増えたとき');

  fresh(); save.data.feats = {}; app.go('title'); tick(1); assert.deepEqual(errors, []);
  console.log('キャラクターのタイル：すべて通った');
}
