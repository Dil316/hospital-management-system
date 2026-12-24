@echo off
rem First-time setup of HMS on a new Windows computer. Double-click this file.
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install Node.js 22 LTS from https://nodejs.org and run setup.bat again.
  goto failed
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"
if errorlevel 1 (
  echo This Node.js is too old. Install Node.js 22 LTS from https://nodejs.org and run setup.bat again.
  goto failed
)

echo Installing server packages...
pushd server
call npm install
if errorlevel 1 ( popd & goto failed )
popd

echo Installing client packages...
pushd client
call npm install
if errorlevel 1 ( popd & goto failed )
popd

echo.
node server\scripts\setup.js
if errorlevel 1 goto failed

echo.
echo To run HMS, open two terminals in this folder:
echo   1.  cd server    then    npm run dev
echo   2.  cd client    then    npm run dev
echo Then open http://localhost:5173 and log in as admin.
echo.
pause
exit /b 0

:failed
echo.
echo Setup stopped. Read the message above, fix it, then run setup.bat again.
pause
exit /b 1
