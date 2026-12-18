# OGP画像（共有したときに出る絵、1200×630）を作る。題名画面と同じ組み方で、題名の絵にロゴを載せる。
# 使い方: python tools/make-ogp.py           （assets/ui/ogp.jpg を作り直す）
# 絵そのものは変えない（切り出し・縮小・重ねるだけ）。題名の絵かロゴを差し替えたら、もう一度実行する。
import os
from PIL import Image, ImageFilter

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
W, H = 1200, 630
BG = (21, 18, 23)


def cover(im, w, h, fy=0.5):
    """縦横比を保って、w×h をすき間なく埋める大きさに縮めて切り出す。fy は縦の切り出し位置（0=上、1=下）。"""
    k = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x = (im.width - w) // 2
    y = round((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def main():
    kv = Image.open(os.path.join(ROOT, 'assets/ui/title-kv.jpg')).convert('RGB')
    logo = Image.open(os.path.join(ROOT, 'assets/ui/logo-title.png')).convert('RGBA')

    out = cover(kv, W, H, 0.3).convert('RGBA')

    # 左から右へ薄くなる暗い幕（題名画面と同じ濃さ：左 0.92、6割の所 0.45、右端 0）
    shade = Image.new('L', (W, 1))
    end = W * 0.7
    px = []
    for x in range(W):
        t = min(1.0, x / end)
        a = 0.92 + (0.45 - 0.92) * (t / 0.6) if t < 0.6 else 0.45 * (1 - (t - 0.6) / 0.4)
        px.append(round(255 * max(0.0, a)))
    shade.putdata(px)
    veil = Image.new('RGBA', (W, H), BG + (255,))
    veil.putalpha(shade.resize((W, H)))
    out = Image.alpha_composite(out, veil)

    # ロゴ（左寄せ、縦は中央）。後ろに金色の光をにじませる
    lw = 600
    lh = round(lw * logo.height / logo.width)
    logo = logo.resize((lw, lh), Image.LANCZOS)
    lx, ly = 40, (H - lh) // 2
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    tint = Image.new('RGBA', (lw, lh), (255, 216, 74, 255))
    tint.putalpha(logo.getchannel('A').point(lambda v: round(v * 0.6)))
    glow.paste(tint, (lx, ly), tint)
    out = Image.alpha_composite(out, glow.filter(ImageFilter.GaussianBlur(16)))
    out.alpha_composite(logo, (lx, ly))

    dst = os.path.join(ROOT, 'assets/ui/ogp.jpg')
    out.convert('RGB').save(dst, 'JPEG', quality=90, optimize=True)
    print(dst, out.size, os.path.getsize(dst), 'bytes')


main()
