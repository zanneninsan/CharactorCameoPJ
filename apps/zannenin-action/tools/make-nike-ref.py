# AIニケちゃんの三面図（公式サイトの「三面図（二次創作用）」。手元だけ・リポジトリへは入れない）から、
# 右向きの動きの絵に使う「左右反転した写し」を作る。
# ポニーテールの結び目とヘアピン・耳飾りは本人の左側にあり、そのまま右向きに描くと体の奥へ隠れるため（はなびと同じ理由）。
# 反転すると「AI」「AITuber」が鏡文字になるので、字の所だけ元の向きへ戻す。
# 使い方: python tools/make-nike-ref.py <三面図.png>
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

out = Path(__file__).parent / 'art-refs'
src = Image.open(sys.argv[1]).convert('RGB')
W, H = src.size
assert (W, H) == (2048, 1143), src.size
src.save(out / 'nikechan-settei.png')
m = src.transpose(Image.FLIP_LEFT_RIGHT)
# 字の所（元の絵の座標。胸の字、横向きの胸の字、ヘアピン3か所）
for x0, y0, x1, y1 in [(132, 324, 252, 372), (482, 330, 534, 368), (215, 110, 246, 143), (514, 110, 542, 142), (1572, 205, 1662, 296)]:
    # 貼った四角の縁が、模様として写らないように、縁をぼかす
    k = Image.new('L', (x1 - x0, y1 - y0), 0)
    ImageDraw.Draw(k).rectangle((5, 5, x1 - x0 - 6, y1 - y0 - 6), fill=255)
    m.paste(src.crop((x0, y0, x1, y1)), (W - x1, y0), k.filter(ImageFilter.GaussianBlur(3)))
m.save(out / 'nikechan-settei-mirror.png')
