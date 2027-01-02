#!/usr/bin/env bash
# Создать ярлык Ember Depths на рабочем столе (Linux/macOS).
# Передай аргументы, например: ./make-shortcut.sh --mode offline
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then PY=python3; else PY=python; fi
exec "$PY" tools/make_shortcut.py "$@"
