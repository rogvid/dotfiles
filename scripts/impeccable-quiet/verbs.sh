#!/usr/bin/env bash
# The verbs a frontend agent runs when it follows the Impeccable skill on one small
# page: Setup's context, the detector on files and on the served page, the render
# checks, the new-work roll, critique storage, doctor, the hook's status and live
# mode's helper; then the verbs the launcher must refuse. Run from the project, as
# the skill says. A line "=== refused ..." or "=== unexpected ..." fails the check.
set -u
cd "${RUN}/project" || exit 1
launcher="${HOME}/.claude/skills/impeccable/scripts/impeccable"

# expect <exit codes, comma-separated> <verb> [args...]
expect() {
  local want="$1" code=0
  shift
  echo
  echo "=== $(date +%T) $*"
  "${launcher}" "$@" || code=$?
  if [[ ",${want}," == *",${code},"* ]]; then
    echo "=== exit ${code}"
  elif [[ "${code}" == 3 ]]; then
    echo "=== refused (exit 3, wanted ${want}): $*"
  else
    echo "=== unexpected exit ${code} (wanted ${want}): $*"
  fi
}

python3 -m http.server 8765 --bind 127.0.0.1 >"${OUT}/http.log" 2>&1 &
server=$!
sleep 1
# detect exits 2 when it finds an anti-pattern, and the page has several.
expect 0 context
expect 2 detect --json index.html styles.css
expect 2 detect --json http://127.0.0.1:8765/index.html
expect 0 shot index.html
expect 0 first-viewport index.html --thesis h1 --action .button --capture .impeccable/review
expect 0 concept-seed --scope direction --mode persuade
expect 0 critique-storage slug index.html
expect 0 doctor --json
expect 0 hooks status
expect 0 live-server --background
expect 0 live-status
expect 0 live-server stop
printf '{"options":[{"id":"a","thesis":"x","html":".impeccable/sketches/a.html"}]}\n' >sketch.json
for refused in "serve-question --start --no-open --key k --payload sketch.json" "hooks on" "font-fetch Inter" "font-match --comp x.png" "generate-image --prompt x" \
  "foundations" "world x" "build-phase scaffold" "pin pin audit" "login" "update" "telemetry on"; do
  # shellcheck disable=SC2086 # split the verb from its arguments
  expect 3 ${refused}
done
kill "${server}"
