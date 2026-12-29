@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required. Install Node.js and try again.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\next.cmd" (
  echo Installing project dependencies...
  call npx.cmd --yes pnpm@12.3.4 install --frozen-lockfile
  if errorlevel 1 (
    echo Dependency installation failed. Check your internet connection and npm registry access.
    pause
    exit /b 1
  )
)
echo Local URL: http://127.0.0.1:3000
echo Press Ctrl+C to stop the server.
call npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
if errorlevel 1 pause
