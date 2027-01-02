@echo off
setlocal
rem Ember Depths launcher for Windows.
rem With Python  : starts the local server and opens the browser.
rem Without Python: opens the offline single-file build (dist\ember-depths.html).
cd /d "%~dp0"

set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY ( where python >nul 2>nul && set "PY=python" )

if defined PY (
  %PY% play.py %*
  goto :eof
)

echo Python not found - starting the offline single-file build instead.
echo Install Python from https://python.org for the full local server.
if exist "dist\ember-depths.html" (
  start "" "dist\ember-depths.html"
  echo Opened dist\ember-depths.html in your default browser.
) else (
  echo dist\ember-depths.html is missing. Build it with: npm run build
  pause
)
