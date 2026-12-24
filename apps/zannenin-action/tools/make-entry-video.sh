#!/usr/bin/env bash
# 登場のムービー（魔法少女の変身）を、もとの動画から切り出して作る。2026-12-25 追加。
# 使い方（apps/zannenin-action で）：bash tools/make-entry-video.sh <もとの動画> [出す先のフォルダ] [crf]
#   もとの動画（ユーザーの物。リポジトリには入れない）：DIAMOND-GRACE-v6-TapNow-25fdffcf.mp4（1244×1660・24コマ／秒・45秒。絵も音も生成した物）
# 切る・縮めるだけで、絵には手を加えない。切る位置はコマの番号（0から。終わりのコマも含む）。
# 服が光になって体の線が出る区間（100〜245、292〜407、442〜506、540〜641）は使わない。
set -euo pipefail
src=${1:?もとの動画を書く}
out=${2:-assets/entry}
crf=${3:-26}
mkdir -p "$out"
enc=(-c:v libx264 -profile:v high -preset veryslow -tune animation -crf "$crf" -pix_fmt yuv420p -r 24 -c:a aac -b:a 112k -ar 44100 -movflags +faststart -map_metadata -1)
# build <名前> <音のフィルター（[a] へ出す）> <はじめ:終わり>...
build() {
  local name=$1 af=$2 f="" l="" i=0 r; shift 2
  for r in "$@"; do
    f+="[0:v]trim=start_frame=${r%:*}:end_frame=$((${r#*:} + 1)),setpts=PTS-STARTPTS[v$i];"; l+="[v$i]"; i=$((i + 1))
  done
  ffmpeg -y -v error -i "$src" -filter_complex "$f${l}concat=n=$i:v=1:a=0,scale=540:720:flags=lanczos,setsar=1[v];$af" -map '[v]' -map '[a]' "${enc[@]}" "$out/$name.mp4"
}
# 長い版（353コマ＝14.7秒）：祈り → 服の形のままの光 → 靴 → 開いた裾 → 手袋 → 襟のリボン → 目が合う → 大きなダイヤ → ピース
# 音：はじめの祈り（1.0〜4.1秒）→ 25.4秒からは続けて（目が合う前の静けさと、引きの和音が絵と合う）→ ピース（ガラスの音が絵と合う）
build mahou "[0:a]atrim=1.0:4.283,asetpts=PTS-STARTPTS,volume=4dB,afade=t=in:d=0.05[a1];[0:a]atrim=25.175:34.542,asetpts=PTS-STARTPTS[a2];[0:a]atrim=36.5:39.292,asetpts=PTS-STARTPTS[a3];[a1][a2]acrossfade=d=0.4[b];[b][a3]acrossfade=d=0.25,atrim=0:14.708,afade=t=out:st=14.1:d=0.6[a]" \
  24:97 261:284 408:431 507:533 642:662 705:741 744:825 879:942
# 短い版（60コマ＝2.5秒）：服の形のままの光 → ダイヤがほどける → ピース。音は1つづき＋ピースのガラスの音
build mahou-short "[0:a]atrim=32.625:35.125,asetpts=PTS-STARTPTS,afade=t=in:d=0.05[a1];[0:a]atrim=37.4:38.4,asetpts=PTS-STARTPTS,highpass=f=2500,volume=6dB,adelay=1500:all=1[a2];[a1][a2]amix=inputs=2:normalize=0:duration=first,atrim=0:2.5,afade=t=out:st=1.9:d=0.6[a]" \
  84:95 795:818 903:926
ls -l "$out"/mahou*.mp4
