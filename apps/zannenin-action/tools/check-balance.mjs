// 受ける傷の重さの点検。話ごと・難しさごとに、「標準の一撃を何発受けるとやられるか」を表にして、決めた範囲に入っているかを見る。
// 使い方: node tools/check-balance.mjs         （表を出して、範囲を確かめる）
//
// 見るもの（数字は src/save.js の DIFFS と src/balance.js。どれも仮）：
//   - ひととおり遊んで着くレベル（その話までの敵をすべて1回ずつ倒した経験値）で、強化を買っていない自機。
//   - 育ちきった自機（レベル50、体力の強化5回）。
//   - 敵の体力（倒すのに要る手数）。「レベル1の自機が、ふつうの敵を倒す手数」を1として、着くレベルと、育ちきった自機（レベル50、攻撃力の強化5回）で比べる。
// 0.4.2 までは、育つほど1発が軽くなり、「むずかしい」でも一度もやられなかった（2026-12-22 の報告）。同じ形へ戻っていないかを、ここで見る。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { STAGES, stageLevel, stagePower, stageTough } = await import('../src/levels.js');
const { CHAPTER2 } = await import('../src/chapter2.js'); // 第一章のつづきから、同じ育ち方で見る
const { DIFFS } = await import('../src/save.js');
const { hitDamage, foeHp, STD_HIT } = await import('../src/balance.js');

// 敵の経験値と、いちばん重い攻撃（enemies.js から読む。DEFS は外へ出していないので、字面で拾う）
const src = fs.readFileSync(path.join(root, 'src/enemies.js'), 'utf8');
const EXP = {};
for (const m of src.matchAll(/^\s+(\w+): \{[^\n]*?hp: \d+, contact: \d+, exp: (\d+)/gm)) EXP[m[1]] = Number(m[2]);
let maxHit = 0;
for (const m of src.matchAll(/hitPlayer\([^\n]*?\}, (\d+), /g)) maxHit = Math.max(maxHit, Number(m[1]));
for (const m of src.matchAll(/dmg: (\d+)/g)) maxHit = Math.max(maxHit, Number(m[1]));
// 第一章のラスボス（うーぱ）の傷は、boss-upa.js の表にある
for (const m of fs.readFileSync(path.join(root, 'src/boss-upa.js'), 'utf8').match(/UPA_DMG = \{([^}]*)\}/)[1].matchAll(/: (\d+)/g)) maxHit = Math.max(maxHit, Number(m[1]));

const hpAt = (lv, hpUp = 0) => 100 + (lv - 1) * 12 + hpUp * 20; // save.js の maxHp と同じ式
const expNext = (lv) => 50 + lv * 40;
const atkAt = (lv, atkUp = 0) => 1 + (lv - 1) * 0.08 + atkUp * 0.15; // save.js の atk と同じ式

const bad = [];
const rows = [];
const foeRows = [];
let lv = 1, exp = 0;
[...STAGES, ...CHAPTER2].forEach((s, i) => {
  const level = stageLevel(s.id);
  const tough = stageTough(s.id), power = stagePower(s.id);
  const lvIn = lv; // この話に入るときのレベル
  for (const e of level.ents) if (EXP[e.t] != null) exp += Math.round(EXP[e.t] * tough);
  while (exp >= expNext(lv) && lv < 50) { exp -= expNext(lv); lv += 1; }
  const row = { id: s.id, lv: lvIn, power: (power * tough).toFixed(2) };
  let prev = Infinity, prevMax = Infinity;
  for (const d of DIFFS) {
    const hp = hpAt(lvIn), hpMax = hpAt(50, 5);
    const one = hitDamage(STD_HIT, { diff: d, power, tough, maxHp: hp });
    const oneMax = hitDamage(STD_HIT, { diff: d, power, tough, maxHp: hpMax });
    const hits = hp / one, hitsMax = hpMax / oneMax;
    row[d.id] = `${hits.toFixed(1)} / ${hitsMax.toFixed(1)}`;
    // 難しさが上がるほど、少ない発数でやられる
    if (!(hits < prev)) bad.push(`${s.id} ${d.id}：着くレベルで、下の難しさより軽い（${hits.toFixed(1)} 発）`);
    if (!(hitsMax <= prevMax)) bad.push(`${s.id} ${d.id}：育ちきった自機で、下の難しさより軽い（${hitsMax.toFixed(1)} 発）`);
    prev = hits; prevMax = hitsMax;
    // 決めた範囲（着くレベル・強化なし）
    const RANGE = { easy: [8, 99], normal: [4.5, 9], hard: [3, 6.5], lunatic: [2.2, 4.5] }[d.id];
    if (RANGE && (hits < RANGE[0] || hits > RANGE[1])) bad.push(`${s.id} ${d.id}：着くレベルで ${hits.toFixed(1)} 発（決めた範囲 ${RANGE[0]}〜${RANGE[1]}）`);
    // 下限：育ちきっても、標準の一撃が体力の floor 割を下回らない（＝ 1/floor 発より多くは耐えない）
    if (d.floor > 0 && hitsMax > 1 / d.floor + 0.2) bad.push(`${s.id} ${d.id}：育ちきった自機が ${hitsMax.toFixed(1)} 発も耐える（下限 ${(1 / d.floor).toFixed(1)} 発）`);
    // いちばん重い攻撃でも、満タンから1発ではやられない
    const big = hitDamage(maxHit, { diff: d, power, tough, maxHp: hp });
    if (big >= hp) bad.push(`${s.id} ${d.id}：いちばん重い攻撃（${maxHit}）1発で、満タンからやられる（傷 ${big}、体力 ${hp}）`);
    // 穴に落ちた傷も、満タンから1回ではやられない
    const pit = hitDamage(20, { diff: d, power, tough, maxHp: hp, hazard: true });
    if (pit >= hp) bad.push(`${s.id} ${d.id}：穴に1回落ちただけで、満タンからやられる（傷 ${pit}、体力 ${hp}）`);
  }
  rows.push(row);
  // 敵の体力：倒すのに要る手数の比（レベル1・ふつう＝1）
  const frow = { id: s.id, lv: lvIn };
  let fprev = 0, fprevMax = 0;
  for (const d of DIFFS) {
    const a = atkAt(lvIn), aMax = atkAt(50, 5);
    const k = foeHp(1000, { diff: d, tough, atk: a }) / (1000 * a), kMax = foeHp(1000, { diff: d, tough, atk: aMax }) / (1000 * aMax);
    frow[d.id] = `${k.toFixed(2)} / ${kMax.toFixed(2)}`;
    if (!(k >= fprev - 1e-9)) bad.push(`${s.id} ${d.id}：着くレベルで、下の難しさより敵が早く倒れる（手数の比 ${k.toFixed(2)}）`);
    if (!(kMax >= fprevMax - 1e-9)) bad.push(`${s.id} ${d.id}：育ちきった自機で、下の難しさより敵が早く倒れる（手数の比 ${kMax.toFixed(2)}）`);
    fprev = k; fprevMax = kMax;
    // 下限：育ちきっても、手数の比が foe を下回らない
    if (d.foe > 0 && kMax < d.foe - 0.01) bad.push(`${s.id} ${d.id}：育ちきった自機だと、敵が早く倒れすぎる（手数の比 ${kMax.toFixed(2)}、下限 ${d.foe}）`);
    // 着くレベルでは、下限が敵をレベル1のころより硬くしない（下限が効きすぎていないか）
    if (k > Math.max(1.05, (d.hp || 1) * tough + 0.01)) bad.push(`${s.id} ${d.id}：着くレベルで、敵が硬すぎる（手数の比 ${k.toFixed(2)}）`);
  }
  foeRows.push(frow);
  void i;
});

console.log(`標準の一撃（傷 ${STD_HIT}）を何発でやられるか。「着くレベル・強化なし / レベル50・体力の強化5回」。いちばん重い攻撃は ${maxHit}。`);
console.log(['話', 'Lv', '攻め', ...DIFFS.map((d) => d.name)].join('\t'));
for (const r of rows) console.log([r.id, r.lv, r.power, ...DIFFS.map((d) => r[d.id])].join('\t'));
console.log(`残機：${DIFFS.map((d) => `${d.name} ${d.lives}`).join('、')}`);
console.log('\n敵を倒すのに要る手数の比（レベル1の自機が、ふつうの敵を倒す手数＝1）。「着くレベル・強化なし / レベル50・攻撃力の強化5回」。');
console.log(['話', 'Lv', ...DIFFS.map((d) => d.name)].join('\t'));
for (const r of foeRows) console.log([r.id, r.lv, ...DIFFS.map((d) => r[d.id])].join('\t'));
if (bad.length) { console.log(`\nだめな所 ${bad.length} 件`); for (const b of bad) console.log(' - ' + b); process.exit(1); }
console.log('\nだめな所は無い。');
