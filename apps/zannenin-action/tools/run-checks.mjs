// 検査（*.test.mjs）と点検（check-*.mjs）を、1本ずつ順に回して、結果と時間を表で出す。途中で失敗しても、最後まで回す。
// 使い方（apps/zannenin-action で）：
//   node tools/run-checks.mjs                 全部
//   node tools/run-checks.mjs --group save    遊ぶ人の記録（セーブ）を守る物だけ（PR の時点で GitHub が回す物）
//   node tools/run-checks.mjs --only home,credits   名前にこの字を含む物だけ
//   … --retry   失敗した物を、終わりにもう1回だけ回す（2回とも落ちたら失敗。1回目の失敗も表に残す）
//   … --list    回さずに、名前だけ出す
//   … --out 結果.json    結果をファイルにも書く（公開のあとの見回りが、Issue を作るのに読む。tools/patrol-issue.mjs）
// 1つでも失敗したら、終わりの番号が 1。どれが何を守っているかは docs/testing.md の表。
// 新しい検査は、tools/ に *.test.mjs か check-*.mjs の名前で置けば、ここへ書かなくても回る。
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(TOOLS, '..');

// 遊ぶ人の記録に関わる物。合わせて1分以内に保つ（PR のたびに回るため）。
export const SAVE_GROUP = ['check-save.mjs', 'check-exp.mjs', 'shop.test.mjs', 'coin-shop.test.mjs', 'old-saves.test.mjs', 'cloud.test.mjs', 'cloud-enter.test.mjs', 'cloud-stages.test.mjs', 'rank.test.mjs', 'barred.test.mjs', 'profile.test.mjs', 'debug.test.mjs', 'quit.test.mjs', 'home.test.mjs', 'playtime.test.mjs', 'chapters.test.mjs', 'check-dex.mjs', 'check-gacha.mjs', 'check-tutorial.mjs', 'userlevels.test.mjs'];
// まとめて回す物から外す物と、その理由（同じ物で通ったり落ちたりする物など）。外したら docs/testing.md の表にも書く。
export const SKIP = {};
const LIMIT = 5 * 60 * 1000; // 1本の上限。超えたら止めて、失敗にする

export function listChecks({ group = '', only = '' } = {}) {
  const all = fs.readdirSync(TOOLS).filter((n) => /^check-.*\.mjs$|\.test\.mjs$/.test(n) && !SKIP[n]).sort();
  const words = only.split(',').filter(Boolean);
  return all.filter((n) => (group !== 'save' || SAVE_GROUP.includes(n)) && (!words.length || words.some((w) => n.includes(w))));
}

// 失敗した検査の長い記録から、人が読む所だけを抜く。
export function gist(text, max = 1800) {
  const lines = String(text).replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).filter((l) => l.trim());
  const at = lines.findIndex((l) => l.includes('failing tests:')); // node --test は、終わりに失敗だけをまとめて出す
  const pick = at >= 0 ? lines.slice(at + 1) : lines.slice(-30);
  // 検査のファイルそのものが読めずに落ちたとき、まとめには「test failed」としか出ない。前のほうにある、本当のエラーを足す
  const why = lines.findIndex((l) => /^\w*Error\b/.test(l));
  if (at >= 0 && why >= 0 && why < at && pick.some((l) => l.includes("'test failed'"))) pick.unshift(...lines.slice(why, why + 3));
  const s = pick.filter((l) => !/node:internal|^\s*at (async )?(Test|Suite|startSubtest|node:)/.test(l)).join('\n');
  return s.length > max ? `${s.slice(0, max)}\n…（続きは記録に）` : s;
}

function runOne(name) {
  return new Promise((resolve) => {
    const t0 = Date.now(), test = name.endsWith('.test.mjs');
    const child = spawn(process.execPath, [...(test ? ['--test', '--test-reporter=spec'] : []), path.join('tools', name)], { cwd: ROOT, windowsHide: true });
    let out = '', late = false;
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { late = true; child.kill('SIGKILL'); }, LIMIT);
    child.on('error', (e) => { out += String(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (late) out += `\n${LIMIT / 60000}分たっても終わらないので止めた`;
      resolve({ name, ok: code === 0 && !late, ms: Date.now() - t0, out });
    });
  });
}

async function main() {
  const opt = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? '' : (process.argv[i + 1] || ''); };
  const group = opt('group');
  if (group && group !== 'save') { console.error(`--group は save だけ（渡した値：${group}）`); process.exit(2); }
  const names = listChecks({ group, only: opt('only') });
  if (!names.length) { console.error('当てはまる検査が無い'); process.exit(2); }
  if (process.argv.includes('--list')) { console.log(names.join('\n')); return; }
  const results = [];
  for (const name of names) {
    const r = await runOne(name);
    results.push(r);
    console.log(`${r.ok ? '○' : '×'} ${(r.ms / 1000).toFixed(1).padStart(6)}秒  ${name}`);
    if (!r.ok) console.log(r.out);
    else for (const l of r.out.match(/^飛ばした：.*$/gm) || []) console.log(`          ${l}`); // 道具が無い所で飛ばした検査を、通った物と見分ける
  }
  if (process.argv.includes('--retry')) for (const r of results.filter((x) => !x.ok)) {
    const again = await runOne(r.name);
    console.log(`${again.ok ? '○' : '×'} ${(again.ms / 1000).toFixed(1).padStart(6)}秒  ${r.name}（やり直し）`);
    if (again.ok) r.first = gist(r.out, 300);
    r.ms += again.ms; r.ok = again.ok; r.out = again.out;
  }
  const bad = results.filter((r) => !r.ok), sec = results.reduce((a, r) => a + r.ms, 0) / 1000;
  console.log(`\n${results.length}本 ${sec.toFixed(1)}秒　失敗 ${bad.length}本${bad.length ? `：${bad.map((r) => r.name).join('、')}` : ''}`);
  const out = opt('out');
  if (out) fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  if (out) fs.writeFileSync(out, JSON.stringify({ kind: 'checks', results: results.map((r) => ({ name: r.name, ok: r.ok, ms: r.ms, detail: r.ok ? '' : gist(r.out), ...(r.first ? { first: r.first } : {}) })) }, null, 1));
  process.exitCode = bad.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();
