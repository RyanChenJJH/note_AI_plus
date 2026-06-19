@echo off
chcp 65001 >nul 2>&1
REM Stop the local AIDA server listening on AIDA_PORT, default 8787.

setlocal EnableExtensions

if "%AIDA_PORT%"=="" (
  set "PORT=8787"
) else (
  set "PORT=%AIDA_PORT%"
)

set "PID="
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":%PORT% .*LISTENING"') do (
  set "PID=%%P"
)

if "%PID%"=="" (
  echo [AIDA] No process is listening on port %PORT%.
  pause
  exit /b 0
)

echo [AIDA] Port %PORT% is currently used by PID %PID%.
tasklist /FI "PID eq %PID%"
echo.
choice /M "Stop this process"
if errorlevel 2 (
  echo [AIDA] Cancelled.
  pause
  exit /b 1
)

taskkill /PID %PID% /F
if errorlevel 1 (
  echo [AIDA] Failed to stop PID %PID%.
  pause
  exit /b 1
)

echo [AIDA] Stopped PID %PID%.
pause
