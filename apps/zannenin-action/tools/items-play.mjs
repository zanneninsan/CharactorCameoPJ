// 画面の外のアイテムを描かない所（src/play.js の ITEM_PAD）を、本物のゲームで確かめる（画面は出さない）。tools/items.test.mjs が呼ぶ
//   端：1つずつ、画面の四辺をまたいで置く。絵が少しでも画面に掛かるなら、必ず描く　／　遠く：描かない　／　描かなくても、動き・取得は止まらない
// 単独なら：node tools/headless-duel.mjs --run tools/items-play.mjs
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { blankLevel, W, H } = await import('/src/level.js'), { assets } = await import('/src/assets.js');
  const app = window.__app, tick = window.__tick, Z = 1.3, VW = W / Z, VH = H / Z;
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  const play = (w = 200, h = 40) => { app.go('play', { from: 'user', level: blankLevel(w, h), skipEntry: true }); tick(30); return app.scene.world; };
  const w = play(), s = assets.sheet('items');
  assert.ok(Math.abs(w.viewW - VW) < 1 && Math.abs(w.viewH - VH) < 1, '画面に入る広さが変わっている（この検査の VW・VH も直す）');
  // アイテムの絵を描いた回数（体力の所の絵などの分は、何も置かない回との差で引く）
  const count = () => { let n = 0; const o = {}; app.scene.draw(new Proxy(o, { get: (t, k) => (k === 'drawImage' ? (im) => { if (im === s.img) n += 1; } : k in t ? t[k] : k === 'measureText' ? (x) => ({ width: String(x).length * 16 }) : /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop() {} }) : k === 'getTransform' ? () => ({ a: 1, d: 1, e: 0, f: 0 }) : k === 'canvas' ? { width: W, height: H } : () => {}), set: (t, k, v) => { t[k] = v; return true; } })); return n; };
  w.camX = 1500; w.camY = 500; w.items = []; const base = count(), drawn = (it) => { w.items = [{ vx: 0, vy: 0, placed: true, age: 1, ...it }]; return count() > base; };
  const FRAME = { ramen: 0, drink: 1, tea: 2, tarako: 3, coin: 4, kiku: 5 }, cx = w.camX + VW / 2, cy = w.camY + VH / 2;
  let near = 0, far = 0;
  for (const [type, f] of Object.entries(FRAME)) {
    const size = type === 'coin' ? 34 : 52, sc = size / s.bbox[f].h;
    // t：上下の揺れが、いちばん上・下のとき
    for (const t of [Math.PI / 6, Math.PI / 2]) for (let d = -120; d <= 120; d += 2) for (const [x, y] of [[w.camX - d, cy], [w.camX + VW + d, cy], [cx, w.camY - d], [cx, w.camY + VH + d]]) {
      const top = y + size / 2 + Math.sin(t * 3) * 5 - s.ay * sc, left = x - s.ax * sc;
      const on = left < w.camX + VW && left + s.cw * sc > w.camX && top < w.camY + VH && top + s.ch * sc > w.camY;
      if (on) { near += 1; assert.ok(drawn({ type, x, y, t }), `${type}：画面に掛かっているのに、描かない（端から ${d}）`); }
      else if (d >= 100) { far += 1; assert.ok(!drawn({ type, x, y, t }), `${type}：画面の外なのに、描く（端から ${d}）`); }
    }
  }
  assert.ok(near > 500 && far > 100); console.log(`ok 画面の端（掛かる ${near}・遠く ${far}）`);

  // 描かない所でも、動く・消える・取れる。クリアの吸い寄せの範囲（画面より広い）も、描いた・描かないに左右されない
  const w2 = play(); w2.items = []; w2.spawnItem('coin', w2.player.x + 3000, w2.player.y - 300, 0, 0); const it = w2.items[0], y0 = it.y, a0 = it.age; tick(20);
  assert.ok(it.y > y0 + 20 && it.age > a0 + 0.3, '画面の外の金貨が、落ちない'); tick(60 * 15); assert.equal(w2.items.length, 0, '画面の外の金貨が、消えない');
  const w3 = play(); w3.items = []; w3.spawnItem('coin', w3.player.x + 3000, w3.player.y - 40, 0, 0, true); const c0 = w3.coinsGot; tick(5); w3.player.x += 3000; tick(30); assert.equal(w3.coinsGot, c0 + 1, '画面の外にあった金貨が、行っても取れない');
  console.log('ok 動き・取得');
  app.go('title'); tick(1); assert.deepEqual(errors, []);
  console.log('アイテム：すべて通った');
}
