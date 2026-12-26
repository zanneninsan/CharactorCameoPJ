# 静見おと（ぬい）の追加の絵（2026-12-26 に届いた8枚）を、原本から置く。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-oto.sh <届いた PNG のフォルダ>
# してよいのは機械的な加工だけ（緑抜き・切り出し・縮小・JPEG 化）。原本はリポジトリに入れない（docs/guests/oto.md）。
cd "$(dirname "$0")/.."
src=${1:?届いた PNG のフォルダを指定する}
pv=imagegen/_preview/oto
mkdir -p "$pv"
s() { python tools/slice-sheet.py "$src/$1.png" "$1" --cols "$2" --rows "$3" --scale 0.5 --out assets/sprites/oto --preview-dir "$pv" "${@:4}"; }
s p-oto-low 2 1 --keep-cyan   # ぬいの足払いと、すべりこみ（髪の水色を守る）
s p-ruka-strike 3 2 --max-green 6   # シャチの6つの姿（いるかの p-oto-strike と同じ並び）。緑を使わない絵なので、指のすき間に残る緑を消す
python tools/pack-ui.py oto hud-face="$src/hud-face.png" cutin-special="$src/cutin-special.png" cutin-pillar="$src/cutin-pillar.png" cutin-tea="$src/cutin-tea.png" result-clear="$src/result-clear.png"
# 掛け合いで、いるかが話すときの丸い顔。波しぶきの絵から、顔のまわりを正方形に切り出すだけ
python - "$src/cutin-special.png" <<'P'
import sys
from PIL import Image
Image.open(sys.argv[1]).convert('RGB').crop((580, 228, 1096, 744)).resize((320, 320), Image.LANCZOS).save('assets/ui/oto/talk-face.jpg', quality=90, optimize=True)
P
