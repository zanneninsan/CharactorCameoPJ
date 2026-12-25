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
