# 使い方: bash tools/run-gen.sh <版の接尾辞> <名前...>   例: bash tools/run-gen.sh a p-run p-move
# 名前が p- / cutin- / title- / result- で始まるものは、残念院さんの設定画を参照に渡す。
cd "$(dirname "$0")/.."
v=$1; shift
REF=../../content/characters/zannenin/assets/outfit-reference.png
mkdir -p logs
for n in "$@"; do
  case $n in
    p-*|cutin-*|title-*|result-*) r=$REF;;
    *) r="";;
  esac
  node tools/codex-imagegen.mjs $n-$v prompts/$n.md $r > logs/$n-$v.log 2>&1 &
done
wait
for n in "$@"; do echo "$n-$v: $(grep -o '"image":"[^"]*"\|"seconds":[0-9.]*\|"width":[0-9]*\|"height":[0-9]*' logs/$n-$v.log | paste -sd' ')"; done
