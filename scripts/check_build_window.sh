#!/usr/bin/env bash
# Gate: product code may only be written inside the official Agent Stack 48 build window.
# Kickoff: 2026-12-11 16:00 UTC (17:00 CET, 21:00 PKT)
# Planned hard cutoff: 2026-12-13 15:00 UTC (20:00 PKT). Page text says 16:00 UTC; we use the earlier one.
set -euo pipefail

START=$(date -u -d "2026-12-11T16:00:00Z" +%s 2>/dev/null || date -u -j -f "%Y-%m-%dT%H:%M:%SZ" "2026-12-11T16:00:00Z" +%s)
END=$(date -u -d "2026-12-13T15:00:00Z" +%s 2>/dev/null || date -u -j -f "%Y-%m-%dT%H:%M:%SZ" "2026-12-13T15:00:00Z" +%s)
NOW=$(date -u +%s)

fmt() { local s=$1; printf "%dh %02dm" $((s/3600)) $(((s%3600)/60)); }

echo "Now (UTC): $(date -u '+%Y-%m-%d %H:%M')"
if (( NOW < START )); then
  echo "BUILD WINDOW NOT OPEN. Opens in $(fmt $((START-NOW))) (2026-12-11 21:00 PKT)."
  echo "Allowed now: reading docs, planning. NOT allowed: writing product code, creating the repo with code."
  exit 1
elif (( NOW > END )); then
  echo "PAST PLANNED CUTOFF (20:00 PKT Dec 13). Submit immediately if not done; the page's final cutoff is 21:00 PKT."
  exit 2
else
  echo "BUILD WINDOW OPEN. Time to planned cutoff: $(fmt $((END-NOW)))."
  FREEZE=$((END-8*3600))
  if (( NOW > FREEZE )); then echo "FEATURE FREEZE ACTIVE: only fixes, assets and submission prep."; fi
  exit 0
fi
