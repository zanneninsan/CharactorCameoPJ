# 大鹿ニクの絵を codex-imagegen で作る（2026-12-26）。
# 使い方: bash tools/run-gen-niku.sh <版の接尾辞> 名前...   先に node tools/build-prompts-niku.mjs で指示文を書き出しておく。
# KEY・SETTEI・ZAN:・OWN: の意味は tools/build-prompts-niku.mjs の頭。残念院さんの原本の置き場所は ZAN_IMAGEGEN で変えられる。
cd "$(dirname "$0")/.."
v=$1; shift
mkdir -p logs
export ZAN_IMAGEGEN=${ZAN_IMAGEGEN:-/d/CharactorCameoPJ/apps/zannenin-action/imagegen}
run() {
  n=$1; v=$2; refs=""
  for r in $(awk -F'\t' -v n="$n" '$1==n{print $2}' prompts/niku-refs.tsv); do
    case $r in
      KEY) r=tools/art-refs/niku/key.png;;
      SETTEI) r=imagegen/niku-settei-c/image.png;;
      ZAN:p-run) r=$ZAN_IMAGEGEN/p-run-c/image.png;;
      ZAN:*) r=$ZAN_IMAGEGEN/${r#ZAN:}-a/image.png;;
      OWN:*) r=imagegen/niku-$(awk -v s="${r#OWN:}" '$1=="s" && $3==s{print $2}' tools/slice-niku.sh)/image.png;;
    esac
    [ -f "$r" ] || { echo "$n-$v: 参照画像が無い（$r）"; return; }
    refs="$refs $r"
  done
  [ -z "$refs" ] && { echo "$n-$v: 参照画像の一覧が無い"; return; }
  node tools/codex-imagegen.mjs $n-$v prompts/$n.md $refs > logs/$n-$v.log 2>&1
  echo "$n-$v: $(grep -o '"exit":[0-9]*\|"seconds":[0-9.]*' logs/$n-$v.log | paste -sd' ')"
}
export -f run
printf '%s\n' "$@" | xargs -P ${JOBS:-4} -I{} bash -c "run {} $v"
