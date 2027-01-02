#!/bin/bash
# Элементарный запуск Ember Depths на macOS по двойному клику (без терминала).
# Если macOS ругается на безопасность: right-click → Open, один раз.
cd "$(dirname "$0")" || exit 1
exec python3 play.py
