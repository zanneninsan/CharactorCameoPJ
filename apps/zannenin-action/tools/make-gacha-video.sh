#!/usr/bin/env bash
# ガチャの演出の動画を、もとの動画から切り出して作る。2026-12-25 追加。
# 使い方（apps/zannenin-action で）：bash tools/make-gacha-video.sh <もとの動画のフォルダ>
#   もとの動画（ユーザーの物。リポジトリには入れない）：Clip 8.mp4・Clip 10.mp4（看板が「満足教幸運ガチャ」の機械の物だけ。どちらも 1280×720・24コマ／秒）
# 切る位置はコマの番号（0から）。変えたら、assets/gacha/videos.json の at（＝コマの数 ÷ 24）・hot（「激熱」の字を出す秒）と README の表も直す。
# 映像は、最後のコマを 0.45 秒のばしておく（景品が出たあと、音だけが残って消えていくため。その間は画面に出ない）。
set -euo pipefail
src=${1:?もとの動画のフォルダを書く}
out=assets/gacha
enc=(-c:v libx264 -profile:v high -preset slow -crf 23 -pix_fmt yuv420p -r 24 -c:a aac -b:a 128k -ar 48000 -movflags +faststart -map_metadata -1)
# cut <入力の番号> <はじめのコマ> <終わりのコマ> <名前> <音をのばす秒>：1区間を切り出すフィルター
cut() {
  local a b; a=$(awk "BEGIN{print $2/24}"); b=$(awk "BEGIN{print ($3+1)/24+$5}")
  echo "[$1:v]trim=start_frame=$2:end_frame=$(($3 + 1)),setpts=PTS-STARTPTS[v$4];[$1:a]atrim=$a:$b,asetpts=PTS-STARTPTS[a$4]"
}
# finish <コマの数>：終わりをのばし、音の頭と終わりをなめらかにする
finish() {
  local d; d=$(awk "BEGIN{print $1/24}")
  echo "[v]fps=24,tpad=stop_mode=clone:stop=11,setpts=N/24/TB[vo];[a]apad,atrim=0:$(awk "BEGIN{print $d+0.45}"),afade=t=in:d=0.02,afade=t=out:st=$d:d=0.42[ao]"
}
one() { # one <もとの動画> <はじめ> <終わり> <出す名前> [音を大きくする dB]
  ffmpeg -y -v error -i "$src/$1" -filter_complex "$(cut 0 "$2" "$3" '' 0.45);$(finish $(($3 - $2 + 1)));[ao]volume=${5:-0}dB[ax]" -map '[vo]' -map '[ax]' "${enc[@]}" "$out/$4"
}
# Clip 8：2〜24 窓が金のカプセル／25〜58 虹色のきらめき／59〜81 白い光／82 画面いっぱいの白。83 からは人物の登場なので使わない（0・1 は背景が真っ白なので抜く）
# ほどほど：金のまま。短すぎないように、機械が動いていない所（8〜22）をもう一度つなぐ。音は切らずに続けて使う
ffmpeg -y -v error -i "$src/Clip 8.mp4" -filter_complex "[0:v]split[x][y];[x]trim=start_frame=2:end_frame=23,setpts=PTS-STARTPTS[v1];[y]trim=start_frame=8:end_frame=25,setpts=PTS-STARTPTS[v2];[v1][v2]concat=n=2:v=1:a=0[v];[0:a]atrim=$(awk 'BEGIN{print 2/24}'):2.2,asetpts=PTS-STARTPTS[a];$(finish 38);[ao]volume=0dB[ax]" -map '[vo]' -map '[ax]' "${enc[@]}" "$out/gacha-r1.mp4"
# 満足：虹色のきらめきまで
one 'Clip 8.mp4' 2 56 gacha-r2.mp4
# 大満足：白い光まで
one 'Clip 8.mp4' 2 82 gacha-r3.mp4
# 極満足：大満足と同じ → 真っ白になった所で、虹のカプセルの機械（つまみが回って、カプセルがあふれる）へ
ffmpeg -y -v error -i "$src/Clip 8.mp4" -i "$src/Clip 10.mp4" -filter_complex "$(cut 0 2 82 1 0);$(cut 1 0 96 2 0.45);[v1][v2]concat=n=2:v=1:a=0[v];[a1]afade=t=out:st=3.335:d=0.04[b1];[a2]volume=3dB,afade=t=in:d=0.01[b2];[b1][b2]concat=n=2:v=0:a=1[a];$(finish 178)" -map '[vo]' -map '[ao]' "${enc[@]}" "$out/gacha-r4.mp4"
ls -l "$out"/gacha-r*.mp4
