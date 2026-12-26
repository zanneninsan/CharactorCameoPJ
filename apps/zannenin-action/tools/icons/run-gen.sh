# アイコンの描き起こしを codex-imagegen で作る。使い方: bash tools/icons/run-gen.sh <版の接尾辞> <名前...>
# 例: bash tools/icons/run-gen.sh a zan-face upa-chibi → imagegen/icon-zan-face-a/image.png。同時に3件まで
cd "$(dirname "$0")/../.."
v=$1; shift; mkdir -p logs
one() {
  refs=$(awk -F'\t' -v n="$1" '$1==n{print $2}' prompts/icons/refs.tsv)
  [ -z "$refs" ] && { echo "$1: prompts/icons/refs.tsv に無い"; return; }
  node tools/codex-imagegen.mjs icon-$1-$2 prompts/icons/$1.md $refs > logs/icon-$1-$2.log 2>&1
  echo "$1-$2: $(tail -1 logs/icon-$1-$2.log | cut -c1-200)"
}
export -f one
printf '%s\n' "$@" | xargs -P 3 -I{} bash -c "one {} $v"
