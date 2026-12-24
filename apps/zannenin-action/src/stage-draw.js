// ステージの「塗る指示」（2026-12-25、0.17.1）。tiles（行の文字）の代わりに draw を書いたデータを、tiles へ直す。
// 長い行の文字を1つずつ数えなくてよいので、人や AI が文字で書くときに間違えにくい。
//   ["#", x0, y0, x1, y1]                  その文字で、長方形を塗る（両端をふくむ。x1・y1 を省くと1マス）。後の指示が上に重なる。"." で消す
//   ["slope", x, y, n, "J", "#", bottom]   坂。左の端 (x, y) から右へ n 個ぶん（J・L は1個1マス、"12"・"34" は1個2マス）。
//                                          下に敷く文字（省くと "#"。"~" ならすべる坂）を、bottom の行まで（省くと1マスだけ）敷く
// 置く物（ents）には repeat: [個数, 横の間, 縦の間] を書ける。同じ物を並べる（縦は、下が＋）。
const SLOPE_KIND = { J: ['J', -1], L: ['L', 1], 12: ['12', -1], 34: ['34', 1] };
const int = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.round(Number(v)) : d);

// data：{ …, w, h, draw, ents }。返す物：tiles をそろえたデータ。draw が無ければ、置く物の repeat だけを広げる。issues：おかしな指示（検査が出す）
export function expandDraw(data) {
  if (!data || typeof data !== 'object') return data;
  const issues = [], out = { ...data };
  if (Array.isArray(data.draw) && !Array.isArray(data.tiles)) {
    const w = Math.max(1, Math.min(400, int(data.w, 60))), h = Math.max(1, Math.min(160, int(data.h, 20)));
    const g = Array.from({ length: h }, () => Array(w).fill('.'));
    const put = (x, y, ch) => { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = ch; };
    data.draw.slice(0, 5000).forEach((c, i) => {
      if (!Array.isArray(c) || typeof c[0] !== 'string') { issues.push([`draw の ${i + 1} 番目が、指示の形でない`]); return; }
      if (c[0] === 'slope') {
        const [, x, y, n, kind = 'J', under = '#', bottom] = c, k = SLOPE_KIND[kind], x0 = int(x, NaN), y0 = int(y, NaN), m = Math.min(400, int(n, 1));
        if (!k || !Number.isFinite(x0) || !Number.isFinite(y0)) { issues.push([`draw の ${i + 1} 番目の坂は ["slope", x, y, 個数, "J"・"L"・"12"・"34"]`, x0, y0]); return; }
        if (int(bottom, y0) >= h) issues.push([`draw の ${i + 1} 番目の坂の、下に敷く行 ${bottom} が、ステージの外（y は 0〜${h - 1}）`, x0, y0]);
        const deep = Math.min(h - 1, int(bottom, 0)); // 大きすぎる数で、止まらないように
        const last = [x0 + m * k[0].length - 1, y0 + (m - 1) * k[1]];
        if (x0 < 0 || last[0] >= w || Math.min(y0, last[1]) < 0 || Math.max(y0, last[1]) >= h) issues.push([`draw の ${i + 1} 番目の坂が、ステージの外へ出ている`, x0, y0]);
        for (let j = 0; j < m; j += 1) [...k[0]].forEach((ch, q) => {
          const sx = x0 + j * k[0].length + q, sy = y0 + j * k[1];
          put(sx, sy, ch);
          for (let b = sy + 1; b <= Math.max(sy + 1, deep); b += 1) put(sx, b, String(under)[0] || '#');
        });
        return;
      }
      const ch = c[0], x0 = int(c[1], NaN), y0 = int(c[2], NaN), x1 = int(c[3], x0), y1 = int(c[4], y0);
      if ([...ch].length !== 1 || !Number.isFinite(x0) || !Number.isFinite(y0)) { issues.push([`draw の ${i + 1} 番目は ["文字1つ", x0, y0, x1, y1]`, x0, y0]); return; }
      const [a, b] = [Math.min(x0, x1), Math.max(x0, x1)], [t, u] = [Math.min(y0, y1), Math.max(y0, y1)];
      if (a < 0 || t < 0 || b >= w || u >= h) issues.push([`draw の ${i + 1} 番目（"${ch}"）が、ステージの外へ出ている（x は 0〜${w - 1}、y は 0〜${h - 1}）`, a, t]);
      for (let y = Math.max(0, t); y <= Math.min(h - 1, u); y += 1) for (let x = Math.max(0, a); x <= Math.min(w - 1, b); x += 1) g[y][x] = ch;
    });
    out.w = w; out.h = h; out.tiles = g.map((r) => r.join(''));
  }
  delete out.draw;
  if (Array.isArray(data.ents) && data.ents.some((e) => e && e.repeat !== undefined)) {
    out.ents = data.ents.flatMap((e) => {
      if (!e || e.repeat === undefined) return [e];
      const { repeat, ...one } = e, [n, dx, dy] = [].concat(repeat);
      if (!Number.isFinite(Number(n))) { issues.push(['repeat は [個数, 横の間, 縦の間]', e.x, e.y]); return [one]; }
      return Array.from({ length: Math.max(1, Math.min(200, int(n, 1))) }, (_, i) => ({ ...one, x: Number(one.x) + i * int(dx, 1), y: Number(one.y) + i * int(dy, 0) }));
    });
  }
  if (issues.length) Object.defineProperty(out, 'issues', { value: issues, enumerable: false });
  return out;
}
