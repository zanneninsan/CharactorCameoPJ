# AIニケちゃんの絵を codex-imagegen で作る（2026-12-25）。
# 使い方: bash tools/run-gen-nike.sh <版の接尾辞> [名前...]   例: bash tools/run-gen-nike.sh a nike-p-move nike-p-run
# 名前を省くと prompts/nike-refs.tsv の全部。先に node tools/build-prompts-nike.mjs で指示文を書き出しておく。
# 参照は公式の三面図（とその左右反転）と、このゲームの絵だけ。公式の決まりで、ほかの公式の絵・ファンアートは渡せない。
# OWN:<シート> は、採用した AIニケちゃんの原本（tools/slice-nike.sh の1列目）に置き換わる。
cd "$(dirname "$0")/.."
v=$1; shift
mkdir -p logs
names="$*"
[ -z "$names" ] && names=$(cut -f1 prompts/nike-refs.tsv)
run() {
  n=$1; v=$2; refs=""
  for r in $(awk -F'\t' -v n="$n" '$1==n{print $2}' prompts/nike-refs.tsv); do
    case $r in
      SETTEI) r=tools/art-refs/nikechan-settei.png;;
      MIRROR) r=tools/art-refs/nikechan-settei-mirror.png;;
      OWN:*) r=imagegen/nike-$(awk -v s="${r#OWN:}" '$1=="s" && $3==s{print $2}' tools/slice-nike.sh)/image.png;;
    esac
    [ -f "$r" ] || { echo "$n-$v: 参照画像が無い（$r）"; return; }
    refs="$refs $r"
  done
  [ -z "$refs" ] && { echo "$n-$v: 参照画像の一覧が無い（prompts/nike-refs.tsv）"; return; }
  node tools/codex-imagegen.mjs $n-$v prompts/$n.md $refs > logs/$n-$v.log 2>&1
  echo "$n-$v: $(grep -o '"image":"[^"]*"\|"seconds":[0-9.]*\|"width":[0-9]*\|"height":[0-9]*' logs/$n-$v.log | paste -sd' ')"
}
export -f run
printf '%s\n' $names | xargs -P 6 -I{} bash -c "run {} $v"
