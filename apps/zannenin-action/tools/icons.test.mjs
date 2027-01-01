// ガチャの景品になるアイコン（src/icons-gacha.js）の点検：作るときの表・景品の表との食い違い、引いたら選べるか、先に見せない物、明記、公開用に組んだ物に全部入っているか。
// 使い方：node --test tools/icons.test.mjs（公開用の組み立てを1回する。5〜10秒）
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const m = new Map();
globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
const { cleanRecord, save } = await import('../src/save.js');
const { charById } = await import('../src/characters.js');
const { GACHA_ICONS } = await import('../src/icons-gacha.js');
const { ICONS, OFF_ICONS, iconName, iconNote, iconOf, ownedIcons, setIconNeed } = await import('../src/icons.js');
const { PRIZES, RARITY, needMet } = await import('../src/gacha-prizes.js');
const { typeOf } = await import('../src/gacha-types.js');
const { openPrizes } = await import('../src/gacha.js');
const { assets } = await import('../src/assets.js');
const { buildActionSite } = await import('./make-site.mjs');
const root = new URL('../', import.meta.url), prizes = PRIZES.filter((p) => p.type === 'icon'), ids = (l) => l.map((i) => i.id).sort();

test('作るときの表（tools/icons/icons.json の adopted）と、同じ物・同じ名前・同じ段・同じ条件', () => {
  const made = JSON.parse(readFileSync(new URL('tools/icons/icons.json', root), 'utf8')).icons.filter((i) => i.status === 'adopted');
  assert.ok(made.length >= 66, `${made.length}点しか無い`);
  assert.deepEqual(ids(GACHA_ICONS), ids(made));
  for (const a of made) { const b = GACHA_ICONS.find((i) => i.id === a.id); assert.deepEqual([b.name, b.r + 1, b.need, b.of], [a.name, a.rarity, a.need, a.char], a.id); }
  assert.equal(new Set(GACHA_ICONS.map((i) => i.name)).size, GACHA_ICONS.length, '同じ名前がある');
});
test('景品の表に、1つずつ入っている。使わせない物は、引けもしない。絵の置き場に、表に無い物が残っていない', () => {
  assert.deepEqual(ids(prizes), GACHA_ICONS.filter((i) => !OFF_ICONS.includes(i.id)).map((i) => `icon-${i.id}`).sort());
  for (const p of prizes) { const i = ICONS.find((x) => x.id === p.data.icon); assert.deepEqual([p.name, p.r, p.need, p.data.img], [i.name, i.r, i.need, i.img], p.id); assert.ok(RARITY[p.r] && p.who, p.id); }
  assert.deepEqual(readdirSync(new URL('assets/icons/', root)).sort(), ICONS.map((i) => `${i.id}.webp`).sort());
});
test('引いたら、プロフィールで選べる。うーぱは、第十九話を終えるまで、名前も絵も出さない', () => {
  setIconNeed(needMet);
  try {
    const upa = GACHA_ICONS.filter((i) => i.of === 'upa'); assert.ok(upa.length > 0 && upa.every((i) => i.need === 's19'));
    const d = cleanRecord({ char: 'erise' }), base = ownedIcons(d).length;
    for (const p of prizes) d.gacha.got[p.id] = 1;
    assert.equal(ownedIcons(d).length, base + prizes.length - upa.length); d.profile.icon = upa[0].id; assert.equal(iconOf(d), 'face-erise', '終える前に、選んだ事になっている');
    save.data = cleanRecord({}); assert.equal(iconName(upa[0].id), '？', 'ほかの人の板で、名前が先に見える'); assert.ok(!openPrizes().some((p) => p.data.icon === upa[0].id), '終える前に見られる');
    d.cleared.s19 = true; assert.equal(ownedIcons(d).length, base + prizes.length); assert.equal(iconOf(d), upa[0].id);
    save.data = cleanRecord({ cleared: { s19: true } }); assert.equal(iconName(upa[0].id), upa[0].name); assert.ok(openPrizes().some((p) => p.data.icon === upa[0].id));
  } finally { setIconNeed(() => false); save.data = cleanRecord({}); }
});
test('明記の要るキャラの絵には、選んだときも、コレクションで見るときも、明記が付く。持っていない物は、絵を出さない', () => {
  const nike = GACHA_ICONS.filter((i) => i.of === 'nike'), note = charById('nike').fanwork, img = assets.img, was = [], words = [];
  assert.ok(nike.length > 0 && note);
  const g = new Proxy({}, { get: (o, k) => o[k] ?? (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'fillText' ? (t) => words.push(t) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  assets.img = (k) => { was.push(k); return {}; };
  try {
    for (const i of GACHA_ICONS) assert.equal(i.note, charById(i.of).id === i.of ? charById(i.of).fanwork : undefined, i.id);
    for (const i of nike) { assert.equal(iconNote(i.id), note); words.length = 0; const p = prizes.find((x) => x.data.icon === i.id); typeOf(p).draw(g, p, { x: 0, y: 0, w: 900, h: 600 }); assert.ok(words.includes(note), i.id); }
    was.length = 0; typeOf(prizes[0]).thumb(g, prizes[0], { x: 0, y: 0, w: 180, h: 108 }, false); assert.deepEqual(was, []);
    typeOf(prizes[0]).thumb(g, prizes[0], { x: 0, y: 0, w: 180, h: 108 }, true); assert.deepEqual(was, [`icon/${prizes[0].data.icon}`]);
  } finally { assets.img = img; }
});
test('公開用に組んだ物の中に、アイコンが全部ある（数と中身）', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'za-icons-'));
  try {
    const { build } = buildActionSite(path.join(dir, 'site')), at = path.join(dir, 'site', 'assets', 'icons');
    assert.equal(readdirSync(at).filter((n) => n.endsWith('.webp')).length, ICONS.length, '数が違う');
    for (const i of ICONS) assert.ok(readFileSync(path.join(dir, 'site', i.img)).equals(readFileSync(new URL(i.img, root))), i.img);
    const sums = readFileSync(path.join(dir, 'site', `src-${build}`, 'asset-sums.js'), 'utf8');
    for (const i of ICONS) assert.ok(sums.includes(`"${i.img}"`), `中身の要約に無い（差し替えても、古い絵が残る）：${i.img}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
