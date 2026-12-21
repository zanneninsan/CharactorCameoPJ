// 公開用のフォルダを作る。遊ぶのに必要なファイルだけを写す（生成の原本・道具・確認用ページは入れない）。
// 使い方: node tools/make-site.mjs [出力先フォルダ]   （省略時は _site/）
// サイト全体のビルド（scripts/build.mjs）からは buildActionSite(出力先) を呼ぶ。
// 出力先は毎回作り直す。作るだけで、どこにも送信しない。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VERSION } from '../src/version.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function buildActionSite(outDir) {
  const out = path.resolve(outDir);
  if (out === root || root.startsWith(out + path.sep)) throw new Error('出力先がゲームのフォルダ自身（またはその親）です。別の場所を指定してください。');

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  let count = 0, bytes = 0;
  function copyFile(rel) {
    const src = path.join(root, rel);
    if (!fs.existsSync(src)) { console.warn('見つからない:', rel); return; }
    const dst = path.join(out, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    count += 1; bytes += fs.statSync(src).size;
  }
  function copyDir(rel, filter = () => true) {
    const dir = path.join(root, rel);
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
      const r = path.posix.join(rel, name);
      const st = fs.statSync(path.join(root, r));
      if (st.isDirectory()) copyDir(r, filter);
      else if (filter(name)) copyFile(r);
    }
  }

  copyFile('index.html');
  copyDir('css');
  copyDir('src');
  copyDir('assets/sprites');
  copyDir('assets/bg');
  copyDir('assets/ui');
  copyDir('assets/fonts');
  copyDir('assets/video', (n) => !n.startsWith('_'));

  // 音は manifest.json が指しているファイルだけ（調整前の原本は入れない）
  const manifestRel = 'assets/audio/manifest.json';
  if (fs.existsSync(path.join(root, manifestRel))) {
    copyFile(manifestRel);
    const m = JSON.parse(fs.readFileSync(path.join(root, manifestRel), 'utf8'));
    for (const kind of ['sfx', 'bgm']) for (const url of Object.values(m[kind] || {})) copyFile(url);
  }

  // バージョン番号を上げたのに、OGPの絵を作り直していないとき（index.html の絵のURLが前の番号のまま）は知らせる。公開は止めない。
  if (!fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes(`assets/ui/ogp.jpg?v=${VERSION}"`)) console.warn(`OGPの絵のURLが、いまの番号（${VERSION}）になっていない。python tools/make-ogp.py を実行する。`);

  // GitHub Pages で _ で始まるフォルダなどをそのまま配るための印
  fs.writeFileSync(path.join(out, '.nojekyll'), '');
  return { out, count, bytes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const r = buildActionSite(process.argv[2] || path.join(root, '_site'));
    console.log(`${r.out}\n${r.count} ファイル、${(r.bytes / 1e6).toFixed(1)} MB`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
