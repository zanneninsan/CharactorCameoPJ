"""1色で塗る設計の色面（黒い服など）に乗った、ゆるい濃淡（もやもや）を取る、任意の段。

色面は、色の範囲で選ぶ（キャラごとに、表か引数で「この色の、この幅」と指定する）。その中で、線・影の段の境目・ひだを壁とみなし、
**壁を越えない道のり**の近さだけで平均する。だから、影の段は段のまま残り、壁の両側の色は混ざらない。
色を何段かに分けて塗り直すのではないので、なだらかに変わる所に新しい段はできない。
"""
import cv2
import numpy as np

from .core import _ellipse, fill_void, luma, smoothstep

# reach＝ならす道のり（画素）、limit＝変えてよい上限（階調）。遠くまでならすほど、1色に近づく
STRENGTH = {
    'weak':   dict(reach=10.0, limit=4.0),
    'mid':    dict(reach=28.0, limit=7.0),
    'strong': dict(reach=80.0, limit=11.0),
}
SOFT = 0.8              # 急さを測る前のぼかし（画素）。残った粒を壁と見まちがえないため
WALL = (0.8, 2.0)       # 1画素あたりの変わり方（階調）。これよりゆるければならす相手、急なら壁。間は、なだらかに
BODY = 3                # 色面の、いちばん太い所の半径がこれ（画素）より細い物は、線・まつ毛・瞳のふちとみなして外す
AREA = 200              # これより小さい色面（画素数）も外す
EDGE = 0.35             # 色の範囲の端の、効きを弱めていく幅（指定した幅に対する割合）


def pick(rgb, solid, colors):
    """色の範囲に入る度合い（0〜1）。colors＝[(R, G, B, 幅), …]。幅は、3色それぞれの差のいちばん大きいもの（階調）。"""
    f = cv2.GaussianBlur(fill_void(rgb, solid), (0, 0), 1.2)
    out = np.zeros(solid.shape, np.float32)
    for *c, width in colors:
        d = np.abs(f - np.array(c, np.float32)).max(-1)
        out = np.maximum(out, 1 - smoothstep(d, width * (1 - EDGE), width))
    out = np.where(solid, out, 0)
    # 細い所・小さい所は、色が合っていても選ばない（髪の線、まつ毛、瞳）
    pad = cv2.copyMakeBorder((out > 0).astype(np.uint8), 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)
    body = cv2.erode(pad, _ellipse(BODY))[1:-1, 1:-1] > 0
    n, lab, stat, _ = cv2.connectedComponentsWithStats((out > 0).astype(np.uint8), connectivity=4)
    good = np.bincount(lab[body], minlength=n) >= 20
    good &= stat[:, cv2.CC_STAT_AREA] >= AREA
    good[0] = False
    return np.where(good[lab], out, 0)


def walls(rgb, solid):
    """0＝平ら、1＝線・影の段の境目・ひだ。となりの画素との差の急さで見る。

    もやもやは、数十画素かけて数階調しか変わらない。線・影の段・ひだは、数画素で数階調より大きく変わる。
    急な所だけを壁にするので、壁は線や境目のすぐそばだけで済み、ひだの間の細い面まで届く。
    """
    f = cv2.GaussianBlur(fill_void(rgb, solid), (0, 0), SOFT)
    gx = cv2.Sobel(f, cv2.CV_32F, 1, 0, ksize=3) / 8
    gy = cv2.Sobel(f, cv2.CV_32F, 0, 1, ksize=3) / 8
    return smoothstep(np.sqrt(gx * gx + gy * gy).max(-1), *WALL)


def _sweep(v, d, reach):
    """横方向の往復で、道のり d（となりの画素までの遠さ）に応じて混ぜる。v＝[高さ, 幅, 成分]。"""
    a = np.exp(-1.414 * d / reach)[..., None]
    out = v.copy()
    for x in range(1, v.shape[1]):
        out[:, x] += (out[:, x - 1] - out[:, x]) * a[:, x]
    for x in range(v.shape[1] - 2, -1, -1):
        out[:, x] += (out[:, x + 1] - out[:, x]) * a[:, x + 1]
    return out


def level(rgb, weight, wall, reach, passes=4):
    """壁を越えない道のりで、重みつきの平均を取る。"""
    far = 1 + 400 * wall
    dx = np.ones_like(wall)
    dy = np.ones_like(wall)
    dx[:, 1:] = np.maximum(far[:, 1:], far[:, :-1])
    dy[1:] = np.maximum(far[1:], far[:-1])
    v = np.dstack([rgb * weight[..., None], weight]).astype(np.float32)
    for i in range(passes):
        r = reach * 1.732 * 2.0 ** (passes - i - 1) / np.sqrt(4.0 ** passes - 1)
        v = _sweep(v, dx, r)
        v = _sweep(v.transpose(1, 0, 2), dy.T, r).transpose(1, 0, 2)
    return v[..., :3] / np.maximum(v[..., 3:], 1e-4), v[..., 3]


def regions(im, colors):
    """数字を測る面の番号（0＝測らない）。選んだ色面のうち、壁から離れた所を、つながりごとに分けた物。"""
    rgb, solid = im[..., :3].astype(np.float32), im[..., 3] == 255 if im.shape[2] == 4 else np.ones(im.shape[:2], bool)
    ok = (pick(rgb, solid, colors) > 0.9) & (walls(rgb, solid) < 0.05)
    n, lab, stat, _ = cv2.connectedComponentsWithStats(ok.astype(np.uint8), connectivity=4)
    keep = stat[:, cv2.CC_STAT_AREA] >= AREA
    keep[0] = False
    return np.where(keep[lab], lab, 0)


def haze(im, lab):
    """もやもや：1つの面の中の、2画素より大きいゆるい濃淡（階調の標準偏差。面の平均からの差）。面が無ければ None。"""
    m = lab > 0
    if not m.any():
        return None
    w = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 2.0)
    n = np.maximum(np.bincount(lab[m]), 1)
    s = 0.0
    for c in range(3):
        v = cv2.GaussianBlur(np.where(m, im[..., c], 0).astype(np.float32), (0, 0), 2.0) / np.maximum(w, 1e-4)
        mean = np.bincount(lab[m], weights=v[m]) / n
        s += float(np.mean((v[m] - mean[lab[m]]) ** 2)) / 3
    return round(s ** 0.5, 2)


def tone(im, lab):
    """選んだ色面の、明るさの平均（階調）。コマごとに比べて、ちらつきを見る。"""
    m = lab > 0
    return round(float(luma(im[..., :3].astype(np.float32))[m].mean()), 2) if m.sum() >= AREA else None


def flatten_rgba(im, colors, strength):
    """uint8 の RGB か RGBA。透ける画素と、選ばれない画素は、1つも変えない。"""
    solid = im[..., 3] == 255 if im.shape[2] == 4 else np.ones(im.shape[:2], bool)
    out = im.copy()
    r = flatten(im[..., :3].astype(np.float32), solid, colors, **STRENGTH[strength])
    out[..., :3][solid] = np.clip(np.rint(r), 0, 255).astype(np.uint8)[solid]
    return out


def flatten(rgb, solid, colors, reach, limit):
    """rgb（float。先に粒を取っておく）を受けて、選んだ色面のゆるい濃淡だけを取って返す。"""
    if not solid.any():
        return rgb
    sel = pick(rgb, solid, colors)
    if not (sel > 0).any():
        return rgb
    ys, xs = np.where(sel > 0)
    box = (slice(max(ys.min() - 8, 0), ys.max() + 9), slice(max(xs.min() - 8, 0), xs.max() + 9))
    r, s, m = rgb[box], solid[box], sel[box]
    wall = walls(r, s)
    keep = m * (1 - wall)
    base, got = level(r, keep, np.maximum(wall, 1 - m), reach)
    d = np.where((got > 1e-3)[..., None], base - r, 0)
    size = np.abs(d).max(-1, keepdims=True)
    d = d * np.where(size > limit, limit / np.maximum(size, 1e-4), 1)
    out = rgb.copy()
    out[box] = r + d * keep[..., None]
    return out
