// 画面で共通に使う部品：背景・見出し・絵を画面いっぱいに敷く・文の折り返し。
// どの画面からも読む側なので、ここから個別の画面（src/scenes/・gacha-scene.js など）を読みこまない（読むと、互いに読みこむ輪になる）。
import { W, H } from '../level.js';
import { assets } from '../assets.js';
import { DISP, BODY, tracking, outlined } from '../fonts.js';

export function cover(g, img, alpha = 1, dx = 0, top = false) {
  if (!img) return;
  const s = Math.max(W / img.width, H / img.height);
  g.save(); g.globalAlpha = alpha;
  // top=true のときは上端をそろえる（頭が切れないように）
  g.drawImage(img, (W - img.width * s) / 2 + dx, top ? 0 : (H - img.height * s) / 2, img.width * s, img.height * s);
  g.restore();
}
export function backdrop(g, t) {
  g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
  cover(g, assets.img('title-kv'), 0.28);
  g.fillStyle = 'rgba(21,18,23,0.55)'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#d4a72c'; g.fillRect(0, 96, W, 2);
  void t;
}
export function heading(g, text, sub, max = 0) {
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  // 見出しの頭に、金の十字
  g.fillStyle = '#d4a72c'; g.fillRect(64, 30, 6, 46); g.fillRect(50, 42, 34, 6);
  g.font = `800 46px ${DISP}`; tracking(g, 6); outlined(g, text, 100, 72, '#ffd84a', 8); tracking(g, 0);
  if (sub) { // max：右の字の幅の上限。超えるなら、字を小さくする
    g.font = `700 18px ${BODY}`; const w = g.measureText(sub).width; if (max && w > max) g.font = `700 ${Math.max(12, Math.floor((18 * max) / w))}px ${BODY}`;
    g.textAlign = 'right'; outlined(g, sub, W - 60, 70, '#fff3c4', 4);
  }
}

// 文を、幅 maxW に収まるように折り返す（日本語なので1字ずつ見る。行の頭に句読点が来ないようにする）。
export function wrapText(g, text, maxW) {
  const lines = []; let cur = '';
  for (const ch of text) {
    if (cur && g.measureText(cur + ch).width > maxW && !'、。）'.includes(ch)) { lines.push(cur); cur = ch; } else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}
