# バニラの動きの絵を、届いた原本から切り出す（2026-12-26）。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-vanilla.sh <届いた original フォルダ> [出力先]   出力先を省くと assets/sprites/vanilla
# 原本はリポジトリに入れていない（docs/guests/vanilla.md）。
# 髪・人参の葉・リボンに緑と青緑が入るので、どのシートも --keep-green --keep-cyan。
# 待機は1枚の絵を動かした物で、足が床に付いたまま。重心でそろえると耳や髪の揺れで足が左右へすべるので、--anchor-feet all で足もとをそろえる。
cd "$(dirname "$0")/.."
src=${1:?届いた original フォルダを指定する}
out=${2:-assets/sprites/vanilla}
pv=imagegen/_preview/vanilla
mkdir -p "$out" "$pv"
s() { [ -f "$src/$1.png" ] || { echo "原本が無い: $1"; return; }; python tools/slice-sheet.py "$src/$1.png" "$1" --cols "$2" --rows "$3" --keep-green --keep-cyan --out "$out" --preview-dir "$pv" "${@:4}" & }
s p-move 4 2
s p-run 3 2 --keep-air --anchor-face
s p-attack 4 2
s p-attack2 4 2
s p-attack3 4 2
s p-special 4 2
s p-idle 4 2 --anchor-feet all
s p-trans 4 2 --keep-air
wait
