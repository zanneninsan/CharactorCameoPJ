// ステージのデータの点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-levels.mjs
// 見るもの：
//   ものがたりの全話 …… ゴールまで足場がつながるか、金の印が3つ置かれて、どれも行ける床の上にあるか
//   日替わり・気まぐれの道 …… 種を300個ためして、どれもゴールまでつながるか
//   図鑑 …… 載せる敵すべてに説明があるか、ものがたりに出ない敵はどれか
// 「つながる」は src/seals.js の reachable（跳べる高さ・幅のめやす）での計算。実際に遊んでの確認の代わりにはならない。
import { STAGES, stageLevel, randomLevel, dailyLevel } from '../src/levels.js';
import { reachable, sealSpots, SEALS_PER_STAGE } from '../src/seals.js';
import { DEX, DEX_NOTE, dexStagesOf } from '../src/records.js';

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

const noNote = DEX.filter((e) => !DEX_NOTE[e.id]).map((e) => e.id);
if (noNote.length) bad.push(`図鑑の説明が無い: ${noNote.join(', ')}`);
const noStage = DEX.filter((e) => !dexStagesOf(e.id).length).map((e) => e.id);

console.log(`ものがたり ${STAGES.length} 話、気まぐれの道 ${N} 個（横幅の平均 ${Math.round(widths / N)} 列）、図鑑 ${DEX.length} 種を見た。`);
if (noStage.length) console.log(`ものがたりに出ない敵: ${noStage.join(', ')}`);
if (bad.length) { console.log(`だめな所 ${bad.length} 件:`); for (const b of bad) console.log(`  ${b}`); process.exit(1); }
console.log('だめな所は無い。');
