#!/bin/sh
# Cuts the two rings of the bicycle bell out of Freesound 758067 (cabled_mess, CC0).
# bike-bell.sh <758067 recording> <out folder>
cut() {
  ffmpeg -v error -y -ss "$2" -t "$3" -i "$1" -ac 1 -ar 44100 \
    -af "highpass=f=250,volume=$5dB,afade=t=in:d=0.004,afade=t=out:st=$6:d=0.5:curve=exp" -c:a libmp3lame -b:a 112k "$4"
}
cut "$1" "$3" 2.4 "$2/bike_bell1.mp3" 5.5 1.9
cut "$1" "$4" 2.4 "$2/bike_bell2.mp3" 7 1.9
