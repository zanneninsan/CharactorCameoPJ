// ステージのデータの点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-levels.mjs
// 見るもの：
//   ものがたりの全話 …… ゴールまで足場がつながるか、金の印が3つ置かれて、どれも行ける床の上にあるか
//   坂と高低差（src/relief.js）…… 幅は付ける前の115%まで、高さは20マスまで、第一〜三話は緩い坂だけ、ボスの部屋（ボスから右）は平ら、敵・ボス・からくりの顔ぶれと並びは付ける前と同じか
//   日替わり・気まぐれの道 …… 種を300個ためして、どれもゴールまでつながるか
//   ルナティックの増援 …… ものがたりの全話・ボス連戦で、足した敵が壁・トゲ・ほかの配置物に重ならず、スタートの近くにも無いか。
//                         足したあとも、敵を4割倒せば S に届くか（2026-12-22）
//   第二章（src/chapter2.js）…… ランクと増援だけ。ゴールまでと金の印は、からくりが要るので tools/stage-check.mjs・stage-play.mjs・seal-play.mjs が見る
//   図鑑 …… 載せる敵すべてに説明があるか、ものがたりに出ない敵はどれか
//   ランク …… ものがたりの全話・ボス連戦・きょうの日替わりの道で、連撃が0でも「傷なし・やられなし・めやすの時間内・置かれた敵をすべて倒す」なら S になるか
//              （連撃だけで決めていたころ、敵の並びと育ち方によって S に届かない話があった。2026-12-21）
// 「つながる」は src/seals.js の reachable（跳べる高さ・幅のめやす）での計算。実際に遊んでの確認の代わりにはならない。
import { STAGES, stageLevel, randomLevel, dailyLevel, rushLevel, specialLevel, SPECIAL_PAR, special2Level, SPECIAL2_PAR, stagePar } from '../src/levels.js';
import { CHAPTER2 } from '../src/chapter2.js';
import { reachable, sealSpots, SEALS_PER_STAGE } from '../src/seals.js';
import { DEX, DEX_NOTE, dexStagesOf, rankOf, parTime, foeCount } from '../src/records.js';
import { normalizeLevel, ENT_DEFS, tileAt } from '../src/level.js';
import { reinforce } from '../src/lunatic.js';
import { SLOPES } from '../src/stage-parts.js';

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

// ゴールの無い話（第十九話。ボスを倒すと終わる）：ボスの足もとまで行けるか（下の「1対1」の点検で、くわしく見る）
for (const s of STAGES) {
  const lv = stageLevel(s.id);
  const byBoss = !lv.ents.some((e) => e.t === 'goal') && lv.ents.some((e) => e.t.startsWith('boss'));
  if (byBoss && s.id !== STAGES[STAGES.length - 1].id) bad.push(`${s.id}: ゴールが無い（ボスを倒して終わる話は、最後の話だけ）`);
  if (!byBoss && !goalOk(lv)) bad.push(`${s.id}: ゴールまでつながらない`);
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

// ---- 坂と高低差（src/relief.js）：付ける前（s.flat）と比べる ----
STAGES.forEach((s, i) => {
  const a = s.flat(), b = s.make(), list = (lv) => lv.ents.filter((e) => e.t !== 'sign' && e.t !== 'coin').sort((p, q) => p.x - q.x).map((e) => e.t), chars = b.tiles.map((r) => [...r].join('')).join('');
  if (b.w > a.w * 1.15 + 1e-9) bad.push(`${s.id}: 幅が、もとの ${(b.w / a.w * 100).toFixed(1)}%（115% まで）`);
  if (b.h > 20) bad.push(`${s.id}: 高さが ${b.h} マス（20 まで）`);
  if (!/[JL1234]/.test(chars)) bad.push(`${s.id}: 坂が無い`);
  if (i < 3 && /[JL]/.test(chars)) bad.push(`${s.id}: きつい坂がある（第四話から）`);
  if (list(a).sort().join() !== list(b).sort().join()) bad.push(`${s.id}: 敵・からくりの顔ぶれが、付ける前とちがう`);
  // ボスの足もとの左右5マスは平ら（坂の文字が無く、床の高さが同じ）
  for (const e of b.ents.filter((q) => q.t.startsWith('boss'))) for (let x = Math.max(0, e.x - 5); x <= Math.min(b.w - 1, e.x + 5); x += 1) for (let y = 0; y < b.h; y += 1) if (SLOPES[tileAt(b, x, y)]) bad.push(`${s.id}: ボスの近く（${x}列）に坂がある`);
});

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
function rankReach(id, lv, par = 0) {
  const foes = foeCount(lv), bosses = lv.ents.filter((e) => ENT_BOSS(e.t)).length;
  const base = { dmg: 0, deaths: 0, maxCombo: 0, time: par || parTime(lv, bosses), par: par || parTime(lv, bosses), foes };
  const all = rankOf({ ...base, foeKills: foes }, 100);
  if (all.rank !== 'S' || all.score !== 100) bad.push(`${id}: 敵をすべて倒しても満点にならない（${all.score} 点）`);
  const some = rankOf({ ...base, foeKills: Math.ceil(foes * 0.4) }, 100);
  if (some.rank !== 'S') bad.push(`${id}: 敵を4割倒しても S にならない（${some.score} 点）`);
  if (foes > 0 && rankOf({ ...base, foeKills: 0 }, 100).rank === 'S') bad.push(`${id}: 敵を1体も倒さず、連撃も無いのに S になる`);
}
for (const s of [...STAGES, ...CHAPTER2]) rankReach(s.id, stageLevel(s.id), stagePar(s.id));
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
for (const s of [...STAGES, ...CHAPTER2]) lunaCheck(s.id, stageLevel(s.id));
lunaCheck('rush', rushLevel());
lunaCheck('daily', dailyLevel());

// ---- スペシャルステージ（ライバルとの1対1）----
// 相手が1人だけ置かれ、ゴールは無い（倒すと終わる）。中間の鐘があり、右端は壁で閉じている。ルナティックでも敵は増やさない。
// 対バン（エリセ・ヴーガ）と、対戦（夜桜はなび）の2つ。
// 第十九話（第一章のラスボス。うーぱ）も同じ作り。ただし、手前の道に小さい敵がいる（mob：その種類）。
for (const [name, make, par, foe, mob = []] of [['スペシャル（対バン）', specialLevel, SPECIAL_PAR, 'boss5'], ['スペシャル（対戦）', special2Level, SPECIAL2_PAR, 'boss6'], ['第十九話（ラスボス）', () => stageLevel('s19'), stagePar('s19'), 'boss7', ['slime']]]) {
  const raw = make(), lv = normalizeLevel(raw);
  const of = (t) => lv.ents.filter((e) => e.t === t);
  const foes = lv.ents.filter((e) => ENT_DEFS[e.t] && ENT_DEFS[e.t].group === 'enemy' && !mob.includes(e.t));
  if (foes.length !== 1 || foes[0].t !== foe) bad.push(`${name}: 敵の配置が、相手1人だけになっていない（${foes.map((e) => e.t).join(', ')}）`);
  if (of('goal').length) bad.push(`${name}: ゴールが置かれている（相手を倒すと終わる作り）`);
  if (of('start').length !== 1) bad.push(`${name}: スタートが1つではない`);
  if (!of('checkpoint').length) bad.push(`${name}: 中間の鐘が無い`);
  // 立て札は2行まで（3行だと、吹き出しが左上の体力・残機の表示に重なる）。吹き出しは幅 420（20px の字）で折り返すので、
  // 1行の幅を、全角 20・半角 11 のめやすで数える（src/play/draw-props.js の drawSignBubble と wrap）。
  for (const s of of('sign')) {
    for (const text of [s.text, s.textMouse].filter(Boolean)) {
      const rows = text.split('\n');
      const wide = rows.filter((l) => [...l].reduce((a, ch) => a + (ch.charCodeAt(0) < 0x80 ? 11 : 20), 0) > 410);
      if (rows.length > 2) bad.push(`${name}: 立て札が ${rows.length} 行ある（2行まで）「${rows[0]}」`);
      for (const l of wide) bad.push(`${name}: 立て札の1行が長くて折り返す「${l}」`);
    }
  }
  const boss = foes[0], start = of('start')[0];
  if (boss && start) {
    // 相手の足もとの床（左右3列まで）に、スタートから行ける所があること
    // （reachable は「上が3マス空いた床」だけを数えるめやすなので、足場の真下に立つ相手は、となりの列で見る）
    const r = reachable(lv);
    let ok = false;
    for (let dx = -3; dx <= 3; dx += 1) if (r.has((boss.y + 1) * lv.w + boss.x + dx)) ok = true;
    if (!ok) bad.push(`${name}: 相手の所まで歩いて行けない`);
  }
  // 右端：床から上へ8マスぶんは、壁でふさがっていること（跳んでも越えられない高さ）
  let open = false;
  for (let y = boss ? boss.y - 7 : 0; boss && y <= boss.y; y += 1) if (tileAt(lv, lv.w - 1, y) === '.' || tileAt(lv, lv.w - 2, y) === '.') open = true;
  if (open) bad.push(`${name}: 右端が壁で閉じていない`);
  const lu = normalizeLevel(raw);
  const more = reinforce(lu);
  if (more !== 0 && !mob.length) bad.push(`${name}: ルナティックで敵が増える`);
  // 手前の道の敵は、相手の動ける範囲（置いた所から左へ20マス）には、はじめから居ないこと（増援も）
  if (mob.length && boss && lu.ents.some((e) => mob.includes(e.t) && e.x > boss.x - 22)) bad.push(`${name}: 広間に、小さい敵が置かれている`);
  const top = rankOf({ dmg: 0, deaths: 0, maxCombo: 0, time: par, par, foes: 1, foeKills: 1 }, 100);
  if (top.rank !== 'S') bad.push(`${name}: 無傷・めやすの時間で勝っても S にならない（${top.score} 点）`);
}

const noNote = DEX.filter((e) => !DEX_NOTE[e.id]).map((e) => e.id);
if (noNote.length) bad.push(`図鑑の説明が無い: ${noNote.join(', ')}`);
const noStage = DEX.filter((e) => !dexStagesOf(e.id).length).map((e) => e.id);

console.log(`ものがたり ${STAGES.length} 話と、第二章 ${CHAPTER2.length} 話、気まぐれの道 ${N} 個（横幅の平均 ${Math.round(widths / N)} 列）、図鑑 ${DEX.length} 種を見た。ルナティックの増援は、合わせて ${lunaAdded} 体。`);
if (noStage.length) console.log(`ものがたりに出ない敵: ${noStage.join(', ')}`);
if (bad.length) { console.log(`だめな所 ${bad.length} 件:`); for (const b of bad) console.log(`  ${b}`); process.exit(1); }
console.log('だめな所は無い。');
