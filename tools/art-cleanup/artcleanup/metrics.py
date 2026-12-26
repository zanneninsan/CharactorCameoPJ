"""粒・ムラ・主線・ふちの数字と、処理の前後の差。数字は目安で、絵を見る代わりにはならない。"""
import cv2
import numpy as np

from .core import _ellipse, fill_void, line_strength, luma, thin_lines

EDGE = 10.0       # 線・境目とみなす強さ（階調）
AWAY = 4          # 線・境目・透明から、これだけ離れた画素を「平らな色面」とする


def _split(im):
    rgb = im[..., :3].astype(np.float32)
    solid = im[..., 3] == 255 if im.shape[2] == 4 else np.ones(im.shape[:2], bool)
    return rgb, solid


def _mblur(v, m, s):
    n = cv2.GaussianBlur(np.where(m, v, 0).astype(np.float32), (0, 0), s)
    d = cv2.GaussianBlur(m.astype(np.float32), (0, 0), s)
    return n / np.maximum(d, 1e-4), d


def flat_mask(im):
    rgb, solid = _split(im)
    bad = (line_strength(rgb, solid) > EDGE) | ~solid
    pad = cv2.copyMakeBorder(bad.astype(np.uint8), 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=1)
    return cv2.dilate(pad, _ellipse(AWAY))[1:-1, 1:-1] == 0


def _spread(sq):
    """ばらつき。残った薄い線や影の境目に引かれないよう、真ん中の値から求める（標準偏差に合わせた目盛り）。"""
    return round(float(np.sqrt(np.median(sq) / 0.789)), 3)      # 0.789＝自由度3のカイ二乗の中央値÷3


def flat_noise(im, mask=None):
    """平らな色面のばらつき（階調。標準偏差にあたる値）。grain＝1〜2画素の粒、mottle＝3〜16画素のムラ。明るさ3段と全体。"""
    rgb, _ = _split(im)
    m = flat_mask(im) if mask is None else mask
    y = luma(rgb)
    res = {'flat_px': int(m.sum())}
    if m.sum() < 400:
        return {**res, 'grain': None, 'mottle': None}
    g, r = np.zeros_like(y), np.zeros_like(y)
    for c in range(3):
        b1, _ = _mblur(rgb[..., c], m, 1.5)
        b2, d2 = _mblur(rgb[..., c], m, 8.0)
        g += (rgb[..., c] - b1) ** 2 / 3
        r += (b1 - b2) ** 2 / 3
    ok = m & (d2 > 0.25)
    res['grain'] = _spread(g[m])
    res['mottle'] = _spread(r[ok]) if ok.any() else None
    for name, sel in (('light', y >= 190), ('mid', (y >= 80) & (y < 190)), ('dark', y < 80)):
        s, so = m & sel, ok & sel
        if s.sum() >= 400 and so.any():
            res[name] = [_spread(g[s]), _spread(r[so])]
    return res


def steps(im, mask=None):
    """段（等高線）の目安：平らな色面で、となりの画素と2階調以上とぶ所の割合（%）。

    1階調の飛びは8ビットの絵の最小の刻みで、目には見えない。仕上げのあとで、この数字が前より増えたら、段が出ている。
    """
    m = flat_mask(im) if mask is None else mask
    c = im[..., :3].astype(np.int16)
    n, hit = 0, 0
    for a, b, ma, mb in ((c[1:], c[:-1], m[1:], m[:-1]), (c[:, 1:], c[:, :-1], m[:, 1:], m[:, :-1])):
        both = ma & mb
        n += int(both.sum())
        hit += int((np.abs(a - b).max(-1)[both] >= 2).sum())
    return round(100 * hit / n, 2) if n >= 400 else None


def _thin(m):
    """線を1画素の芯まで細らせる（Zhang-Suen）。"""
    m = np.pad(m.astype(np.uint8), 1)
    while True:
        n = 0
        for step in (0, 1):
            p = [np.roll(m, s, (0, 1)) for s in ((1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1))]
            b = sum(p)
            a = sum(((p[i] == 0) & (p[(i + 1) % 8] == 1)).astype(np.uint8) for i in range(8))
            if step == 0:
                c = (p[0] * p[2] * p[4] == 0) & (p[2] * p[4] * p[6] == 0)
            else:
                c = (p[0] * p[2] * p[6] == 0) & (p[0] * p[4] * p[6] == 0)
            d = (m == 1) & (b >= 2) & (b <= 6) & (a == 1) & c
            n += int(d.sum())
            m[d] = 0
        if not n:
            return m[1:-1, 1:-1] > 0


def lines(im):
    """暗い主線の、まわりとの濃さの差（階調）と太さ（画素）。dark＝はっきりした線、faint＝薄い線（まつ毛・髪の中の線）。"""
    rgb, solid = _split(im)
    y = luma(fill_void(rgb, solid))
    close = cv2.morphologyEx(y, cv2.MORPH_CLOSE, _ellipse(4))
    c = np.where(solid, close - y, 0).astype(np.float32)
    peak = cv2.dilate(c, _ellipse(2))
    body = (c > peak * 0.5) & (c > 8)
    sk = _thin(body)
    res = {}
    for name, lo, hi in (('dark', 50, 999), ('faint', 12, 50)):
        s = sk & (peak >= lo) & (peak < hi)
        b = body & (peak >= lo) & (peak < hi)
        if s.sum() < 100:
            res[name] = None
            continue
        res[name] = {'contrast': round(float(np.median(peak[s])), 1), 'width': round(float(b.sum() / s.sum()), 2),
                     'len': int(s.sum())}
    return res


def edge_fringe(im):
    """透けたふち（0 < アルファ < 255）の量と、緑のにじみ（緑が赤・青の大きいほうを超える分の、すぐ内側との差）。"""
    if im.shape[2] != 4:
        return None
    a = im[..., 3]
    rgb = im[..., :3].astype(np.float32)
    soft = (a > 16) & (a < 255)
    inner = cv2.erode((a == 255).astype(np.uint8), _ellipse(3), borderValue=0) > 0
    if not soft.any() or not inner.any():
        return None
    near = fill_void(cv2.GaussianBlur(rgb, (0, 0), 1), inner)

    def green(c):
        return c[..., 1] - np.maximum(c[..., 0], c[..., 2])
    rim = (cv2.dilate(soft.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0) & (a > 16)
    ex = np.clip(green(rgb) - np.maximum(green(near), 0), 0, None)
    return {'soft_pct': round(100 * float(soft.sum()) / float((a > 0).sum()), 2), 'green_mean': round(float(ex[rim].mean()), 2),
            'green_pct': round(100 * float((ex[rim] > 12).mean()), 1)}


def change(a, b, zones=()):
    """前後の差。zones＝目・口のまわりなどの四角 [(x, y, 幅, 高さ), …]。形は、暗い画素の入れ替わりで見る。"""
    ra, solid = _split(a)
    rb, _ = _split(b)
    d = np.abs(ra - rb).max(-1)
    res = {'alpha_px': int((a[..., 3] != b[..., 3]).sum()) if a.shape[2] == 4 else 0,
           'soft_px': int((d[~solid] > 0).sum()),
           'mean': round(float(d[solid].mean()), 3) if solid.any() else 0.0, 'max': int(d.max()),
           'shift': [round(float(v), 3) for v in (rb - ra)[solid].mean(0)] if solid.any() else [0, 0, 0]}
    ta, tb = thin_lines(ra, solid), thin_lines(rb, solid)
    faint = (ta > 3) & (ta < 12)      # 服のひだ・髪の中の線など、薄い細い線。半分より薄くなったら、消えたと数える
    res['thin_kept_pct'] = round(100 * float((tb[faint] > ta[faint] / 2).mean()), 2) if faint.sum() >= 100 else None
    if len(zones):
        dz, flip, dark, grow, md = [], 0, 0, 0, []
        for x, y, w, h in zones:
            s = (slice(max(0, y), max(0, y + h)), slice(max(0, x), max(0, x + w)))
            ok = solid[s]
            if not ok.any():
                continue
            ya, yb = luma(ra[s]), luma(rb[s])
            p5, med = np.percentile(ya[ok], 5), np.median(ya[ok])
            dz.append(d[s][ok])
            if med - p5 < 24:        # 目も口もはっきりしない所（白い線の口など）は、形を測れない
                continue
            t = (p5 + med) / 2       # 目・まつ毛・口と、肌の間
            pa, pb = (ya < t) & ok, (yb < t) & ok
            flip += int((pa != pb).sum())
            dark += int(pa.sum())
            grow += int(pb.sum()) - int(pa.sum())
            md.append(float((yb - ya)[pa].mean()) if pa.any() else 0.0)
        if dz:
            v = np.concatenate(dz)
            res['zone'] = {'mean': round(float(v.mean()), 2), 'p99': round(float(np.percentile(v, 99)), 1),
                           'flip_pct': round(100 * flip / max(dark, 1), 2), 'area_pct': round(100 * grow / max(dark, 1), 2), 'dark_shift': round(float(np.mean(md)), 2) if md else None}
    return res
