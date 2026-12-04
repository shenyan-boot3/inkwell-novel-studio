@echo off
rem Inkwell stop shim. Keep this file ASCII-only so cmd parses it on any codepage.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\stop.ps1"
