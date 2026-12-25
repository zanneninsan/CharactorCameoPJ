// ステージのデータを検査する（ゲームを開かない）。
// 使い方（apps/zannenin-action で）:
//   node tools/stage-check.mjs <ファイル.json> [...]   ファイルの中身は、ステージの JSON・共有コード・共有URL のどれか（md の ```json の囲みも読む）
//   node tools/stage-check.mjs --id t1                 ゲームに入っているステージ（s1〜s18・t1〜t3 など）
//   --map     行けた所（+）を、ステージの図に重ねて出す
//   --double  二段跳びありで見る　--no-reach  行き着けるかを見ない　--json  結果を JSON で出す
// 終わりの番号：だめな所（✖）があるか、ゴールまで行けると確かめられなければ 1（二段跳びありなら行けるときは 0）
import fs from 'node:fs';
import { normalizeLevel } from '../src/level.js';
import { decodeShare } from '../src/userlevels.js';
import { checkStage, REACH_NOTES } from '../src/stage-check.js';

const args = process.argv.slice(2), has = (k) => args.includes(k);
const jobs = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--id') {
    const id = args[i += 1];
    const { findStage } = await import('./stage-list.mjs');
    jobs.push([id, async () => findStage(id)]);
  } else if (!args[i].startsWith('--')) jobs.push([args[i], async () => decodeShare(fs.readFileSync(args[i], 'utf8'))]);
}
if (!jobs.length) { console.log('使い方: node tools/stage-check.mjs <ファイル.json> | --id <ステージの番号>'); process.exit(2); }

const MARK = { error: '✖', warn: '△', info: '・', ok: '○' };
let bad = 0;
for (const [name, load] of jobs) {
  let raw;
  try { raw = await load(); } catch (e) { console.log(`\n■ ${name}\n✖ 読めない：${e.message}`); bad += 1; continue; }
  const level = normalizeLevel(raw), t0 = Date.now();
  const res = await checkStage(level, { raw, double: has('--double'), reach: !has('--no-reach'), limitMs: 240000 });
  if (has('--json')) { console.log(JSON.stringify(res)); } else {
    console.log(`\n■ ${name}「${level.name}」 ${level.w}×${level.h}、置いた物 ${level.ents.length}（${((Date.now() - t0) / 1000).toFixed(1)}秒${res.reach ? `、見た状態 ${res.reach.states}` : ''}）`);
    for (const it of res.items) console.log(`${MARK[it.lv]} ${it.x != null ? `(${it.x},${it.y}) ` : ''}${it.text}`);
    if (!res.items.length) console.log('○ 形と置き方に、だめな所は無い');
  }
  if (has('--map') && res.reach) {
    const on = new Set(res.reach.cells), mark = { start: 'S', goal: 'E', checkpoint: 'b', sign: 'i', orb: 'o', plate: 'p', key: 'k', warp: 'w', spring: 's', wind: 'v', mover: 'm', lift: 'm', liftv: 'm', switch: 'x' }, m = level.tiles.map((row, y) => row.map((c, x) => (c === '.' && on.has(`${x},${y}`) ? '+' : c)));
    for (const e of level.ents) if (mark[e.t]) m[e.y][e.x] = mark[e.t];
    console.log(m.map((row, y) => `${String(y).padStart(3)} ${row.join('')}`).join('\n'));
  }
  if (res.items.some((i) => i.lv === 'error') || (res.reach && !res.reach.ok && !res.reachDouble)) bad += 1;
}
if (!has('--json')) console.log(`\n見ている物：${REACH_NOTES.seen.join('／')}\n見ていない物：${REACH_NOTES.unseen.join('／')}\n${REACH_NOTES.sure.join('\n')}`);
process.exitCode = bad ? 1 : 0;
