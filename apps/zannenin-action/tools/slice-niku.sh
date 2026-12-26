# 大鹿ニクの動きの絵を、採用した原本から切り出す（2026-12-26）。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-niku.sh [出力先]   出力先を省くと assets/sprites/niku
# 髪は灰色がかったオリーブ色（緑の強さは最大6）。--keep-green で髪の色を守り、--max-green 6 で毛先に残る背景の緑を消す。
# この並び（s 原本 シート名 列 段）は、tools/run-gen-niku.sh が「採用済みの絵」を参照に渡すときにも読む。
cd "$(dirname "$0")/.."
out=${1:-assets/sprites/niku}
pv=imagegen/_preview/niku
mkdir -p "$out" "$pv"
s() { [ -f "imagegen/niku-$1/image.png" ] || { echo "原本が無い: $1"; return; }; python tools/slice-sheet.py "imagegen/niku-$1/image.png" "$2" --cols "$3" --rows "$4" --keep-green --max-green 6 --out "$out" --preview-dir "$pv" "${@:5}" & }
s p-move2-b p-move 4 2
s p-run3-b p-run 3 2 --keep-air --anchor-face
s p-attack-b p-attack 4 2
s p-attack2-b p-attack2 4 2
s p-attack3-b p-attack3 4 2
s p-special-a p-special 4 2
s p-idle-a p-idle 4 2
s p-trans-b p-trans 4 2
s p-launch-a p-launch 4 1
wait
