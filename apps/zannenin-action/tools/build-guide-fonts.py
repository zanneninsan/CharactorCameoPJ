#!/usr/bin/env python3
"""提供ガイドの入口のページ（guide/index.html）のための、小さい書体を作る。

使い方: python tools/build-guide-fonts.py
fonts-src/ の書体を、ページに出る字と、かな・英数字・記号だけに絞って guide/fonts/ へ出す（ゲーム用の書体は1つ約0.5〜1.1MBで、
このページには重いため）。入れた字の控えを guide/fonts/chars.txt に書く。node tools/make-guide-page.mjs --check が、
ページの字と控えを比べて、足りない字があれば知らせる。ゲーム用の書体（tools/build-fonts.py）は変えない。
"""
import importlib.util
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'guide', 'fonts')


def main():
    spec = importlib.util.spec_from_file_location('build_fonts', os.path.join(HERE, 'build-fonts.py'))
    bf = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(bf)
    bf.OUT = OUT
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(ROOT, 'guide', 'index.html'), encoding='utf-8') as fh:
        cs = {ord(c) for c in fh.read() if ord(c) > 0x7F}
    cs |= set(range(0x20, 0x7F)) | set(range(0x3000, 0x3100)) | set(range(0xFF01, 0xFF5F))
    # AIに渡す文の空らんには、好きな字を書ける。ここに無い字は、端末の書体で出る
    for name in ('KaiseiTokumin-ExtraBold', 'ZenKakuGothicNew-Bold', 'ZenKakuGothicNew-Black'):
        bf.build(f'{name}.ttf', f"{name.replace('-ExtraBold', '')}-guide.woff2", cs)
    with open(os.path.join(OUT, 'chars.txt'), 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(''.join(chr(c) for c in sorted(cs) if c > 0x7F) + '\n')


if __name__ == '__main__':
    main()
