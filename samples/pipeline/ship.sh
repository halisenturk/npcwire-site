#!/bin/bash
# The only way to put the site online: build -> gate -> deploy -> IndexNow; prints STOPPED (on stderr) on any failure.
#   ship.sh          for edited pages      ship.sh --full   also adds links to new stories and refreshes "most read" (npm run deploy, phone review)
# Only one deploy at a time: two builds writing dist/ together would put a mixed site online. A second one waits up to 15 minutes.
set -o pipefail; cd "$(dirname "$0")/../.." || exit 1
stop() { echo "STOPPED $1" >&2; [ -n "$2" ] && tail -"${3:-15}" "$2" >&2; exit 1; }
mkdir -p pipeline/state; exec 9>pipeline/state/.deploy.lock
flock -n 9 || { echo "another deploy is running, waiting"; flock -w 900 9 || stop "another deploy is still running after 15 minutes"; }
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
if [ "$1" = --full ]; then
  node --env-file-if-exists=.env pipeline/interlink.mjs || echo "interlink failed, going on without new links" >&2
  node --env-file-if-exists=.env pipeline/seo/popular.mjs
fi
npm run build > "$W/build.log" 2>&1 || stop build "$W/build.log"
python3 pipeline/quality/dist-check.py > "$W/dc.txt" || stop check "$W/dc.txt" 20
npx wrangler deploy > "$W/dep.log" 2>&1 9>&- || stop deploy "$W/dep.log" 8
node pipeline/indexnow.mjs | tail -2
tail -1 "$W/dc.txt"; grep -i "version id" "$W/dep.log"
