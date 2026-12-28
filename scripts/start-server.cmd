@echo off
rem Starts the released GoTradeBuddies on http://localhost:3000. A second start changes nothing.
rem Belongs in the folder that holds TradeAxis and TradeAxis-release. Guide: docs\backend\operations.md, "Local server".
setlocal
title GoTradeBuddies local server (close this window to stop)
set "APP=%~dp0TradeAxis-release"
set "SETTINGS=%~dp0TradeAxis\.env.local"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found on this computer. Install it from https://nodejs.org, then start again.
  goto end
)
if not exist "%APP%\scripts\start-local.mjs" (
  echo The released version was not found in "%APP%". Nothing was started.
  goto end
)
cd /d "%APP%"
node scripts\start-local.mjs --env "%SETTINGS%" %*
:end
echo.
pause
