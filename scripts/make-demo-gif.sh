#!/usr/bin/env bash
# Turn output/demo/frame-*.png (from scripts/make-demo.mjs) into docs/demo.gif.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
dir="$root/output/demo"
list="$dir/frames.txt"
# seconds per frame: empty editor, report form, new report, filled in, save as HWP, ready, saved
durations=(1.0 2.2 1.8 3.2 2.0 1.6 3.0)
: > "$list"
for i in "${!durations[@]}"; do
  printf "file 'frame-%02d.png'\nduration %s\n" $((i+1)) "${durations[$i]}" >> "$list"
done
printf "file 'frame-%02d.png'\n" "${#durations[@]}" >> "$list"
cd "$dir"
ffmpeg -loglevel error -y -f concat -safe 0 -i frames.txt \
  -vf "fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" \
  -loop 0 "$root/docs/demo.gif"
ls -la "$root/docs/demo.gif"
