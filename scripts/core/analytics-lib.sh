# Usage report queries over the anonymous events in D1. (Core: the pack's scripts/analytics.sh sources it.)
#   analytics_init <db> <unit-prefix> <days> <--remote|--local>   e.g. analytics_init my-analytics /u/ 7 --remote
#   q <title> <sql>              run one query and print it as a table ("(none)" when empty)
#   analytics_core_report        visitors, pages, features, steps, sessions, devices
# Unit routes (<unit-prefix>12) are grouped as <unit-prefix>N. ${SINCE} is the time limit for a pack's own queries.

analytics_init() {
  if [[ $# -ne 4 || ! "$3" =~ ^[0-9]+$ || ! "$4" =~ ^--(remote|local)$ ]]; then
    echo "usage: analytics_init <db> <unit-prefix> <days> <--remote|--local>" >&2
    return 2
  fi
  ANALYTICS_DB_NAME="$1"; UNIT_PREFIX="$2"; DAYS="$3"; WHERE="$4"
  SINCE="(strftime('%s','now') - ${DAYS}*86400) * 1000"
}

q() {
  echo; echo "== $1"
  npx wrangler d1 execute "$ANALYTICS_DB_NAME" "$WHERE" --json --command "$2" 2>/dev/null \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s)[0]?.results||[];r.length?console.table(r):console.log("(none)")})'
}

# A route column with every unit route folded into one row.
unit_route() { echo "CASE WHEN $1 LIKE '${UNIT_PREFIX}%' THEN '${UNIT_PREFIX}N' ELSE $1 END"; }

analytics_core_report() {
  q "Visitors, sessions, events (last ${DAYS} days)" \
    "SELECT COUNT(DISTINCT vid) visitors, COUNT(DISTINCT sid) sessions, COUNT(*) events FROM events WHERE ts > ${SINCE}"
  q "Top pages" \
    "SELECT $(unit_route path) page, COUNT(*) views, COUNT(DISTINCT vid) visitors FROM events WHERE ev='view' AND ts > ${SINCE} GROUP BY page ORDER BY views DESC LIMIT 20"
  q "Features used" \
    "SELECT ev, COUNT(*) n, COUNT(DISTINCT vid) visitors FROM events WHERE ev <> 'view' AND ts > ${SINCE} GROUP BY ev ORDER BY n DESC"
  q "Most common steps (from -> to)" \
    "SELECT COALESCE($(unit_route prev),'(entry)') AS from_page, $(unit_route path) AS to_page, COUNT(*) n FROM events WHERE ev='view' AND ts > ${SINCE} GROUP BY from_page, to_page ORDER BY n DESC LIMIT 25"
  q "Session paths (15 latest sessions)" \
    "SELECT substr(sid,1,8) AS session, COUNT(*) pages, group_concat(path, ' > ') AS path FROM (SELECT sid, path, ts FROM events WHERE ev='view' AND ts > ${SINCE} ORDER BY sid, ts) GROUP BY sid ORDER BY MAX(ts) DESC LIMIT 15"
  q "Devices and countries" \
    "SELECT device, country, COUNT(DISTINCT vid) visitors FROM events WHERE ts > ${SINCE} GROUP BY device, country ORDER BY visitors DESC LIMIT 15"
}
