# 夜桜はなびの絵を codex-imagegen で作る（2026-12-24）。
# 使い方: bash tools/run-gen-hanabi.sh <版の接尾辞> [名前...]   例: bash tools/run-gen-hanabi.sh a hanabi-p-move hanabi-p-run
# 名前を省くと prompts/hanabi-refs.tsv の全部。参照画像は同じ tsv に書いてある
# （SETTEI は設定画、MIRROR はその左右反転。動きの絵は MIRROR で描く。理由は tools/build-prompts-hanabi.mjs の先頭）。
# 先に node tools/build-prompts-hanabi.mjs で指示文を書き出しておく。同時に走らせるのは 6 件まで。
cd "$(dirname "$0")/.."
v=$1; shift
mkdir -p logs
names="$*"
[ -z "$names" ] && names=$(cut -f1 prompts/hanabi-refs.tsv)
run() {
  n=$1; v=$2
  refs=$(awk -F'\t' -v n="$n" '$1==n{print $2}' prompts/hanabi-refs.tsv | sed -e "s#SETTEI#tools/art-refs/hanabi-settei.png#" -e "s#MIRROR#tools/art-refs/hanabi-settei-mirror.png#")
  [ -z "$refs" ] && { echo "$n-$v: 参照画像が見つからない（prompts/hanabi-refs.tsv）"; return; }
  node tools/codex-imagegen.mjs $n-$v prompts/$n.md $refs > logs/$n-$v.log 2>&1
  echo "$n-$v: $(grep -o '"image":"[^"]*"\|"seconds":[0-9.]*\|"width":[0-9]*\|"height":[0-9]*' logs/$n-$v.log | paste -sd' ')"
}
export -f run
printf '%s\n' $names | xargs -P 6 -I{} bash -c "run {} $v"
