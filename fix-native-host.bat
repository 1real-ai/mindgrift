@echo off
setlocal
python "%~dp0setup-host.py" %*
if %ERRORLEVEL% NEQ 0 (
    py -3 "%~dp0setup-host.py" %*
)
pause
