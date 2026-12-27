// 公開用のフォルダを作る。遊ぶのに必要なファイルだけを写す（生成の原本・道具・確認用ページは入れない）。
// 使い方: node tools/make-site.mjs [出力先フォルダ]   （省略時は _site/）
// サイト全体のビルド（scripts/build.mjs）からは buildActionSite(出力先) を呼ぶ。
// 出力先は毎回作り直す。作るだけで、どこにも送信しない。
//
// 更新のお知らせ（README「更新のお知らせ」）のために、公開物の中身から決まる目印（build）を作って、
//   index.html …… 目印を書きこみ、ゲーム本体の読み先を src-<目印>/main.js に、CSSの読み先を ?v=<目印> つきにする
//   src-<目印>/ …… src/ と同じ中身。中身が変わると置き場所の名前が変わるので、ブラウザに残った古いファイルが使われない
//   version.json … { build, v, date }。動いているページが、新しい版が出ていないかを確かめるのに読む
// を出す。src/ も今までどおり出す（この仕組みを入れる前の index.html が端末に残っている人のため）。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VERSION, VERSION_DATE } from '../src/version.js';
import { WEBP_SHEETS } from '../src/webp-sheets.js';
import { guideFiles } from './make-guide-page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// index.html を公開用にする（目印を入れ、読み先を目印つきにする）。index.html の形が変わっていて入れられないときは null。
export function stampIndex(html, build) {
  let out = html, ok = true;
  const rep = (re, to, n) => { let c = 0; out = out.replace(re, (...m) => { c += 1; return to(...m); }); if (c !== n) ok = false; };
  rep(/var BUILD = '';/g, () => `var BUILD = '${build}';`, 1);
  rep(/<script type="module" src="src\/main\.js"><\/script>/g, () => `<script type="module" src="src-${build}/main.js"></script>`, 1);
  rep(/(<link rel="stylesheet" href="css\/[\w-]+\.css)"/g, (m, a) => `${a}?v=${build}"`, 2);
  return ok ? out : null;
}

// 中身の要約を付けて読む物（src/assets.js の kept）：絵と、動きの絵・文字の絵の切り出し
export const isSummed = (rel) => /^assets\/.*\.(png|jpe?g|webp)$/.test(rel) || /^assets\/(sprites|ui)\/.*\.json$/.test(rel);

export function buildActionSite(outDir) {
  const out = path.resolve(outDir);
  if (out === root || root.startsWith(out + path.sep)) throw new Error('出力先がゲームのフォルダ自身（またはその親）です。別の場所を指定してください。');

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  let count = 0, bytes = 0;
  const sums = []; // 写したファイルと、その中身の要約（目印を作るのに使う）
  const artSums = {}; // 絵の置き場所 → 中身の要約（src/asset-sums.js に書く）
  function copyFile(rel) {
    const src = path.join(root, rel);
    if (!fs.existsSync(src)) { console.warn('見つからない:', rel); return; }
    const dst = path.join(out, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const buf = fs.readFileSync(src);
    fs.writeFileSync(dst, buf);
    const sum = crypto.createHash('sha1').update(buf).digest('hex');
    sums.push(`${rel}\0${sum}`);
    if (isSummed(rel)) artSums[rel] = sum.slice(0, 10);
    count += 1; bytes += buf.length;
  }
  function copyDir(rel, filter = () => true) {
    const dir = path.join(root, rel);
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
      const r = path.posix.join(rel, name);
      const st = fs.statSync(path.join(root, r));
      if (st.isDirectory()) copyDir(r, filter);
      else if (filter(name, r)) copyFile(r);
    }
  }

  copyFile('index.html');
  copyFile('privacy.html'); // プライバシーポリシー（アカウントの画面から開く）
  copyFile('docs/stage-authoring-for-agents.md'); // 工房の「共有」から、AIに渡す手引きとして取れる
  copyDir('css');
  copyDir('src');
  // 軽い写し（WebP）で読む絵（自機・敵・舞台）は、もとの PNG を写さない（ゲームは読まない。src/webp-sheets.js・tools/make-webp.py）
  const originals = new Set(Object.entries(WEBP_SHEETS).flatMap(([key, list]) => Object.keys(list).map((n) => `assets/sprites/${key}${n}.png`)));
  copyDir('assets/sprites', (n, rel) => !originals.has(rel));
  copyDir('assets/bg');
  copyDir('assets/ui');
  copyDir('assets/icons');
  copyDir('assets/erise-live');
  copyDir('assets/entry');
  copyDir('assets/gacha', (n) => !n.startsWith('_'));
  copyDir('assets/gallery');
  copyDir('assets/story'); // 話のくわしい画面のうしろの絵（tools/make-story-shots.mjs）
  copyDir('assets/fonts');
  copyDir('assets/video', (n) => !n.startsWith('_'));

  // 音は manifest.json が指しているファイルだけ（調整前の原本は入れない）
  const manifestRel = 'assets/audio/manifest.json';
  if (fs.existsSync(path.join(root, manifestRel))) {
    copyFile(manifestRel);
    const m = JSON.parse(fs.readFileSync(path.join(root, manifestRel), 'utf8'));
    for (const kind of ['sfx', 'bgm', 'voice']) for (const url of Object.values(m[kind] || {})) copyFile(url);
  }

  // 絵ごとの中身の要約を、空の src/asset-sums.js と置きかえる（変わっていない絵を、公開のたびに落とし直させないため）
  fs.writeFileSync(path.join(out, 'src', 'asset-sums.js'), `// tools/make-site.mjs が書いた（絵の置き場所 → 中身の要約）\nexport const ASSET_SUMS = ${JSON.stringify(Object.fromEntries(Object.entries(artSums).sort(([a], [b]) => (a < b ? -1 : 1))))};\n`);

  // バージョン番号を上げたのに、OGPの絵を作り直していないとき（index.html の絵のURLが前の番号のまま）は知らせる。公開は止めない。
  if (!fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes(`assets/ui/ogp.jpg?v=${VERSION}"`)) console.warn(`OGPの絵のURLが、いまの番号（${VERSION}）になっていない。python tools/make-ogp.py を実行する。`);

  // 更新のお知らせ：中身から目印を作り、index.html・src-<目印>/・version.json を出す（この道具の頭の説明）。
  // 並び順は環境で変わるので、名前順にそろえてから要約する。
  const build = crypto.createHash('sha1').update(sums.sort().join('\n')).digest('hex').slice(0, 10);
  const stamped = stampIndex(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), build);
  let stampedOk = false;
  if (stamped == null) console.warn('index.html に目印を入れられなかった（形が変わっている）。更新のお知らせなしで出す。tools/make-site.mjs の stampIndex と index.html を合わせる。');
  else {
    fs.writeFileSync(path.join(out, 'index.html'), stamped);
    fs.cpSync(path.join(out, 'src'), path.join(out, `src-${build}`), { recursive: true });
    fs.writeFileSync(path.join(out, 'version.json'), `${JSON.stringify({ build, v: VERSION, date: VERSION_DATE })}\n`);
    stampedOk = true;
  }

  // 提供してくれる人への入口のページ（guide/）と、原本の md の写し（docs/）。ゲームではないので、目印（build）には入れない
  // （手引きを直しただけで、遊んでいる人に「新しい版があります」と出さないため）
  for (const f of guideFiles()) {
    const dst = path.join(out, f.rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    if (!fs.existsSync(dst)) count += 1, bytes += Buffer.byteLength(f.data);
    fs.writeFileSync(dst, f.data);
  }

  // GitHub Pages で _ で始まるフォルダなどをそのまま配るための印
  fs.writeFileSync(path.join(out, '.nojekyll'), '');
  return { out, count, bytes, build: stampedOk ? build : '' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const r = buildActionSite(process.argv[2] || path.join(root, '_site'));
    console.log(`${r.out}\n${r.count} ファイル、${(r.bytes / 1e6).toFixed(1)} MB、目印 ${r.build || 'なし'}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
