# 提供ガイドの入口のページ（guide/）の OGP 画像（1200×630）と、ページの頭に敷く絵を作る。
#
# 使い方: python tools/make-guide-ogp.py                          （guide/ogp.jpg と guide/hero.jpg を作り直す）
#         python tools/make-guide-ogp.py --out 別の.jpg [--art 絵のフォルダ]  （試し書き。guide/ は変えない）
# 作り直したら、続けて node tools/make-guide-page.mjs を実行する（ページの絵のURLの ?v= が、絵の中身から決まるため）。
#
# 素材は tools/ogp-art/guide/（kv.jpg＝描き起こした絵、layout.json＝置き方と文）。題字は絵に焼かず、fonts-src/ の書体で組む。
# 部品（字の塗り・影・帯）は、ゲーム本体の OGP の道具（tools/make-ogp.py）の物を使う。ゲーム本体の OGP には触らない。
import importlib.util
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('make_ogp', os.path.join(HERE, 'make-ogp.py'))
og = importlib.util.module_from_spec(spec)
spec.loader.exec_module(og)
ROOT, W, H = og.ROOT, og.W, og.H
KAISEI, ZEN = 'KaiseiTokumin-ExtraBold.ttf', 'ZenKakuGothicNew-Black.ttf'
TOP, BOTTOM = (255, 250, 226), (228, 176, 48)  # 題字の塗り（上・下）


def place(kv, L):
    """絵を height の高さに縮めて (x, y) に置く。左と、空いた所は地の色へなじませる。"""
    a = L['art']
    k = a['height'] / kv.height
    im = kv.resize((round(kv.width * k), a['height']), Image.LANCZOS).convert('RGBA')
    ramp = np.clip(np.arange(im.width, dtype=np.float32) / a.get('fade', 240), 0, 1) ** 1.3
    im.putalpha(Image.fromarray((np.tile(ramp, (im.height, 1)) * 255).round().astype(np.uint8), 'L'))
    out = Image.new('RGBA', (W, H), tuple(L['ground']) + (255,))
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    layer.paste(im, (a['x'], a['y']))
    out.alpha_composite(layer)
    # 題字の下に敷く、横のぼかし（右へ行くほど薄い）
    veil = np.clip((L['veilTo'] - np.arange(W, dtype=np.float32)) / (L['veilTo'] - L['veilFrom']), 0, 1) * L['veilAlpha']
    v = np.zeros((H, W, 4), np.uint8)
    v[..., :3] = L['ground']
    v[..., 3] = (np.tile(veil, (H, 1)) * 255).round().astype(np.uint8)
    out.alpha_composite(Image.fromarray(v, 'RGBA'))
    return out


def text(out, s, name, size, x, y, ink):
    """金の題字を、字の左上が (x, y) に来るように置く。"""
    S = 2
    im = og.gradient_text(s, og.font(name, size * S), TOP, BOTTOM, [(4 * S, ink)], S)
    m = 8  # gradient_text が外側に付ける余白（縁の太さ4＋4）
    im = im.resize((im.width // S, im.height // S), Image.LANCZOS)
    out.alpha_composite(og.shadowed(og.pad(im, 24), ink, 8, (0, 3), 0.9, grow=2), (x - m - 24, y - m - 24))
    return x + im.width - m * 2, y + im.height - m * 2


def build(adir):
    with open(os.path.join(adir, 'layout.json'), encoding='utf-8') as fh:
        L = json.load(fh)
    kv = Image.open(os.path.join(adir, 'kv.jpg')).convert('RGB')
    out = place(kv, L)
    ink = tuple(L['ground'])
    d = ImageDraw.Draw(out)
    for t in L['texts']:
        if t.get('kind') == 'band':  # 金の帯に黒い字
            f = og.font(ZEN, t['size'])
            w, h = round(f.getlength(t['text'])) + 44, round(t['size'] * 1.75)
            d.rectangle((t['x'], t['y'], t['x'] + w, t['y'] + h), fill=og.GOLD + (255,))
            d.text((t['x'] + 22, t['y'] + h // 2), t['text'], font=f, fill=ink + (255,), anchor='lm')
        elif t.get('kind') == 'small':
            d.text((t['x'], t['y']), t['text'], font=og.font(ZEN, t['size']), fill=og.CREAM + (255,), stroke_width=3, stroke_fill=ink + (255,), anchor='lt')
        else:
            text(out, t['text'], KAISEI, t['size'], t['x'], t['y'], ink)
    for x0, y0, x1, y1 in L.get('rules', []):
        d.line((x0, y0, x1, y1), fill=(212, 167, 44, 255), width=3)
    return out.convert('RGB'), kv


def main():
    args, opt = sys.argv[1:], {}
    while args:
        if args[0] not in ('--out', '--art') or len(args) < 2:
            raise SystemExit('使い方: python tools/make-guide-ogp.py [--out 別の.jpg [--art 絵のフォルダ]]')
        opt[args[0]] = args[1]
        args = args[2:]
    if '--art' in opt and '--out' not in opt:
        raise SystemExit('--art は、試し書き（--out）のときだけ使える')
    out, kv = build(opt.get('--art') or os.path.join(ROOT, 'tools', 'ogp-art', 'guide'))
    dst = opt.get('--out') or os.path.join(ROOT, 'guide', 'ogp.jpg')
    out.save(dst, 'JPEG', quality=90, optimize=True)
    print(dst, out.size, os.path.getsize(dst), 'bytes')
    if '--out' not in opt:
        hero = os.path.join(ROOT, 'guide', 'hero.jpg')
        kv.resize((1500, round(1500 * kv.height / kv.width)), Image.LANCZOS).save(hero, 'JPEG', quality=80, optimize=True, progressive=True)
        print(hero, os.path.getsize(hero), 'bytes')
        print('続けて node tools/make-guide-page.mjs を実行する（絵のURLの ?v= を直す）')


if __name__ == '__main__':
    main()
