@echo off
cd /d "%~dp0..\server"
node scripts\backup.js
echo.
pause
