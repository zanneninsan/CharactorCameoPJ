"""緑の背景を抜いたあと、ふちに残ったくすんだ緑・黄緑の色みを、内側の色みへ寄せる（任意の段）。

明るさとアルファは変えない。だから、輪郭の線の濃さ・形・切り抜きはそのまま。変えるのは、ふちの画素の色みだけ。
"""
import cv2
import numpy as np

from .core import LUMA, _ellipse, fill_void, luma, smoothstep

BODY = 200          # これ以上のアルファを、絵の中身とみなす（少し透けた布も、中身に入れる）
INNER = 3           # 透ける側から、これだけ内側へ入った画素を「汚れていない色」の見本にする
REACH = (6, 14)     # 見本までの距離（画素）。近ければ全部、遠ければ効かせない（細い毛先を、よその色で塗らない）
NEAR = 7            # この近さに、同じくらい緑・水色・黄色の中身があれば、もともとの色とみなして守る
VIVID = (165, 85)   # いちばん強い色がこれより明るく、色の差がこれより大きい画素は、細くても、もともとの色とみなす（金のふち・光の線）
EXCESS = (0.05, 0.16)     # 中身より、これだけ緑に寄っていたら直しはじめる／全部直す（明るさに対する割合）


# 直す所。soft＝透ける画素だけ、ring＝その内側2画素の、不透明な画素も
DEPTH = {'soft': 0, 'ring': 2}


def greenness(rgb):
    """緑への寄り（明るさに対する割合）。緑・黄緑・黄・青緑で大きく、赤紫で負になる。"""
    return (rgb[..., 1] - (rgb[..., 0] + rgb[..., 2]) / 2) / (luma(rgb) + 12)


def _inner(alpha):
    pad = cv2.copyMakeBorder((alpha >= BODY).astype(np.uint8), 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)
    return cv2.erode(pad, _ellipse(INNER))[1:-1, 1:-1] > 0


def excess(im):
    """画素ごとの、内側と比べた緑への寄りすぎ（0 以上）と、内側の見本の色。見本が遠い所は 0。"""
    a, rgb = im[..., 3], im[..., :3].astype(np.float32)
    inner = _inner(a)
    if not inner.any():
        return np.zeros(a.shape, np.float32), rgb
    near = fill_void(cv2.GaussianBlur(rgb, (0, 0), 1.0), inner)
    top = rgb.max(-1)
    vivid = (a > 16) & (top > VIVID[0]) & (top - rgb.min(-1) > VIVID[1])
    own = cv2.dilate(np.where(inner | vivid, greenness(rgb), -9).astype(np.float32), _ellipse(NEAR), borderType=cv2.BORDER_CONSTANT, borderValue=-9)
    far = cv2.distanceTransform((~inner).astype(np.uint8), cv2.DIST_L2, 5)
    over = np.clip(greenness(rgb) - np.maximum(own, greenness(near)), 0, None)
    return over * (1 - smoothstep(far, *REACH)), near


def rim(alpha, depth):
    """直してよい画素。depth＝透ける画素に加えて、内側の何画素まで含めるか。"""
    soft = (alpha > 0) & (alpha < 255)
    if not depth:
        return soft
    d = cv2.distanceTransform(cv2.copyMakeBorder((alpha == 255).astype(np.uint8), 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0), cv2.DIST_L2, 5)[1:-1, 1:-1]
    return soft | ((alpha == 255) & (d < depth + 0.5))


def defringe(im, place='soft'):
    """uint8 の RGBA を受けて返す。アルファは変えない。"""
    if im.shape[2] != 4:
        raise ValueError('透明（アルファ）の無い絵には、直すふちが無い')
    over, near = excess(im)
    rgb = im[..., :3].astype(np.float32)
    y = luma(rgb)
    dim = np.minimum(y / np.maximum(luma(near), 1), 1)[..., None]      # 暗い線では色みも弱める。明るい所でも、内側より強い色みにはしない
    tint = (near - luma(near)[..., None]) * dim                         # 内側の色み（明るさは元のまま）
    top = tint.max(-1)                                                  # 255 を超えるぶんは、同じ明るさのまま白へ寄せる
    tint = y[..., None] + tint * np.where(y + top > 255, (255 - y) / np.maximum(top, 1e-3), 1)[..., None]
    w = np.where(rim(im[..., 3], DEPTH[place]), smoothstep(over, *EXCESS), 0)[..., None]
    res = im.copy()
    res[..., :3] = np.where(w > 0, np.clip(np.rint(rgb + (tint - rgb) * w), 0, 255), im[..., :3]).astype(np.uint8)
    return res


def measure(im):
    """直す前後で比べる数字：透ける画素と、その内側2画素のうち、緑に寄りすぎた画素の割合（%）。"""
    over, _ = excess(im)
    a = im[..., 3]
    soft = (a > 16) & (a < 255)
    ring = rim(a, 2) & (a == 255)
    return {k: round(100 * float((over[m] > EXCESS[1]).mean()), 1) if m.any() else 0.0 for k, m in (('soft', soft), ('ring', ring))}
