#!/usr/bin/env bash
# コレクションから流す、キャラの参戦PV（assets/gallery/pv-<キャラ>.mp4）を作る。2026-12-29 追加。
# 使い方（apps/zannenin-action で。1本ずつ）：bash tools/make-pv-video.sh <もとの動画> <キャラのid> [crf]
#   もとの動画は、キャラ紹介PV（README「キャラ紹介PV（30秒・1920×1080・60fps）を撮る」。1本 60〜115MB。リポジトリには入れない）
# 1280×720・30コマ／秒へ縮めて、形式を変えるだけ。絵にも音にも手を加えず、切らない（人から届いたキャラの絵が映るため）。
# 2スレッド・低い優先度で動かす（遊びや配信のじゃまをしない。README「重い作業の前に」）。
# 動きが多く、画質だけで決めると1本 12MB を超えたので、流れる量に上限（maxrate）を付けて、30秒で 9MB ほどに収める。出来るまでは .part に書く（途中で止めた物を残さない）。
# refs と level は必ず書く（わけは tools/make-gallery-video.sh）。
set -euo pipefail
src=${1:?もとの動画を書く}
id=${2:?キャラのidを書く}
crf=${3:-26}
out=assets/gallery/pv-$id.mp4
mkdir -p "$(dirname "$out")"
nice -n 19 ffmpeg -y -v error -threads 2 -i "$src" -map 0:v:0 -map 0:a:0 -vf "fps=30,scale=1280:720:flags=lanczos,setsar=1" \
  -c:v libx264 -threads 2 -filter_threads 1 -profile:v high -preset medium -crf "$crf" -refs 4 -level:v 3.1 -maxrate 2300k -bufsize 4600k -pix_fmt yuv420p \
  -c:a aac -b:a 128k -ar 44100 -movflags +faststart -map_metadata -1 -f mp4 "$out.part"
mv "$out.part" "$out"
ls -l "$out"
