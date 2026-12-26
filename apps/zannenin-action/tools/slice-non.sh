# ノンの動きの絵を、原本から切り出す（2026-12-26）。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-non.sh <原本のフォルダ> [出力先]   出力先を省くと assets/sprites/non
# 原本はリポジトリに入れていない。
# 目と服の線が水色なので、どのシートも --keep-cyan。
cd "$(dirname "$0")/.."
src=${1:?原本のフォルダを指定する}
out=${2:-assets/sprites/non}
pv=imagegen/_preview/non
mkdir -p "$out" "$pv"
s() { [ -f "$src/$1.png" ] || { echo "原本が無い: $1"; return; }; python tools/slice-sheet.py "$src/$1.png" "$1" --cols "$2" --rows "$3" --keep-cyan --max-green 12 --out "$out" --preview-dir "$pv" "${@:4}" & }
s p-move 4 2 --anchor-feet 0,1,4
s p-run 3 2 --keep-air --anchor-face
s p-attack 4 2
s p-attack2 4 2
s p-attack3 4 2
s p-special 4 2 --anchor-feet 0,1,2,3,4,5,6,7
s p-idle 4 2 --anchor-feet all
s p-trans 4 2 --keep-air
wait
