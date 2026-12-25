#!/usr/bin/env bash
# 登場のムービー（魔法少女の変身）を、もとの動画から切り出して作る。2026-12-25 追加、同じ日に作り直し。
# 使い方（apps/zannenin-action で）：bash tools/make-entry-video.sh <もとの動画> [出す先のフォルダ] [crf]
#   もとの動画（ユーザーの物。リポジトリには入れない）：DIAMOND-GRACE-v6-TapNow-25fdffcf.mp4（1244×1660・24コマ／秒・45秒。絵も音も生成した物）
# 決まり（ユーザー指摘「はしょりすぎ。これじゃスライドショーみたい」）：
#   もとのカットを、頭から終わりまで、もとの速さ・もとのコマ数のまま使う。細かく抜いてつながない。間引かない。
#   つなぐのは、もとの動画でカットが切り替わる所だけ。絵には手を加えない（切り取る・縮めるだけ）。
# 位置はコマの番号（0から。終わりのコマも含む）。音は、同じ秒数の所を JOIN 秒だけ重ねてつなぐので、絵とずれない。
set -euo pipefail
src=${1:?もとの動画を書く}
out=${2:-assets/entry}
crf=${3:-24}
size=${SIZE:-720:960}
JOIN=0.3
mkdir -p "$out"
enc=(-c:v libx264 -profile:v high -preset veryslow -tune animation -crf "$crf" -pix_fmt yuv420p -r 24 -c:a aac -b:a 128k -ar 44100 -movflags +faststart -map_metadata -1)
# ワンドが生まれるカット（132〜239コマ）は、肩から上へ寄せて使う（もとの64%の枠）。枠は、光を引く左手（右上）と、振り下ろすワンド（左）を追って横へ動く
N="(n+132)"
near="crop=w=796:h=1062:y=0:x='1244*(0.18+0.16*(1-cos(PI*clip(($N-190)/20,0,1)))/2-0.32*(1-cos(PI*clip(($N-217)/16,0,1)))/2)'"
# build <名前> <終わりに消していく秒数> <はじめ:終わり[:near]>...
build() {
  local name=$1 fade=$2 v="" a="" l="" i=0 len=0 r s e z x from=() to=(); shift 2
  for r in "$@"; do
    IFS=: read -r s e z <<< "$r"; x=""; if [ "${z:-}" = near ]; then x="$near,"; fi
    v+="[0:v]trim=start_frame=$s:end_frame=$((e + 1)),setpts=PTS-STARTPTS,${x}scale=$size:flags=lanczos,setsar=1[v$i];"; l+="[v$i]"
    # 音は、もとの動画でつながっている所は、切らずに1本で取る
    if ((i > 0 && s == to[-1])); then to[-1]=$((e + 1)); else from+=("$s"); to+=("$((e + 1))"); fi
    len=$((len + e + 1 - s)); i=$((i + 1))
  done
  # つなぎ目は、両がわを JOIN の半分ずつ長く取って重ねる（長さは変わらない）
  local n=${#from[@]} k m="[a0]"
  for ((k = 0; k < n; k++)); do
    a+=$(awk -v s="${from[k]}" -v e="${to[k]}" -v i="$k" -v n="$n" -v j="$JOIN" 'BEGIN{printf "[0:a]atrim=%.4f:%.4f,asetpts=PTS-STARTPTS[a%d];", s/24-(i>0?j/2:0), e/24+(i<n-1?j/2:0), i}')
  done
  for ((k = 1; k < n; k++)); do a+="$m[a$k]acrossfade=d=$JOIN:c1=qsin:c2=qsin[m$k];"; m="[m$k]"; done
  a+="$m$(awk -v l="$len" -v f="$fade" 'BEGIN{printf "afade=t=in:d=0.04,apad,atrim=0:%.4f,afade=t=out:st=%.4f:d=%.3f[a]", l/24, l/24-f, f}')"
  ffmpeg -y -v error -i "$src" -filter_complex "$v${l}concat=n=$i:v=1:a=0[v];$a" -map '[v]' -map '[a]' "${enc[@]}" "$out/$name.mp4"
}
# 長い版（888コマ＝37秒）：祈り → 服の形のままの光 → ワンドが生まれ、顔が戻る → ブーツ → 裾がひらくターン → 真上 → 肩ごしの笑み → 手袋と袖 → 襟のリボン → 目が合う → 大きなダイヤ → ピース
#   使わないのは、頭の資料（0〜2）、服のない体の線だけが見える所（108〜131 正面の全身、312〜363 後ろ姿から横向き）、ほとんど動かない終わり（967〜）
build mahou 1.0 3:107 132:239:near 240:311 364:966
# 短い版（192コマ＝8秒）：目が合ってからの引き → 大きなダイヤ → ほどける → ピース。切らずに、ひとつづき
build mahou-short 0.7 744:935
ls -l "$out"/mahou*.mp4
