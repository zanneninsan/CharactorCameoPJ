// ホーム（src/home.js）の、押せる物の置き場所と、カーソルの動き。画面を描かない表だけなので、ブラウザなしで tools/home.test.mjs が確かめる。
// 置き場所は、論理座標（1280×720）。どれも 88 より小さくしない（スマホの横持ち 640×360 で、実寸 44px）。となり同士は、重ねない。
export const TAP = 88;
const M = 16, GAP = 8, R = 1264;

// allDone：全部の話を終えた人（「つづきの話」が無いので、大きなカードを、そのまま話えらびにする）
// ranks：ランキングとプロフィールの入口を出すか（クラウド保存の設定が空なら出さない）
export function homeLayout({ allDone = false, ranks = false } = {}) {
  const row = ['chars', 'gacha', 'list', 'dex', 'medals', 'prologue', 'editor', 'user'];
  const w = (R - M - GAP * (row.length - 1)) / row.length;
  return [
    // 上の帯（まん中の x 440〜840 は、サブメニューの札。src/quickmenu.js）
    { key: 'back', x: M, y: 8, w: 92, h: TAP },
    { key: 'news', x: 1072, y: 8, w: 92, h: TAP },
    { key: 'settings', x: 1172, y: 8, w: 92, h: TAP },
    // キャラ（押すと、ひとことが替わる）
    { key: 'char', x: 120, y: 104, w: 330, h: 486 },
    // 右の列
    { key: 'story', x: 812, y: 104, w: allDone ? 452 : 344, h: 268 },
    ...(allDone ? [] : [{ key: 'pick', x: 1164, y: 104, w: 100, h: 268 }]),
    { key: 'challenge', x: 812, y: 412, w: 222, h: TAP * 2 },
    // 布教所とコインショップ：1枚ぶんの場所を、上下に分ける（どちらも、押せる高さは 88）
    { key: 'shop', x: 1042, y: 412, w: 222, h: TAP },
    { key: 'coinshop', x: 1042, y: 412 + TAP, w: 222, h: TAP },
    // 下の列
    ...row.map((key, i) => ({ key, x: M + i * (w + GAP), y: 600, w, h: TAP })),
    // 上の帯の左（「題名へ」の右の空き）。下の列は、これ以上ふやすと字が詰まる
    { key: 'credits', x: 116, y: 8, w: 92, h: TAP },
    ...(ranks ? [{ key: 'profile', x: 216, y: 8, w: 92, h: TAP }, { key: 'rank', x: 316, y: 8, w: 92, h: TAP }] : []),
  ];
}

// カーソルを、上下左右のとなりへ。向きの先にある物のうち、いちばん近い物。まっすぐ先にある物（帯が重なる物）を先に選び、無ければ、ななめの物。無ければ、いまのまま
export function moveFrom(items, key, dir) {
  const c = items.find((i) => i.key === key) || items[0];
  const across = dir === 'left' || dir === 'right', sign = dir === 'left' || dir === 'up' ? -1 : 1;
  const pos = across ? 'x' : 'y', len = across ? 'w' : 'h', opos = across ? 'y' : 'x', olen = across ? 'h' : 'w';
  let best = null, cost = Infinity;
  for (const i of items) {
    if (i === c) continue;
    const ahead = sign > 0 ? i[pos] - (c[pos] + c[len]) : c[pos] - (i[pos] + i[len]);
    if (ahead < 0) continue;
    const gap = Math.max(0, i[opos] - (c[opos] + c[olen]), c[opos] - (i[opos] + i[olen]));
    const off = Math.abs(i[opos] + i[olen] / 2 - (c[opos] + c[olen] / 2));
    const v = ahead + (gap > 0 ? 2000 + gap * 3 : 0) + off * 0.2;
    if (v < cost) { cost = v; best = i; }
  }
  return best ? best.key : c.key;
}
export const itemAt = (items, p) => items.find((i) => p.x >= i.x && p.x <= i.x + i.w && p.y >= i.y && p.y <= i.y + i.h) || null;
