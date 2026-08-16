@echo off
setlocal
REM ===================================================================
REM  kaoyan_test_platform one-click start/stop manager
REM  Usage:
REM    kaoyan_manage.bat          start backend + frontend (default)
REM    kaoyan_manage.bat start    start backend + frontend
REM    kaoyan_manage.bat stop     stop backend + frontend
REM    kaoyan_manage.bat restart  stop then start
REM  Logs: backend.log / frontend.log in the same folder
REM ===================================================================
set "ROOT=D:\rep\kaoyan_test_platform"
set "PY=C:\Users\zues\.workbuddy\binaries\python\versions\3.13.12\python.exe"
set "NODE=D:\QClaw\v0.2.36.628\resources\node\node.exe"
set "BACK_PORT=8000"
set "FRONT_PORT=5173"

if "%~1"=="stop"    goto STOP
if "%~1"=="restart" goto RESTART
goto START

:START
echo [kaoyan] Starting services...
call :killport %BACK_PORT%
call :killport %FRONT_PORT%
ping -n 3 127.0.0.1 >nul
start "kaoyan-backend" cmd /c "cd /d %ROOT%\server && %PY% -m uvicorn app.main:app --host 0.0.0.0 --port %BACK_PORT% > %ROOT%\backend.log 2>&1"
ping -n 4 127.0.0.1 >nul
start "kaoyan-frontend" cmd /c "cd /d %ROOT%\client && %NODE% node_modules\vite\bin\vite.js --host 0.0.0.0 --port %FRONT_PORT% > %ROOT%\frontend.log 2>&1"
echo [kaoyan] Started.
echo   Backend : http://localhost:%BACK_PORT%
echo   Frontend: http://localhost:%FRONT_PORT%
echo   Logs    : %ROOT%\backend.log  %ROOT%\frontend.log
goto END

:STOP
echo [kaoyan] Stopping services...
call :killport %BACK_PORT%
call :killport %FRONT_PORT%
echo [kaoyan] Stopped.
goto END

:RESTART
call :killport %BACK_PORT%
call :killport %FRONT_PORT%
ping -n 3 127.0.0.1 >nul
goto START

:killport
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%1 " ^| findstr LISTENING') do taskkill /F /PID %%a >nul 2>&1
goto :eof

:END
endlocal
