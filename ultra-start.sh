#!/bin/bash
set -eu
/opt/ultra/bin/python -m uvicorn ultra_service:app --host 127.0.0.1 --port 8100 --no-access-log --limit-concurrency 12 &
PY_PID=$!
node server.mjs &
NODE_PID=$!
cleanup(){ kill "$NODE_PID" "$PY_PID" 2>/dev/null || true; wait "$NODE_PID" "$PY_PID" 2>/dev/null || true; }
trap 'cleanup; exit 143' TERM INT
trap cleanup EXIT
set +e
wait -n "$NODE_PID" "$PY_PID"
code=$?
set -e
# Any unexpected exit of either required process is a service failure.
if [ "$code" -eq 0 ]; then code=1; fi
exit "$code"
