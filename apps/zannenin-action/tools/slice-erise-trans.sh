# エリセ・ヴーガの「動きのつなぎ」の絵（p-trans）を、採用した原本から切り出す（2026-12-24）。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-erise-trans.sh [出力先]   出力先を省くと assets/sprites/erise
# エリセの動きの絵のうち、画像生成で作ったのはこの1枚だけ（ほかは作者のチームから受け取った絵）。
# 髪と上着にミントグリーンがあるので --keep-green を付ける。2Pカラー（シルバー）のつなぎの絵は無い。
cd "$(dirname "$0")/.."
out=${1:-assets/sprites/erise}
pv=imagegen/_preview/erise
mkdir -p "$out" "$pv"
python tools/slice-sheet.py imagegen/erise-p-trans-a/image.png p-trans --cols 4 --rows 2 --keep-green --out "$out" --preview-dir "$pv"
