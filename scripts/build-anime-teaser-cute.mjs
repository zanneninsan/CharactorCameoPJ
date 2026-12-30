import { cp, mkdir, stat, readFile, writeFile } from 'node:fs/promises';
import { buildTeaserFavicons, teaserFaviconLinks } from './build-teaser-favicons.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Smooth only near-identical colours on the flat fills of this 8-bit illustration.
// Preserve ink, antialiasing and halftone dots wherever a neighbour differs by >4.
async function cleanCover(input) {
  const { data, info: { width, height } } = await sharp(input)
    .removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const clean = Buffer.from(data);
  const radius = 6;
  for (let y = 0; y < height; y++) {
    pixel: for (let x = 0; x < width; x++) {
      const i = 3 * (y * width + x);
      const red = data[i], green = data[i + 1], blue = data[i + 2];
      let r = 0, g = 0, b = 0, n = 0;
      for (let v = Math.max(0, y - radius); v <= Math.min(height - 1, y + radius); v++) {
        for (let u = Math.max(0, x - radius); u <= Math.min(width - 1, x + radius); u++) {
          const j = 3 * (v * width + u);
          if (Math.abs(data[j] - red) > 4 || Math.abs(data[j + 1] - green) > 4 || Math.abs(data[j + 2] - blue) > 4) {
            if (Math.abs(u - x) <= 1 && Math.abs(v - y) <= 1) continue pixel;
            continue;
          }
          r += data[j];
          g += data[j + 1];
          b += data[j + 2];
          n++;
        }
      }
      clean[i] = Math.round(r / n);
      clean[i + 1] = Math.round(g / n);
      clean[i + 2] = Math.round(b / n);
    }
  }
  return sharp(clean, { raw: { width, height, channels: 3 } });
}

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
  for (const name of ['kyoso-15s.mp4', 'kyoso-15s.webp', 'kyoso-preview.mp4', 'kyoso-15s.ja.vtt']) {
    await cp(path.join(artwork, name), path.join(output, 'assets', name));
  }
  const ogImage = new URL('anime/manzokukyo-zannenin-cute/assets/og-renewal.jpg', siteUrl);
  const html = (await readFile(path.join(source, 'index.html'), 'utf8'))
    .replace('{{TEASER_FAVICONS}}', teaserFaviconLinks('./assets/', '4'))
    .replace('{{TEASER_OG_IMAGE}}', ogImage.href);
  await writeFile(path.join(output, 'index.html'), html, 'utf8');
  await buildTeaserFavicons('anime-cute', path.join(output, 'assets'));
  for (const [input, name, height] of files) {
    await sharp(input).resize({ height, withoutEnlargement: true }).webp({ quality: 95, alphaQuality: 100 }).toFile(path.join(output, 'assets', name));
  }
  const cover = await cleanCover(path.join(artwork, 'keyvisual-anime.png'));
  await cover.clone().webp({ lossless: true, effort: 6 }).toFile(path.join(output, 'assets/keyvisual.webp'));
  await cover.resize(1200, 630, { position: 'north' }).jpeg({ quality: 91 }).toFile(path.join(output, 'assets/og-renewal.jpg'));
  await cp(path.join(shared, 'zannenin-title-logo.png'), path.join(output, 'assets/title-logo.png'));
  await sharp(path.join(base, 'world-setting-assets/manzokukyo-emblem-v2.png')).resize({ width: 400 }).png().toFile(path.join(output, 'assets/emblem.png'));
  console.log('Cute teaser: /anime/manzokukyo-zannenin-cute/');
  await buildTeaserArchive(siteUrl, artwork, output);
}

// Unlisted snapshot from 0273befd, immediately before the redesign in PR #271.
async function buildTeaserArchive(siteUrl, artwork, currentOutput) {
  const slug = 'manzokukyo-zannenin-cute-v1';
  const source = path.join(root, 'content/static-sites/series', slug);
  const output = path.join(root, 'dist/anime', slug);
  const assets = path.join(output, 'assets');
  await mkdir(assets, { recursive: true });
  const html = (await readFile(path.join(source, 'index.html'), 'utf8'))
    .replace('{{TEASER_FAVICONS}}', teaserFaviconLinks('./assets/'))
    .replace('{{TEASER_OG_IMAGE}}', new URL(`anime/${slug}/assets/keyvisual.webp`, siteUrl).href);
  await writeFile(path.join(output, 'index.html'), html, 'utf8');
  for (const file of ['styles.css', 'site.js']) {
    await cp(path.join(source, file), path.join(output, file));
  }
  for (const file of ['believer-f.webp', 'believer-b.webp', 'title-logo.png', 'emblem.png']) {
    await cp(path.join(currentOutput, 'assets', file), path.join(assets, file));
  }
  await buildTeaserFavicons('anime-cute-v1', assets);
  await sharp(path.join(artwork, 'keyvisual-retouched.png'))
    .resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 94 }).toFile(path.join(assets, 'keyvisual.webp'));
  await sharp(path.join(artwork, 'cutouts/zannenin-retouched-front.png'))
    .resize({ height: 1800, withoutEnlargement: true }).webp({ quality: 95, alphaQuality: 100 }).toFile(path.join(assets, 'zannenin.webp'));
  console.log(`Archived teaser: /anime/${slug}/`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildAnimeTeaserCute();
