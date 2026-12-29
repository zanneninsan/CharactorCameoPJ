import { cp, mkdir, stat, readFile, writeFile } from 'node:fs/promises';
import { buildTeaserFavicons, teaserFaviconLinks } from './build-teaser-favicons.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function buildAnimeTeaserCute(siteUrl = 'https://zanneninsan.github.io/CharactorCameoPJ/') {
  const source = path.join(root, 'content/static-sites/series/manzokukyo-zannenin-cute');
  const output = path.join(root, 'dist/anime/manzokukyo-zannenin-cute');
  const base = path.join(root, 'content/inbox/_series/untitled-short-anime');
  const shared = path.join(base, 'website-assets/manzokukyo-zannenin');
  const artwork = path.join(base, 'website-assets/manzokukyo-zannenin-cute');
  const files = [
    [path.join(artwork, 'cutouts/zannenin-current.png'), 'zannenin-current.webp', 1800],
    [path.join(shared, 'believer-f-cutout.png'), 'believer-f.webp', 1800],
    [path.join(shared, 'believer-b-cutout.png'), 'believer-b.webp', 1800],
  ];
  await Promise.all([...files.map(([input]) => stat(input)), stat(path.join(artwork, 'keyvisual-anime.png'))]);
  await mkdir(path.join(output, 'assets'), { recursive: true });
  await Promise.all(['styles.css', 'site.js'].map(name => cp(path.join(source, name), path.join(output, name))));
  const ogImage = new URL('anime/manzokukyo-zannenin-cute/assets/og-renewal.jpg', siteUrl);
  const html = (await readFile(path.join(source, 'index.html'), 'utf8'))
    .replace('{{TEASER_FAVICONS}}', teaserFaviconLinks('./assets/', '4'))
    .replace('{{TEASER_OG_IMAGE}}', ogImage.href);
  await writeFile(path.join(output, 'index.html'), html, 'utf8');
  await buildTeaserFavicons('anime-cute', path.join(output, 'assets'));
  for (const [input, name, height] of files) {
    await sharp(input).resize({ height, withoutEnlargement: true }).webp({ quality: 95, alphaQuality: 100 }).toFile(path.join(output, 'assets', name));
  }
  const cover = sharp(path.join(artwork, 'keyvisual-anime.png'));
  await cover.clone().webp({ quality: 94 }).toFile(path.join(output, 'assets/keyvisual.webp'));
  await cover.resize(1200, 630, { position: 'north' }).jpeg({ quality: 91 }).toFile(path.join(output, 'assets/og-renewal.jpg'));
  await cp(path.join(shared, 'zannenin-title-logo.png'), path.join(output, 'assets/title-logo.png'));
  await sharp(path.join(base, 'world-setting-assets/manzokukyo-emblem-v2.png')).resize({ width: 400 }).png().toFile(path.join(output, 'assets/emblem.png'));
  console.log('Cute teaser: /anime/manzokukyo-zannenin-cute/');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildAnimeTeaserCute();
