@echo off
cd /d "%~dp0"
curl -s -o nul --max-time 2 http://localhost:5180 && (start "" http://localhost:5180 & exit /b 0)
set "PATH=%PATH%;C:\Program Files\nodejs"
where npm >nul 2>nul || (echo Node.js 22.12+ is required. Please install it from https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
call npm run dev -- --open
pause
