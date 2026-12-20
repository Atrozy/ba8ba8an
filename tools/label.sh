#!/bin/bash
# usage: tools/label.sh "<sim query>"  -> prints the simulator's status line (what each bird is doing, the cage, calls made to the main process)
google-chrome --headless=new --no-sandbox --disable-gpu --allow-file-access-from-files --virtual-time-budget=4000 --window-size=1400,800 \
  --dump-dom "file://$PWD/tools/sim.html?$1" 2>/dev/null | grep -o '<div id="label"[^>]*>[^<]*' | sed 's/<div id="label"[^>]*>//; s/&amp;/\&/g'
