#!/usr/bin/env bash
# 撮ったショットをつないで、曲と効果音を混ぜ、マスターと配る mp4・一覧画像を作る。
#   bash tools/char-pv/finish.sh <フォルダ> <名前> [効果音dB] [曲dB]
# 前もって：shoot.mjs（全ショット）→ shoot.mjs --sound（se.wav）→ bgm.py（bgm.wav）
# 出る物：<名前>-master.mkv（画素を落とさない RGB＋24bit PCM）、<名前>.mp4（X など用。H.264 yuv420p・AAC）、<名前>-sheet.jpg（1秒ごと）、<名前>-head.jpg・-tail.jpg（頭と終わりの3秒）
set -euo pipefail
d=$1; n=$2; se=${3:--4}; bg=${4:-4}; m="$d/$n"
if [ ! -e "$m-master.mkv" ]; then # マスターがすでにあれば、作り直さず、配る mp4 だけ書き出す
node -e '
const fs=require("fs"),p=process.argv[1]+"/shots/";
const a=fs.readdirSync(p).filter(f=>f.endsWith(".json")&&!f.includes("-old-")).map(f=>JSON.parse(fs.readFileSync(p+f,"utf8"))).sort((x,y)=>x.from-y.from);
let at=0;for(const s of a){if(s.from!==at||s.frames!==s.to-s.from)throw new Error("コマが合わない: "+s.id);at=s.to;}
fs.writeFileSync(process.argv[1]+"/concat.txt",a.map(s=>`file shots/${s.id}.mkv`).join("\n"));console.log(a.length+"ショット",at+"コマ");' "$d"
# 音：混ぜて測り、2回目で -14 LUFS へ（音量を変えるだけの linear。山だけ頭打ちで抑える）
mix="[0:a]volume=${se}dB[s];[1:a]volume=${bg}dB[b];[s][b]amix=inputs=2:duration=longest:normalize=0"
i=$(ffmpeg -hide_banner -i "$d/se.wav" -i "$d/bgm.wav" -filter_complex "$mix,ebur128=peak=true" -f null - 2>&1 | grep -E '^\s+I:' | tail -1 | awk '{print $2}')
g=$(awk "BEGIN{print -13.7-($i)}")
ffmpeg -v error -y -i "$d/se.wav" -i "$d/bgm.wav" -filter_complex "$mix,volume=${g}dB,aresample=192000,alimiter=limit=0.83:attack=3:release=60:level=disabled,aresample=48000" -c:a pcm_s24le "$d/mix.wav"
ffmpeg -v error -f concat -i "$d/concat.txt" -i "$d/mix.wav" -map 0:v -map 1:a -c:v copy -c:a copy -t 30 "$m-master.mkv"
fi
[ -e "$m.mp4" ] && { echo "すでにある: $m.mp4（名前を変える）"; exit 1; }
ffmpeg -v error -y -i "$m-master.mkv" -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset medium -crf 16 -maxrate 24M -bufsize 48M -g 120 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 256k -movflags +faststart "$m.part.mp4"
mv "$m.part.mp4" "$m.mp4"
bash "$(dirname "$0")/check.sh" "$m"
