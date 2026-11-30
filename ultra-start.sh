#!/bin/sh
set -eu
/opt/ultra/bin/python -m uvicorn ultra_service:app --host 127.0.0.1 --port 8100 --no-access-log --limit-concurrency 12 &
PY_PID=$!
node server.mjs &
NODE_PID=$!
trap 'kill "$NODE_PID" "$PY_PID" 2>/dev/null || true' TERM INT EXIT
wait "$NODE_PID"
