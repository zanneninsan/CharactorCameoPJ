// 布教所のお代（src/save.js の prices と priceOf、src/scenes/shop.js、src/home.js の「授かれる物」）の点検。ブラウザなしで動く。
//   値段の表 …… 段の数だけ並び、段ごとに高くなる。全キャラの、キャラだけの強化も
//   買う …… つぎの段のお代だけ減って1段上がる。1枚でも足りないと、金貨も段も動かない。終わりの段の先は買えない
//   もう授かった人 …… 昔の版の記録を読んで布教所を開いても、段と金貨が変わらない。つぎのお代は、いまの段から
//   値段をじかに読む所が無い …… 読むのは priceOf だけ
// 使い方：node --test tools/shop.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { oldSaves, SAVE_KEY } from './old-saves/index.mjs';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
const { save, SKILLS, skillsOf, priceOf } = await import('../src/save.js');
const { CHARACTERS } = await import('../src/characters.js');
const { createShopScene } = await import('../src/scenes/shop.js');
const { assets } = await import('../src/assets.js');
for (const c of CHARACTERS) if (c.key) assets.charState[c.key] = { done: true }; // 絵は読まないが、そのキャラを選んでいる形にする

const app = { audio: { sfx() {}, bgm() {}, voice() {}, stopVoice() {} }, input: {}, pointer: {}, go() {} };
// 画面を開いて、行の一覧を取る（createMenu は、作ったメニューを window.__menu に置く）
function open() {
  const shop = createShopScene(app), rows = [];
  const g = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'fillText' ? (s) => rows.push(String(s)) : k === 'measureText' ? (s) => ({ width: String(s).length * 10 }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  shop.enter({});
  return { shop, menu: () => globalThis.window.__menu, draw: () => { rows.length = 0; shop.draw(g); return rows; } };
}
globalThis.window ??= {};
const start = (coins, skills = {}, char = 'zannenin') => { store.clear(); save.load(); save.data.char = char; save.data.coins = coins; save.data.skills = {}; for (const [k, v] of Object.entries(skills)) save.learn(k, v); };
const row = (menu, sk) => menu.items.find((i) => i.sk === sk);
const pick = (o, sk) => row(o.menu(), sk).onPick();

test('値段の表：段の数だけ並び、段ごとに2.5倍から3.5倍になる。二段跳びは30枚', () => {
  for (const c of CHARACTERS) for (const sk of skillsOf(c)) {
    assert.equal(sk.prices.length, sk.max, `${c.id} ${sk.id}：段の数と値段の数が違う`);
    sk.prices.forEach((p, i) => {
      assert.ok(Number.isInteger(p) && p > 0, `${sk.id} ${i + 1}段目：${p}`);
      if (i) assert.ok(p / sk.prices[i - 1] >= 2.5 && p / sk.prices[i - 1] <= 3.5, `${sk.id} ${i + 1}段目：${sk.prices[i - 1]} → ${p}`);
      assert.equal(priceOf(sk, i), p);
    });
    assert.equal(priceOf(sk, sk.max), Infinity, `${sk.id}：終わりの段の先が買える`);
  }
  assert.equal(priceOf(SKILLS.find((s) => s.id === 'doubleJump'), 0), 30);
});

test('買う：つぎの段のお代だけ減って、1段上がる。1枚でも足りないと、何も動かない', () => {
  for (const c of CHARACTERS.filter((x, i) => !i || x.extraSkills)) for (const sk of skillsOf(c)) for (let have = 0; have < sk.max; have += 1) {
    const p = priceOf(sk, have), name = `${c.id} ${sk.id} ${have + 1}段目`;
    start(p - 1, { [sk.id]: have }, c.id); let o = open(); pick(o, sk);
    assert.deepEqual([save.data.coins, save.skill(sk.id)], [p - 1, have], `${name}：足りないのに動いた`);
    assert.ok(o.draw().some((s) => s === '金貨が あと 1枚 足りない。'), `${name}：足りない枚数が出ない`);
    start(p + 7, { [sk.id]: have }, c.id); o = open();
    assert.ok(row(o.menu(), sk).sub.endsWith(`金貨 ${String(p).replace(/\B(?=(\d{3})+$)/g, ',')}`), `${name}：行の値段が ${row(o.menu(), sk).sub}`);
    pick(o, sk); assert.deepEqual([save.data.coins, save.skill(sk.id)], [7, have + 1], name);
  }
});

test('並ぶ行は、お代の要る技と強化・記録を消す・もどるだけ（ただで授かる行は無い）', () => {
  for (const c of CHARACTERS) {
    start(0, {}, c.id); const { menu } = open(), list = skillsOf(c);
    assert.deepEqual(menu().items.map((i) => i.label).slice(list.length), ['さいしょからやり直す（記録を消す）', 'もどる'], c.id);
    for (const sk of list) { row(menu(), sk).onPick(); assert.equal(save.skill(sk.id), 0, `${c.id} ${sk.id}：金貨0枚で授かった`); }
  }
});

test('終わりの段まで授かったら、いくらあっても減らない', () => {
  for (const sk of SKILLS) { start(999999, { [sk.id]: sk.max }); const o = open(); assert.equal(row(o.menu(), sk).sub, '習得済み'); pick(o, sk); assert.deepEqual([save.data.coins, save.skill(sk.id)], [999999, sk.max], sk.id); }
});

test('昔の版の記録：布教所を開いて閉じても、全キャラの段と金貨が変わらない', () => {
  for (const s of oldSaves()) {
    store.clear(); store.set(SAVE_KEY, s.save); save.load();
    const raw = JSON.parse(s.save), see = () => JSON.stringify([save.data.coins, save.data.char, CHARACTERS.map((c) => [c.id, skillsOf(c).map((k) => (k.shared ? save.skill(k.id) : (save.data.grow[c.id]?.skills[k.id] ?? null)))])]);
    const was = see(), o = open(); o.draw(); o.shop.exit(); save.store(); save.load();
    assert.equal(see(), was, s.v);
    if (!raw.by) assert.equal(save.data.coins, raw.coins || 0, `${s.v}：金貨`);
    for (const k of SKILLS) { const n = save.skill(k.id); assert.equal(priceOf(k), k.prices[n] ?? Infinity, `${s.v} ${k.id}：つぎの段の値段`); }
  }
});

test('値段をじかに読む所は、priceOf だけ', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url)), hits = [];
  for (const f of fs.readdirSync(src, { recursive: true })) if (/\.js$/.test(f)) fs.readFileSync(src + f, 'utf8').split('\n').forEach((l, i) => { if (/\.prices\b|(\bsk|\bs|\bskill|\))\.price\b/.test(l) && !/export const priceOf/.test(l)) hits.push(`${f}:${i + 1}`); });
  assert.deepEqual(hits, []);
});
