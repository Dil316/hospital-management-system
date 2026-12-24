@echo off
cd /d "%~dp0..\server"
node scripts\restore.js
echo.
pause
