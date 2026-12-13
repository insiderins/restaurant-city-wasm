#!/usr/bin/env bash
# Build the SWF dissector CLI (tools/swf-dissect/swfdump) from its sources.
#
# Stack:
#   - SWFREtools parser (github.com/sporst/SWFREtools, GPL-2.0)
#   - splib binary parser (github.com/sporst/splib, GPL-2.0)
#   - SwfDump.java: our thin CLI on top (header + tag tree + --json)
#
# Only the parser package is compiled; the Swing GUI tools (Dissector,
# Minimizer, StatsGenerator) need JHexView and are not built here.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CACHE="$HERE/.cache/swfre"
CLASSES="$CACHE/classes"
JAR="$CACHE/swfdump.jar"

# --- locate a JDK (this machine has brew openjdk but not on PATH) -----------
# NOTE: /usr/bin/javac on macOS is a stub that always fails; never trust it,
# the candidate must actually report a version.
jdk_works() { [ -x "$1/javac" ] && "$1/javac" -version >/dev/null 2>&1; }

find_jdk() {
  for d in /usr/local/opt/openjdk@17/bin /usr/local/opt/openjdk/bin \
           /opt/homebrew/opt/openjdk@17/bin /opt/homebrew/opt/openjdk/bin; do
    jdk_works "$d" && { echo "$d"; return; }
  done
  local jh
  jh="$(/usr/libexec/java_home 2>/dev/null || true)"
  [ -n "$jh" ] && jdk_works "$jh/bin" && { echo "$jh/bin"; return; }
  if command -v javac >/dev/null 2>&1; then
    d="$(dirname "$(command -v javac)")"
    jdk_works "$d" && { echo "$d"; return; }
  fi
}
JDK_BIN="$(find_jdk || true)"
if [ -z "$JDK_BIN" ]; then
  echo "error: no JDK found (install one: brew install openjdk@17)" >&2
  exit 1
fi
JAVAC="$JDK_BIN/javac"
JAR_TOOL="$JDK_BIN/jar"

mkdir -p "$CACHE"
cd "$CACHE"

# --- fetch upstream sources once ------------------------------------------
[ -d splib/src ] || git clone --depth 1 https://github.com/sporst/splib.git splib
[ -d SWFREtools/java/src ] || git clone --depth 1 https://github.com/sporst/SWFREtools.git

# --- compile parser + utils only ------------------------------------------
rm -rf "$CLASSES"
mkdir -p "$CLASSES"
SPLIB_SRC=$(find "$CACHE/splib/src" -name '*.java')
PARSER_SRC=$(find "$CACHE/SWFREtools/java/src/tv/porst/swfretools/parser" \
                  "$CACHE/SWFREtools/java/src/tv/porst/swfretools/utils" -name '*.java')
"$JAVAC" -nowarn -source 8 -target 8 -d "$CLASSES" $SPLIB_SRC $PARSER_SRC 2>&1 \
  | grep -v 'bootstrap class path\|source value 8\|target value 8\|deprecat' || true
"$JAVAC" -nowarn -cp "$CLASSES" -d "$CLASSES" "$HERE/SwfDump.java"

# --- package ---------------------------------------------------------------
printf 'Main-Class: SwfDump\n' > "$CACHE/manifest.mf"
"$JAR_TOOL" cfm "$JAR" "$CACHE/manifest.mf" -C "$CLASSES" .

echo "built: $JAR"
echo "try:   $(dirname "$HERE")/../tools/swf-dissect/swfdump --json <file.swf>"
