# OGP画像（共有したときに出る絵、1200×630）を作る。題名画面と同じ組み方で、題名の絵にロゴを載せ、
# その版の告知（「新ステージ追加！」など）の帯と、小さなバージョン番号を入れる。
#
# 使い方: python tools/make-ogp.py           （assets/ui/ogp.jpg を作り直し、index.html の絵のURLを ?v=番号 に直す）
#         python tools/make-ogp.py --out 別の.jpg   （試し書き。index.html と控えは変えない）
#
# 告知と番号は src/version.js から読む（node で読むので、node が要る）。大きな更新のたびに、version.js を書きかえてから実行する。
# 絵そのものは変えない（切り出し・縮小・重ねる・文字を組むだけ）。題名の絵かロゴを差し替えたときも、もう一度実行する。
# 文字は fonts-src/ の書体で組む（告知：Reggae One、添え書き：Zen Kaku Gothic New、番号：Cinzel）。
import json
import os
import re
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
W, H = 1200, 630
BG = (21, 18, 23)
GOLD = (255, 216, 74)
CREAM = (255, 243, 196)
RED = (196, 30, 44)
RED_DARK = (120, 14, 26)


def read_version():
    """src/version.js から、番号と告知を読む。"""
    code = ("import('./src/version.js').then((m) => console.log(JSON.stringify("
            "{ version: m.VERSION, news: m.currentNews() })))")
    out = subprocess.run(['node', '-e', code], cwd=ROOT, capture_output=True, check=True)
    return json.loads(out.stdout.decode('utf-8'))


def font(name, size, weight=None):
    f = ImageFont.truetype(os.path.join(ROOT, 'fonts-src', name), size)
    if weight is not None:
        try:
            f.set_variation_by_axes([weight])
        except Exception:  # 太さを選べない書体は、そのまま使う
            pass
    return f


def cover(im, w, h, fy=0.5):
    """縦横比を保って、w×h をすき間なく埋める大きさに縮めて切り出す。fy は縦の切り出し位置（0=上、1=下）。"""
    k = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x = (im.width - w) // 2
    y = round((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def fit_font(name, text, size, max_w, weight=None):
    """幅 max_w に入るまで、字を小さくする。"""
    while size > 12:
        f = font(name, size, weight)
        if f.getlength(text) <= max_w:
            return f
        size -= 2
    return font(name, size, weight)


def news_band(headline, sub):
    """告知の帯（赤地に金のふち、白い字）。少し右上がりに傾けた絵を返す。"""
    S = 2  # 2倍で描いてから縮める（傾けた縁をなめらかにする）
    f = fit_font('ReggaeOne-Regular.ttf', headline, 62 * S, 520 * S)
    tw = round(f.getlength(headline))
    asc, desc = f.getmetrics()
    pad_x, pad_y = 34 * S, 10 * S
    bw, bh = tw + pad_x * 2, asc + desc + pad_y * 2
    fs = fit_font('ZenKakuGothicNew-Black.ttf', sub, 25 * S, 560 * S) if sub else None
    sub_h = (sum(fs.getmetrics()) + 10 * S) if sub else 0
    cw = max(bw, round(fs.getlength(sub)) + 16 * S if sub else 0) + 24 * S
    ch = bh + sub_h + 24 * S
    im = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    x0, y0 = 12 * S, 12 * S
    skew = 16 * S  # 帯の左右を斜めに切る
    poly = [(x0 + skew, y0), (x0 + bw, y0), (x0 + bw - skew, y0 + bh), (x0, y0 + bh)]
    # 影
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).polygon([(x + 5 * S, y + 6 * S) for x, y in poly], fill=(0, 0, 0, 170))
    im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(4 * S)))
    d = ImageDraw.Draw(im)
    # 地（上が明るい赤、下が暗い赤）
    grad = Image.new('RGBA', im.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for y in range(bh):
        t = y / max(1, bh - 1)
        c = tuple(round(RED[i] + (RED_DARK[i] - RED[i]) * t) for i in range(3))
        gd.line([(0, y0 + y), (cw, y0 + y)], fill=c + (255,))
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).polygon(poly, fill=255)
    im.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(im)
    d.line(poly + [poly[0]], fill=GOLD + (255,), width=3 * S, joint='curve')
    # 告知の字（白、暗い縁取り）
    d.text((x0 + pad_x, y0 + pad_y), headline, font=f, fill=(255, 255, 255, 255), stroke_width=4 * S, stroke_fill=BG + (255,))
    # 添え書き
    if sub:
        d.text((x0 + skew // 2, y0 + bh + 8 * S), sub, font=fs, fill=CREAM + (255,), stroke_width=3 * S, stroke_fill=BG + (255,))
    im = im.resize((cw // S, ch // S), Image.LANCZOS)
    return im.rotate(4, resample=Image.BICUBIC, expand=True)


def build(info):
    kv = Image.open(os.path.join(ROOT, 'assets/ui/title-kv.jpg')).convert('RGB')
    logo = Image.open(os.path.join(ROOT, 'assets/ui/logo-title.png')).convert('RGBA')
    news = info.get('news')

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

    # ロゴ（左寄せ）。告知の帯があるときは、帯のぶん上へ寄せる。後ろに金色の光をにじませる
    lw = 600
    lh = round(lw * logo.height / logo.width)
    logo = logo.resize((lw, lh), Image.LANCZOS)
    lx, ly = 40, (H - lh) // 2 - (70 if news else 0)
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    tint = Image.new('RGBA', (lw, lh), GOLD + (255,))
    tint.putalpha(logo.getchannel('A').point(lambda v: round(v * 0.6)))
    glow.paste(tint, (lx, ly), tint)
    out = Image.alpha_composite(out, glow.filter(ImageFilter.GaussianBlur(16)))
    out.alpha_composite(logo, (lx, ly))

    # 告知の帯（ロゴの下）
    if news:
        band = news_band(news['headline'], news.get('sub') or '')
        bx = 56
        by = min(H - band.height - 44, ly + lh + 4)
        out.alpha_composite(band, (bx, by))

    # 小さなバージョン番号（左下）
    d = ImageDraw.Draw(out)
    fv = font('Cinzel-wght.ttf', 24, 900)
    d.text((46, H - 22), f"VER {info['version']}", font=fv, fill=CREAM + (235,), anchor='ls', stroke_width=3, stroke_fill=BG + (255,))
    return out


def update_index(version, news):
    """index.html の絵のURLを ?v=番号 にする（共有先が前の絵を持ち続けないように）。絵の説明文にも告知を入れる。"""
    path = os.path.join(ROOT, 'index.html')
    with open(path, encoding='utf-8', newline='') as fh:
        s = fh.read()
    s2, n = re.subn(r'(assets/ui/ogp\.jpg)(\?v=[0-9A-Za-z.\-]*)?(")', lambda m: f'{m.group(1)}?v={version}{m.group(3)}', s)
    if n < 2:
        raise SystemExit('index.html に、絵のURL（og:image と twitter:image）が見つからない')
    alt = '夜の街を背にした残念院さんと、「残念院さんアクション」の題名ロゴ'
    if news:
        alt += f"。「{news['headline']}」の告知"
    s2, n = re.subn(r'(<meta property="og:image:alt" content=")[^"]*(")', lambda m: m.group(1) + alt + m.group(2), s2)
    if n != 1:
        raise SystemExit('index.html に、絵の説明（og:image:alt）が見つからない')
    if s2 != s:
        with open(path, 'w', encoding='utf-8', newline='') as fh:
            fh.write(s2)
    return s2 != s


def main():
    args = sys.argv[1:]
    trial = None
    if args[:1] == ['--out'] and len(args) == 2:
        trial = args[1]
    elif args:
        raise SystemExit('使い方: python tools/make-ogp.py [--out 別の.jpg]')
    info = read_version()
    if not re.fullmatch(r'\d+\.\d+\.\d+', info['version']):
        raise SystemExit(f"番号の形が違う（大.中.小）: {info['version']}")
    out = build(info)
    dst = trial or os.path.join(ROOT, 'assets/ui/ogp.jpg')
    out.convert('RGB').save(dst, 'JPEG', quality=90, optimize=True)
    news = info.get('news')
    print(dst, out.size, os.path.getsize(dst), 'bytes')
    print('番号', info['version'], '／告知', (news['headline'] + (' ／ ' + news['sub'] if news.get('sub') else '')) if news else 'なし')
    if trial:
        return
    changed = update_index(info['version'], news)
    print('index.html', '絵のURLを直した' if changed else '変更なし')
    # どの番号・告知で作った絵かの控え（tools/check-version.mjs が、version.js と合っているかを見る）
    built = {'version': info['version'], 'headline': news['headline'] if news else '', 'sub': (news.get('sub') or '') if news else ''}
    with open(os.path.join(ROOT, 'tools/ogp-built.json'), 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(built, fh, ensure_ascii=False, indent=2)
        fh.write('\n')


main()
