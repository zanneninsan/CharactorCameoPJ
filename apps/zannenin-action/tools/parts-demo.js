// 坂とからくりの見本のステージ（動作確認用。ブラウザのコンソールから import して使う）
// 例: await import('/tools/test-helper.js'); const d = await import('/tools/parts-demo.js'); d.play('cathedral')
export function demoLevel(theme = 'shimokita') {
  const W = 130, H = 26, rows = Array.from({ length: H }, () => new Array(W).fill('.'));
  const put = (x, y, s) => [...s].forEach((c, i) => { rows[y][x + i] = c; });
  const fill = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) rows[y][x] = c; };
  fill(0, 22, W - 1, 25, '#');
  put(8, 21, 'J##L'); put(16, 21, '12####34'); put(18, 20, 'J##L');
  put(28, 21, 'J#######L'); put(29, 20, 'J#####L'); put(30, 19, 'J###L');
  // すべる坂
  put(40, 21, 'J~~~~~~34'); put(41, 20, 'J~~~34');
  // 色
  fill(54, 17, 54, 21, 'r'); fill(58, 17, 58, 21, 'A'); put(60, 19, 'yyy'); put(64, 18, 'YYY');
  put(68, 19, 'ttt'); put(72, 18, 'TTT'); fill(77, 18, 77, 21, 'K');
  put(112, 19, 'aaa'); put(116, 18, 'RRR');
  fill(82, 22, 98, 25, '.');
  return {
    version: 2, name: '見本', theme, w: W, h: H, tiles: rows.map((r) => r.join('')),
    ents: [
      { t: 'start', x: 2, y: 21 }, { t: 'goal', x: 126, y: 21 },
      { t: 'octo', x: 32, y: 18 }, { t: 'snail', x: 20, y: 19 }, { t: 'slime', x: 44, y: 19 }, { t: 'coin', x: 9, y: 18 }, { t: 'chest', x: 8, y: 21 },
      { t: 'orb', x: 51, y: 19, color: 'r' }, { t: 'orb', x: 56, y: 19, color: 'a', by: 'shot', sec: 4 }, { t: 'orb', x: 60, y: 16, color: 'y', by: 'hit' }, { t: 'plate', x: 66, y: 21, color: 'y', sec: 2 },
      { t: 'key', x: 74, y: 20 }, { t: 'wind', x: 79, y: 21, dir: 'up', len: 8, wid: 2 },
      { t: 'mover', x: 82, y: 21, dx: 6, dy: 4, sec: 3 }, { t: 'mover', x: 90, y: 19, dx: 2, dy: 0, sec: 5, mode: 'circle', wid: 2 }, { t: 'mover', x: 94, y: 21, dx: 3, dy: 6, sec: 3, mode: 'ride', wid: 1 },
      { t: 'wind', x: 100, y: 21, dir: 'right', len: 6, wid: 3, link: 'A' }, { t: 'warp', x: 108, y: 21, id: 1 }, { t: 'warp', x: 4, y: 21, id: 1 },
    ],
  };
}
export function play(theme, at) {
  window.__app.go('play', { level: demoLevel(theme), from: 'editor', onExit: () => window.__app.go('title') });
  window.__tick(160);
  if (at) window.warp(at[0], at[1]);
}
// 上下に広い、工房で作ったようなステージの見本（広域マップの点検用。tools/minimap-play.mjs）。段を左右に折り返して登る。boss：いちばん下の広間に、ボスを置く
export function tallLevel({ theme = 'cathedral', boss = false } = {}) {
  const W = 60, H = 70, rows = Array.from({ length: H }, () => new Array(W).fill('.'));
  const fill = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) rows[y][x] = c; };
  const put = (x, y, s) => [...s].forEach((c, i) => { rows[y][x + i] = c; });
  fill(0, H - 3, W - 1, H - 1, '#'); fill(0, 0, 0, H - 1, '#'); fill(W - 1, 0, W - 1, H - 1, '#');
  for (let i = 0, y = H - 14; y > 8; i += 1, y -= 11) {
    if (i % 2) fill(1, y, W - 12, y + 1, '#'); else fill(11, y, W - 2, y + 1, '#');
    for (let k = 1; k < 4; k += 1) put(i % 2 ? W - 9 + (k % 2) * 3 : 2 + (k % 2) * 3, y + k * 3 - 1, '====');
    put(24, y - 1, i % 2 ? '12##34' : 'J###L.');
  }
  put(30, H - 14, 'CC'); put(36, H - 4, 'BB'); fill(40, H - 27, 40, H - 26, 'r');
  return {
    version: 2, name: 'たかいたかい', theme, w: W, h: H, tiles: rows.map((r) => r.join('')),
    ents: [{ t: 'start', x: 3, y: H - 4 }, { t: 'goal', x: 50, y: 11 }, { t: 'checkpoint', x: 50, y: H - 15 }, { t: 'checkpoint', x: 6, y: H - 26 }, { t: 'orb', x: 38, y: H - 29, color: 'r' },
      { t: 'slime', x: 20, y: H - 15 }, { t: 'octo', x: 34, y: H - 15 }, { t: 'coin', x: 12, y: H - 5 }, ...(boss ? [{ t: 'boss', x: 26, y: H - 4 }] : [])],
  };
}
