// ステージの進行のコード（src/play.js と、そこから分けた src/play/*.js）を、つないで読む。
// 数字や書き方を文字で確かめる道具（make-stage-guide.mjs・check-coverage.mjs・stage-check.test.mjs）が使う。ファイルを分けても、探す側は直さなくてよい。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export function playFiles(root = ROOT) {
  const one = path.join(root, 'src', 'play.js'), dir = path.join(root, 'src', 'play');
  return [one, ...(fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.js')).sort().map((n) => path.join(dir, n)) : [])].filter((f) => fs.existsSync(f));
}
export const playSrc = (root) => playFiles(root).map((f) => fs.readFileSync(f, 'utf8')).join('\n');

// メニューの画面のコード（src/menus.js と、そこから分けた src/scenes/*.js）も、同じように、つないで読む
export function menuSrc(root = ROOT) {
  const one = path.join(root, 'src', 'menus.js'), dir = path.join(root, 'src', 'scenes');
  return [one, ...(fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.js')).sort().map((n) => path.join(dir, n)) : [])].filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
}
