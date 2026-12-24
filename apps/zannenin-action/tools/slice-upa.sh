# うーぱの動きの絵を、採用した原本から切り出す（2026-12-25）。切り出しの控えを兼ねる。
# 使い方: bash tools/slice-upa.sh [出力先]   出力先を省くと assets/sprites/upa
# 衣装に緑は無い（設定画で測って最大10）ので、--despill-all で、ひもの間などに残る緑かぶりを消す。
# 太いしっぽが片側へ張り出して重心がずれるため、地面に立つコマは足もとのまん中でそろえる（--anchor-feet）。
# 採用した版（右端の文字）を変えたら、tools/run-gen-upa.sh の OWN: も同じにする。
cd "$(dirname "$0")/.."
out=${1:-assets/sprites/upa}
pv=imagegen/_preview/upa
mkdir -p "$out" "$pv"
s() { [ -f "imagegen/upa-$1/image.png" ] || { echo "原本が無い: upa-$1"; return; }; python tools/slice-sheet.py "imagegen/upa-$1/image.png" "$2" --cols "$3" --rows "$4" --despill-all --out "$out" --preview-dir "$pv" "${@:5}"; }
s p-move-b p-move 4 2 --anchor-feet 0,1,4,6
s p-run-c p-run 3 2 --keep-air --anchor-face
s p-attack-b p-attack 4 2 --anchor-feet 0,1,2,3
s p-attack2-d p-attack2 4 2 --anchor-feet 0,1,2,4,5,6
s p-attack3-e p-attack3 4 2 --anchor-feet 0,1,2,3
s p-special-b p-special 4 2 --anchor-feet all
# 追加の動きの絵（待機 8コマ、上段＝しっぽのなぎ払い・下段＝泡を吹く）
s p-idle-a p-idle 4 2 --anchor-feet all
s p-tail-c p-tail 4 2 --anchor-feet all
# 動きのつなぎ（走りだし・ブレーキ・立ち直り・振り向き・踏み切り・頂点・二段跳び・立ち上がり）
s p-trans-a p-trans 4 2 --anchor-feet 0,1,2,3,7
