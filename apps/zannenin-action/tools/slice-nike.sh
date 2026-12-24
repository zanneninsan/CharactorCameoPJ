# AIニケちゃんの動きの絵を、採用した原本から切り出す（2026-12-25）。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-nike.sh [出力先]   出力先を省くと assets/sprites/nike
# Tシャツが青緑、上着が水色なので、どの絵も --keep-cyan を付ける（縁の緑だけを抜き、青緑は残す）。
# この並び（s 原本 シート名 列 段）は、tools/run-gen-nike.sh が「採用済みの絵」を参照に渡すときにも読む。
cd "$(dirname "$0")/.."
out=${1:-assets/sprites/nike}
pv=imagegen/_preview/nike
mkdir -p "$out" "$pv"
s() { python tools/slice-sheet.py "imagegen/nike-$1/image.png" "$2" --cols "$3" --rows "$4" --keep-cyan --out "$out" --preview-dir "$pv" "${@:5}" & }
s p-move-b p-move 4 2
s p-run-b p-run 3 2 --keep-air --anchor-face
s p-attack-b p-attack 4 2
s p-attack2-b p-attack2 4 2
s p-attack3-b p-attack3 4 2
s p-special-b p-special 4 2
wait
