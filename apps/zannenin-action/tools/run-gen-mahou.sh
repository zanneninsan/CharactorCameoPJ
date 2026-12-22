# 魔法少女残念院さんの絵を codex-imagegen で作る（2026-12-22）。
# 使い方: bash tools/run-gen-mahou.sh <版の接尾辞> [名前...]   例: bash tools/run-gen-mahou.sh a mahou-p-move mahou-p-run
# 名前を省くと prompts/mahou-refs.tsv の全部。参照画像は同じ tsv に書いてある（SETTEI は採用した設定画）。
# 先に node tools/build-prompts-mahou.mjs で指示文を書き出しておく。同時に走らせるのは 6 件まで。
cd "$(dirname "$0")/.."
v=$1; shift
SETTEI=tools/art-refs/mahou-settei.png
mkdir -p logs
names="$*"
[ -z "$names" ] && names=$(cut -f1 prompts/mahou-refs.tsv)
run() {
  n=$1; v=$2; SETTEI=$3
  refs=$(awk -F'\t' -v n="$n" '$1==n{print $2}' prompts/mahou-refs.tsv | sed "s#SETTEI#$SETTEI#")
  [ -z "$refs" ] && { echo "$n-$v: 参照画像が見つからない（prompts/mahou-refs.tsv）"; return; }
  node tools/codex-imagegen.mjs $n-$v prompts/$n.md $refs > logs/$n-$v.log 2>&1
  echo "$n-$v: $(grep -o '"image":"[^"]*"\|"seconds":[0-9.]*\|"width":[0-9]*\|"height":[0-9]*' logs/$n-$v.log | paste -sd' ')"
}
export -f run
printf '%s\n' $names | xargs -P 6 -I{} bash -c "run {} $v $SETTEI"
