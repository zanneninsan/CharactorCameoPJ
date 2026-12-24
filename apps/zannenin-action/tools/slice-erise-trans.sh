# エリセ・ヴーガの「動きのつなぎ」の絵（p-trans）を、採用した原本から切り出す（2026-12-24）。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-erise-trans.sh [出力先]   出力先を省くと assets/sprites/erise と assets/sprites/erise-2p
# エリセの動きの絵のうち、画像生成で作ったのはこの2枚だけ（ほかは作者のチームから受け取った絵）。
# 髪と上着にミントグリーンがあるので --keep-green を付ける。
# 2Pカラー（シルバー）のつなぎは、元の色のつなぎを画像生成で塗り替えた絵（prompts/erise-2p-p-trans.md）。
# 画像の寸法が元と1〜2px違うので、JSON は元の色のものを使いまわさず、ここで切り出したものを置く。
cd "$(dirname "$0")/.."
out=${1:-assets/sprites/erise}
out2=${1:+$1-2p}
out2=${out2:-assets/sprites/erise-2p}
pv=imagegen/_preview/erise
mkdir -p "$out" "$out2" "$pv" "$pv-2p"
python tools/slice-sheet.py imagegen/erise-p-trans-a/image.png p-trans --cols 4 --rows 2 --keep-green --out "$out" --preview-dir "$pv"
python tools/slice-sheet.py imagegen/erise-2p-p-trans-a/image.png p-trans --cols 4 --rows 2 --keep-green --out "$out2" --preview-dir "$pv-2p"
