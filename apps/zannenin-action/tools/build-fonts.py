#!/usr/bin/env python3
"""fonts-src/ の書体を、ゲームで使う字だけに絞った woff2 にして assets/fonts/ へ出す。

使い方: python tools/build-fonts.py
入れる字: 英数字・記号、かな、JIS第一水準の漢字、src/ と levels/ に出てくる字すべて。
（自作ステージの名前や看板に、ここに無い字を入れた場合は、端末の書体で表示される）
"""
import glob
import os

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'fonts-src')
OUT = os.path.join(ROOT, 'assets', 'fonts')


def charset():
    cs = set(range(0x20, 0x7F))
    cs |= set(range(0xA0, 0x100))
    cs |= set(range(0x2010, 0x2040)) | set(range(0x2190, 0x21A0)) | set(range(0x25A0, 0x2670))
    cs |= set(range(0x3000, 0x3100))          # 和文の記号、ひらがな、カタカナ
    cs |= set(range(0xFF00, 0xFFF0))          # 全角英数、半角カナ
    cs |= {0x2460 + i for i in range(20)} | {0x2160 + i for i in range(12)} | {0xD7, 0xF7, 0x2026, 0x2025, 0x203B, 0x2605, 0x2606, 0x266A}
    for hi in range(0xB0, 0xD0):              # JIS第一水準（16〜47区）
        for lo in range(0xA1, 0xFF):
            try:
                cs.add(ord(bytes([hi, lo]).decode('euc_jp')))
            except UnicodeDecodeError:
                pass
    for pat in ('src/**/*.js', 'levels/*', 'index.html', 'tools/rec-helper.js'):
        for f in glob.glob(os.path.join(ROOT, pat), recursive=True):
            if os.path.isfile(f):
                with open(f, encoding='utf-8', errors='ignore') as fh:
                    cs |= {ord(c) for c in fh.read() if ord(c) > 0x7F}
    return cs


def build(src, dst, unicodes, wght=None):
    font = TTFont(os.path.join(SRC, src))
    if wght is not None:
        font = instancer.instantiateVariableFont(font, {'wght': wght})
    opt = subset.Options()
    opt.flavor = 'woff2'
    opt.layout_features = ['*']
    opt.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]   # 著作権・ライセンスの記載を残す
    opt.notdef_outline = True
    sub = subset.Subsetter(opt)
    sub.populate(unicodes=unicodes)
    sub.subset(font)
    path = os.path.join(OUT, dst)
    font.flavor = 'woff2'
    font.save(path)
    have = len(font.getBestCmap())
    print(f'{dst}: {os.path.getsize(path) / 1024:.0f} KB, {have} 字')


def main():
    os.makedirs(OUT, exist_ok=True)
    cs = charset()
    latin = {c for c in cs if c < 0x2100}
    build('KaiseiTokumin-ExtraBold.ttf', 'KaiseiTokumin-ExtraBold.woff2', cs)
    build('ReggaeOne-Regular.ttf', 'ReggaeOne-Regular.woff2', cs)
    build('ZenKakuGothicNew-Bold.ttf', 'ZenKakuGothicNew-Bold.woff2', cs)
    build('ZenKakuGothicNew-Black.ttf', 'ZenKakuGothicNew-Black.woff2', cs)
    build('Cinzel-wght.ttf', 'Cinzel-Black.woff2', latin, wght=900)
    build('RacingSansOne-Regular.ttf', 'RacingSansOne-Regular.woff2', latin)
    for f in glob.glob(os.path.join(SRC, 'OFL-*.txt')):
        with open(f, 'rb') as a, open(os.path.join(OUT, os.path.basename(f)), 'wb') as b:
            b.write(a.read())


if __name__ == '__main__':
    main()
