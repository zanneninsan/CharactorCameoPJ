# 残念院さん（通常の教祖服）の「追加の動きのシート」を codex-imagegen で作る（2026-12-23）。
# 使い方: bash tools/run-gen-zan-extra.sh <版の接尾辞> [名前...]   例: bash tools/run-gen-zan-extra.sh a zan-p-idle zan-p-shot
# 名前を省くと prompts/zan-extra-refs.tsv の全部。参照画像（設定画と、採用済みのシートの原本）は同じ tsv に書いてある。
# 先に node tools/build-prompts-zan-extra.mjs で指示文を書き出しておく。同時に走らせるのは 6 件まで。
cd "$(dirname "$0")/.."
v=$1; shift
mkdir -p logs
names="$*"
[ -z "$names" ] && names=$(cut -f1 prompts/zan-extra-refs.tsv)
run() {
  n=$1; v=$2
  refs=$(awk -F'\t' -v n="$n" '$1==n{print $2}' prompts/zan-extra-refs.tsv)
  [ -z "$refs" ] && { echo "$n-$v: 参照画像が見つからない（prompts/zan-extra-refs.tsv）"; return; }
  node tools/codex-imagegen.mjs $n-$v prompts/$n.md $refs > logs/$n-$v.log 2>&1
  echo "$n-$v: $(grep -o '"image":"[^"]*"\|"seconds":[0-9.]*\|"width":[0-9]*\|"height":[0-9]*' logs/$n-$v.log | paste -sd' ')"
}
export -f run
printf '%s\n' $names | xargs -P 6 -I{} bash -c "run {} $v"
