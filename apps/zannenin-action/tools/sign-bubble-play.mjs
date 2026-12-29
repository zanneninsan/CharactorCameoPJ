// 立て札の吹き出しが、画面の上の表示に隠れないかの点検。本物のゲームを、画面なしで動かす。tools/sign-bubble.test.mjs が、PC と タッチ（--touch）の両方で呼ぶ
// 単独なら：node tools/headless-duel.mjs --run tools/sign-bubble-play.mjs [--touch]
// 自機を札の前の5か所に、左右どちら向きでも立たせ、カメラを落ち着かせてから（play.js の updateCamera をそのまま通す）、吹き出しの四角を見る。
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { ALL_STAGES } = await import('/src/chapters.js'), { stageLevel } = await import('/src/levels.js'), { TRICKS, trickParams } = await import('/src/trick-levels.js');
  const { dopaOpt, DOPA_ITEMS } = await import('/src/dopa.js'), { signBubble } = await import('/src/play/draw-props.js'), { hudBoxes } = await import('/src/play/draw-hud.js');
  const { W, H, ZOOM: Z } = await import('/src/level.js');
  const app = window.__app, tick = window.__tick, ok = (name) => console.log(`ok ${name}`);
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(app.heavyReady, '絵がそろわない');
  // 字の幅は、20px の字のめやす（全角 20・半角 11。check-levels.mjs と同じ）
  const pen = { measureText: (s) => ({ width: [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) < 0x80 ? 11 : 20), 0) }) };
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const signs = () => window.W().props.filter((p) => p.t === 'sign' && p.text);
  const start = (params) => {
    app.go('play', { ...params, onExit() {} });
    for (let i = 0; i < 1500 && (window.W().entry || window.W().introT > 0); i += 1) tick(1);
    const w = window.W(); w.enemies.length = 0; w.boss = null; w.bosses.length = 0;
    w.props.splice(0, w.props.length, ...signs()); // 札のそばのゴールや布教所にさわると、演出やメニューに入って、カメラが止まるため
    return w;
  };
  // 札 pr の前に立ったときの、吹き出しの四角（画面の座標）。slide を消して、動ききったあとの場所を見る
  const stand = (w, pr, dx, face, maxHp, g = pen) => {
    const p = w.player;
    Object.assign(p, { x: pr.x + dx, y: pr.y, vx: 0, vy: 0, facing: face, inv: 9, maxHp, hp: maxHp }); w.camSnap = true;
    for (let i = 0; i < 30 && w.camSnap; i += 1) tick(1);
    assert.ok(!w.camSnap && !w.cleared, `カメラが動いていない：${w.level.name} ${Math.floor(pr.x / 64)}列（クリア ${w.cleared}・カットイン ${w.cutin.active}・止め ${w.hitstop}）`); // 止まったままだと、前の札のときの場所で見てしまう
    pr.slide = null;
    const b = signBubble(g, pr, w); assert.ok(b, '札の前にいるのに、吹き出しが出ない');
    return { x: (b.bx - w.camX) * Z, y: (b.by - w.camY) * Z, w: b.bw * Z, h: b.bh * Z };
  };
  const SPOTS = [-110, -50, 0, 50, 110].flatMap((dx) => [-1, 1].map((f) => [dx, f]));
  const list = [...ALL_STAGES.map((s) => [s.id, { stageId: s.id, level: stageLevel(s.id), from: 'story' }]), ...TRICKS.map((t) => [t.id, trickParams(t, () => {})])];
  const show = (r) => Object.values(r).map(Math.round).join(',');

  // 1. ノーマルでも、ドパモードでも：どの話の、どの立て札も、上の表示に重ならない。画面からも出ない・自機の頭にも掛からない。
  //    はじめから重ならない札は、もとの場所のまま（signBubble の、よける前の計算と同じ場所）
  const seen = new Map(), bad = []; let kept = 0, moved = 0;
  const check = (id, w, pr, maxHp) => {
    for (const [dx, f] of SPOTS) {
      const r = stand(w, pr, dx, f, maxHp), at = `${id} の札（${Math.floor(pr.x / 64)}列）自機${dx}・向き${f}・体力${maxHp}：吹き出し ${show(r)}`, p = w.player;
      const card = w.dopa?.cardBox(), boxes = { ...(card ? { 'ほめられた回数の札': card } : {}), ...(w.map ? { 広域マップ: w.map.box() } : {}), ...Object.fromEntries(hudBoxes(w).map((b, i) => [`体力・金貨の表示${i + 1}`, b])) };
      for (const [name, b] of Object.entries(boxes)) if (hit(r, b)) bad.push(`${at} が、${name} ${show(b)} に重なる`);
      if (r.x < 0 || r.y < 0 || r.x + r.w > W || r.y + r.h > H) bad.push(`${at} が、画面から出る`);
      const y0 = Math.max((pr.y - 262 - w.camY) * Z - r.h, w.tall ? 8 * Z : -Infinity), x0 = Math.max(10 * Z, Math.min(W - r.w - 10 * Z, (pr.x - w.camX) * Z - r.w / 2), w.tall ? (y0 < 118 ? 440 : 104) : 0), base = { x: x0, y: y0, w: r.w, h: r.h };
      if (y0 >= 0 && !Object.values(boxes).some((b) => hit(base, b))) { kept += 1; if (Math.abs(r.x - x0) + Math.abs(r.y - y0) > 0.01) bad.push(`${at} が、重ならないのに動いた（もとは ${show(base)}）`); continue; }
      moved += 1;
      const top = (pr.y - p.char.standH - w.camY) * Z, x = (p.x - w.camX) * Z;
      if (hit(r, { x: x - 56, y: top, w: 112, h: 90 })) bad.push(`${at} が、自機の頭（${Math.round(x)},${Math.round(top)}）に掛かる`);
    }
  };
  // 部品「ほめられた回数」を切ったドパモードは、札の無いドパモード。ふつうの話と、縦に長い話を1つずつ見る
  assert.ok(DOPA_ITEMS.some((i) => i.id === 'count'));
  for (const [mode, on, count, only] of [['ノーマル', false, true], ['ドパモード', true, true], ['札を切ったドパモード', true, false, ['s1', 'c2s1']]]) {
    dopaOpt.on = on; dopaOpt.set('count', count); seen.clear(); kept = 0; moved = 0;
    for (const [id, params] of list) {
      if (only && !only.includes(id)) continue;
      const w = start(params), all = signs(); seen.set(id, all.length); assert.equal(!!w.dopa?.cardBox(), on && count);
      for (const pr of all) for (const hp of [100, 300]) check(`${mode} ${id}`, w, pr, hp); // 体力の棒が、いちばん短いときと、いちばん長いとき
    }
    const n = [...seen.values()].reduce((a, b) => a + b, 0);
    assert.deepEqual(bad.slice(0, 12), [], `${mode}：ほか ${Math.max(0, bad.length - 12)}件`);
    assert.ok(kept && moved && seen.get('c2s1') >= 4 && (only || n > 80), `${mode}：見ていない札がある（${n}枚・動かない ${kept}・よけた ${moved}）`);
    ok(`${mode}：${seen.size}本の立て札 ${n}枚（もとの場所 ${kept}・よけた ${moved}）`);
  }
  assert.equal(ALL_STAGES.length, 28); dopaOpt.on = true; dopaOpt.set('count', true);

  // 札の四角は、ほんとうに描いている四角か（描く命令をのぞく）。生き残り戦では、下の段にある。立て札は無いので、1枚置いて見る
  const drawn = () => { const out = [], keep = {}; app.scene.draw(new Proxy(keep, { get: (o, k) => (k === 'roundRect' ? (x, y, w, h) => out.push({ x, y, w, h }) : k in o ? o[k] : k === 'measureText' ? pen.measureText : /^create/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } })); return out; };
  let w = start(list[0][1]); assert.ok(drawn().some((r) => show(r) === show(w.dopa.cardBox())), '札の四角が、描いた所と違う'); const y1 = w.dopa.cardBox().y;
  const { survivalLevel } = await import('/src/levels.js');
  w = start({ level: survivalLevel(), from: 'survival' }); assert.ok(w.survival && w.dopa.cardBox().y > y1, '生き残り戦の札の場所'); assert.ok(drawn().some((r) => show(r) === show(w.dopa.cardBox())), '生き残り戦の札の四角が、描いた所と違う');
  const own = { t: 'sign', x: 20 * 64, y: w.player.y, text: '一行め\n二行め\n三行め' }; w.props.push(own); check('生き残り戦', w, own, 300); assert.deepEqual(bad, []);
  ok('札の四角・生き残り戦');

  // 2. 向きを変えたときは、ぱっと飛ばず、すべって着く。跳んでも、横へ動かない
  //    字の幅は、画面なしの代用品（headless-duel.mjs の ctx）と同じ数え方にする：毎コマの描画も、同じ札の動きを進めるため
  w = start(list.find(([id]) => id === 'c2s1')[1]); const g12 = { measureText: (s) => ({ width: String(s).length * 12 }) };
  const pr = signs().sort((a, b) => Math.abs(a.x - 126 * 64) - Math.abs(b.x - 126 * 64))[0], x = () => (signBubble(g12, pr, w).bx - w.camX) * Z;
  stand(w, pr, 40, 1, 172, g12); let prev = x(), most = 0; const from = prev;
  for (let i = 0; i < 90; i += 1) { Object.assign(w.player, { x: pr.x + 40, y: pr.y, vx: 0, vy: 0, facing: -1 }); tick(1); const now = x(); most = Math.max(most, Math.abs(now - prev)); prev = now; }
  const end = stand(w, pr, 40, -1, 172, g12).x; assert.ok(from - end > 150, '反対側へ移らない'); assert.ok(most < 90, `1コマで ${Math.round(most)} 飛んだ`); assert.ok(Math.abs(prev - end) < 8, `着く所が違う ${prev} ${end}`);
  stand(w, pr, 40, -1, 172, g12); prev = x(); w.player.y = pr.y - 150; pr.slide = null; assert.ok(Math.abs(x() - prev) < 1, '跳ぶと、横へ動く');
  ok('すべらせる');

  dopaOpt.on = false; app.go('home');
  assert.deepEqual(errors, []);
  ok('落ちない');
}
