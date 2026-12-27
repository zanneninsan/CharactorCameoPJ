// コードの整理（動かすだけの直し）で、ゲームの動きが変わっていないかを、直す前と後で1コマずつ比べる。
// 使い方（apps/zannenin-action で）:
//   node tools/frame-same.mjs                     origin/main から枝分かれした所の src と、いまの src を比べる
//   node tools/frame-same.mjs --before <コミットか src のフォルダ> [--after <同じ>] [--only 場面の名前]
// 比べる物：乱数を引いた順と値・音を鳴らした順・描く命令の順・世界の値・保存した順と中身（場面は tools/frame-trace.mjs と tools/frame-menus.mjs）。
// 1コマでもちがえば、場面・コマ・組と、そのコマで はじめてちがった1件を出して、終わりの番号が 1。
// 動きを変える直しでは、ちがって当たり前（この道具は使わない）。絵と道具は、前も後も、いまのフォルダの物を使う。
// 見えない物：画素（色のまじり方など。仕上げに load-measure.mjs same）、ブラウザごとの差、台本が通らない行（check-names.mjs で読みこみ忘れだけは拾う）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { KINDS } from './frame-trace.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const git = (args, o) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 1 << 28, ...o });

// そのコミットの src/ を、dir へ書き出す
function checkout(ref, dir) {
  const sha = git(['rev-parse', '--verify', `${ref}^{commit}`]).toString().trim(), at = git(['rev-parse', '--show-prefix']).toString().trim();
  const files = git(['ls-tree', '-r', '-z', '--name-only', sha, 'src/']).toString().split('\0').filter(Boolean);
  const all = git(['cat-file', '--batch'], { input: files.map((f) => `${sha}:${at}${f}\n`).join('') });
  let p = 0;
  for (const f of files) {
    const end = all.indexOf(10, p), size = Number(all.toString('utf8', p, end).split(' ')[2]), out = path.join(dir, f);
    if (!Number.isInteger(size)) throw new Error(`${ref} の ${f} を読めない`);
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, all.subarray(end + 1, end + 1 + size)); p = end + size + 2;
  }
  return sha.slice(0, 8);
}

// 台本を1回動かして、結果を返す。src：src/ のフォルダ。dump：そのコマの中身も書きとめる（{ 場面の名前: コマの番号 }）
export function trace(src, { only = '', touch = false, dump = null } = {}) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'za-frame-')), 'out.json');
  const args = ['tools/headless-duel.mjs', ...(touch ? ['--touch'] : []), '--run', 'tools/frame-trace.mjs', '--src', src, '--out', out, ...(only ? ['--only', only] : []), ...(dump ? ['--dump', JSON.stringify(dump)] : [])];
  return new Promise((ok, ng) => {
    const p = spawn(process.execPath, args, { cwd: ROOT, windowsHide: true }); let log = '';
    p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
    p.on('error', ng);
    p.on('close', (code) => {
      const made = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : null;
      fs.rmSync(path.dirname(out), { recursive: true, force: true });
      if (code || !made) ng(new Error(`台本が最後まで動かない（${src}）\n${log.slice(-1500)}`)); else ok(made);
    });
  });
}

// 2つの結果を比べる。ちがう場面ごとに、はじめてちがったコマと、その組
export function compare(a, b) {
  const bad = [];
  for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[name]?.frames, y = b[name]?.frames;
    if (!x || !y) { bad.push({ name, frame: 0, kinds: ['場面が片方に無い'] }); continue; }
    const i = x.findIndex((f, k) => f !== y[k]);
    if (i >= 0 && y[i] != null) { const p = x[i].split(' '), q = y[i].split(' '); bad.push({ name, frame: i, kinds: KINDS.filter((_, k) => p[k] !== q[k]) }); }
    else if (i >= 0 || x.length !== y.length) bad.push({ name, frame: Math.min(x.length, y.length), kinds: ['コマの数'] });
  }
  return bad;
}
// そのコマに書きとめた物の中で、はじめてちがう1件
export function firstDiff(a, b) {
  const n = Math.max(a.length, b.length);
  for (const k of KINDS) {
    const p = a.filter((e) => e[0] === k), q = b.filter((e) => e[0] === k);
    for (let i = 0; i < n; i += 1) if (p[i]?.[1] !== q[i]?.[1]) {
      const s = p[i]?.[1] ?? '（無い）', t = q[i]?.[1] ?? '（無い）'; let c = 0; while (c < s.length && s[c] === t[c]) c += 1; // 長い行は、ちがう字の近くだけ
      const cut = (v) => (v.length > 160 ? `…${v.slice(Math.max(0, c - 60), c + 100)}` : v);
      return `${k}の${i + 1}件目　前：${cut(s)}　後：${cut(t)}`;
    }
  }
  return '';
}

async function main() {
  const opt = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? '' : process.argv[i + 1] || ''; };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'za-same-')), only = opt('only');
  process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
  const place = (v, name) => {
    if (fs.existsSync(path.join(v, 'main.js'))) return { dir: path.resolve(v), label: v };
    const dir = path.join(tmp, name); return { label: `${v}（${checkout(v, dir)}）`, dir: path.join(dir, 'src') };
  };
  const before = place(opt('before') || git(['merge-base', 'origin/main', 'HEAD']).toString().trim(), 'before'), after = opt('after') ? place(opt('after'), 'after') : { dir: path.join(ROOT, 'src'), label: 'いまの src' };
  console.log(`前：${before.label}\n後：${after.label}`);
  let frames = 0, scenes = 0, bad = 0; const total = {};
  for (const touch of [false, true]) {
    const a = await trace(before.dir, { only, touch }), b = await trace(after.dir, { only, touch }), diff = compare(a, b);
    for (const r of Object.values(a)) { scenes += 1; frames += r.frames.length; for (const k of KINDS) total[k] = (total[k] || 0) + r.count[k]; }
    // 原因を探しやすいように、ちがったコマの中身を書き出し直す。前の場面の跡（読みこんだ絵・記録など）が残るので、その場面だけにせず、同じ場面を同じ順にもう1度動かす
    const both = diff.filter((d) => a[d.name] && b[d.name]), dump = Object.fromEntries(both.map((d) => [d.name, d.frame]));
    const p = both.length && await trace(before.dir, { only, touch, dump }), q = both.length && await trace(after.dir, { only, touch, dump });
    for (const d of diff) {
      bad += 1; console.log(`× ${d.name}　${d.frame + 1}コマ目から（${d.kinds.join('・')}）`);
      if (!(d.name in dump)) continue;
      const again = [[a, p], [b, q]].every(([x, y]) => x[d.name].frames[d.frame] === y[d.name].frames[d.frame]);
      console.log(`  ${again ? firstDiff(p[d.name].log, q[d.name].log) : '（動かし直すと、同じ結果にならない。時刻など、毎回変わる物を読んでいないか見る）'}`);
    }
  }
  if (!scenes) { console.log(`× 当てはまる場面が無い：${only}`); process.exit(1); }
  console.log(`${bad ? '×' : '○'} ${scenes}場面・${frames.toLocaleString('en')}コマ　ちがう場面 ${bad}\n  比べた数：${KINDS.map((k) => `${k} ${(total[k] || 0).toLocaleString('en')}`).join('・')}`);
  process.exit(bad ? 1 : 0);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
