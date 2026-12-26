// 撮影用の、平らな舞台。theme は背景の絵（bg-*.jpg）と床。plats：[[列, 地面からの高さ, 長さ], …]。coins：[[列, 高さ, 枚数], …]
export function flat(theme, { w = 48, start = 14, plats = [], coins = [] } = {}) {
  const h = 14, gy = 12, rows = Array.from({ length: h }, (_, y) => new Array(w).fill(y >= gy ? '#' : '.'));
  for (const [x, up, n] of plats) for (let i = 0; i < n; i += 1) rows[gy - up][x + i] = '=';
  const ents = [{ t: 'start', x: start, y: gy - 1 }];
  for (const [x, up, n] of coins) for (let i = 0; i < n; i += 1) ents.push({ t: 'coin', x: x + i, y: gy - 1 - up });
  return { version: 1, name: '', theme, w, h, tiles: rows.map((r) => r.join('')), ents };
}
