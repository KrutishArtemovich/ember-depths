@echo off
rem Ember Depths launcher for Windows (needs Python: https://python.org)
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 play.py %*
) else (
  python play.py %*
)
pause
