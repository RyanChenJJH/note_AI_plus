@echo off
chcp 65001 >nul 2>&1
REM ===========================================================
REM  AI Dialog Archive - One-click start
REM  - Build web/dist only if missing
REM  - Reuse an already-running local server when possible
REM  - Start backend in a separate AIDA-API window when needed
REM ===========================================================

setlocal EnableExtensions
cd /d "%~dp0"

if "%AIDA_PORT%"=="" (
  set "PORT=8787"
) else (
  set "PORT=%AIDA_PORT%"
)
set "BASE_URL=http://127.0.0.1:%PORT%"

if "%AIDA_NEWS_BRIDGE_PYTHON%"=="" (
  if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" (
    set "AIDA_NEWS_BRIDGE_PYTHON=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
  )
)

echo.
echo [AIDA] Workspace: %CD%
echo [AIDA] URL: %BASE_URL%
if not "%AIDA_NEWS_BRIDGE_PYTHON%"=="" echo [AIDA] Horizon bridge Python: %AIDA_NEWS_BRIDGE_PYTHON%
echo [AIDA] Checking web\dist freshness ...

REM Rebuild when web\dist is missing OR any frontend source is newer than the built
REM index.html. The previous "build only if dist is missing" check left stale builds
REM in place after source changes, so users kept seeing an outdated frontend.
set "WEB_NEEDS_BUILD="
powershell -NoProfile -Command "$d='web\dist\index.html'; if(-not(Test-Path $d)){exit 1}; $dt=(Get-Item $d).LastWriteTimeUtc; $f=@(Get-ChildItem -Recurse -File 'web\src' -ErrorAction SilentlyContinue); foreach($p in 'web\index.html','web\package.json','web\vite.config.ts','web\tsconfig.json','web\tsconfig.app.json'){ if(Test-Path $p){ $f+=Get-Item $p } }; $m=($f ^| Measure-Object -Property LastWriteTimeUtc -Maximum).Maximum; if($m -ne $null -and $m -gt $dt){exit 1}; exit 0"
if errorlevel 1 set "WEB_NEEDS_BUILD=1"

if defined WEB_NEEDS_BUILD (
  echo [AIDA] web\dist missing or stale. Building frontend ...
  pushd web
  if not exist "node_modules" (
    echo [AIDA] Installing frontend dependencies ^(first run^) ...
    call npm install
  )
  call npm run build
  if errorlevel 1 (
    echo.
    echo [AIDA] Frontend build failed. Please check npm install/build output.
    popd
    pause
    exit /b 1
  )
  popd
) else (
  echo [AIDA] web\dist is up to date. Skipping build.
)

echo.
echo [AIDA] Checking whether the local server is already running ...
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 '%BASE_URL%/api/sources').StatusCode | Out-Null; exit 0 } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 goto ready_existing

for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":%PORT% .*LISTENING"') do (
  set "BUSY_PID=%%P"
)
if not "%BUSY_PID%"=="" goto port_busy

echo [AIDA] Starting backend on %BASE_URL% ...
echo        Backend window title: AIDA-API

if not exist "server\node_modules" (
  echo [AIDA] Installing backend dependencies ^(first run^) ...
  pushd server
  call npm install
  popd
)

start "AIDA-API" /D "%~dp0server" cmd /k "npm run serve"

echo [AIDA] Waiting for service readiness, up to 20 seconds ...
set /a tries=0
:waitloop
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 '%BASE_URL%/api/sources').StatusCode | Out-Null; exit 0 } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 goto ready_new
set /a tries+=1
if %tries% GEQ 20 goto giveup
timeout /t 1 /nobreak >nul
goto waitloop

:ready_existing
echo.
echo [AIDA] Existing local server detected. Reusing it instead of starting another one.
start "" "%BASE_URL%"
echo.
echo [AIDA] Done. To stop it, close the AIDA-API window or run stop.cmd.
echo.
pause
exit /b 0

:ready_new
echo.
echo [AIDA] Service is ready. Opening browser ...
start "" "%BASE_URL%"
echo.
echo [AIDA] Done.
echo        To stop it, close the AIDA-API window or run stop.cmd.
echo        This launcher window can be closed without stopping the backend.
echo.
pause
exit /b 0

:port_busy
echo.
echo [AIDA] Port %PORT% is already in use, but it does not look like this app's API.
echo        PID: %BUSY_PID%
echo        Stop that process or set AIDA_PORT to another port before running start.cmd.
echo.
echo        Example:
echo          set AIDA_PORT=8788
echo          start.cmd
echo.
pause
exit /b 1

:giveup
echo.
echo [AIDA] Timed out waiting for the backend.
echo        Check the AIDA-API window for errors.
echo.
pause
exit /b 1
