@echo off
rem Opens Loamlight in its own window on your fast graphics card.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Loamlight needs Node.js to start this way: https://nodejs.org
  echo Or open index.html in your browser instead.
  pause
  exit /b 1
)
start "Loamlight" /min node play.mjs
