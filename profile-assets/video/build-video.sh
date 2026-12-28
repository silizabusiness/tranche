#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
frames=(s-intro s-problem s-builder-top s-builder s-builder s-proofs s-verify s-tamper s-network s-outro)
: > vlist.txt; : > alist.txt
for i in $(seq -w 1 10); do
  idx=$((10#$i - 1))
  img=${frames[$idx]}.png
  # audio: 0.35 s lead, 0.45 s tail
  ffmpeg -y -loglevel error -i $i.wav -af "adelay=250:all=1,apad=pad_dur=0.30" -ar 48000 -ac 2 a$i.wav
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 a$i.wav)
  fout=$(python3 -c "print(max(0, $dur - 0.20))")
  ffmpeg -y -loglevel error -loop 1 -framerate 30 -i $img -t $dur -vf "scale=1920:1080,setsar=1,fade=t=in:st=0:d=0.20:color=0x06080E,fade=t=out:st=$fout:d=0.20:color=0x06080E,format=yuv420p" -c:v libx264 -preset slow -crf 16 -r 30 -pix_fmt yuv420p v$i.mp4
  echo "file 'v$i.mp4'" >> vlist.txt
  echo "file 'a$i.wav'" >> alist.txt
done
ffmpeg -y -loglevel error -f concat -safe 0 -i vlist.txt -c copy vall.mp4
ffmpeg -y -loglevel error -f concat -safe 0 -i alist.txt -c copy voice.wav
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 voice.wav)
# subtle ambient bed
ffmpeg -y -loglevel error -f lavfi -i "sine=frequency=110:sample_rate=48000:duration=$DUR" -f lavfi -i "sine=frequency=164.81:sample_rate=48000:duration=$DUR" -f lavfi -i "sine=frequency=220:sample_rate=48000:duration=$DUR" -filter_complex "[0][1][2]amix=inputs=3,tremolo=f=0.12:d=0.4,lowpass=f=600,volume=0.05,afade=t=in:d=2,afade=t=out:st=$(python3 -c "print($DUR-2.5)"):d=2.5,aformat=channel_layouts=stereo" bed.wav
ffmpeg -y -loglevel error -i voice.wav -i bed.wav -filter_complex "[1][0]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=400[bed];[0][bed]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11" -ar 48000 mix.wav
ffmpeg -y -loglevel error -i vall.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart ../tranche-demo.mp4
ffprobe -v error -show_entries format=duration:stream=width,height,codec_name,r_frame_rate -of default=nw=1 ../tranche-demo.mp4
ffmpeg -hide_banner -i ../tranche-demo.mp4 -af loudnorm=I=-14:print_format=summary -f null - 2>&1 | grep -E 'Input Integrated|Input True Peak'
