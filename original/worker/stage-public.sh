#!/usr/bin/env bash
# Salin game remake www/ ke public/ untuk Cloudflare Workers Assets.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/www"
DST="$(cd "$(dirname "$0")" && pwd)/public"
[ -f "$SRC/index.html" ] || { echo "index.html tidak ada di $SRC" >&2; exit 1; }
rm -rf "$DST"
rsync -a --exclude '*.bak*' --exclude '.DS_Store' "$SRC"/ "$DST"/
echo "staged $(find "$DST" -type f | wc -l | tr -d ' ') file, $(du -sh "$DST" | cut -f1)"
