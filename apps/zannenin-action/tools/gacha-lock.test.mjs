// 景品の錠（src/gacha-lock.js）の点検。条件つきの景品が、はじめから出て、条件を満たすまで見られず、先に知られたくない物は、名前も絵も出ないか。ブラウザなしで動く。
//   写し（viewOf）…… 錠つきの姿に、流すファイル・YouTube の URL・（伏せる物は）名前や絵の場所が入っていない
//   分け方 …… うーぱ・かくしキャラの物は伏せる。of を書いていない条件・話のID・選べないキャラは、伏せる側へ倒れる
//   ほかの口 …… シェアの文・プロフィールのアイコン・コインショップ
//   通し（tools/gacha-lock-play.mjs）…… 本物のゲームで、一覧・引いたとき・出るもの・ホームに描いた字と絵を集めて見る
// 使い方：node --test tools/gacha-lock.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.window ??= {};
const { save, cleanRecord } = await import('../src/save.js');
const { PRIZES, NEEDS, needHides, needHint, needFill, needMet, youtubeOf } = await import('../src/gacha-prizes.js');
const { canPlay, typeOf } = await import('../src/gacha-types.js');
const { lockOf, viewOf } = await import('../src/gacha-lock.js');
const { openPrizes, ownedCount, givePrize, useTickets, setGachaRng } = await import('../src/gacha.js');
const { CHARACTERS, HIDDEN_CHARS } = await import('../src/characters.js');
const { ownedIcons, setIconNeed } = await import('../src/icons.js');
const { openGoods } = await import('../src/coin-shop.js');
const { gachaShareData } = await import('../src/share.js');
setIconNeed(needMet);
const locked = PRIZES.filter((p) => p.need), hide = locked.filter((p) => needHides(p.need));
const fresh = () => { save.data = cleanRecord(null); for (const p of PRIZES) save.data.gacha.got[p.id] = 1; };

test('分け方：かくしキャラの物は、どれも伏せる。見せるのは、キャラを選ぶ画面に出ているキャラの物だけ', () => {
  const secret = PRIZES.filter((p) => HIDDEN_CHARS.some((c) => p.who === c.name || `${p.data.img}`.includes(c.key) || `${p.data.icon}`.startsWith(`${c.id}-`)));
  assert.ok(secret.length >= 14); for (const p of secret) assert.ok(hide.includes(p), p.id);
  for (const p of locked.filter((x) => !hide.includes(x))) assert.ok(CHARACTERS.some((c) => p.who.includes(c.name)), p.id);
  // 書き忘れ・話のID・選べないキャラは、伏せる側
  assert.ok(needHides('s5') && needHides('nashi') && needHides('__proto__')); assert.ok(needHint('s5').length > 0 && !HIDDEN_CHARS.some((c) => needHint('s5').includes(c.name)));
  NEEDS.kensa = { of: HIDDEN_CHARS[0].id, hint: 'x', ok: () => false, fill() {} }; try { assert.ok(needHides('kensa')); NEEDS.kensa.of = CHARACTERS[0].id; assert.ok(!needHides('kensa')); } finally { delete NEEDS.kensa; }
});
test('錠つきの写し：流す物・外のページは、どれにも無い。伏せる物には、名前・絵・id も無い', () => {
  fresh(); const keep = new Map();
  try {
    for (const p of locked) { keep.set(p, p.data); p.data = { ...p.data, youtube: 'https://youtu.be/kensa' }; } // 検査用の作り物（表には書かない）
    for (const p of locked) {
      const v = viewOf(p), text = JSON.stringify(v); assert.ok(v.lock && v.hint && v !== p, p.id); assert.equal(v.r, p.r); assert.equal(v.type, p.type);
      assert.ok(!canPlay(v) && !typeOf(v).play && youtubeOf(v) === '' && !/\.mp4|\.mp3|\.m4a|youtu/.test(text), p.id);
      if (hide.includes(p)) { for (const x of [p.id, p.name, p.who, p.data.img, p.data.url, p.data.icon].filter(Boolean)) assert.ok(!text.includes(x), `${p.id}：${x}`); assert.equal(v.name, '？？？'); } else assert.deepEqual([v.name, v.who, v.data.img], [p.name, p.who, p.data.img]);
    }
  } finally { for (const [p, d] of keep) p.data = d; }
  for (const p of PRIZES.filter((x) => !x.need)) assert.equal(viewOf(p), p);
  for (const k of Object.keys(NEEDS)) needFill(k, save.data); for (const p of PRIZES) assert.equal(viewOf(p), p, p.id);
});
test('だれか1人でも話を終えていれば、どのキャラを選んでいても、錠は外れている', () => {
  fresh(); save.data.char = 'hanabi'; save.data.cleared.s19 = true; save.data.char = 'zannenin'; assert.ok(!save.data.cleared.s19); for (const p of hide) assert.equal(lockOf(p), '', p.id);
});
test('引く：錠つきも、はじめての1回で持ち物になり、もう一度出たら金貨。記録の形は変わらない', () => {
  save.data = cleanRecord(null); const keys = Object.keys(save.data.gacha).sort().join(), seen = new Set(); save.data.gacha.tickets = 6000;
  for (let i = 0; i < 600; i += 1) for (const r of useTickets(10)) { const p = PRIZES.find((x) => x.id === r.id); assert.equal(r.dup, seen.has(r.id)); assert.equal(r.coins > 0, r.dup); seen.add(p.id); }
  assert.ok(locked.every((p) => seen.has(p.id)), `出ない：${locked.filter((p) => !seen.has(p.id)).map((p) => p.id)}`); assert.ok(locked.every((p) => ownedCount(p.id) > 0 && lockOf(p)));
  assert.equal(Object.keys(save.data.gacha).sort().join(), keys); const back = cleanRecord(JSON.parse(JSON.stringify(save.data))); assert.deepEqual(back.gacha.got, save.data.gacha.got); setGachaRng(null);
});
test('ほかの口：アイコンに選べない・コインショップに並ばない・シェアの文に出ない', () => {
  fresh(); const icons = hide.filter((p) => p.type === 'icon'); assert.ok(icons.length > 0);
  for (const p of icons) {
    assert.ok(!ownedIcons().some((i) => `icon-${i.id}` === p.id), p.id); assert.deepEqual(openGoods([{ icon: p.data.icon }]), []); delete save.data.gacha.got[p.id]; assert.equal(givePrize(p.id), false); assert.equal(ownedCount(p.id), 0); save.data.gacha.got[p.id] = 1;
  }
  assert.ok(openPrizes().every((p) => !p.need));
  for (const p of locked) for (const l of [[p], [PRIZES[0], p]]) { const text = JSON.stringify(gachaShareData(l.map((prize) => ({ prize, isNew: true })))); for (const x of [p.id, p.data.img, p.data.icon, 'うーぱ'].filter(Boolean)) assert.ok(!text.includes(x), `${p.id}：${x}`); }
  save.data.cleared.s19 = true; for (const p of icons) { assert.ok(ownedIcons().some((i) => `icon-${i.id}` === p.id)); delete save.data.gacha.got[p.id]; assert.equal(openGoods([{ icon: p.data.icon }]).length, 1); }
});
test('通し：一覧・引いたとき・出るもの・ホーム・条件の札', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/headless-duel.mjs', '--run', 'tools/gacha-lock-play.mjs'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', timeout: 120000 });
  assert.match(stdout, /ok 知らせの出すぎ/);
});
