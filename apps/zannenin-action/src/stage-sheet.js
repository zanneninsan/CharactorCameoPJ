// ステージを、方眼紙に書くように組み立てる小さな道具。からくりステージ（trick-levels.js）と、第二章（chapter2.js）が使う。
// 方眼紙。x は左から、y は上から（どちらも 0 はじまり）。fill は両端をふくむ。
// できる物は、手引きに書いてある「塗る指示」（draw と repeat。src/stage-draw.js）の形。手引きの手本に、そのまま載る
export function sheet(name, theme, w, h) {
  const draw = [], ents = [];
  const s = {
    fill(x0, y0, x1, y1, ch) { draw.push(x0 === x1 && y0 === y1 ? [ch, x0, y0] : [ch, x0, y0, x1, y1]); return s; },
    // 坂：左の端 (x, y) から右へ n 個。kind は J・L・12・34、under は下に敷く文字（~ ならすべる坂）、bottom はどの行まで敷くか（src/stage-draw.js）
    slope(x, y, n, kind, under = '#', bottom = undefined) { draw.push(['slope', x, y, n, kind, under, ...(bottom === undefined ? [] : [bottom])]); return s; },
    ent(t, x, y, props = {}) { ents.push({ t, x, y, ...props }); return s; },
    sign(x, y, text) { return s.ent('sign', x, y, { text }); },
    coins(x, y, n, dx = 1, dy = 0) { return s.ent('coin', x, y, n > 1 ? { repeat: [n, dx, dy] } : {}); },
    done: () => ({ version: 2, name, theme, w, h, draw, ents }),
  };
  return s;
}
