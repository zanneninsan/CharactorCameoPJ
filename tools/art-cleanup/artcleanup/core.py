"""絵の仕上げの本体：色面の粒・ムラを取り、主線を締める（NumPy と OpenCV だけ。学習モデルも通信も使わない）。

色は、元の画素とすぐ近くの画素の混ぜ合わせで作る（主線の芯だけは、ink の割合だけ暗くする）。新しい線や形は足さない。
透明な画素（アルファ < 255）は、色もアルファも一切変えない。はみ出し・ふちの幅は元のまま。
緑抜きの残りのふちの色を直す段だけは別（fringe.py。頼んだときだけ動き、透ける画素の色みを変える）。
"""
import cv2
import numpy as np

VERSION = '1.3.0'

# 方式
#   smooth … 色面の粒・ムラだけを取る。線の画素は元のまま
#   line   … smooth に、主線の引き締めを足す
MODES = ('smooth', 'line')

# 強さ。sigma_s＝ならす広さ（画素）、sigma_r＝同じ面とみなす色の差（3色の差の合計）、limit＝消してよい差の上限（3色の最大、階調）、
# keep＝線・境目として守りはじめる濃さの差（階調）、crisp＝線の断面を締める強さ、ink＝もともと濃い主線をさらに濃くする割合
STRENGTH = {
    'weak':   dict(sigma_s=3.0, sigma_r=9.0,  limit=5.0,  keep=5.0, crisp=0.7, ink=0.00),
    'mid':    dict(sigma_s=5.0, sigma_r=14.0, limit=8.0,  keep=7.0, crisp=1.4, ink=0.08),
    'strong': dict(sigma_s=8.0, sigma_r=22.0, limit=13.0, keep=10.0, crisp=2.4, ink=0.16),
}

LUMA = np.array([0.299, 0.587, 0.114], np.float32)
INK_LUMA = (60, 95)     # 主線の芯が、これより暗ければ締める／明るければ触らない（明るさ 0〜255）
THIN = (2.5, 4.5)       # 向きのそろった薄い線を、これより強ければ守る（階調。どの強さでも同じ）
VOID = -600.0   # 透明な画素に入れる値。色の差が大きくなり、ならしの相手に選ばれない


def smoothstep(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def luma(rgb):
    return rgb @ LUMA


def _ellipse(r):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def local_range(v, solid, k):
    """不透明な画素だけで見た、まわりの最小と最大。"""
    lo = cv2.erode(np.where(solid, v, 1e4).astype(np.float32), k, borderType=cv2.BORDER_CONSTANT, borderValue=1e4)
    hi = cv2.dilate(np.where(solid, v, -1e4).astype(np.float32), k, borderType=cv2.BORDER_CONSTANT, borderValue=-1e4)
    return lo, hi


def fill_void(rgb, solid):
    """透明な所を、いちばん近い不透明な画素の色で埋める（ぼかすときに、ふちが透明側の色に引かれないように）。"""
    if solid.all() or not solid.any():
        return rgb.copy()
    _, lab = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.where(solid)
    table = np.zeros((lab.max() + 1, 3), np.float32)
    table[lab[ys, xs]] = rgb[ys, xs]
    return table[lab]


def line_strength(rgb, solid):
    """線・境目の強さ（階調）。細い暗い線・細い明るい線・色の境目の、どれか大きいもの。"""
    f = cv2.GaussianBlur(fill_void(rgb, solid), (0, 0), 0.7)
    out = np.zeros(rgb.shape[:2], np.float32)
    k = _ellipse(3)
    for c in (luma(f), f[..., 0], f[..., 1], f[..., 2]):
        dark = cv2.morphologyEx(c, cv2.MORPH_BLACKHAT, k)
        light = cv2.morphologyEx(c, cv2.MORPH_TOPHAT, k)
        gx, gy = cv2.Sobel(c, cv2.CV_32F, 1, 0, scale=0.25), cv2.Sobel(c, cv2.CV_32F, 0, 1, scale=0.25)
        out = np.maximum(out, np.maximum(np.maximum(dark, light), cv2.magnitude(gx, gy)))
    return out


def _along_kernels(length=13, n=12, r=7):
    """向きごとに、線に沿ってならす重みと、両どなり（3.5画素ほど横）へのずれ (dy, dx)。"""
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32)
    out = []
    for i in range(n):
        t = np.pi * i / n
        along, across = xx * np.cos(t) + yy * np.sin(t), -xx * np.sin(t) + yy * np.cos(t)
        k = np.exp(-(along / (length / 3)) ** 2 / 2 - (across / 0.8) ** 2 / 2)
        out.append(((k / k.sum()).astype(np.float32), (round(3.5 * np.cos(t)), round(-3.5 * np.sin(t)))))
    return out


def thin_lines(rgb, solid):
    """薄くても、向きのそろった細い線の強さ（階調）。服のひだ・髪の中の線など。

    線に沿ってならしてから、両どなりとの差を見るので、同じ薄さの粒やムラとは分かれる。両側より暗い（明るい）所だけを線とする。
    """
    f = fill_void(rgb, solid)
    h, w = solid.shape
    best = np.zeros((h, w), np.float32)
    f = np.dstack([luma(f), f[..., 0], f[..., 2]])
    for k, (dy, dx) in _along_kernels():
        m = cv2.copyMakeBorder(cv2.filter2D(f, -1, k, borderType=cv2.BORDER_REPLICATE), 4, 4, 4, 4, cv2.BORDER_REPLICATE)
        mid, a, b = (m[4 + s * dy:4 + s * dy + h, 4 + s * dx:4 + s * dx + w] for s in (0, 1, -1))
        best = np.maximum(best, np.maximum(cv2.min(a, b) - mid, mid - cv2.max(a, b)).max(-1))
    return np.where(solid, best, 0)


def smooth_fill(rgb, solid, sigma_s, sigma_r, limit, keep, passes=2):
    """色面の粒・ムラを取る。線・境目と、limit より大きく変わる所は、元の画素のまま。"""
    base = rgb.copy()
    base[~solid] = VOID
    for _ in range(passes):
        base = cv2.bilateralFilter(base, 2 * int(np.ceil(1.6 * sigma_s)) + 1, sigma_r, sigma_s, borderType=cv2.BORDER_REPLICATE)
        base[~solid] = VOID
    change = np.where(solid[..., None], base - rgb, 0)
    size = np.abs(change).max(-1)
    line = cv2.dilate(line_strength(rgb, solid), np.ones((3, 3), np.uint8))
    thin = cv2.dilate(thin_lines(rgb, solid), np.ones((3, 3), np.uint8))
    w = (1 - smoothstep(line, keep, keep * 2)) * (1 - smoothstep(thin, *THIN)) * (1 - smoothstep(size, limit, limit * 1.6))
    return rgb + change * w[..., None]


def tighten_lines(rgb, solid, crisp, ink):
    """もともと黒い主線だけを締める：線のふちのにじみを、線の色か塗りの色へ寄せ、芯を少し濃くする。

    2倍に広げて締めてから戻すので、斜めの線が階段状にならない。線のない所は1階調も変わらない。
    淡い色で描いた線（白いまつ毛・目のふち・髪の中の線）は、芯が黒くないので効かない。
    """
    h, w = rgb.shape[:2]
    f = fill_void(rgb, solid).astype(np.float32)
    y = luma(f)
    dark = cv2.morphologyEx(cv2.GaussianBlur(y, (0, 0), 0.6), cv2.MORPH_BLACKHAT, _ellipse(3))
    core, _ = local_range(y, solid, np.ones((3, 3), np.uint8))       # そばの、いちばん暗い画素＝線の芯の明るさ
    weight = smoothstep(cv2.dilate(dark, np.ones((3, 3), np.uint8)), 35, 80) * (1 - smoothstep(core, *INK_LUMA))
    big = cv2.resize(f, (w * 2, h * 2), interpolation=cv2.INTER_CUBIC)
    lo, hi = cv2.erode(big, _ellipse(2)), cv2.dilate(big, _ellipse(2))
    sharp = np.clip(big + crisp * (big - cv2.GaussianBlur(big, (0, 0), 2.0)), lo, hi)
    delta = cv2.resize(sharp - big, (w, h), interpolation=cv2.INTER_AREA)
    out = f + delta * weight[..., None]
    if ink:
        body = smoothstep(dark, 35, 80) * (1 - smoothstep(y, *INK_LUMA))
        out = out * (1 - ink * body)[..., None]
    return np.where(solid[..., None], out, rgb)


def clean_rgba(im, mode='smooth', strength='mid', **over):
    """uint8 の RGB か RGBA を受けて、同じ大きさ・同じ形式で返す。アルファと、アルファ < 255 の画素の色は、1つも変えない。"""
    if mode not in MODES:
        raise ValueError(f'方式が無い：{mode}')
    p = {**STRENGTH[strength], **over}
    if set(p) - set(STRENGTH['mid']):
        raise ValueError(f'知らない設定：{sorted(set(p) - set(STRENGTH["mid"]))}')
    if im.dtype != np.uint8 or im.ndim != 3 or im.shape[2] not in (3, 4):
        raise ValueError('8ビットの RGB か RGBA だけ扱える')
    solid = im[..., 3] == 255 if im.shape[2] == 4 else np.ones(im.shape[:2], bool)
    if not solid.any():
        return im.copy()
    src = im[..., :3].astype(np.float32)
    out = smooth_fill(src, solid, p['sigma_s'], p['sigma_r'], p['limit'], p['keep'])
    if mode == 'line':
        out = tighten_lines(out, solid, p['crisp'], p['ink'])
    res = im.copy()
    res[..., :3][solid] = np.clip(np.rint(out), 0, 255).astype(np.uint8)[solid]
    return res


def clean_cells(im, cells, mode='smooth', strength='mid', **over):
    """動きのシート用。cells＝[(x, y, 幅, 高さ), …]。コマを1つずつ切り出して同じ処理を当て、同じ場所へ戻す。

    となりのコマの画素は混ざらない。コマの外の画素は変えない。
    """
    out = im.copy()
    for x, y, w, h in cells:
        out[y:y + h, x:x + w] = clean_rgba(im[y:y + h, x:x + w], mode, strength, **over)
    return out
