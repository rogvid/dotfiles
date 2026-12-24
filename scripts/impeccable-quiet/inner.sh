#!/usr/bin/env bash
# scripts/check-impeccable-quiet's inside of the namespace, with capabilities in it
# only (unshare --keep-caps):
#
#   inner.sh <run-dir> <engine data dir> <headless shell>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
run="$1" data="$2" browser="$3"
out="${run}/out"
echo $$ >"${out}/ns.pid"
for _ in $(seq 100); do grep -q 10.0.2.100 < <(ip -4 addr show tap0 2>/dev/null) && break; sleep 0.1; done
grep -q 10.0.2.100 < <(ip -4 addr show tap0) || { echo "tap0 never came up" >&2; exit 1; }
# slirp4netns answers DNS on 10.0.2.3; the host's resolver is not reachable from here.
printf 'nameserver 10.0.2.3\n' >"${out}/resolv.conf"
mount --bind "${out}/resolv.conf" /etc/resolv.conf
# The run folder stays writable; the real home around it is read-only; /tmp is fresh.
realhome="$(getent passwd "$(id -u)" | cut -d: -f6)"
mount --bind "${run}" "${run}"
mount --rbind "${realhome}" "${realhome}"
mount -o remount,bind,ro "${realhome}"
mount -t tmpfs tmpfs /tmp
{
  echo "# interfaces in the namespace:"; ip -brief addr; ip route
  echo "# real home ${realhome}: $(findmnt -no OPTIONS "${realhome}" | head -n 1)"
  echo "# run folder: $(findmnt -no OPTIONS "${run}" | head -n 1)"
} >"${out}/run.log"
python3 "${here}/sniff.py" tap0 "${out}/network.log" &
sniffer=$!
sleep 0.5
touch "${out}/.start"
status=0
# Nothing from the caller's environment, and no capabilities for the verbs.
env -i PATH="/usr/local/bin:/usr/bin:/bin" HOME="${run}/home" TERM=dumb LANG=C.UTF-8 \
  XDG_DATA_HOME="${data}" IMPECCABLE_SKILL_BROWSER="${browser}" \
  CLAUDE_CONFIG_DIR="${run}/home/.claude" CLAUDE_CODE_ENTRYPOINT=cli \
  RUN="${run}" OUT="${out}" \
  setpriv --inh-caps=-all --ambient-caps=-all --bounding-set=-all -- \
  bash "${here}/verbs.sh" >"${out}/verbs.log" 2>&1 || status=$?
sleep 3 # time for any detached child the verbs started to show its traffic
{ find /tmp -mindepth 1 -printf '%y %p\n'; } >"${out}/tmp-files.txt"
kill -TERM "${sniffer}"
wait "${sniffer}" || true
echo "verbs ended with ${status}" >>"${out}/run.log"
exit "${status}"
