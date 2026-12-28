# OGP画像（共有したときに出る絵、1200×630）を、告知バナーとして組む。
#
# スマホゲームのイベント告知バナーと同じ作り：
#   ・絵は、その更新のために描き起こしたもの（tools/ogp-art/<告知の番号>/kv.jpg）。題名画面の絵などの使いまわしはしない。
#   ・告知の題字は、その更新専用のロゴ（同じフォルダの news.png。透過）。無いときだけ、書体で組んだ字で代える。
#   ・ゲーム本体のロゴは小さく左上。添え書きは白い帯。バージョン番号は小さな札。
#
# 使い方: python tools/make-ogp.py                 （assets/ui/ogp.jpg を作り直し、index.html の絵のURLを ?v=番号 に直す）
#         python tools/make-ogp.py --out 別の.jpg     （試し書き。index.html と控えは変えない）
#         python tools/make-ogp.py --out 別の.jpg --art 絵のフォルダ
#                                                    （試し書きを、別のフォルダの kv.jpg・news.png・layout.json で組む。絵の候補を見比べるとき）
#         python tools/make-ogp.py --key-news <imagegenのジョブ名>
#                                                    （緑の地で生成した題字ロゴを緑抜きして、tools/ogp-art/<告知の番号>/news.png に置く）
#
# 告知と番号は src/version.js から読む（node で読むので、node が要る）。
# 絵そのものは変えない（切り出し・縮小・重ねる・字を組む・色面や光の粒を足すだけ）。
# 絵の切り出し位置や色は、tools/ogp-art/<告知の番号>/layout.json で変えられる（無ければ下の DEFAULT_LAYOUT）。
# 字は fonts-src/ の書体で組む（添え書き：Zen Kaku Gothic New、番号の札：Racing Sans One）。
import hashlib
import importlib.util
import json
import math
import os
import random
import re
import subprocess
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
W, H = 1200, 630
GOLD = (255, 216, 74)
CREAM = (255, 246, 214)
TILT = 5  # 題字・札・帯の右上がりの角度（度）

DEFAULT_LAYOUT = {
    # 絵の置き方：zoom は大きさ（1＝すき間なく埋まる。1より小さいと右寄せになり、左は色面で埋める）、
    # fx・fy は切り出す位置（0＝左／上、1＝右／下）
    'kv': {'zoom': 1.0, 'fx': 0.5, 'fy': 0.5},
    'veil': [6, 18, 48],       # 左の色面（題字の下に敷く）の色
    'veilAlpha': 0.78,         # 色面の濃さ（左端）
    'edge': 0.46,              # 色面の斜めの縁の位置（画面の幅に対する割合。縦の中央での位置）
    'ink': [10, 24, 58],       # 縁取り・帯の字の色
    'accent': [46, 196, 214],  # 差し色（線・点）
    'logoW': 300,              # 本体ロゴの幅
    'newsW': 640,              # 題字ロゴの幅
    'subW': 560,               # 添え書きの帯の幅の上限
    'newsX': 22, 'newsY': 168,  # 題字ロゴの左上
    'tagX': 330, 'tagY': 62,   # 番号の札の左上
    'thumbs': [],              # 新しい舞台などの小さな絵（3枚まで。プロジェクトからの相対パス）。帯の下に並べる
    'thumbScale': 1.0,         # 小さな絵の大きさ（1 で 120×72）
    'thumbFocus': [],          # 小さな絵ごとの、切り出す位置 [fx, fy]（0＝左／上、1＝右／下）。無ければ [0.5, 0.45]
    'foot': 'ブラウザでそのまま遊べる',  # いちばん下の小さな字。ゲストの公式が「非公式ファンメイド」の明記を求めるときは、ここに書く
    'who': '残念院さん',        # 絵に描かれているキャラの名前（絵の説明文 og:image:alt に入る。ゲストの絵なら、そのキャラの名前に替える）
}


def read_layout(adir):
    L = dict(DEFAULT_LAYOUT)
    lp = os.path.join(adir, 'layout.json')
    if os.path.exists(lp):
        with open(lp, encoding='utf-8') as fh:
            L.update(json.load(fh))
    return L


def read_version():
    """src/version.js から、番号と告知を読む。"""
    code = ("import('./src/version.js').then((m) => console.log(JSON.stringify("
            "{ version: m.VERSION, news: m.currentNews() })))")
    out = subprocess.run(['node', '-e', code], cwd=ROOT, capture_output=True, check=True)
    return json.loads(out.stdout.decode('utf-8'))


def art_dir(news):
    return os.path.join(ROOT, 'tools', 'ogp-art', news['v'])


def sha1(path):
    with open(path, 'rb') as fh:
        return hashlib.sha1(fh.read()).hexdigest()


def font(name, size, weight=None):
    f = ImageFont.truetype(os.path.join(ROOT, 'fonts-src', name), size)
    if weight is not None:
        try:
            f.set_variation_by_axes([weight])
        except Exception:  # 太さを選べない書体は、そのまま使う
            pass
    return f


def fit_font(name, text, size, max_w, weight=None):
    """幅 max_w に入るまで、字を小さくする。"""
    while size > 12:
        f = font(name, size, weight)
        if f.getlength(text) <= max_w:
            return f
        size -= 2
    return font(name, size, weight)


def place_art(im, w, h, base, zoom=1.0, fx=0.5, fy=0.5, fade=170):
    """絵を、縦横比を保って w×h に置く。zoom=1 で、すき間なく埋まる大きさ。
    zoom を1より小さくすると絵が小さくなり（高さがちょうど入る大きさまで）、右寄せにして、
    空いた左側は色面の色（base）で埋める。絵の左端は fade ピクセルかけて色面へなじませる。"""
    k = max(w / im.width, h / im.height) * zoom
    k = max(k, h / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    y = round((im.height - h) * fy)
    if im.width >= w:
        x = round((im.width - w) * fx)
        return im.crop((x, y, x + w, y + h)).convert('RGBA')
    im = im.crop((0, y, im.width, y + h)).convert('RGBA')
    ramp = np.clip(np.arange(im.width, dtype=np.float32) / fade, 0, 1) ** 1.4
    im.putalpha(Image.fromarray((np.tile(ramp, (h, 1)) * 255).round().astype(np.uint8), 'L'))
    out = Image.new('RGBA', (w, h), tuple(base) + (255,))
    out.alpha_composite(im, (w - im.width, 0))
    return out


def veil_layer(color, strength, edge):
    """左に敷く斜めの色面。右へ行くほど薄くなり、消えぎわは網点（ドット）でほどける。"""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    t = (xx + (H / 2 - yy) * -0.22) / W  # 斜めに切る（下ほど右へ張り出す）
    solid = np.clip((edge + 0.05 - t) / 0.40, 0, 1) ** 1.2 * strength
    # 網点：色面の消えぎわ（縁の少し左から少し右まで）に、右へ行くほど小さくなる点を並べる
    pitch = 13.0
    ang = math.radians(32)
    u = xx * math.cos(ang) + yy * math.sin(ang)
    v = -xx * math.sin(ang) + yy * math.cos(ang)
    du = (u / pitch) % 1.0 - 0.5
    dv = (v / pitch) % 1.0 - 0.5
    dist = np.sqrt(du * du + dv * dv)
    size = np.clip((edge + 0.07 - t) / 0.24, 0, 1) * 0.50
    dots = np.clip((size - dist) * pitch, 0, 1) * np.clip((t - (edge - 0.20)) / 0.06, 0, 1) * 0.36 * strength
    a = np.clip(np.maximum(solid, dots), 0, 1)
    # 下の縁を少し暗くして、いちばん下の小さな字を読めるようにする
    foot = np.clip((yy - (H - 110)) / 110, 0, 1) * np.clip((edge + 0.06 - xx / W) / 0.2, 0, 1) * 0.45
    a = np.clip(a + foot * (1 - a), 0, 1)
    arr = np.zeros((H, W, 4), np.uint8)
    arr[..., :3] = color
    arr[..., 3] = (a * 255).round().astype(np.uint8)
    return Image.fromarray(arr, 'RGBA')


def slashes(accent, edge):
    """色面の縁に沿う、細い斜めの線（金と差し色）。"""
    S = 2
    im = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for x0, col, wd, al in ((edge, GOLD, 4, 235), (edge + 0.014, accent, 2, 210), (edge + 0.030, (255, 255, 255), 1, 140)):
        xa = (x0 + 0.5 * 0.22 * H / W) * W * S
        xb = (x0 - 0.5 * 0.22 * H / W) * W * S
        d.line([(xa, -4), (xb, H * S + 4)], fill=tuple(col) + (al,), width=wd * S)
    return im.resize((W, H), Image.LANCZOS)


def shadowed(layer, color, blur, offset=(0, 0), alpha=1.0, grow=0):
    """透過の絵の下に、にじんだ影（または光）を敷いた絵を返す。"""
    a = layer.getchannel('A')
    if grow:
        a = a.filter(ImageFilter.MaxFilter(grow * 2 + 1))
    sh = Image.new('RGBA', layer.size, tuple(color) + (0,))
    sh.putalpha(a.point(lambda v: round(v * alpha)))
    sh = ImageChops.offset(sh, offset[0], offset[1]).filter(ImageFilter.GaussianBlur(blur))
    return Image.alpha_composite(sh, layer)


def pad(im, p):
    out = Image.new('RGBA', (im.width + p * 2, im.height + p * 2), (0, 0, 0, 0))
    out.alpha_composite(im, (p, p))
    return out


def gradient_text(text, f, top, bottom, strokes, S=1):
    """字を、上下の色の変化で塗り、外側に縁取りを重ねた絵を返す。strokes は外側から [(太さ, 色), ...]。"""
    m = max(s[0] for s in strokes) + 4 * S
    box = f.getbbox(text, stroke_width=0)
    tw, th = box[2] - box[0], box[3] - box[1]
    im = Image.new('RGBA', (tw + m * 2, th + m * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    org = (m - box[0], m - box[1])
    for wd, col in strokes:
        d.text(org, text, font=f, fill=tuple(col) + (255,), stroke_width=wd, stroke_fill=tuple(col) + (255,))
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).text(org, text, font=f, fill=255)
    g = np.linspace(0, 1, th, dtype=np.float32)[:, None, None]
    col = (np.array(top, np.float32) * (1 - g) + np.array(bottom, np.float32) * g)
    fill = np.zeros((im.height, im.width, 3), np.float32)
    fill[:] = np.array(bottom, np.float32)
    fill[:m] = np.array(top, np.float32)
    fill[m:m + th] = col
    im.paste(Image.fromarray(fill.round().astype(np.uint8), 'RGB'), (0, 0), mask)
    return im


def skew(im, k):
    """字を右へ倒す（上が右へ寄る）。"""
    dx = round(abs(k) * im.height)
    out = im.transform((im.width + dx, im.height), Image.AFFINE, (1, k, -dx if k > 0 else 0, 0, 1, 0), Image.BICUBIC)
    return out


def headline_from_fonts(headline, ink, max_w):
    """題字ロゴの絵が無いときの代わり：書体で組んだ字（白から金の塗り、紺の太い縁、金の細い縁、右へ倒す）。"""
    S = 2
    f = fit_font('ZenKakuGothicNew-Black.ttf', headline, 104 * S, round(max_w * 0.92) * S)
    im = gradient_text(headline, f, (255, 255, 255), (255, 226, 130), [(13 * S, GOLD), (10 * S, ink)], S)
    im = skew(im, 0.16)
    im = im.resize((im.width // S, im.height // S), Image.LANCZOS)
    return im.rotate(TILT, resample=Image.BICUBIC, expand=True)


def version_tag(version, ink):
    """小さなバージョン番号の札（金の地に紺の字＋紺の地に金の字）。"""
    S = 3
    f1 = font('RacingSansOne-Regular.ttf', 27 * S)
    f2 = font('RacingSansOne-Regular.ttf', 21 * S)
    t1, t2 = f'Ver.{version}', 'UPDATE'
    w1, w2 = round(f1.getlength(t1)), round(f2.getlength(t2))
    h = 38 * S
    px, sk = 16 * S, 11 * S
    cw = w1 + w2 + px * 4 + sk
    im = Image.new('RGBA', (cw + 8 * S, h + 8 * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    x0, y0 = 4 * S, 4 * S
    xm = x0 + sk + w1 + px * 2
    d.polygon([(x0 + sk, y0), (x0 + cw, y0), (x0 + cw - sk, y0 + h), (x0, y0 + h)], fill=tuple(ink) + (255,))
    d.polygon([(x0 + sk, y0), (xm, y0), (xm - sk, y0 + h), (x0, y0 + h)], fill=GOLD + (255,))
    d.line([(x0 + sk, y0), (x0 + cw, y0), (x0 + cw - sk, y0 + h), (x0, y0 + h), (x0 + sk, y0)], fill=GOLD + (255,), width=2 * S, joint='curve')
    d.text((x0 + sk // 2 + px, y0 + h // 2), t1, font=f1, fill=tuple(ink) + (255,), anchor='lm')
    d.text((xm + px - sk // 2, y0 + h // 2 + S), t2, font=f2, fill=GOLD + (255,), anchor='lm')
    im = im.resize((im.width // S, im.height // S), Image.LANCZOS)
    return im.rotate(TILT, resample=Image.BICUBIC, expand=True)


def draw_line(d, xy, text, name, f, fill):
    """1行を、左端・上下の中央で合わせて書き、幅を返す（d が None なら、幅だけ）。
    数字は、半角の字形だと細く小さく見えるので、全角の字形を、漢字と同じ高さ・上下の位置に合わせて、前後を詰めて置く。"""
    x, y = xy
    asc, desc = f.getmetrics()
    base = y + (asc - desc) / 2
    kan = f.getbbox('話', anchor='ls')
    for part in re.findall(r'[0-9]|[^0-9]+', text):
        if not part.isascii() or not part.isdigit():
            if d:
                d.text((x, base), part, font=f, fill=fill, anchor='ls')
            x += f.getlength(part)
            continue
        c = chr(ord(part) + 0xFEE0)
        b = f.getbbox(c, anchor='ls')
        big = font(name, round(f.size * (kan[3] - kan[1]) / (b[3] - b[1])))
        b = big.getbbox(c, anchor='ls')
        left, _, right, _ = big.getmask(c).getbbox()  # getbbox は、左右の余白まで数える
        gap = f.size * 0.06
        if d:
            d.text((x + gap - left, base + (kan[1] + kan[3] - b[1] - b[3]) / 2), c, font=big, fill=fill, anchor='ls')
        x += right - left + gap * 2
    return x - xy[0]


def sub_strip(sub, ink, accent, max_w):
    """添え書きの帯（白い地に紺の字。左端に差し色の切れ込み、右端は斜めに切る）。"""
    S = 3
    name = 'ZenKakuGothicNew-Black.ttf'
    f = fit_font(name, sub, 30 * S, (max_w - 90) * S)
    while f.size > 12 and draw_line(None, (0, 0), sub, name, f, None) > (max_w - 90) * S:
        f = font(name, f.size - 2)
    tw = round(draw_line(None, (0, 0), sub, name, f, None))
    h = 50 * S
    px, sk = 24 * S, 14 * S
    lead = 22 * S  # 左端の差し色のぶん
    cw = lead + tw + px * 2 + sk
    im = Image.new('RGBA', (cw + 12 * S, h + 12 * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    x0, y0 = 6 * S, 6 * S
    body = [(x0 + sk, y0), (x0 + cw, y0), (x0 + cw - sk, y0 + h), (x0, y0 + h)]
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).polygon(body, fill=255)
    g = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    col = np.array((255, 255, 255), np.float32) * (1 - g) + np.array(CREAM, np.float32) * g
    fill = np.zeros((im.height, im.width, 3), np.uint8)
    fill[y0:y0 + h] = col.round().astype(np.uint8)
    im.paste(Image.fromarray(fill, 'RGB'), (0, 0), mask)
    d = ImageDraw.Draw(im)
    d.polygon([(x0 + sk, y0), (x0 + sk + lead, y0), (x0 + lead, y0 + h), (x0, y0 + h)], fill=tuple(accent) + (255,))
    d.polygon([(x0 + sk + lead + 5 * S, y0), (x0 + sk + lead + 10 * S, y0), (x0 + lead + 10 * S, y0 + h), (x0 + lead + 5 * S, y0 + h)], fill=GOLD + (255,))
    d.line(body + [body[0]], fill=tuple(ink) + (255,), width=3 * S, joint='curve')
    draw_line(d, (x0 + lead + px + sk // 2, y0 + h // 2 - S), sub, name, f, tuple(ink) + (255,))
    im = im.resize((im.width // S, im.height // S), Image.LANCZOS)
    return im.rotate(TILT, resample=Image.BICUBIC, expand=True)


def thumb_row(paths, ink, scale=1.0, focus=()):
    """小さな絵を横に並べる（斜めに切った白い枠つき）。scale：大きさ。focus：絵ごとの切り出す位置 [fx, fy]。"""
    S = 3
    tw, th, sk, gap = round(120 * S * scale), round(72 * S * scale), round(13 * S * scale), 14 * S
    n = len(paths)
    im = Image.new('RGBA', (n * tw + (n - 1) * gap + sk + 16 * S, th + 16 * S), (0, 0, 0, 0))
    for i, p in enumerate(paths):
        x0, y0 = 8 * S + i * (tw + gap), 8 * S
        poly = [(x0 + sk, y0), (x0 + tw + sk, y0), (x0 + tw, y0 + th), (x0, y0 + th)]
        src = Image.open(p).convert('RGB')
        k = max((tw + sk) / src.width, th / src.height)
        src = src.resize((round(src.width * k), round(src.height * k)), Image.LANCZOS)
        fx, fy = focus[i] if i < len(focus) else (0.5, 0.45)
        cx, cy = round((src.width - tw - sk) * fx), round((src.height - th) * fy)
        src = src.crop((cx, cy, cx + tw + sk, cy + th))
        mask = Image.new('L', im.size, 0)
        ImageDraw.Draw(mask).polygon(poly, fill=255)
        im.paste(src, (x0, y0), mask.crop((x0, y0, x0 + tw + sk, y0 + th)))
        d = ImageDraw.Draw(im)
        d.line(poly + [poly[0]], fill=tuple(ink) + (255,), width=7 * S, joint='curve')
        d.line(poly + [poly[0]], fill=(255, 255, 255, 255), width=4 * S, joint='curve')
    im = im.resize((im.width // S, im.height // S), Image.LANCZOS)
    return im.rotate(TILT, resample=Image.BICUBIC, expand=True)


def sparkle(size, color=(255, 255, 255)):
    """四つの先がとがった、小さなきらめき。"""
    S = 4
    n = size * S
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c, r, q = n / 2, n / 2 - 2, n * 0.07
    d.polygon([(c, c - r), (c + q, c - q), (c + r, c), (c + q, c + q), (c, c + r), (c - q, c + q), (c - r, c), (c - q, c - q)], fill=tuple(color) + (255,))
    im = im.resize((size, size), Image.LANCZOS)
    glow = pad(im, size // 2)
    halo = Image.new('RGBA', glow.size, GOLD + (0,))
    halo.putalpha(glow.getchannel('A'))
    halo = halo.filter(ImageFilter.GaussianBlur(size / 7))
    return Image.alpha_composite(halo, glow)


def gacha_art(news):
    """ガチャの景品にする、その版の告知の絵（番号の札は、その版のもの）。assets/gacha/ へ、大きい絵と、一覧用の小さい絵を置く。"""
    out, _ = build({'version': news['v'], 'news': news})
    im = out.convert('RGB')
    big, th = gacha_paths(f"ogp-{news['v']}")
    os.makedirs(os.path.dirname(th), exist_ok=True)
    im.save(big, 'JPEG', quality=86, optimize=True, progressive=True)
    small = Image.new('RGB', (360, 236), (13, 7, 11))  # 題字が切れないよう、上下を空けて全体を入れる
    small.paste(im.resize((360, 189), Image.LANCZOS), (0, 23))
    small.save(th, 'JPEG', quality=82, optimize=True, progressive=True)
    return big


def gacha_paths(pid):
    base = os.path.join(ROOT, 'assets/gacha')
    return os.path.join(base, f'{pid}.jpg'), os.path.join(base, 'th', f'{pid}.jpg')


def gacha_thumb(im, dst, size=(360, 236)):
    """一覧用の小さい絵。枠の比に、上寄りの中央を切り出す（src/gacha-types.js の coverImg と同じ寄せ方）。"""
    k = max(size[0] / im.width, size[1] / im.height)
    im = im.resize((max(size[0], round(im.width * k)), max(size[1], round(im.height * k))), Image.LANCZOS)
    x, y = (im.width - size[0]) // 2, round((im.height - size[1]) * 0.3)
    im.crop((x, y, x + size[0], y + size[1])).save(dst, 'JPEG', quality=80, optimize=True, progressive=True)


def build(info, adir=None):
    news = info.get('news')
    if not news:
        raise SystemExit('src/version.js に、告知（headline）つきの版が1つも無い')
    adir = adir or art_dir(news)
    kv_path = os.path.join(adir, 'kv.jpg')
    if not os.path.exists(kv_path):
        raise SystemExit(f"告知「{news['headline']}」（{news['v']}）のための絵が無い: {os.path.relpath(kv_path, ROOT)}\n"
                         '大きな更新のたびに、その更新の中身に合わせた絵を描き起こして置く（README の「バージョンとOGPの更新」）。')
    L = read_layout(adir)
    ink, accent = tuple(L['ink']), tuple(L['accent'])

    kv = Image.open(kv_path).convert('RGB')
    out = place_art(kv, W, H, L['veil'], **L['kv'])
    out = Image.alpha_composite(out, veil_layer(tuple(L['veil']), L['veilAlpha'], L['edge']))
    out = Image.alpha_composite(out, slashes(accent, L['edge']))

    # 本体のロゴ（小さく左上）
    logo = Image.open(os.path.join(ROOT, 'assets/ui/logo-title.png')).convert('RGBA')
    lw = L['logoW']
    logo = logo.resize((lw, round(lw * logo.height / logo.width)), Image.LANCZOS)
    logo = shadowed(pad(logo, 24), ink, 10, (0, 4), 0.9, grow=2)
    out.alpha_composite(logo, (22 - 24, 14 - 24))

    # 告知の題字（その更新専用のロゴ。無ければ書体で組む）
    np_path = os.path.join(adir, 'news.png')
    if os.path.exists(np_path):
        head = Image.open(np_path).convert('RGBA')
        nw = L['newsW']
        head = head.resize((nw, round(nw * head.height / head.width)), Image.LANCZOS)
    else:
        head = headline_from_fonts(news['headline'], ink, L['newsW'])
    hx, hy = L['newsX'], L['newsY']
    head_s = shadowed(pad(head, 30), ink, 9, (5, 8), 0.85, grow=1)
    out.alpha_composite(head_s, (hx - 30, hy - 30))

    # 小さなバージョン番号の札（本体ロゴの右）
    tag = shadowed(pad(version_tag(info['version'], ink), 12), (0, 0, 0), 5, (2, 3), 0.6)
    out.alpha_composite(tag, (L['tagX'] - 12, L['tagY'] - 12))

    # 添え書きの帯（題字の下）
    sy = hy + head.height - 34
    if news.get('sub'):
        strip = shadowed(pad(sub_strip(news['sub'], ink, accent, L['subW']), 14), (0, 0, 0), 6, (3, 4), 0.6)
        out.alpha_composite(strip, (hx + 24 - 14, sy - 14))
        sy += strip.height - 28 - 18

    # 新しい舞台などの小さな絵（帯の下。帯に書いた順に並べる）
    if L['thumbs']:
        row = shadowed(pad(thumb_row([os.path.join(ROOT, t) for t in L['thumbs'][:3]], ink, L['thumbScale'], L['thumbFocus']), 14), (0, 0, 0), 6, (3, 4), 0.6)
        out.alpha_composite(row, (hx + 12 - 14, sy - 14))

    # きらめき（置き場所は番号から決める。作り直しても同じ絵になる）
    rnd = random.Random(news['v'])
    for cx, cy, sz in ((hx + L['newsW'] - 40, hy + 6, 46), (hx + 8, hy + head.height - 60, 30), (lw + 40, 40, 26), (hx + L['newsW'] - 110, hy + head.height - 6, 22)):
        sp = sparkle(sz + rnd.randint(-3, 3))
        out.alpha_composite(sp, (round(cx - sp.width / 2), round(cy - sp.height / 2)))

    # いちばん下の小さな一言
    d = ImageDraw.Draw(out)
    fs = font('ZenKakuGothicNew-Bold.ttf', 21)
    d.text((30, H - 20), L['foot'], font=fs, fill=CREAM + (240,), anchor='ls', stroke_width=3, stroke_fill=ink + (255,))
    return out, kv_path


def update_index(version, news, who='残念院さん'):
    """index.html の絵のURLを ?v=番号 にする（共有先が前の絵を持ち続けないように）。絵の説明文にも告知を入れる。"""
    path = os.path.join(ROOT, 'index.html')
    with open(path, encoding='utf-8', newline='') as fh:
        s = fh.read()
    s2, n = re.subn(r'(assets/ui/ogp\.jpg)(\?v=[0-9A-Za-z.\-]*)?(")', lambda m: f'{m.group(1)}?v={version}{m.group(3)}', s)
    if n < 2:
        raise SystemExit('index.html に、絵のURL（og:image と twitter:image）が見つからない')
    alt = f"「残念院さんアクション」の告知の絵。{who}と、「{news['headline']}」の題字"
    s2, n = re.subn(r'(<meta property="og:image:alt" content=")[^"]*(")', lambda m: m.group(1) + alt + m.group(2), s2)
    if n != 1:
        raise SystemExit('index.html に、絵の説明（og:image:alt）が見つからない')
    if s2 != s:
        with open(path, 'w', encoding='utf-8', newline='') as fh:
            fh.write(s2)
    return s2 != s


def key_news(info, job):
    """緑の地で生成した題字ロゴを緑抜きして、余白を落として置く（字の形は変えない）。"""
    news = info.get('news')
    spec = importlib.util.spec_from_file_location('slice_sheet', os.path.join(ROOT, 'tools', 'slice-sheet.py'))
    ss = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(ss)
    arr = ss.key_green(np.asarray(Image.open(os.path.join(ROOT, 'imagegen', job, 'image.png')).convert('RGB')))
    ys, xs = np.nonzero(arr[..., 3] > 0)
    arr = arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    os.makedirs(art_dir(news), exist_ok=True)
    dst = os.path.join(art_dir(news), 'news.png')
    Image.fromarray(arr, 'RGBA').save(dst, optimize=True)
    print(dst, arr.shape[1], arr.shape[0])


def main():
    args = sys.argv[1:]
    info = read_version()
    if not re.fullmatch(r'\d+\.\d+\.\d+', info['version']):
        raise SystemExit(f"番号の形が違う（大.中.小）: {info['version']}")
    trial, adir = None, None
    if args[:1] == ['--key-news'] and len(args) == 2:
        return key_news(info, args[1])
    if args[:1] == ['--out'] and len(args) in (2, 4) and args[2:3] in ([], ['--art']):
        trial = args[1]
        adir = args[3] if len(args) == 4 else None
    elif args:
        raise SystemExit('使い方: python tools/make-ogp.py [--out 別の.jpg [--art 絵のフォルダ] | --key-news <imagegenのジョブ名>]')
    out, kv_path = build(info, adir)
    dst = trial or os.path.join(ROOT, 'assets/ui/ogp.jpg')
    out.convert('RGB').save(dst, 'JPEG', quality=90, optimize=True)
    news = info['news']
    print(dst, out.size, os.path.getsize(dst), 'bytes')
    print('番号', info['version'], '／告知', news['headline'] + (' ／ ' + news['sub'] if news.get('sub') else ''), f"（{news['v']} の絵）")
    if trial:
        return
    # ガチャの景品（src/gacha-prizes.js が、告知つきの版を自動で景品に入れる）。いまの告知の版の絵も、ここで一緒に置く
    print('ガチャの景品', gacha_art(news))
    changed = update_index(info['version'], news, read_layout(adir or art_dir(news))['who'])
    print('index.html', '絵のURLを直した' if changed else '変更なし')
    # どの番号・告知・絵で作ったかの控え（tools/check-version.mjs が、version.js や絵と合っているかを見る）
    built = {'version': info['version'], 'headline': news['headline'], 'sub': news.get('sub') or '', 'art': news['v'], 'kvSha1': sha1(kv_path)}
    with open(os.path.join(ROOT, 'tools/ogp-built.json'), 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(built, fh, ensure_ascii=False, indent=2)
        fh.write('\n')


if __name__ == '__main__':
    main()
