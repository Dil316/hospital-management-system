@echo off
rem Makes Windows run the HMS backup every day at 23:00. Run once; Windows asks for administrator permission.
net session >nul 2>nul
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0schedule-backup.ps1"
echo.
pause
