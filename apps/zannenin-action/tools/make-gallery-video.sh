#!/usr/bin/env bash
# コレクションから流す、魔法少女の変身の全編（assets/gallery/mahou-full.mp4）を作る。2026-12-25 追加。
# 使い方（apps/zannenin-action で）：bash tools/make-gallery-video.sh <もとの動画> [出すファイル] [crf]
#   もとの動画（ユーザーの物。リポジトリには入れない）：DIAMOND-GRACE-v6-TapNow-25fdffcf.mp4（1244×1660・24コマ／秒・45秒。絵も音も生成した物）
# 縦3:4・24コマ／秒のまま、短い辺を 720 に縮めるだけ。絵には手を加えず、途中も切らない。
# 頭の3コマ（0.125秒）だけは外す：動画の中身ではなく、生成に渡した衣装の資料が映っているため（祈りは4コマめから）。
# refs と level は必ず書く：書かないと、この絵ではレベル 6.2・参照16枚になり、ハードウェアの再生で四角いノイズが出た（2026-12-25、PCの Chrome 系で確認）。
# （話の頭で流れる短い版は、別の物：tools/make-entry-video.sh → assets/entry/）
set -euo pipefail
src=${1:?もとの動画を書く}
out=${2:-assets/gallery/mahou-full.mp4}
crf=${3:-24}
mkdir -p "$(dirname "$out")"
ffmpeg -y -v error -i "$src" -map 0:v:0 -map 0:a:0 -vf "trim=start_frame=3,setpts=PTS-STARTPTS,scale=720:960:flags=lanczos,setsar=1" -af "atrim=start=0.125,asetpts=PTS-STARTPTS" -fps_mode passthrough \
  -c:v libx264 -profile:v high -preset veryslow -tune animation -crf "$crf" -refs 4 -level:v 3.1 -pix_fmt yuv420p \
  -c:a aac -b:a 128k -ar 44100 -movflags +faststart -map_metadata -1 "$out"
ls -l "$out"
