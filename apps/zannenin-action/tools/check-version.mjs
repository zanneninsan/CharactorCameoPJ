// バージョン番号まわりの点検（ブラウザなしで動く）。
// 使い方: node apps/zannenin-action/tools/check-version.mjs
// 見るもの：
//   src/version.js …… 番号の形（大.中.小）、新しい順に並んでいるか、日付の形、告知の長さ、更新の中身（notes）の文の調子（tools/notes-style.mjs）
//   index.html ……… 絵のURL（og:image と twitter:image）が ?v=いまの番号 になっているか
//   OGPの絵 ………… tools/make-ogp.py が残す控え（tools/ogp-built.json）が、いまの番号・告知と同じか
//                     （version.js を書きかえたあと、絵を作り直し忘れていないか）
//   告知バナーの絵 … 告知（headline）のある版ごとに、その更新のために描き起こした絵（tools/ogp-art/<番号>/kv.jpg）があるか。
//                     いまのOGPが、いまの告知の版の絵で組まれているか。ほかの版の絵や、題名画面の絵の使いまわしでないか
//   更新のお知らせ … 公開用に組むとき（tools/make-site.mjs）に、index.html へ目印を入れられる形になっているか。
//                     ゲーム本体が src/update.js を読んでいるか（README「更新のお知らせ」）
// 絵の中身（字が読めるか、顔や手に重なっていないか、キャラが設定どおりか）は見ない。作り直したら、絵を目で見ること。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HISTORY, VERSION, VERSION_DATE, currentNews } from '../src/version.js';
import { stampIndex } from './make-site.mjs';
import { noteFaults } from './notes-style.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bad = [];
const num = (v) => v.split('.').map(Number);
const cmp = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

if (!Array.isArray(HISTORY) || !HISTORY.length) bad.push('HISTORY が空');
HISTORY.forEach((h, i) => {
  const at = `HISTORY[${i}]`;
  if (typeof h.v !== 'string' || !/^\d+\.\d+\.\d+$/.test(h.v)) { bad.push(`${at}: 番号の形が違う（大.中.小）: ${h.v}`); return; }
  if (typeof h.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(h.date)) bad.push(`${at}（${h.v}）: 日付の形が違う（年-月-日）: ${h.date}`);
  if (!Array.isArray(h.notes) || !h.notes.length) bad.push(`${at}（${h.v}）: notes が無い`);
  else h.notes.forEach((n, k) => { for (const f of noteFaults(n)) bad.push(`${h.v} の notes ${k + 1}行目: ${f}: ${n}`); });
  if (h.headline != null && (typeof h.headline !== 'string' || !h.headline.trim())) bad.push(`${at}（${h.v}）: headline が空`);
  // 帯に入る長さのめやす（make-ogp.py は幅に合わせて字を小さくするが、長いと読みにくい）
  if (typeof h.headline === 'string' && [...h.headline].length > 12) bad.push(`${at}（${h.v}）: headline が長い（12字まで）: ${h.headline}`);
  if (h.sub != null && typeof h.sub !== 'string') bad.push(`${at}（${h.v}）: sub が文字でない`);
  if (typeof h.sub === 'string' && [...h.sub].length > 24) bad.push(`${at}（${h.v}）: sub が長い（24字まで）: ${h.sub}`);
  if (h.sub && !h.headline) bad.push(`${at}（${h.v}）: sub だけがある（headline も要る）`);
  const prev = HISTORY[i - 1];
  if (prev && /^\d+\.\d+\.\d+$/.test(prev.v)) {
    if (cmp(prev.v, h.v) <= 0) bad.push(`${at}: 新しい順でない（${prev.v} の次が ${h.v}）`);
    if (typeof prev.date === 'string' && typeof h.date === 'string' && prev.date < h.date) bad.push(`${at}: 日付が新しい順でない（${prev.date} の次が ${h.date}）`);
  }
});

// index.html の絵のURL
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const urls = [...html.matchAll(/<meta\s+(?:property|name)="(og:image|twitter:image)"\s+content="([^"]*)"/g)].map((m) => [m[1], m[2]]);
for (const key of ['og:image', 'twitter:image']) {
  const hit = urls.filter((u) => u[0] === key);
  if (hit.length !== 1) { bad.push(`index.html: ${key} が ${hit.length} 個`); continue; }
  if (!hit[0][1].endsWith(`assets/ui/ogp.jpg?v=${VERSION}`)) bad.push(`index.html: ${key} が ?v=${VERSION} でない（python tools/make-ogp.py を実行する）: ${hit[0][1]}`);
}

// OGPの絵の控え
const news = currentNews();
const want = { version: VERSION, headline: news ? news.headline : '', sub: news ? news.sub : '', art: news ? news.v : '' };
const sha1 = (p) => crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex');
const artDir = path.join(root, 'tools/ogp-art');
const kvOf = (v) => path.join(artDir, v, 'kv.jpg');
const builtPath = path.join(root, 'tools/ogp-built.json');
if (!fs.existsSync(path.join(root, 'assets/ui/ogp.jpg'))) bad.push('assets/ui/ogp.jpg が無い');
if (!fs.existsSync(builtPath)) bad.push('tools/ogp-built.json が無い（python tools/make-ogp.py を実行する）');
else {
  let built = null;
  try { built = JSON.parse(fs.readFileSync(builtPath, 'utf8')); } catch { bad.push('tools/ogp-built.json が読めない'); }
  if (built) for (const k of Object.keys(want)) if (built[k] !== want[k]) bad.push(`OGPの絵が古い（${k}：絵は「${built[k]}」、version.js は「${want[k]}」）。python tools/make-ogp.py を実行する`);
  // いまの告知の版の絵があるか。OGPを組んだあとで、絵だけ差し替えていないか
  if (news) {
    if (!fs.existsSync(kvOf(news.v))) bad.push(`告知「${news.headline}」（${news.v}）のための絵が無い: tools/ogp-art/${news.v}/kv.jpg（その更新の中身に合わせて描き起こす）`);
    else if (built && built.kvSha1 !== sha1(kvOf(news.v))) bad.push(`tools/ogp-art/${news.v}/kv.jpg が、OGPを組んだときの絵と違う。python tools/make-ogp.py を実行する`);
  }
}

// 絵の使いまわしが無いか（版ごとの絵が、ほかの版の絵や題名画面の絵と同じファイルでないか）
const seen = new Map();
const titleKv = path.join(root, 'assets/ui/title-kv.jpg');
if (fs.existsSync(titleKv)) seen.set(sha1(titleKv), '題名画面の絵（assets/ui/title-kv.jpg）');
if (fs.existsSync(artDir)) {
  for (const v of fs.readdirSync(artDir).sort()) { // 番号でない名前のフォルダ（guide＝提供ガイドの入口のページの絵）は、版の絵ではない。使いまわしだけを見る
    if (!fs.existsSync(kvOf(v))) continue;
    if (/^\d/.test(v) && !HISTORY.some((h) => h.v === v && h.headline)) bad.push(`tools/ogp-art/${v}/ に絵があるが、version.js に告知つきの版 ${v} が無い`);
    const h = sha1(kvOf(v));
    if (seen.has(h)) bad.push(`tools/ogp-art/${v}/kv.jpg が、${seen.get(h)} と同じ絵（使いまわしはしない。その更新のために描き起こす）`);
    else seen.set(h, `tools/ogp-art/${v}/kv.jpg`);
  }
}

// 更新のお知らせ：公開用の index.html に目印を入れられるか（入れられないと、公開物が「お知らせなし」になる）
{
  const mark = '0123456789';
  const stamped = stampIndex(html, mark);
  if (stamped == null) bad.push('index.html に、更新のお知らせの目印を入れられない（tools/make-site.mjs の stampIndex が探す3か所：var BUILD = \'\'; ／ <script type="module" src="src/main.js"> ／ CSSの <link> 2つ）');
  else {
    if (!stamped.includes(`var BUILD = '${mark}';`) || !stamped.includes(`src="src-${mark}/main.js"`) || stamped.includes('src="src/main.js"')) bad.push('index.html に目印を入れた結果が、思った形でない');
    if (stamped.split(`.css?v=${mark}"`).length !== 3) bad.push('index.html のCSSの読み先に、目印が2つ付いていない');
  }
  if (!/window\.__za\b/.test(html) || !/version\.json/.test(html)) bad.push('index.html に、開いた直後の確認（window.__za と version.json）が無い');
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  if (!fs.existsSync(path.join(root, 'src/update.js'))) bad.push('src/update.js が無い');
  for (const name of ['initUpdate', 'bootCheck', 'gameStarted']) if (!new RegExp(`\\b${name}\\(`).test(main)) bad.push(`src/main.js が ${name}() を呼んでいない（更新のお知らせ）`);
}

console.log(`バージョン ${VERSION}（${VERSION_DATE}）、履歴 ${HISTORY.length} 件、OGPの告知「${want.headline || 'なし'}」を見た。`);
if (bad.length) { console.log(`だめな所 ${bad.length} 件:`); for (const b of bad) console.log(`  ${b}`); process.exit(1); }
console.log('だめな所は無い。');
