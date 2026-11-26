@echo off
setlocal
where python >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    python "%~dp0jarvis-host.py" %*
    exit /b %ERRORLEVEL%
)
where py >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    py -3 "%~dp0jarvis-host.py" %*
    exit /b %ERRORLEVEL%
)
echo Python not found >&2
exit /b 1
