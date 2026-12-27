// メニューに、マウスを動かして乗せたときの点検（本物のゲーム。画面は出さない）。tools/hover.test.mjs が呼ぶ。
// 単独なら：node tools/headless-duel.mjs --run tools/hover-play.mjs [--touch]
// きっかけ（2026-12-27 の報告、0.25.3）：ランキングで、右下のボタンにマウスを乗せると、ボタンが3つとも消えた。
//   カーソルが一覧にある間はメニューの番号が -1 で、そのまま menu.update へ入り、送りの位置まで -1 になっていた。キーで動かす検査では見つからない。
import assert from 'node:assert/strict';

export default async function run(errors) {
  const app = window.__app, tick = window.__tick, key = window.tapk;
  const { save, cleanRecord } = await import('/src/save.js');
  const { createMenu } = await import('/src/ui.js');
  const fake = await import('/tools/cloud-fake.js');
  save.data = cleanRecord({ coins: 40, cleared: { s1: true } }); save.store(); await fake.show(null, { delay: 1, gap: 0 });
  // 描いた字。途中で例外が出たら、ここで投げる
  const said = (o) => { const out = [], keep = {}; o.draw(new Proxy(keep, { get: (t, k) => (k === 'fillText' ? (s) => out.push(String(s)) : k in t ? t[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 12 }) : () => ({ addColorStop() {} })) })); return out; };
  const to = (x, y, more = {}) => { Object.assign(app.pointer, { x, y, moved: true, ...more }); tick(1); };
  const row = (m, i) => { const r = m.place().rect(i - m.scroll); return [r.x + r.w / 2, r.y + r.h / 2]; };
  const whole = (m, what) => { const t = said(app.scene); for (const it of m.items) assert.ok(t.includes(it.label), `${what}：「${it.label}」が描かれない`); };

  // away：カーソルをメニューの外（一覧・アイコン・ます）へ移す
  const SCENES = [['rank', () => {}], ['profile', () => key('ArrowRight')], ['gachalist', () => {}], ['dex', () => {}]];
  for (const [name, away] of SCENES) {
    app.go(name); tick(2); const m = () => window.__menu, n = m().items.length;
    for (let i = 0; i < n; i += 1) {
      app.go(name); tick(2); away(); to(4, 4); assert.equal(m().index, -1, `${name}：カーソルが、はじめからメニューにある`); whole(m(), name);
      to(...row(m(), i)); assert.deepEqual([m().index, m().scroll], [i, 0], `${name}：${i + 1}行目に乗せたのに、選ばれない`); whole(m(), `${name}：${i + 1}行目に乗せた`);
      to(4, 4); tick(3); whole(m(), `${name}：外へ出した`); // 行から外しても、消えない
      for (let k = n - 1; k >= 0; k -= 1) { to(...row(m(), k)); assert.equal(m().index, k); } whole(m(), name);
    }
    // 乗せずに、いきなり押す（指では、これがふつう）
    app.go(name); tick(2); away(); to(4, 4); to(...row(m(), n - 1), { clicked: true }); assert.notEqual(app.sceneName, name, `${name}：「もどる」を押しても、もどらない`);
    console.log(`ok ${name}`);
  }

  // メニューの部品だけ：番号が -1 のまま update へ入っても、行が消えない。送ってある所も、頭へ戻らない
  const m = createMenu(app, Array.from({ length: 6 }, (_, i) => ({ label: `行${i}`, disabled: i === 2 })), { x: 100, y: 100, w: 300, lineH: 50, maxRows: 3 });
  const input = { pressed: () => false };
  for (const s of [0, 2]) { m.index = -1; m.scroll = s; Object.assign(app.pointer, { x: 4, y: 4, moved: true, clicked: false }); m.update(input); assert.deepEqual([m.index, m.scroll], [-1, s]); assert.ok(said(m).includes(`行${s}`)); }
  Object.assign(app.pointer, { x: 200, y: 110 }); m.update(input); assert.equal(m.index, -1, '選べない行に乗せた'); assert.ok(said(m).includes('行2')); Object.assign(app.pointer, { y: 160 }); m.update(input); assert.equal(m.index, 3);
  console.log('ok 部品だけ');
  await fake.off(); assert.deepEqual(errors, []);
}
