// プレイヤー名（src/profile.js）とアイコン（src/icons.js）の点検。使い方：node --test tools/profile.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const m = new Map();
globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
const { CHARACTERS } = await import('../src/characters.js');
const { save, cleanRecord } = await import('../src/save.js');
const { checkName, cleanName, showName, idText, letters, NAME_MAX, NAME_UNITS } = await import('../src/profile.js');
const { ICONS, OFF_ICONS, validIcon, iconName, iconNote, faceNote, drawIcon, drawFace, ownedIcons, iconOf, setIconNeed } = await import('../src/icons.js');
const file = (f) => new URL(`../${f}`, import.meta.url);
const ZWJ = String.fromCodePoint(0x200D), FAMILY = ['👨', '👩', '👧', '👦'].join(ZWJ);

test('名前の長さ：見た目の10文字まで。絵文字・組み合わせの字も1文字', () => {
  assert.equal(NAME_MAX, 10);
  assert.equal(cleanName('あいうえおかきくけこ'), 'あいうえおかきくけこ'); assert.equal(cleanName('あいうえおかきくけこさ'), ''); assert.match(checkName('あいうえおかきくけこさ').bad, /10文字まで（いま 11文字）/);
  assert.equal(cleanName('😀'.repeat(10)), '😀'.repeat(10)); assert.equal(cleanName('😀'.repeat(11)), '');
  assert.equal(cleanName(`${FAMILY}と🇯🇵`), `${FAMILY}と🇯🇵`); assert.equal(cleanName(FAMILY.repeat(4)), '', `長さ（${NAME_UNITS}）を超える`);
  assert.equal(cleanName('か\u3099き'), 'がき', '濁点を1文字にそろえる');
});
test('ルールの上限 40 の根拠：数えるのは JavaScript の length。10文字で40までに入る物と、入らない物', () => {
  // ルールの size() は文字の数で、length より大きくならない。length で40までに収めておけば、ルールで断られることはない
  assert.equal(NAME_UNITS, 40); const ten = (c) => { const s = c.repeat(10); assert.equal(letters(s).length, 10, c); return [s.length, [...s].length, cleanName(s) !== '']; };
  assert.deepEqual(ten('あ'), [10, 10, true]); assert.deepEqual(ten('😀'), [20, 10, true]);
  assert.deepEqual(ten('👍🏽'), [40, 20, true], '肌の色つき：2つの字で length 4'); assert.deepEqual(ten('x\u0301\u0302\u0303'), [40, 40, true], '結合文字は、1文字に3つまで');
  assert.deepEqual(ten(FAMILY), [110, 70, false], 'つないだ絵文字は、3つまでしか入らない'); assert.ok(cleanName(FAMILY.repeat(3))); assert.match(checkName(FAMILY.repeat(4)).bad, /絵文字が多すぎて/);
});
test('分ける仕組みの無いブラウザでも、同じ数になる', () => {
  for (const s of ['あいう', '😀👍🏽', FAMILY, '🇯🇵🇺🇸', 'か\u3099x', '❤️', 'ABC 123', '葛󠄀']) assert.equal(letters(s, null).length, letters(s).length, s);
});
test('空白と、見えない字', () => {
  assert.equal(cleanName('　 たろう \n'), 'たろう'); assert.equal(cleanName('た　 ろう'), 'た ろう'); assert.deepEqual(checkName(''), { name: '', bad: '' });
  assert.match(checkName('　 ').bad, /空白だけ/);
  for (const c of [0x00, 0x07, 0x0A, 0x1B, 0x7F, 0xAD, 0x200B, 0x200D, 0x200E, 0x202E, 0x2028, 0x2060, 0x2066, 0x3164, 0xFEFF, 0xFFA0, 0x2800, 0xE000, 0xD800]) assert.equal(cleanName(`あ${String.fromCodePoint(c)}い`), '', c.toString(16));
  assert.equal(cleanName(`a${ZWJ}b`), ''); assert.equal(cleanName(`😀${ZWJ}`), ''); assert.equal(cleanName('\uFE0F'), ''); assert.equal(cleanName(`a${'\u0301'.repeat(8)}`), '', '字の上に積み重ねる');
  for (const v of [null, undefined, 5, {}, ['あ']]) assert.equal(cleanName(v), '');
});
test('使えない言葉。言いかえ（全角・かたかな・記号をはさむ）でも止まり、ふつうの言葉は止まらない', () => {
  for (const s of ['運営', '公式です', 'ａｄｍｉｎ', 'Ad.min', 'ｼﾈ', 'シネ', '死 ね', 'ち・ん・こ', 'チンコ', 'レイプ', 'ID 000123', 'GM']) assert.equal(cleanName(s), '', s);
  for (const s of ['パチンコすき', 'プレイプレイ', 'たろう', 'シネマ', 'ゴジラ', 'ちょんまげ', 'えたーなる', 'Modern', 'GMO', 'がいじん', 'ミッキー', 'ABCDEFGHIJ', '♪おと♪', '残念', '12345', '한국어', 'Zoë']) assert.equal(cleanName(s), s, s);
});
test('画面に出す名前：無い・使えないなら、アカウントID', () => {
  assert.equal(idText(123), '000123'); assert.equal(showName('たろう', 5), 'たろう'); assert.equal(showName('', 123), 'ID 000123'); assert.equal(showName('死ね', 1), 'ID 000001'); assert.equal(showName('', 0), 'ななし');
});
test('アイコンの表：id は重ならず、景品の id にしても記録に入る長さ。絵は 256×256 の WebP', () => {
  assert.equal(new Set(ICONS.map((i) => i.id)).size, ICONS.length);
  for (const i of ICONS) {
    assert.match(i.id, /^[a-z0-9-]{1,26}$/); assert.ok(i.name && ['base', 'gacha'].includes(i.get)); assert.equal(i.img, `assets/icons/${i.id}.webp`);
    assert.ok(existsSync(file(i.img)), i.img); const b = readFileSync(file(i.img)); assert.ok(b.length < 40000, `${i.img} が重い`);
    assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWEBP');
    const kind = b.toString('latin1', 12, 16), size = kind === 'VP8X' ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] : kind === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1];
    assert.deepEqual(size, [256, 256], i.img);
  }
  for (const c of CHARACTERS) assert.ok(ICONS.some((i) => i.id === `face-${c.id}`), `${c.id} の顔が無い`);
  for (const id of OFF_ICONS) assert.ok(ICONS.some((i) => i.id === id), `外す指定に、知らない id：${id}`);
  assert.ok(!OFF_ICONS.includes(`face-${CHARACTERS[0].id}`), '既定の顔は外せない');
  assert.ok(!ICONS.some((i) => /upa/i.test(i.id)) || ICONS.filter((i) => /upa/i.test(i.id)).every((i) => i.need), 'うーぱは、会うまで見せない');
  assert.match(readFileSync(file('tools/make-site.mjs'), 'utf8'), /copyDir\('assets\/icons'\)/, '公開へ写していない');
});
test('選んだアイコン：持っていない・知らない物は、いまのキャラの顔', () => {
  const d = cleanRecord({ char: 'erise' });
  assert.equal(iconOf(d), 'face-erise'); d.profile.icon = 'face-oto'; assert.equal(iconOf(d), 'face-oto'); d.profile.icon = 'nanika'; assert.equal(iconOf(d), 'face-erise');
  assert.equal(ownedIcons(d).length, ICONS.filter((i) => i.get === 'base').length); assert.equal(iconName('nanika'), '？');
});
test('ゲストの顔を外す（OFF_ICONS）：選べない・選んでいた人は既定の顔・ほかの人の板でも既定の顔。キャラを選ぶ段の顔は残る', async () => {
  const was = [...OFF_ICONS], five = ['nike', 'oto', 'niku', 'vanilla', 'non'].map((c) => `face-${c}`), drawn = [], { assets } = await import('../src/assets.js'), img = assets.img;
  const g = new Proxy({}, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } }); assets.img = (k) => { drawn.push(k); return {}; };
  OFF_ICONS.splice(0, OFF_ICONS.length, ...five);
  try {
    const d = cleanRecord({ char: 'erise', profile: { icon: 'face-nike' } }); assert.equal(iconOf(d), 'face-erise', '選んでいた人'); assert.equal(iconOf(cleanRecord({ char: 'nike' })), 'face-zannenin', 'そのキャラで遊んでいて、選んでいない人');
    assert.ok(!ownedIcons(d).some((r) => five.includes(r.id))); assert.equal(ownedIcons(d).length, ICONS.filter((i) => i.get === 'base' && !five.includes(i.id)).length);
    for (const id of five) { assert.equal(validIcon(id), false); assert.equal(iconName(id), iconName('face-zannenin')); assert.equal(iconNote(id), ''); drawn.length = 0; drawIcon(g, id, 0, 0, 40); assert.deepEqual(drawn, ['icon/face-zannenin']); drawn.length = 0; drawFace(g, id.slice(5), 0, 0, 40); assert.deepEqual(drawn, [`icon/${id}`]); }
    assert.ok(faceNote('nike'), 'キャラの段に顔が出る間は、明記も残る'); assert.equal(d.profile.icon, 'face-nike', '選んだ記録は消さない（戻したら、元どおり）');
  } finally { OFF_ICONS.splice(0, OFF_ICONS.length, ...was); assets.img = img; }
  assert.equal(iconOf(cleanRecord({ char: 'erise', profile: { icon: 'face-nike' } })), was.includes('face-nike') ? 'face-erise' : 'face-nike');
});
test('先に見せない・ガチャのアイコン（作り物の行で）', () => {
  const row = { id: 'zz-gacha', name: 'ひみつ', img: 'x', get: 'gacha' }, need = { id: 'zz-need', name: 'ひみつ', img: 'x', get: 'base', need: 'cond' };
  ICONS.push(row, need);
  try {
    const d = cleanRecord({}), has = (r) => ownedIcons(d).includes(r);
    assert.deepEqual([has(row), has(need)], [false, false]);
    d.gacha.got['icon-zz-gacha'] = 1; assert.equal(has(row), true);
    setIconNeed((n, all) => n === 'cond' && all.coins >= 0); assert.equal(has(need), true);
  } finally { ICONS.length -= 2; setIconNeed(() => false); }
});
test('記録：欄の無い古い記録でも空で読める。変な値は落とす。消しても残り、読み込んでも「載らない」は残る', async () => {
  const { named, raised } = await import('./save-samples.mjs'); assert.deepEqual(cleanRecord(named()).profile, named().profile); assert.deepEqual(cleanRecord(raised()).profile, { name: '', icon: '', hide: false });
  assert.deepEqual(cleanRecord({ lv: 3 }).profile, { name: '', icon: '', hide: false });
  assert.deepEqual(cleanRecord({ profile: { name: 5, icon: '../x', hide: 'yes', no: 1 } }).profile, { name: '', icon: '', hide: false });
  assert.deepEqual(cleanRecord({ profile: { name: 'あ', icon: 'face-non', hide: true } }).profile, { name: 'あ', icon: 'face-non', hide: true });
  save.data = cleanRecord({ coins: 5, profile: { name: 'あ', icon: 'face-non', hide: true } }); save.reset();
  assert.equal(save.data.coins, 0); assert.deepEqual(save.data.profile, { name: 'あ', icon: 'face-non', hide: true });
  const text = save.exportText(); save.data.profile.hide = false; const open = save.exportText(); save.importText(text); assert.equal(save.data.profile.hide, true); save.importText(open); assert.equal(save.data.profile.hide, true, '読み込んだら、知らないうちに、また載った');
  // 控えへ戻す道も、どれも同じ
  save.data.profile.hide = false; save.data.coins = 1; save.importText(open); save.data.profile.hide = true; save.store(); assert.equal(save.restoreBackup(), true); assert.equal(save.data.coins, 1); assert.equal(save.data.profile.hide, true, '読み込む前の記録へ戻したら、また載った');
  m.set('zanact.save.before-by', JSON.stringify({ lv: 2, coins: 7 })); assert.equal(save.restoreBefore(), true); assert.equal(save.data.lv, 2); assert.equal(save.data.profile.hide, true, '分ける前の記録へ戻したら、また載った');
  const { debug } = await import('../src/debug.js'); save.data.profile.hide = false; debug.saveBackup(); save.data.profile.hide = true; assert.equal(debug.restore(), true); assert.equal(save.data.profile.hide, true, 'デバッグ前へ戻したら、また載った');
  m.set([...m.keys()].find((k) => /debug/.test(k)) || 'zanact.debug.backup', JSON.stringify({ at: 1, data: { lv: 3 } })); if (debug.backup()) { debug.restore(); assert.deepEqual(save.data.profile, { name: '', icon: '', hide: true }, '前の版の控え'); }
});
