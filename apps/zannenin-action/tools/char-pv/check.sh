#!/usr/bin/env bash
# 出来た mp4 を調べる：bash tools/char-pv/check.sh <拡張子なしの名前>
# 1秒ごとの一覧（-sheet.jpg）、頭と終わりの3秒（-head.jpg・-tail.jpg）、長さ・形式・音の大きさ、止まって見える所、強く光る回数
set -euo pipefail
m=$1
ffmpeg -v error -y -i "$m.mp4" -vf "select='eq(mod(n-30,60),0)',scale=480:-1,tile=6x5:padding=4" -fps_mode vfr -frames:v 1 -q:v 3 "$m-sheet.jpg" &
ffmpeg -v error -y -t 3 -i "$m.mp4" -vf "select='eq(mod(n,15),0)',scale=640:-1,tile=4x3:padding=4" -fps_mode vfr -frames:v 1 -q:v 3 "$m-head.jpg" &
ffmpeg -v error -y -ss 27 -i "$m.mp4" -vf "select='eq(mod(n,15),0)',scale=640:-1,tile=4x3:padding=4" -fps_mode vfr -frames:v 1 -q:v 3 "$m-tail.jpg" &
ffprobe -v error -show_entries stream=codec_name,width,height,pix_fmt,avg_frame_rate,nb_frames,sample_rate:format=duration,size -of compact=p=0 "$m.mp4"
ffmpeg -hide_banner -i "$m.mp4" -vn -af ebur128=peak=true -f null - 2>&1 | grep -E '^ +(I|Peak|LRA):'
echo "0.5秒より長く止まっている所："; ffmpeg -hide_banner -i "$m.mp4" -an -vf "scale=480:-1,freezedetect=n=-50dB:d=0.5" -f null - 2>&1 | grep -E 'freeze_(start|duration)' | sed 's/.*lavfi.//' || true
wait
