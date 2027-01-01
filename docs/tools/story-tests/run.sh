#!/bin/sh
# Builds the site into .story-test/, serves it on 4205 and runs one test: sh docs/tools/story-tests/run.sh wt.mjs [args]
cd "$(dirname "$0")/../../.." && R=$PWD && O=${STORY_TEST_DIR:-/tmp/story-test} && mkdir -p "$O/gy"
[ -n "$NOBUILD" ] || npx vite build --outDir "$O/dist" --emptyOutDir 2>&1 | grep -i "error\|built"
cp "$R"/docs/tools/story-tests/*.mjs "$O/"
npx esbuild src/story/maktab/anomalies.ts --bundle --format=esm --outfile="$O/an2.mjs" --log-level=error --loader:.webp=empty "--define:import.meta.env='{}'"
cd "$O"
python3 -m http.server 4205 --directory dist >/dev/null 2>&1 & P=$!
sleep 1
NODE_PATH=$(npm root -g) KEY=kasbi_story_v1 timeout 110 node "$@"
kill $P
