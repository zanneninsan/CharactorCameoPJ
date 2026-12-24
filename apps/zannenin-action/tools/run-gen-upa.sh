# うーぱの絵を codex-imagegen で作る（2026-12-25）。
# 使い方: bash tools/run-gen-upa.sh <版の接尾辞> [名前...]   例: bash tools/run-gen-upa.sh a upa-p-move upa-hud-face
# 名前を省くと prompts/upa-refs.tsv の全部。参照画像は同じ tsv に書いてある（印の意味は tools/build-prompts-upa.mjs の先頭）。
# OWN:<シート> は、採用済みの原本（下の adopted）。先に node tools/build-prompts-upa.mjs で指示文を書き出しておく。
cd "$(dirname "$0")/.."
v=$1; shift
mkdir -p logs
names="$*"
[ -z "$names" ] && names=$(cut -f1 prompts/upa-refs.tsv)
run() {
  n=$1; v=$2
  # 採用した版（tools/slice-upa.sh と同じにする）
  refs=$(awk -F'\t' -v n="$n" '$1==n{print $2}' prompts/upa-refs.tsv | sed \
    -e "s#MIRROR#tools/art-refs/upa-body-mirror.png#" -e "s#MFACE#imagegen/_refs/upa-face-mirror.png#" \
    -e "s#SETTEI#tools/art-refs/upa-settei.png#" -e "s#FACE#imagegen/_refs/upa-face.png#" \
    -e "s#OWN:p-move#imagegen/upa-p-move-${UPA_MOVE:-b}/image.png#" -e "s#OWN:p-run#imagegen/upa-p-run-${UPA_RUN:-c}/image.png#" \
    -e "s#OWN:p-attack#imagegen/upa-p-attack-${UPA_ATTACK:-b}/image.png#")
  [ -z "$refs" ] && { echo "$n-$v: 参照画像が見つからない（prompts/upa-refs.tsv）"; return; }
  node tools/codex-imagegen.mjs $n-$v prompts/$n.md $refs > logs/$n-$v.log 2>&1
  echo "$n-$v: $(grep -o '"image":"[^"]*"\|"seconds":[0-9.]*\|"width":[0-9]*\|"height":[0-9]*' logs/$n-$v.log | paste -sd' ')"
}
export -f run
printf '%s\n' $names | xargs -P 6 -I{} bash -c "run {} $v"
