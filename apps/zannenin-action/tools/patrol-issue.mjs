// 公開のあとの見回り（.github/workflows/zannenin-action-patrol.yml）が失敗したときに、GitHub の Issue を作る（か、開いている Issue に書き足す）。
// 使い方：node tools/patrol-issue.mjs --dir 結果のフォルダ [--jobs '{"checks":"failure","smoke":"success"}'] [--dry]
//   結果のフォルダ … run-checks.mjs・site-smoke.mjs の --out で書いた .json（下のフォルダも見る）
//   --jobs … 仕事ごとの終わり方。結果の無い仕事が失敗していたら、「見回りそのものが動かなかった」として知らせる
//   --dry … 送らずに、作るつもりの文面を出す
// 要る環境：GITHUB_REPOSITORY・GH_TOKEN（Issue を書く権限）。文面に入れる物：RUN_URL・HEAD_SHA
// 同じ失敗は1つの Issue にまとめる：この道具が作った Issue の終わりに、失敗した検査の名前を見えない印で入れておき、
//   開いている Issue のどれかに名前があれば、そこへ書き足す。無い物だけで、新しい Issue を1件作る。Issue は自動では閉じない。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { VERSION } from '../src/version.js';

const MARK = /<!-- zannenin-patrol: (\[.*?\]) -->/;
const GUIDE = 'https://github.com/zanneninsan/CharactorCameoPJ/blob/main/apps/zannenin-action/docs/testing.md#見回りの-issue-を受けたとき';

// 記録を、そのまま見せる囲みに入れる。中の ` の並びより長い囲みにするので、途中で閉じない（囲みの中の @名前 は、だれにも届かない）
export function fence(text) {
  const long = Math.max(2, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  const f = '`'.repeat(long + 1);
  return `${f}text\n${text.trim() || '（記録なし）'}\n${f}`;
}

// 結果のファイルの中身と、仕事の終わり方から、失敗の一覧を作る
export function failures(files, jobs = {}) {
  const out = [];
  for (const f of files) if (!f.overtaken) for (const r of f.results) if (!r.ok) out.push({ kind: f.kind, name: r.name, detail: r.detail || '', shot: r.shot || '' });
  for (const [job, end] of Object.entries(jobs)) {
    if (end === 'success' || end === 'skipped' || out.some((x) => x.kind === job)) continue;
    out.push({ kind: 'patrol', name: `見回りの動作：${job}`, detail: `「${job}」の仕事が、検査の失敗でない所で止まった（${end}）。時間切れか、用意（取り出し・ブラウザ・結果の書き出し）の失敗。実行の記録を見る。` });
  }
  return out;
}

const again = (x) => (x.kind === 'checks' ? `node tools/run-checks.mjs --only ${x.name}` : x.kind === 'smoke' && !x.name.startsWith('版') ? `node tools/site-smoke.mjs --only "${x.name}" --shots 写しのフォルダ` : '');
function section(x, max) {
  const d = x.detail.length > max ? `${x.detail.slice(0, max)}\n…（続きは実行の記録）` : x.detail, cmd = again(x);
  return [`### ${x.name}`, '', fence(d), ...(x.shot ? ['', `画面の写し：\`${x.shot}\``] : []), ...(cmd ? ['', `手元でのやり直し（\`apps/zannenin-action\` で）：\`${cmd}\``] : [])].join('\n');
}
const facts = (m, shots) => [`- 版：${m.v}${m.build ? `（目印 ${m.build}）` : ''}`, ...(m.sha ? [`- コミット：${m.sha}`] : []), ...(m.run ? [`- 実行の記録：${m.run}`] : []),
  ...(shots && m.run ? ['- 画面の写し：上のページのいちばん下の Artifacts「patrol-smoke」（14日で消える）'] : [])].join('\n');

// 何をするかを決める。open：この道具が作った、開いている Issue（{ number, body }）
export function plan(bad, open, m) {
  const left = new Map(bad.map((x) => [x.name, x])), out = [];
  for (const issue of open) {
    let names = []; try { names = JSON.parse(MARK.exec(issue.body || '')[1]); } catch { continue; }
    const same = names.filter((n) => left.has(n)).map((n) => left.get(n));
    if (!same.length) continue;
    for (const x of same) left.delete(x.name);
    out.push({ to: issue.number, body: [`同じ失敗が、まだ続いています（${same.length}件）。`, '', facts(m, same.some((x) => x.shot)), '', ...same.map((x) => section(x, Math.min(500, Math.floor(40000 / same.length))))].join('\n\n').replace(/\n{3,}/g, '\n\n') });
  }
  const rest = [...left.values()];
  if (rest.length) {
    const head = rest.slice(0, 2).map((x) => x.name).join('、');
    out.push({ title: `見回り：${m.v} で失敗（${head}${rest.length > 2 ? ` ほか${rest.length - 2}件` : ''}）`, body: [
      `残念院さんアクションの、公開のあとの自動の見回りで、${rest.length}件の検査が失敗しました。公開は止まっていません。`, facts(m, rest.some((x) => x.shot)),
      '## 失敗した検査', ...rest.map((x) => section(x, Math.min(1800, Math.floor(40000 / rest.length)))), `受けた人の進め方：${GUIDE}`, `<!-- zannenin-patrol: ${JSON.stringify(rest.map((x) => x.name))} -->`].join('\n\n') });
  }
  return out;
}

function main() {
  const opt = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? '' : (process.argv[i + 1] || ''); }, dry = process.argv.includes('--dry');
  const dir = opt('dir'), files = dir && fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).filter((n) => String(n).endsWith('.json')).map((n) => JSON.parse(fs.readFileSync(path.join(dir, String(n)), 'utf8'))).filter((f) => Array.isArray(f.results)) : [];
  const bad = failures(files, JSON.parse(opt('jobs') || '{}'));
  if (!bad.length) { console.log('知らせる失敗は無い'); return; }
  const smoke = files.find((f) => f.kind === 'smoke'), m = { v: VERSION, build: (smoke && smoke.build) || '', sha: process.env.HEAD_SHA || '', run: process.env.RUN_URL || '' };
  const repo = process.env.GITHUB_REPOSITORY, gh = (args, input) => execFileSync('gh', args, { encoding: 'utf8', input });
  // ほかの人が印をまねた Issue は見ない（この workflow の名前で作られた物だけ）
  const open = repo && (!dry || process.env.GH_TOKEN) ? JSON.parse(gh(['api', `repos/${repo}/issues?state=open&per_page=100&creator=github-actions%5Bbot%5D`])).filter((i) => !i.pull_request && i.user.type === 'Bot').map((i) => ({ number: i.number, body: i.body })) : [];
  for (const a of plan(bad, open, m)) {
    if (dry) { console.log(a.to ? `#${a.to} へ書き足す` : `題：${a.title}`, `\n\n${a.body}\n`); continue; }
    console.log(gh(a.to ? ['issue', 'comment', String(a.to), '--repo', repo, '--body-file', '-'] : ['issue', 'create', '--repo', repo, '--title', a.title, '--body-file', '-'], a.body).trim());
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
