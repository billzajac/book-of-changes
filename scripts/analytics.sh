#!/usr/bin/env bash
# Usage report from the anonymous events in D1 (yijing-analytics).
# Usage: scripts/analytics.sh [days=7] [--local]
set -euo pipefail
cd "$(dirname "$0")/.."
DAYS="${1:-7}"; WHERE="--remote"; [[ "${2:-}" == "--local" ]] && WHERE="--local"
source scripts/core/analytics-lib.sh
analytics_init yijing-analytics /h/ "$DAYS" "$WHERE"
analytics_core_report
# The cast event's detail is "<method> <hexagram>", e.g. "yarrow 14".
q "Casts by method" \
  "SELECT substr(detail, 1, instr(detail, ' ') - 1) AS method, COUNT(*) n FROM events WHERE ev='cast' AND instr(detail, ' ') > 0 AND ts > ${SINCE} GROUP BY method ORDER BY n DESC"
q "Hexagrams cast" \
  "SELECT CAST(substr(detail, instr(detail, ' ') + 1) AS INTEGER) AS hexagram, COUNT(*) n FROM events WHERE ev='cast' AND instr(detail, ' ') > 0 AND ts > ${SINCE} GROUP BY hexagram ORDER BY n DESC LIMIT 15"
