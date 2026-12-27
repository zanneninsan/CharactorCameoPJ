// レベルの曲線（src/save.js の needExp）の点検。使い方: node tools/check-exp.mjs
//   レベル10までの数字は、0.25.9 までと同じ（2026-12-28 ユーザー指定「最初のレベルの上がりは変えずに」）。そこから先は、段差なしに、どんどん増える。
//   前の版の記録を読んでも、レベルも経験値も減らない（tools/old-saves/ の全部と、作った記録）。
import assert from 'node:assert/strict';
import { oldSaves, SAVE_KEY } from './old-saves/index.mjs';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
const { save, needExp, LV_MAX, LV_EASY } = await import('../src/save.js');
const ok = (name) => console.log(`ok ${name}`);

// 1. 曲線の形
assert.deepEqual(Array.from({ length: 10 }, (_, i) => needExp(i + 1)), [90, 130, 170, 210, 250, 290, 330, 370, 410, 450]);
ok('レベル10まで（10→11 を含む）は、0.25.9 までと同じ数字');
let old = 0, now = 0;
for (let lv = 1; lv < LV_MAX; lv += 1) {
  const a = needExp(lv), b = needExp(lv + 1), was = 50 + lv * 40;
  old += was; now += a;
  assert.ok(Number.isInteger(a) && a >= was, `レベル${lv}：前の版（${was}）より少ない（${a}）`);
  assert.ok(b > a, `レベル${lv + 1}：前のレベルより増えていない（${a} → ${b}）`);
  if (lv >= LV_EASY) assert.ok(b / a > 1.07 && b / a < 1.11, `レベル${lv}→${lv + 1}：段差がある（${(b / a).toFixed(3)}倍）`);
}
assert.ok(now / old > 2 && now / old < 4, `50までの合計が、前の版の ${(now / old).toFixed(2)}倍`);
ok(`そこから先は、なめらかに増える（50までの合計 ${now}。前の版の ${(now / old).toFixed(2)}倍）`);

// 2. 前の記録：読んだだけで減らない。少し稼いでも、下がらない・それまでの経験値が消えない
const grown = (d) => Object.fromEntries(Object.entries(d.grow).map(([k, g]) => [k, [g.lv, g.exp]]));
const read = (text) => { store.clear(); store.set(SAVE_KEY, text); save.load(); };
let n = 0;
for (const s of oldSaves()) {
  const src = JSON.parse(s.save), was = src.grow ? grown(src) : null; read(s.save);
  if (was) for (const [k, g] of Object.entries(was)) { assert.deepEqual(grown(save.data)[k], g, `${s.v} の ${k}`); n += 1; } else { assert.deepEqual([save.data.lv, save.data.exp], [src.lv, src.exp], s.v); n += 1; }
  const lv = save.data.lv, exp = save.data.exp, ups = save.addExp(1);
  assert.equal(save.data.lv, lv + ups, s.v); if (!ups) assert.equal(save.data.exp, exp + 1, s.v);
}
for (let lv = 1; lv <= LV_MAX; lv += 1) for (const exp of [0, 49 + lv * 40, ...(lv === LV_MAX ? [987654] : [])]) { // 前の版での、つぎのレベルの1つ手前まで
  read(JSON.stringify({ lv, exp })); assert.deepEqual([save.data.lv, save.data.exp], [lv, exp]);
  const ups = save.addExp(1);
  assert.equal(save.data.lv, lv + ups); assert.equal(save.data.exp, ups ? 0 : exp + 1, `レベル${lv}・経験値${exp}`); assert.ok(ups <= 1 && save.data.lv <= LV_MAX);
}
ok(`前の版の記録（${n}人分と、作った物 ${LV_MAX * 2 + 1}件）は、レベルも経験値も減らない。レベル${LV_MAX}は${LV_MAX}のまま`);

// 3. まとめて入ったとき：1つずつ足したのと同じ所に着く。上限で止まる
read(JSON.stringify({ lv: 1, exp: 0 })); save.addExp(now - 1); assert.deepEqual([save.data.lv, save.data.exp], [LV_MAX - 1, needExp(LV_MAX - 1) - 1]);
save.addExp(1); assert.deepEqual([save.data.lv, save.data.exp], [LV_MAX, 0]); save.addExp(1e6); assert.equal(save.data.lv, LV_MAX);
ok('合計どおりに上限へ着き、そこで止まる');
console.log('だめな所は無い。');
