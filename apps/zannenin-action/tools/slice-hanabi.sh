# 夜桜はなびの動きの絵を、採用した原本から切り出す（2026-12-24）。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-hanabi.sh [出力先]   出力先を省くと assets/sprites/hanabi
# 衣装にミントグリーンと深緑があるので、どの絵も --keep-green を付ける（縁の緑を、内側と同じ色みで残す）。
cd "$(dirname "$0")/.."
out=${1:-assets/sprites/hanabi}
pv=imagegen/_preview/hanabi
mkdir -p "$out" "$pv"
s() { python tools/slice-sheet.py "imagegen/hanabi-$1/image.png" "$2" --cols "$3" --rows "$4" --keep-green --out "$out" --preview-dir "$pv" "${@:5}"; }
s p-move-a p-move 4 2
s p-run-a p-run 3 2 --keep-air --anchor-face
s p-attack-a p-attack 4 2
s p-attack2-a p-attack2 4 2
s p-attack3-a p-attack3 4 2
s p-special-a p-special 4 2
# 追加の動きの絵（待機 8コマ、カードを投げる 上段＝弾1・下段＝弾2）
s p-idle-a p-idle 4 2 --anchor-face
s p-card-a p-card 4 2
# 動きのつなぎ（走りだし・ブレーキ・立ち直り・振り向き・踏み切り・頂点・二段跳び・立ち上がり）
s p-trans-a p-trans 4 2
