"""プレイヤーのアイコン（assets/icons/<id>.webp。256×256 の正方形）をそろえる。2026-12-27 追加。
使い方（apps/zannenin-action で）:
  python tools/make-icons.py                 足りない物だけ作る（下の表に行を足したとき）
  python tools/make-icons.py --all           全部作り直す（もとの絵を描き直したとき）
  python tools/make-icons.py --look 出力.png  丸く切り抜いた見本を並べる（目で確かめる用。何も作り直さない）
決まり:
  - する事は、切り出し・縮小・形式の変換だけ。描き足し・色の変更・変形はしない（人から届いた絵も同じ。docs/guests/）
  - 画面では丸く切り抜いて出すので、大事な所は、枠の内側の円に収める
  - id は src/icons.js の行と同じ。いちど出した id は変えない（選んだ人の記録に入るため）
"""
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = 256
# id: (もとの絵, 切り出しの枠の左, 上, 一辺)。枠は、もとの絵の画素。
# 顔（hud-face.jpg）は 640×640 に4つの表情で、左上の1つ（ふだんの顔。0〜320）だけを使う
ICONS = {
    'face-zannenin': ('assets/ui/hud-face.jpg', 24, 0, 272),
    'face-mahou': ('assets/ui/mahou/hud-face.jpg', 24, 0, 272),
    'face-erise': ('assets/ui/erise/hud-face.jpg', 24, 8, 272),
    'face-hanabi': ('assets/ui/hanabi/hud-face.jpg', 24, 14, 272),
    'face-nike': ('assets/ui/nike/hud-face.jpg', 24, 14, 272),
    'face-niku': ('assets/ui/niku/hud-face.jpg', 24, 0, 272),
    'face-oto': ('assets/ui/oto/hud-face.jpg', 24, 0, 272),
    'face-vanilla': ('assets/ui/vanilla/hud-face.jpg', 24, 0, 272),
    'face-fio': ('assets/ui/fio/hud-face.jpg', 24, 8, 272),
    'face-non': ('assets/ui/non/hud-face.jpg', 24, 14, 272),
}


def cut(src, x, y, s):
    im = Image.open(os.path.join(ROOT, src)).convert('RGB')
    if x < 0 or y < 0 or x + s > im.width or y + s > im.height:
        raise SystemExit(f'枠が、もとの絵からはみ出している: {src} {x},{y},{s}（{im.width}×{im.height}）')
    if s < SIZE:
        raise SystemExit(f'枠が小さい（引きのばすと荒れる）: {src} {s} < {SIZE}')
    return im.crop((x, y, x + s, y + s)).resize((SIZE, SIZE), Image.LANCZOS)


def main(args):
    if args[:1] == ['--look'] and len(args) == 2:
        pad, n = 16, len(ICONS)
        sheet = Image.new('RGB', ((SIZE + pad) * n + pad, SIZE + pad * 2), (30, 24, 30))
        mask = Image.new('L', (SIZE * 4, SIZE * 4), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, SIZE * 4 - 1, SIZE * 4 - 1), fill=255)
        mask = mask.resize((SIZE, SIZE), Image.LANCZOS)
        for i, spec in enumerate(ICONS.values()):
            sheet.paste(cut(*spec), (pad + i * (SIZE + pad), pad), mask)
        sheet.save(args[1])
        return
    if args and args != ['--all']:
        raise SystemExit(__doc__)
    out = os.path.join(ROOT, 'assets', 'icons')
    os.makedirs(out, exist_ok=True)
    made = 0
    for name, spec in ICONS.items():
        dst = os.path.join(out, f'{name}.webp')
        if args or not os.path.exists(dst):
            cut(*spec).save(dst, 'WEBP', quality=88, method=6)
            made += 1
    print(f'{made}枚を作った（全{len(ICONS)}枚）')


main(sys.argv[1:])
