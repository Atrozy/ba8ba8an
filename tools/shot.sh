#!/bin/bash
# usage: tools/shot.sh <html-file-with-query> <out.png> [width] [height]
out="$2"; w="${3:-1400}"; h="${4:-1180}"
google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars --allow-file-access-from-files \
  --force-device-scale-factor=1 --virtual-time-budget=4000 --window-size="$w,$h" \
  --screenshot="$out" "file://$PWD/$1" 2>&1 | grep -viE 'dbus|gcm|vaapi|^$|bytes written|sandbox|ERROR:' | head -5
ls -la "$out" | awk '{print $5, $9}'
