#!/bin/bash
# Safely restart the Magpie app and restore the Quota HUD window after a plugin
# update, without tying the restart to the shell that launched it.
#
# Usage:
#   scripts/restart-magpie.sh [--delay SECONDS]
#
# The command writes a one-shot ~/Library/LaunchAgents plist, bootstraps it,
# prints the log path and returns immediately. A LaunchAgent with RunAtLoad +
# LaunchOnlyOnce runs exactly once; the worker then quits Magpie, stops the old
# float helper, relaunches Magpie, waits for the Quota HUD service and reopens
# the HUD if it was open before the restart. Do NOT use `launchctl submit` for
# this: launchd keeps re-running submitted jobs, which causes a restart loop.
# Environment overrides: QHUD_STATE_DIR, QHUD_PORT (default 3483).
# QHUD_RESTART_SKIP=1 lets the worker exit without touching Magpie (tests).

APP="/Applications/magpie.app"
SELF="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
LOG_DIR="${HOME}/Library/Logs"
LOG="${LOG_DIR}/magpie-hud-restart.log"
STATE_DIR="${QHUD_STATE_DIR:-${HOME}/.local/state/magpie-quota-hud}"
PORT="${QHUD_PORT:-3483}"
SERVICE_PATTERN='magpie-quota-hud/server/main\.mjs'
APP_PATTERN='^/Applications/magpie\.app/Contents/MacOS/magpie$'
LABEL="com.biedongbin.qhud-restart"
PLIST="${HOME}/Library/LaunchAgents/${LABEL}.plist"
DOMAIN="gui/$(id -u)"

log() {
  printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

# ---------------------------------------------------------------------------
# Scheduler: write a one-shot LaunchAgent and return immediately.
# ---------------------------------------------------------------------------
if [ "${1:-}" != "--worker" ]; then
  if pgrep -f "restart-magpie\.sh --worker|magpie-hud-restart --worker" >/dev/null 2>&1; then
    echo "A Magpie restart worker is already running; not scheduling another."
    exit 0
  fi
  mkdir -p "$LOG_DIR" "$(dirname "$PLIST")"

  # Clean up legacy `launchctl submit` jobs from older versions of this script.
  # Those jobs were re-run by launchd every 10 seconds (restart loop).
  for old in $(launchctl list 2>/dev/null | awk '/com\.biedongbin\.magpie-hud-restart(\.|$)/{print $3}'); do
    /bin/launchctl remove "$old" >/dev/null 2>&1 || true
  done

  /usr/bin/python3 - "$PLIST" "$LABEL" "$SELF" "$STATE_DIR" "$PORT" "$LOG_DIR" "$@" <<'PY'
import os, plistlib, sys
path, label, self_path, state_dir, port, log_dir = sys.argv[1:7]
extra = sys.argv[7:]
args = ['/bin/bash', self_path, '--worker', *extra]
env = {
    'HOME': os.environ.get('HOME', ''),
    'QHUD_STATE_DIR': state_dir,
    'QHUD_PORT': port,
    'PATH': os.environ.get('PATH', '/usr/bin:/bin:/usr/sbin:/sbin'),
}
if os.environ.get('QHUD_RESTART_SKIP') == '1':
    env['QHUD_RESTART_SKIP'] = '1'
job = {
    'Label': label,
    'ProgramArguments': args,
    'EnvironmentVariables': env,
    'RunAtLoad': True,
    'LaunchOnlyOnce': True,
    'ProcessType': 'Background',
    'StandardOutPath': os.path.join(log_dir, 'magpie-hud-restart.out.log'),
    'StandardErrorPath': os.path.join(log_dir, 'magpie-hud-restart.err.log'),
}
with open(path, 'wb') as f:
    plistlib.dump(job, f)
PY

  /bin/launchctl bootout "${DOMAIN}/${LABEL}" >/dev/null 2>&1 || true
  if ! /bin/launchctl bootstrap "$DOMAIN" "$PLIST" >/dev/null 2>&1; then
    echo "Could not schedule the Magpie restart (launchctl bootstrap failed)." >&2
    exit 1
  fi
  echo "Magpie restart scheduled once (LaunchAgent $LABEL). Log: $LOG"
  exit 0
fi

# ---------------------------------------------------------------------------
# Worker: runs once under launchd, so it survives Magpie quitting.
# ---------------------------------------------------------------------------
shift
DELAY=1
while [ "$#" -gt 0 ]; do
  case "$1" in
    --delay)
      if [ -n "${2:-}" ]; then DELAY="$2"; shift 2; else shift; fi
      ;;
    *) shift ;;
  esac
done

mkdir -p "$LOG_DIR"
exec >>"$LOG" 2>&1
sleep "$DELAY" 2>/dev/null || sleep 1

app_running() {
  pgrep -f "$APP_PATTERN" >/dev/null 2>&1
}

# If the worker is interrupted anywhere after Magpie quits, leave Magpie open.
on_exit() {
  local rc=$?
  if ! app_running; then
    log "worker exiting (rc=$rc) with Magpie not running; reopening"
    /usr/bin/open -a "$APP" >/dev/null 2>&1 || true
  fi
  # Do not leave a RunAtLoad plist behind: it would start another restart at
  # the next login. A later invocation writes a fresh one.
  /bin/rm -f "$PLIST" >/dev/null 2>&1 || true
  exit "$rc"
}
trap on_exit EXIT

if [ "${QHUD_RESTART_SKIP:-0}" = "1" ]; then
  log "test mode: skipping the Magpie restart"
  exit 0
fi

log "restart requested (pid $$, delay ${DELAY}s)"

HELPER_PID=""
if [ -f "$STATE_DIR/float.pid" ]; then
  HELPER_PID="$(head -n 1 "$STATE_DIR/float.pid" 2>/dev/null || true)"
fi
HAD_HELPER=0
if [ -n "$HELPER_PID" ] && kill -0 "$HELPER_PID" 2>/dev/null; then
  HAD_HELPER=1
fi
log "old float helper: ${HELPER_PID:-none} (was running: $HAD_HELPER)"

# Ask Magpie to quit gracefully. The worker itself is managed by launchd, so it
# is not part of the shell/session that may end when Magpie quits.
/usr/bin/osascript -e 'tell application "magpie" to quit' >/dev/null 2>&1 || true
for ((i = 0; i < 40; i++)); do
  app_running || break
  sleep 0.25
done
if app_running; then
  log "Magpie did not quit gracefully; sending TERM"
  pkill -TERM -f "$APP_PATTERN" 2>/dev/null || true
  for ((i = 0; i < 20; i++)); do
    app_running || break
    sleep 0.25
  done
fi
if app_running; then
  log "Magpie is still running; giving up without opening a second instance"
  exit 1
fi

# The detached float helper is independent of Magpie. Stop it so the next
# plugin service builds/loads a fresh helper instead of reusing an old WebView.
if [ -n "$HELPER_PID" ] && kill -0 "$HELPER_PID" 2>/dev/null; then
  kill "$HELPER_PID" 2>/dev/null || true
  for ((i = 0; i < 20; i++)); do
    kill -0 "$HELPER_PID" 2>/dev/null || break
    sleep 0.1
  done
  if kill -0 "$HELPER_PID" 2>/dev/null; then
    kill -9 "$HELPER_PID" 2>/dev/null || true
  fi
fi

# Clear a plugin service that outlived the app so the new port-3483 service
# belongs to this restart. The worker's own command line does not match.
for ((i = 0; i < 20; i++)); do
  pgrep -f "$SERVICE_PATTERN" >/dev/null 2>&1 || break
  sleep 0.25
done
for pid in $(pgrep -f "$SERVICE_PATTERN" 2>/dev/null || true); do
  log "stopping stale Quota HUD service pid $pid"
  kill "$pid" 2>/dev/null || true
done
sleep 0.4

log "launching Magpie"
/usr/bin/open -a "$APP" || { log "open -a failed"; exit 1; }

HEALTH=""
for ((i = 0; i < 120; i++)); do
  HEALTH="$(/usr/bin/curl -fsS --max-time 1 "http://127.0.0.1:${PORT}/health" 2>/dev/null || true)"
  [ -n "$HEALTH" ] && break
  sleep 0.5
done
if [ -z "$HEALTH" ]; then
  log "Quota HUD service did not come up on port ${PORT}; Magpie was relaunched but the HUD may need opening manually"
  exit 1
fi
log "Quota HUD service is up: $HEALTH"

if [ "$HAD_HELPER" = "1" ]; then
  SETTINGS_HTML="$(/usr/bin/curl -fsS --max-time 3 "http://127.0.0.1:${PORT}/settings" 2>/dev/null || true)"
  TOKEN="$(printf '%s' "$SETTINGS_HTML" | sed -n 's/.*name="quota-control" content="\([^"]*\)".*/\1/p' | head -n 1)"
  if [ -n "$TOKEN" ]; then
    OPEN_RESULT="$(/usr/bin/curl -fsS --max-time 10 -X POST \
      -H "X-Quota-Control: ${TOKEN}" -H 'Content-Type: application/json' \
      --data '{"open":true}' "http://127.0.0.1:${PORT}/api/float" 2>/dev/null || true)"
    if [ -n "$OPEN_RESULT" ]; then
      log "Quota HUD window restored"
    else
      log "could not restore the HUD window through the API"
    fi
  else
    log "could not read the Quota HUD control token; window not auto-opened"
  fi
fi

log "restart complete; Magpie pid $(pgrep -f "$APP_PATTERN" | head -n 1)"
