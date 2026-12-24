# 色ちがい（2Pカラー）の動きの絵を、元の絵から色相だけ回して作る（形・コマの並び・切り出しは元とまったく同じ）。
# 使い方: python tools/recolor-2p.py <元のフォルダ> <出力フォルダ> [回す角度=-140] [回しはじめの色相=356] [回し終わりの色相=6] [S0=0] [S1=0.001]
#   S0・S1：あざやかさ（0〜1）が S0 より下の画素は回さず、S0〜S1 の間はなだらかに混ぜる（肌や髪の淡い色を残す）
# 例（夜桜はなびの「ネイビー」。えんじの服だけ紺へ）: python tools/recolor-2p.py assets/sprites/hanabi assets/sprites/hanabi-2p -140 356 6 0.50 0.60
# ピンク〜えんじ（色相 330〜356）を、決めた角度だけ回す。肌（色相 9 から先）は回さない。あいだ（356〜6）は、なだらかにつなぐ。
# JSON（コマの並びと外枠）は、そのまま写す。できた絵は、顔を拡大して、肌・口・ほおに色が乗っていないかを目で見る。
import sys, os, shutil, glob
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
rot = float(sys.argv[3]) if len(sys.argv) > 3 else -140.0
h0 = float(sys.argv[4]) if len(sys.argv) > 4 else 356.0
h1 = float(sys.argv[5]) if len(sys.argv) > 5 else 6.0
S0 = float(sys.argv[6]) if len(sys.argv) > 6 else 0.0   # あざやかさがこれより下の色は回さない（S0〜S1 でなだらかに）
S1 = float(sys.argv[7]) if len(sys.argv) > 7 else 0.001
os.makedirs(dst, exist_ok=True)

def rgb2hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = rgb.max(-1); mn = rgb.min(-1); d = mx - mn
    dd = np.maximum(d, 1e-9)
    h = np.where(mx == r, ((g - b) / dd) % 6, np.where(mx == g, (b - r) / dd + 2, (r - g) / dd + 4)) * 60
    h = np.where(d < 1e-9, 0, h)
    s = np.where(mx > 0, d / np.maximum(mx, 1e-9), 0)
    return h, s, mx

def hsv2rgb(h, s, v):
    h6 = (h % 360) / 60; i = np.floor(h6); f = h6 - i
    p = v * (1 - s); q = v * (1 - s * f); t = v * (1 - s * (1 - f))
    i = i.astype(int) % 6
    r = np.choose(i, [v, q, p, p, t, v]); g = np.choose(i, [t, v, v, q, p, p]); b = np.choose(i, [p, p, t, v, v, q])
    return np.stack([r, g, b], -1)

def weight(h):
    # 330〜h0 は 1、h0〜（360をまたいで）h1 は 1→0、ほかは 0。320〜330 は 0→1
    x = np.where(h > 180, h - 360, h)            # -180〜180（赤が 0）
    a0, a1 = h0 - 360, h1
    w = np.clip((a1 - x) / (a1 - a0), 0, 1)
    w = w * w * (3 - 2 * w)
    lo = np.clip((x + 40) / 10, 0, 1)             # 320〜330 で立ち上げる
    return np.where(x > a1, 0, w * lo)

for png in sorted(glob.glob(os.path.join(src, '*.png'))):
    im = np.array(Image.open(png).convert('RGBA')).astype(np.float64)
    rgb = im[..., :3] / 255.0
    h, s, v = rgb2hsv(rgb)
    w = weight(h) * np.clip((s - S0) / (S1 - S0), 0, 1) ** 1.0
    out = hsv2rgb(h + rot * w, s, v)
    im[..., :3] = np.clip(np.round(out * 255), 0, 255)
    name = os.path.basename(png)
    Image.fromarray(im.astype(np.uint8), 'RGBA').save(os.path.join(dst, name), optimize=True)
    js = png[:-4] + '.json'
    if os.path.exists(js): shutil.copyfile(js, os.path.join(dst, os.path.basename(js)))
    print(name)
