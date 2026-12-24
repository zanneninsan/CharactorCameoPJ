"""図鑑の「相手役」の絵を、採用済みの一枚絵から切り出す（新しく描かない）。2026-12-25 追加。
使い方（apps/zannenin-action で）: python tools/make-dex-art.py
作る物: assets/ui/dex/<名前>.jpg（640×360）。相手役を足すときは、下の表に1行足す（src/dex-rivals.js の art と同じ名前）。
最後に node tools/check-dex.mjs で確かめる。
"""
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SIZE = (640, 360)
# 名前: (元の絵, 切り出す左上の x, y, 幅)。元の絵は 1536×1024。高さは幅から決まる（16:9）
CUTS = {
    'erise': ('assets/ui/erise/cutin-special.jpg', 330, 60, 1000),
    'hanabi': ('assets/ui/hanabi/cutin-special.jpg', 230, 130, 1220),
    'upa': ('assets/ui/upa/talk-before.jpg', 330, 20, 1000),
}
os.makedirs(os.path.join(ROOT, 'assets/ui/dex'), exist_ok=True)
for name, (src, x, y, w) in CUTS.items():
    im = Image.open(os.path.join(ROOT, src)).convert('RGB')
    h = round(w * SIZE[1] / SIZE[0])
    if x + w > im.width or y + h > im.height:
        raise SystemExit(f'{name}: 切り出しが、元の絵からはみ出す')
    out = os.path.join(ROOT, 'assets/ui/dex', f'{name}.jpg')
    im.crop((x, y, x + w, y + h)).resize(SIZE, Image.LANCZOS).save(out, quality=88, optimize=True)
    print(os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, 'KB')
