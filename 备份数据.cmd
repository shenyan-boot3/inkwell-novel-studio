@echo off
rem Inkwell data backup shim. Keep this file ASCII-only.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\backup-data.ps1"
pause
