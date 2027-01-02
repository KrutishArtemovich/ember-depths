@echo off
setlocal
rem Creates a desktop shortcut for Ember Depths (Windows, no Python required).
rem Uses PowerShell + WScript.Shell. Safe to run twice - it overwrites the shortcut.
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$q=[char]34; $root=(Get-Location).Path; $py=Get-Command pythonw.exe -ErrorAction SilentlyContinue; if(-not $py){$py=Get-Command python.exe -ErrorAction SilentlyContinue}; if($py -and (Test-Path (Join-Path $root 'play.py'))){$t=$py.Source; $a=$q+(Join-Path $root 'play.py')+$q}else{$t=Join-Path $root 'dist\ember-depths.html'; $a=''; if(-not (Test-Path $t)){Write-Host 'Neither Python nor dist\ember-depths.html found. Run: npm run build'; exit 1}}; $d=[Environment]::GetFolderPath('Desktop'); $lnk=Join-Path $d 'Ember Depths.lnk'; $ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut($lnk); $s.TargetPath=$t; $s.Arguments=$a; $s.WorkingDirectory=$root; $s.Description='Ember Depths - roguelike shooter in the spirit of Soul Knight'; $s.Save(); Write-Host ('Shortcut created: ' + $lnk)"

pause
