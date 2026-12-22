#!/usr/bin/env python3
"""自機の UI の絵（顔アイコン・カットイン・結果画面）を、生成の原本（PNG）から JPEG にして assets/ui/<ID>/ へ置く。

使い方:
  python tools/pack-ui.py <ID> <名前>=<原本png> [<名前>=<原本png> ...]
  例: python tools/pack-ui.py mahou hud-face=imagegen/mahou-hud-face-c/image.png cutin-tea=imagegen/mahou-cutin-tea-c/image.png

行うのは機械的な処理だけ（形式を変える、顔アイコンだけ 640×640 へ縮める）。絵そのものには手を入れない。
ID に '' を渡すと assets/ui/ の直下（残念院さん）に置くので、上書きに注意する。
"""
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    cid = sys.argv[1]
    out_dir = os.path.join(ROOT, 'assets', 'ui', cid)
    os.makedirs(out_dir, exist_ok=True)
    for arg in sys.argv[2:]:
        name, src = arg.split('=', 1)
        im = Image.open(os.path.join(ROOT, src)).convert('RGB')
        if name == 'hud-face' and im.size != (640, 640):
            im = im.resize((640, 640), Image.LANCZOS)
        dst = os.path.join(out_dir, f'{name}.jpg')
        im.save(dst, quality=90, optimize=True)
        print(f'{name}: {im.size[0]}×{im.size[1]} → {os.path.relpath(dst, ROOT)} ({os.path.getsize(dst) // 1024}KB)')


if __name__ == '__main__':
    main()
