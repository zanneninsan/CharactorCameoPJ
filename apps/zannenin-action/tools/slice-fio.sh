#!/usr/bin/env bash
# フィオの原画をゲーム用のコマに切り出す。原画は公開しない。
set -eu
cd "$(dirname "$0")/.."
src=${1:?原画フォルダを指定}
out=${2:-assets/sprites/fio}
s() {
  local name=$1 cols=$2
  shift 2
  python tools/slice-sheet.py "$src/$name.png" "$name" --cols "$cols" --rows 2 --keep-cyan --keep-green --max-green 12 --out "$out" --preview-dir imagegen/fio/pv "$@"
}
s p-move 4 --anchor-feet 0,1,4
s p-run 3 --keep-air --anchor-face
s p-attack 4
s p-attack2 4
s p-attack3 4
s p-special 4 --anchor-feet all
s p-idle 4 --anchor-feet all
s p-trans 4 --keep-air
