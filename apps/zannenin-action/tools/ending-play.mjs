// エンディング（src/ending.js）の、自機の姿のつながりを、本物のゲームで確かめる（画面は出さない）。tools/ending.test.mjs が呼ぶ
//   帰り道で立ち止まったあとは、一枚絵へ溶けかわって見えなくなるまで、立ち姿のまま（走りの絵へ戻らない）。全キャラと、全部の色ちがい
// 単独なら：node tools/headless-duel.mjs --run tools/ending-play.mjs
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { CHARACTERS, setChar, setColor, colorsOf } = await import('/src/characters.js'), { assets } = await import('/src/assets.js');
  const app = window.__app, tick = window.__tick, end = app.scenes.ending;
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));

  // いま描いている絵（画像）の一覧。ending の draw だけを、書きとめる先へ向けて呼ぶ
  const drawn = () => {
    const seen = new Set(), o = {};
    end.draw(new Proxy(o, {
      get: (t, k) => (k === 'drawImage' ? (img) => { seen.add(img); } : k in t ? t[k] : k === 'measureText' ? (x) => ({ width: String(x).length * 12 })
        : /^create.*(Gradient|Pattern)$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}),
      set: (t, k, v) => { t[k] = v; return true; },
    }));
    return seen;
  };
  let n = 0; const bad = [];
  for (const c of CHARACTERS) for (const col of [null, ...colorsOf(c)]) {
    const who = col ? `${c.name}（${col.name}）` : c.name, key = col ? col.key : c.key;
    await assets.loadChar(c.key); if (col) { col.need = 0; await assets.loadSkin(col.key, c.key); }
    setChar(c.id); setColor(c, col ? col.id : '');
    const run = assets.sheet(`${key}p-run`).img, stand = assets.sheet(key + ((c.anim && c.anim.idle && c.anim.idle.sheet) || 'p-move')).img;
    app.go('ending', { back: 'home', keep: false });
    window.kd('Enter'); // 早送りで帰る
    let i = 0, ran = 0; for (; i < 60 * 40 && !drawn().has(stand); i += 1) { tick(1); if (drawn().has(run)) ran += 1; }
    window.ku('Enter');
    assert.ok(ran > 60, `${who}：帰り道で、走りの絵を描いていない（${ran}コマ。この検査の見方が合っていない）`);
    // 立ち止まってから、自機が見えなくなるまで（一枚絵が出きるまで）
    let stood = 0, back = 0; for (i = 0; i < 60 * 10; i += 1) { tick(1); const s = drawn(); if (s.has(run)) back += 1; else if (s.has(stand)) stood += 1; else break; }
    assert.ok(i < 60 * 10, `${who}：一枚絵へ替わらない`);
    assert.ok(stood + back > 60 * 5, `${who}：立ち止まっている間が短すぎる（${stood + back}コマ）`);
    if (back) bad.push(`${who}：立ち止まったあとに、走りの絵へ戻るコマが ${back} ある`);
    assert.equal(app.sceneName, 'ending'); n += 1;
  }
  app.go('title'); tick(1); assert.deepEqual(bad, []); assert.deepEqual(errors, []);
  console.log(`エンディングの自機の姿（${n}とおり）：すべて通った`);
}
