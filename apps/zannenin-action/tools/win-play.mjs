// クリアの姿勢の間、自機が点滅で消えないこと（src/player.js の blink）を、本物のゲームで確かめる（画面は出さない）。tools/win.test.mjs が呼ぶ
//   クリア：全キャラ・約3秒の間、どのコマでも自機を描く　／　傷を受けたあと：今までどおり点滅する　／　生き残り戦で続けるとき（resume）：姿勢が戻れば点滅する
// 単独なら：node tools/headless-duel.mjs --run tools/win-play.mjs
import assert from 'node:assert/strict';

export default async function run(errors) {
  const { blankLevel } = await import('/src/level.js'), { CHARACTERS, setChar } = await import('/src/characters.js'), { assets } = await import('/src/assets.js');
  const app = window.__app, tick = window.__tick;
  for (let i = 0; i < 400 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));

  // 自機の draw だけを呼んで、描いた絵の枚数を返す
  const count = (p) => {
    let n = 0; const o = {};
    p.draw(new Proxy(o, {
      get: (t, k) => (k === 'drawImage' ? () => { n += 1; } : k in t ? t[k] : k === 'measureText' ? (x) => ({ width: String(x).length * 16 })
        : /^create.*(Gradient|Pattern)$/.test(String(k)) ? () => ({ addColorStop() {}, setTransform() {} }) : () => {}),
      set: (t, k, v) => { t[k] = v; return true; },
    }));
    return n;
  };
  // 同じコマを無敵なしで描いたときより少なければ、点滅で消えている（静見おとは、点滅の間も相方が描かれるので、0枚かどうかでは見ない）
  const shown = (p) => { const inv = p.inv, n = count(p); p.inv = 0; const full = count(p); p.inv = inv; assert.ok(full > 0, `${p.char.id}：自機を描いていない（この検査の数え方がちがう）`); return n >= full; };
  // n コマ進めながら、消えていたコマを数える
  const hidden = (p, n) => { let c = 0; for (let i = 0; i < n; i += 1) { tick(1); if (!shown(p)) c += 1; } return c; };

  for (const c of CHARACTERS) {
    await assets.loadChar(c.key); setChar(c.id);
    app.go('play', { from: 'user', level: blankLevel(60, 20), skipEntry: true }); tick(150);
    assert.ok(app.scene.world, `${c.id}：面が始まっていない（${app.sceneName}）`);
    const p = app.scene.world.player;
    assert.equal(p.char.id, c.id, `${c.id}：選んだキャラで始まっていない`);
    p.inv = 0; assert.equal(hidden(p, 40), 0, `${c.id}：ふつうに立っているのに、消えるコマがある`);
    p.inv = 1.1; assert.ok(hidden(p, 40) > 5, `${c.id}：無敵の間に、点滅していない`);
    p.setWin(); assert.equal(hidden(p, 180), 0, `${c.id}：クリアの姿勢の間に、消えるコマがある`);
    p.resume(); assert.ok(hidden(p, 40) > 5, `${c.id}：続けたあとの無敵で、点滅していない`);
  }
  console.log(`ok クリアの姿勢（${CHARACTERS.length}人）`);
  app.go('title'); tick(1); assert.deepEqual(errors, []);
  console.log('クリアの姿勢：すべて通った');
}
