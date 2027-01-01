// 画面を1回描かせて、「大きく立たせたキャラの絵」と「札・ボタン・字・印」の場所を、描いた順に書き取る。tools/stand-play.mjs が使う。
// 本物の画面の draw をそのまま呼ぶので、置き場所の表を別に持たない（画面を直せば、測る物も替わる）。
// 字の幅は、全角＝字の大きさ、半角＝その 0.56 倍と見なす（書体は読まない。実物よりわずかに広い）。

const wide = (s) => [...String(s)].reduce((n, c) => n + (c.codePointAt(0) < 0x2000 ? 0.56 : 1), 0);
const sizeOf = (font) => Number(/([\d.]+)px/.exec(font || '')?.[1] || 10);

// people：{ 絵の Image → { name, sheet } }（見張るキャラの絵）。返す物：{ x, y, w, h, kind:'body'|'box'|'text'|'dot'|'pic', what, n（描いた順） } の並び
export function record(draw, people) {
  const out = [];
  let m = [1, 0, 0, 1, 0, 0], path = [];
  const S = { font: '10px x', textAlign: 'left', textBaseline: 'alphabetic', letterSpacing: '0px', globalAlpha: 1 }, stack = [];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const add = (kind, x, y, w, h, what) => {
    if (S.globalAlpha < 0.05 || !(w && h)) return;
    const p = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => [m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]]);
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), l = Math.min(...xs), t = Math.min(...ys);
    out.push({ kind, x: l, y: t, w: Math.max(...xs) - l, h: Math.max(...ys) - t, what, n: out.length });
  };
  const width = (s) => wide(s) * sizeOf(S.font) + [...String(s)].length * (parseFloat(S.letterSpacing) || 0);
  const text = (s, x, y, max) => {
    if (!String(s).trim()) return;
    const z = sizeOf(S.font), w = Math.min(width(s), max ?? Infinity);
    const l = S.textAlign === 'center' ? x - w / 2 : S.textAlign === 'right' || S.textAlign === 'end' ? x - w : x;
    add('text', l, S.textBaseline === 'middle' ? y - z / 2 : S.textBaseline === 'top' ? y : y - z * 0.86, w, z, String(s));
  };
  const paint = () => { for (const r of path) add(...r); };
  const api = {
    save() { stack.push([m, { ...S }]); }, restore() { const b = stack.pop(); if (b) { [m] = b; Object.assign(S, b[1]); } },
    translate(x, y) { m = mul(m, [1, 0, 0, 1, x, y]); }, scale(x, y) { m = mul(m, [x, 0, 0, y, 0, 0]); },
    rotate(a) { m = mul(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); }, transform(...a) { m = mul(m, a); }, setTransform(...a) { m = a.length === 6 ? a : [1, 0, 0, 1, 0, 0]; },
    beginPath() { path = []; },
    roundRect(x, y, w, h) { path.push(['box', x, y, w, h, '札']); }, rect(x, y, w, h) { path.push(['box', x, y, w, h, '札']); },
    arc(x, y, r) { path.push([r <= 24 ? 'dot' : 'glow', x - r, y - r, r * 2, r * 2, '印']); }, ellipse(x, y, a, b) { path.push(['glow', x - a, y - b, a * 2, b * 2, '影']); },
    fill: paint, stroke: paint,
    fillRect(x, y, w, h) { add('box', x, y, w, h, '四角'); }, strokeRect(x, y, w, h) { add('box', x, y, w, h, '枠'); },
    fillText: text, strokeText: text, measureText: (s) => ({ width: width(s) }),
    drawImage(im, ...a) {
      const who = people.get(im);
      if (!who || a.length < 8) { const [x, y, w, h] = a.length < 8 ? a : a.slice(4); add('pic', x, y, w ?? im.width, h ?? im.height, im.__src || '絵'); return; }
      const [sx, sy, sw, sh, dx, dy, dw, dh] = a, s = who.sheet, i = Math.round(sy / s.ch) * s.cols + Math.round(sx / s.cw), b = s.bbox[i], k = dw / sw, q = dh / sh;
      add('body', dx + b.x * k, dy + b.y * q, b.w * k, b.h * q, `${who.name}:${i}`);
    },
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    canvas: { width: 1280, height: 720 },
  };
  draw(new Proxy(S, { get: (t, k) => (k in api ? api[k] : k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } }));
  return out;
}
