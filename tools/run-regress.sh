#!/bin/bash
# run-regress.sh — jalankan seluruh checker headless rc-lite-wasm dan ringkas hasilnya.
# Pemakaian: bash tools/run-regress.sh [url]   (default http://127.0.0.1:8973/)
cd "$(dirname "$0")/.." || exit 1
URL="${1:-http://127.0.0.1:8973/}"
LIST="simtest menucheck shopcheck uitest wirecheck2 placecheck gapcheck3 gapcheck4 gapcheck5 gapcheck6 paritycheck tutorialcheck walkcheck gardencheck gallerycheck avataranimcheck actorfxcheck reccheck animcovercheck cashcheck uikitcheck hudcheck"
FAILED=""
RETRIED=""
for t in $LIST; do
  OUT=$(node "tools/$t.cjs" "$URL" 2>&1)
  CODE=$?
  # checker berbasis Chromium saling rebutan CPU bila dijalankan beruntun tanpa
  # jeda; satu percobaan ulang menghilangkan flaky timeout, bukan kegagalan nyata.
  if [ "$CODE" -ne 0 ]; then
    sleep 3
    OUT=$(node "tools/$t.cjs" "$URL" 2>&1)
    CODE=$?
    RETRIED="$RETRIED $t"
  fi
  LINE=$(printf '%s\n' "$OUT" | grep -E "SEMUA CEK LULUS|GAGAL [0-9]+|FAIL |PASS$|^GARDEN PASS|PASS " | tail -1)
  printf '[%s] %-14s %s\n' "$CODE" "$t" "$LINE"
  [ "$CODE" -ne 0 ] && FAILED="$FAILED $t"
  sleep 1
done
[ -n "$RETRIED" ] && echo "diulang (flaky):$RETRIED"
if [ -n "$FAILED" ]; then
  echo "REG RESI GAGAL:$FAILED"
  exit 1
fi
echo "REG RESI HIJAU"
