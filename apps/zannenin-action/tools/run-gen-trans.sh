# 「動きのつなぎ」のシート（p-trans）を codex-imagegen で作る（2026-12-24）。
# 使い方: bash tools/run-gen-trans.sh <版の接尾辞> [名前...]   例: bash tools/run-gen-trans.sh a zan-p-trans hanabi-p-trans
# 名前を省くと prompts/trans-refs.tsv の全部。先に node tools/build-prompts-trans.mjs で指示文を書き出しておく。同時に走らせるのは 6 件まで。
cd "$(dirname "$0")/.."
v=$1; shift
mkdir -p logs
names="$*"
[ -z "$names" ] && names=$(cut -f1 prompts/trans-refs.tsv)
run() {
  n=$1; v=$2
  refs=$(awk -F'\t' -v n="$n" '$1==n{print $2}' prompts/trans-refs.tsv)
  [ -z "$refs" ] && { echo "$n-$v: 参照画像が見つからない（prompts/trans-refs.tsv）"; return; }
  node tools/codex-imagegen.mjs $n-$v prompts/$n.md $refs > logs/$n-$v.log 2>&1
  echo "$n-$v: $(grep -o '"image":"[^"]*"\|"seconds":[0-9.]*\|"width":[0-9]*\|"height":[0-9]*' logs/$n-$v.log | paste -sd' ')"
}
export -f run
printf '%s\n' $names | xargs -P 6 -I{} bash -c "run {} $v"
