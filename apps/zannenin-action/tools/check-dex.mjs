// 図鑑の「相手役」の点検（ブラウザなしで動く）。2026-12-25 追加。
// 使い方: node apps/zannenin-action/tools/check-dex.mjs
// 見るもの：
//   表（src/dex-rivals.js）…… 1対1で戦う相手（ENEMY_DEFS の rival）が全員載っているか、名前が戦いの表示と同じか、
//                              文の長さ（札に収まるか）、絵のファイル、会う前の手がかりに名前が入っていないか、リンクの行き先
//   段階と記録 …… まだ → 会った → 勝った、古い記録（勝った印だけの記録）から起こした形、おかしな値、デバッグの書きかえ
//   ほかの数え方 …… 称号「海のいきもの通」・達成率・図鑑の数に、相手役が入っていないか
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { RIVALS, rivalStage, metCount, meetRival, setRivals, isRival, rivalArt, rivalLink } = await import('../src/dex-rivals.js');
const { ENEMY_DEFS } = await import('../src/enemies.js');
const { DEX, dexCount, completion, MEDALS } = await import('../src/records.js');
const { STAGES } = await import('../src/levels.js');
const { save } = await import('../src/save.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bad = []; let count = 0;
const ok = (m, c) => { count += 1; if (!c) bad.push(m); };
const len = (s) => [...s].length;

// 表
const foes = Object.keys(ENEMY_DEFS).filter((k) => ENEMY_DEFS[k].rival);
for (const k of foes) ok(`${k}（${ENEMY_DEFS[k].title}）が、図鑑の相手役に無い（src/dex-rivals.js に足す）`, isRival(k));
ok('相手役の id が重なっている', new Set(RIVALS.map((r) => r.id)).size === RIVALS.length);
for (const r of RIVALS) {
  const at = `相手役 ${r.id}`;
  ok(`${at}：敵の表に無い`, foes.includes(r.id));
  ok(`${at}：名前が、戦いの表示（${ENEMY_DEFS[r.id]?.title}）とちがう`, r.name === ENEMY_DEFS[r.id]?.title);
  ok(`${at}：海のいきものの側にも載っている`, !DEX.some((e) => e.id === r.id));
  for (const [k, max] of [['where', 17], ['hint', 34], ['act', 34], ['tip', 34], ['word', 17]]) ok(`${at}：${k} が無いか、長い（${len(r[k] || '')} 字。${max} 字まで）`, r[k] && len(r[k]) <= max);
  ok(`${at}：会う前の手がかりに、名前が入っている`, !r.hint.includes(r.name));
  ok(`${at}：絵が無い（${rivalArt(r).url}。python tools/make-dex-art.py）`, fs.existsSync(path.join(root, rivalArt(r).url)));
  ok(`${at}：face が 0〜1 でない`, r.face >= 0 && r.face <= 1);
  ok(`${at}：won が無い`, !!(r.won && (r.won.best || STAGES.some((s) => s.id === r.won.cleared))));
  ok(`${at}：リンクが、公式サイトのキャラページでない`, !rivalLink(r) || /^https:\/\/zanneninsan\.github\.io\/CharactorCameoPJ\/[a-z0-9-]+\/$/.test(rivalLink(r).url));
  ok(`${at}：リンクは、ここでなく src/credits.js に書く`, !('link' in r));
}
const drawn = new Set(RIVALS.map((r) => `${r.art}.jpg`));
for (const f of fs.readdirSync(path.join(root, 'assets/ui/dex'))) ok(`使っていない絵：assets/ui/dex/${f}`, drawn.has(f));

// 段階と記録（保存した文字を置いて、起動のときと同じ読み方をする）
const KEY = 'zanact.save.v1';
const load = (o) => { mem.set(KEY, JSON.stringify(o)); save.load(); return save.data; };
const stages = (d) => RIVALS.map((r) => rivalStage(r.id, d)).join('');
const none = '0'.repeat(RIVALS.length), one = '1'.repeat(RIVALS.length), two = '2'.repeat(RIVALS.length);
ok('新しい記録で、もう載っている', stages(load({ lv: 1 })) === none && metCount(save.data) === 0);
const wins = { best: { special1: { time: 90 }, special2: { time: 90 } }, cleared: { s19: true } };
ok('古い記録で、勝った相手が載らない', stages(load({ lv: 30, ...wins })) === two);
ok('勝った印から起こした数が、1 でない', RIVALS.every((r) => save.data.dex[r.id] === 1));
for (const r of RIVALS) {
  const d = load({ lv: 30, best: r.won.best ? { [r.won.best]: { time: 90 } } : {}, cleared: r.won.cleared ? { [r.won.cleared]: true } : {} });
  ok(`${r.name}だけに勝った古い記録で、ほかの相手まで載る（または、載らない）`, RIVALS.every((x) => rivalStage(x.id, d) === (x === r ? 2 : 0)));
}
ok('第十八話までの古い記録で、最後の相手が載る', rivalStage('boss7', load({ lv: 30, cleared: { s1: true, s18: true } })) === 0);
// 会った印
load({ lv: 1 });
ok('はじめて会ったのに、印が付かない', meetRival('boss5', save.data) === true && rivalStage('boss5', save.data) === 1);
ok('2度めも「はじめて」になる', meetRival('boss5', save.data) === false);
ok('ふつうの敵・ボスに、会った印が付く', !meetRival('slime', save.data) && !meetRival('boss', save.data) && Object.keys(save.data.met).length === 1);
save.store(); save.load();
ok('会った印が、保存と読み直しで残らない', rivalStage('boss5', save.data) === 1 && metCount(save.data) === 1);
ok('消した印が、勝った記録から、また起きる', (() => { load({ lv: 30, ...wins }); setRivals(0, save.data); save.store(); save.load(); return stages(save.data) === none; })());
for (const v of ['x', 1, null, []]) ok(`met が ${JSON.stringify(v)} の記録を読めない`, stages(load({ lv: 1, met: v })) === none);
ok('met の値は true だけを受ける', stages(load({ lv: 1, met: { boss5: 1, boss6: 'yes', boss7: true } })) === '001');
setRivals(1, save.data); ok('デバッグ：会ったことにする', stages(save.data) === one);
setRivals(2, save.data); ok('デバッグ：勝ったことにする', stages(save.data) === two);

// ほかの数え方は、相手役で変わらない
load({ lv: 1 });
const c0 = completion(), n0 = dexCount(), all = MEDALS.find((m) => m.id === 'dexAll');
setRivals(2, save.data);
ok('相手役が、図鑑の数・達成率に入っている', dexCount() === n0 && completion().got === c0.got && completion().all === c0.all && n0 === 0);
for (const e of DEX) save.data.dex[e.id] = 1;
setRivals(0, save.data);
ok('いきものを全部倒しても、相手役がまだだと「海のいきもの通」が取れない', all.test(save.data) === true);

if (bad.length) { console.log(`図鑑の相手役：${count} 項目のうち ${bad.length} 項目がだめ。`); for (const b of bad) console.log(`  - ${b}`); process.exit(1); }
console.log(`図鑑の相手役：${RIVALS.length}人、${count} 項目を見た。だめな所は無い。`);
