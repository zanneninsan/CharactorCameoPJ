// キャラクターの画面と「実績の板」を、本物のゲームで通す（画面は出さない）。tools/chars.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ
// 単独なら：node tools/headless-duel.mjs --run tools/chars-play.mjs [--touch]
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { CHARACTERS, charById } = await import('/src/characters.js');
  const { FEATS } = await import('/src/feats.js');
  const { BOARD, CLOSE, CLOSE_HIT } = await import('/src/feats-board.js');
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
  const cur = () => window.__menu.items[window.__menu.index];
  const click = (x, y) => { Object.assign(app.pointer, { x, y, clicked: true, moved: true }); tick(1); app.pointer.clicked = false; };
  const row = () => look().find((x) => x.s === '実績' && x.x < BOARD.x);
  save.data.feats = { erise: { st: { s1: true, s2: true }, kills: 63, combo: 18, boss: 1, s: true, nd: true } };

  // 1. 一覧は、キャラと「もどる」だけ。実績だけの場面は、もう無い
  app.go('home', { at: 'chars' }); tick(40); key('Enter'); assert.equal(app.sceneName, 'chars');
  assert.deepEqual(window.__menu.items.map((x) => x.label), [...CHARACTERS.map((c) => c.name), 'もどる']); assert.equal(app.scenes.feats, undefined);
  assert.equal(sc.board, false); assert.equal(onBoard().length, 0); assert.ok(look().some((x) => x.s === `0 / ${n}`)); assert.ok(look().some((x) => x.s === '見る'));
  ok('ふだんの形');

  // 2. 奥義のボタンで、開く・閉じる。場面は替わらない。12個ぜんぶの名前と条件が、読める大きさ・濃さで出る
  key('KeyB'); assert.equal(sc.board, true); assert.equal(app.sceneName, 'chars'); tick(20);
  for (const f of FEATS) for (const [s, min] of [[f.name, 20], [f.desc, 16]]) { const t = onBoard().find((x) => x.s === s); assert.ok(t, `出ていない：${s}`); assert.ok(px(t.font) >= min, `小さい：${s}（${t.font}）`); const a = /rgba\(.*,([\d.]+)\)/.exec(t.fill); assert.ok(t.alpha * (a ? +a[1] : 1) >= 0.8, `薄い：${s}`); }
  key('KeyB'); assert.equal(sc.board, false); tick(20); assert.equal(onBoard().length, 0);
  ok('ボタンで開け閉め');

  // 3. 開いたまま上下で、板の中身が替わる。数と進み、色ちがいの数の印
  key('KeyB'); tick(20); assert.ok(onBoard().some((x) => x.s === CHARACTERS[0].name)); assert.ok(!onBoard().some((x) => /カラー/.test(x.s)), '色ちがいの無いキャラに、数の印が出る');
  while (cur().c?.id !== 'erise') key('ArrowDown');
  assert.equal(sc.board, true); const t = onBoard().map((x) => x.s), col = charById('erise').colors[0];
  for (const s of ['エリセ・ヴーガ', `4 / ${n}`, `${col.label}カラー あと${col.need - 4}つ`, '話 2/3', '敵 63/100', '連撃の最高 18/30', 'ボス 1/1']) assert.ok(t.includes(s), `板に無い：${s}`);
  save.data.feats.erise.combo = 45; assert.ok(onBoard().some((x) => x.s === `${col.label}カラー 解放ずみ`)); assert.ok(onBoard().some((x) => x.s === '連撃の最高 30/30'), '取れた物の進みが、要る数を超える');
  // 左右は、色ちがいの切り替えのまま。左の札の、ことわり書きも残る
  const color = () => look().find((x) => /カラー：/.test(x.s))?.s; const c0 = color(); key('ArrowRight'); assert.notEqual(color(), c0); assert.equal(sc.board, true); key('ArrowLeft'); assert.equal(color(), c0);
  while (cur().c?.id !== 'nike') key('ArrowDown'); assert.ok(look().some((x) => x.s === charById('nike').notice && x.x < BOARD.x));
  ok('キャラを替えると、中身も替わる');

  // 4. 戻るは2段（板を閉じる → 画面を出る）。決定は、いままでどおりキャラを決める
  key('Escape'); assert.equal(app.sceneName, 'chars'); assert.equal(sc.board, false); key('Escape'); assert.equal(app.sceneName, 'home');
  app.go('chars', { char: 'erise', feats: true }); tick(1); assert.equal(sc.board, true, '開いた形で入れない'); assert.equal(cur().c.id, 'erise');
  while (cur().c) key('ArrowDown'); assert.ok(onBoard().some((x) => x.s === CHARACTERS.at(-1).name), '「もどる」の行で、板が空になる');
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
  // 板が開いている間：▲▼ と、ほかの行を押すと、選ぶだけ。選んでいる行をもう一度押すと、決まる
  click(mid, r.y); let m = window.__menu; const at = m.index, nav = m.navs(m.place()).find((v) => v.d === 1); assert.ok(nav.hit.w >= 88 && nav.hit.h >= 88); click(nav.hit.x + 40, nav.hit.y + 40); assert.equal(m.index, at + 1); assert.equal(sc.board, true);
  const q = m.place().rect(0); click(q.x + 60, q.y + 10); assert.equal(m.index, m.scroll); assert.equal(app.sceneName, 'chars', '押しただけで、決まってしまう'); assert.equal(sc.board, true);
  // ▲▼ だけで、端から端まで選べる
  for (const d of [1, -1]) { for (let i = 0; i < 20; i += 1) { const v = m.navs(m.place()).find((x) => x.d === d); if (!v.on) break; click(v.hit.x + 40, v.hit.y + 40); assert.ok(m.index >= m.scroll && m.index < m.scroll + m.maxRows, '選んでいる行が、見えない'); } assert.equal(m.index, d > 0 ? m.items.length - 1 : 0); }
  ok('マウス・指');

  // 6. スティックと「決定」「戻る」は、板が開いている間（横持ち）だけ消す
  app.go('chars'); tick(1); assert.equal(sc.touchHide(), ''); key('KeyB'); assert.equal(sc.touchHide(), app.portrait ? '' : 'cine'); key('KeyB'); assert.equal(sc.touchHide(), '');
  // ボタンの名前：キーで動かしていれば、そのキー。割り当てを変えたら、その名前とキーで開く
  assert.ok(look().some((x) => x.s === 'B'), 'ボタンの名前が出ない'); assert.equal(TOUCH_CAPABLE, process.argv.includes('--touch'));
  keyOpt.set('ultimate', 0, 'KeyG', 'g'); assert.ok(look().some((x) => x.s === 'G')); key('KeyG'); assert.equal(sc.board, true); key('KeyG'); assert.equal(sc.board, false);
  // メニューの「決定」と同じキーに割り当てたときは、決定が勝つ（板は開かない）
  keyOpt.set('ultimate', 0, 'KeyZ', 'z'); key('KeyZ'); assert.equal(sc.board, false); assert.notEqual(app.sceneName, 'chars'); keyOpt.reset();
  // パッド：さいごに触ったのがパッドなら、パッドのボタンの名前
  app.go('chars'); tick(1); app.input.padHeld = [4]; watchDevice(app.input); assert.equal(menuButton('ultimate'), padOpt.label(4)); app.input.padHeld = []; app.input._keys.add('F9'); watchDevice(app.input); app.input._keys.delete('F9'); assert.equal(menuButton('ultimate'), 'B');
  ok('ボタンの出し分け');

  app.go('title'); tick(1); assert.deepEqual(errors, []);
  console.log('キャラクターの画面：すべて通った');
}
