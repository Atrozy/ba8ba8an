#!/bin/bash
# usage: tools/panels.sh <out-dir>   -> screenshots of the Birds and Timer windows with made-up data
out="${1:?out dir}"; cd "$(dirname "$0")/.."
cp tools/panel-mock.js renderer/_mock.js
sed 's#<script src="bird.js"></script>#<script src="_mock.js"></script><script src="bird.js"></script>#' renderer/birds.html > renderer/_birds.html
sed 's#<script src="timer.js"></script>#<script src="_mock.js"></script><script src="timer.js"></script>#' renderer/timer.html > renderer/_timer.html
tools/shot.sh "renderer/_birds.html?tab=${2:-grey}" "$out/win-birds.png" 520 1100
tools/shot.sh "renderer/_timer.html" "$out/win-timer.png" 500 1100
rm -f renderer/_mock.js renderer/_birds.html renderer/_timer.html
