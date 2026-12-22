// ステージのデータの点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-levels.mjs
// 見るもの：
//   ものがたりの全話 …… ゴールまで足場がつながるか、金の印が3つ置かれて、どれも行ける床の上にあるか
//   日替わり・気まぐれの道 …… 種を300個ためして、どれもゴールまでつながるか
//   ルナティックの増援 …… ものがたりの全話・ボス連戦で、足した敵が壁・トゲ・ほかの配置物に重ならず、スタートの近くにも無いか。
//                         足したあとも、敵を4割倒せば S に届くか（2026-12-22）
//   図鑑 …… 載せる敵すべてに説明があるか、ものがたりに出ない敵はどれか
//   ランク …… ものがたりの全話・ボス連戦・きょうの日替わりの道で、連撃が0でも「傷なし・やられなし・めやすの時間内・置かれた敵をすべて倒す」なら S になるか
//              （連撃だけで決めていたころ、敵の並びと育ち方によって S に届かない話があった。2026-12-21）
// 「つながる」は src/seals.js の reachable（跳べる高さ・幅のめやす）での計算。実際に遊んでの確認の代わりにはならない。
import { STAGES, stageLevel, randomLevel, dailyLevel, rushLevel } from '../src/levels.js';
import { reachable, sealSpots, SEALS_PER_STAGE } from '../src/seals.js';
import { DEX, DEX_NOTE, dexStagesOf, rankOf, parTime, foeCount } from '../src/records.js';
import { normalizeLevel, ENT_DEFS, tileAt } from '../src/level.js';
import { reinforce } from '../src/lunatic.js';

const T = 64;
const bad = [];
// ゴール（ents の goal）の足もと（下3マスまで）に、行ける床があるか。src/levels.js の goalReachable と同じ見方。
function goalOk(level) {
  const goal = level.ents.find((e) => e.t === 'goal');
  if (!goal) return false;
  const r = reachable(level);
  for (let dy = 1; dy <= 3; dy += 1) if (r.has((goal.y + dy) * level.w + goal.x)) return true;
  return false;
}

for (const s of STAGES) {
  const lv = stageLevel(s.id);
  if (!goalOk(lv)) bad.push(`${s.id}: ゴールまでつながらない`);
  const spots = sealSpots(lv), r = reachable(lv);
  if (spots.length !== SEALS_PER_STAGE) bad.push(`${s.id}: 金の印が ${spots.length} 個`);
  for (const p of spots) {
    // 印の真下に、行ける床があるか
    const tx = Math.floor(p.x / T);
    let ok = false;
    for (let ty = Math.floor(p.y / T); ty < lv.h; ty += 1) if (r.has(ty * lv.w + tx)) { ok = true; break; }
    if (!ok) bad.push(`${s.id}: 金の印（${tx}列）の下に、行ける床が無い`);
  }
}

let widths = 0;
const N = 300;
for (let i = 0; i < N; i += 1) {
  const seed = 1000 + i * 7919;
  const lv = randomLevel(seed);
  widths += lv.w;
  if (!goalOk(lv)) bad.push(`気まぐれの道（種 ${seed}）: ゴールまでつながらない`);
}
if (!goalOk(dailyLevel())) bad.push('きょうの日替わりの道: ゴールまでつながらない');

// ランク：連撃に頼らなくても S に届くか（育ち方や敵の並びで、連撃が伸びない話があるため）。
// 置かれた敵を4割倒した所で S に届くことも見る（速く抜ける遊び方でも、全滅までは求めない、というめやす）。
const ENT_BOSS = (t) => t.startsWith('boss');
function rankReach(id, lv) {
  const foes = foeCount(lv), bosses = lv.ents.filter((e) => ENT_BOSS(e.t)).length;
  const base = { dmg: 0, deaths: 0, maxCombo: 0, time: parTime(lv, bosses), par: parTime(lv, bosses), foes };
  const all = rankOf({ ...base, foeKills: foes }, 100);
  if (all.rank !== 'S' || all.score !== 100) bad.push(`${id}: 敵をすべて倒しても満点にならない（${all.score} 点）`);
  const some = rankOf({ ...base, foeKills: Math.ceil(foes * 0.4) }, 100);
  if (some.rank !== 'S') bad.push(`${id}: 敵を4割倒しても S にならない（${some.score} 点）`);
  if (foes > 0 && rankOf({ ...base, foeKills: 0 }, 100).rank === 'S') bad.push(`${id}: 敵を1体も倒さず、連撃も無いのに S になる`);
}
for (const s of STAGES) rankReach(s.id, stageLevel(s.id));
rankReach('rush', rushLevel());
rankReach('daily', dailyLevel());

// ---- ルナティックの増援（src/lunatic.js）----
let lunaAdded = 0;
function lunaCheck(id, raw) {
  const lv = normalizeLevel(raw);
  const before = lv.ents.length;
  const n = reinforce(lv);
  lunaAdded += n;
  const start = lv.ents.find((e) => e.t === 'start');
  const boxOf = (e) => { const d = ENT_DEFS[e.t]; return { x0: e.x, x1: e.x + d.w - 1, y0: e.y - d.h + 1, y1: e.y }; };
  lv.ents.slice(before).forEach((e) => {
    const d = ENT_DEFS[e.t], b = boxOf(e);
    for (let x = b.x0; x <= b.x1; x += 1) for (let y = b.y0; y <= b.y1; y += 1) if (tileAt(lv, x, y) !== '.') bad.push(`${id}: 増援の ${e.t}（${e.x}列）が、壁やトゲに重なる`);
    if (start && Math.abs(e.x - start.x) < 10) bad.push(`${id}: 増援の ${e.t}（${e.x}列）が、スタートに近すぎる`);
    if (lv.ents.some((o) => o !== e && ENT_DEFS[o.t] && (() => { const c = boxOf(o); return b.x0 <= c.x1 && b.x1 >= c.x0 && b.y0 <= c.y1 && b.y1 >= c.y0; })())) bad.push(`${id}: 増援の ${e.t}（${e.x}列）が、ほかの配置物に重なる`);
    if (d.group !== 'enemy' || e.t.startsWith('boss') || e.t.startsWith('big')) bad.push(`${id}: 増援に ${e.t} が入っている`);
  });
  const small = raw.ents.filter((e) => ENT_DEFS[e.t] && ENT_DEFS[e.t].group === 'enemy' && !e.t.startsWith('boss') && !e.t.startsWith('big')).length;
  if (small >= 6 && n < Math.floor(small / 4)) bad.push(`${id}: 増援が ${n} 体しか足せない（小さい敵は ${small} 体）`);
  rankReach(`${id}（ルナティック）`, lv);
}
for (const s of STAGES) lunaCheck(s.id, stageLevel(s.id));
lunaCheck('rush', rushLevel());
lunaCheck('daily', dailyLevel());

const noNote = DEX.filter((e) => !DEX_NOTE[e.id]).map((e) => e.id);
if (noNote.length) bad.push(`図鑑の説明が無い: ${noNote.join(', ')}`);
const noStage = DEX.filter((e) => !dexStagesOf(e.id).length).map((e) => e.id);

console.log(`ものがたり ${STAGES.length} 話、気まぐれの道 ${N} 個（横幅の平均 ${Math.round(widths / N)} 列）、図鑑 ${DEX.length} 種を見た。ルナティックの増援は、合わせて ${lunaAdded} 体。`);
if (noStage.length) console.log(`ものがたりに出ない敵: ${noStage.join(', ')}`);
if (bad.length) { console.log(`だめな所 ${bad.length} 件:`); for (const b of bad) console.log(`  ${b}`); process.exit(1); }
console.log('だめな所は無い。');
