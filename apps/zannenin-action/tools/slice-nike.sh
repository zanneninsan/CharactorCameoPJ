# AIニケちゃんの動きの絵を、採用した原本から切り出す（2026-12-25）。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-nike.sh [出力先]   出力先を省くと assets/sprites/nike
# Tシャツが青緑、上着が水色なので、どの絵も --keep-cyan を付ける（縁の緑だけを抜き、青緑は残す）。
# 設定画でいちばん緑の強い色は、緑が赤・青より12だけ強い。それより緑の強い所は背景の残り（足の間の細いすき間）なので、--max-green 12 で下げる。
# この並び（s 原本 シート名 列 段）は、tools/run-gen-nike.sh が「採用済みの絵」を参照に渡すときにも読む。
cd "$(dirname "$0")/.."
out=${1:-assets/sprites/nike}
pv=imagegen/_preview/nike
mkdir -p "$out" "$pv"
s() { python tools/slice-sheet.py "imagegen/nike-$1/image.png" "$2" --cols "$3" --rows "$4" --keep-cyan --max-green 12 --out "$out" --preview-dir "$pv" "${@:5}" & }
s p-move-d p-move 4 2
s p-run-b p-run 3 2 --keep-air --anchor-face
s p-attack-b p-attack 4 2
s p-attack2-b p-attack2 4 2
s p-attack3-b p-attack3 4 2
s p-special-b p-special 4 2
# 追加の動きの絵（お知らせの窓を投げる 上段＝弾1・下段＝弾2）
s p-throw-a p-throw 4 2
# 待機（立ったまま息をする8コマ）と、動きのつなぎ（8コマ）。どちらも、無くてもゲームは動く（待機は p-move の立ち、つなぎは前後のコマで代わる）
s p-idle-b p-idle 4 2 --anchor-face
s p-trans-a p-trans 4 2
wait
