@echo off
setlocal
echo ========================================================
echo   Mindgrift Chrome Extension - Windows Native Setup
echo ========================================================
echo.

:: Check for Python
where python >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    python "%~dp0setup-host.py" %*
    goto :done
)

where py >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    py -3 "%~dp0setup-host.py" %*
    goto :done
)

echo [ERRO] Python nao foi encontrado no seu PATH!
echo.
echo Para rodar o Mindgrift no Windows:
echo 1. Baixe o Python em https://www.python.org/downloads/
echo 2. Na instalacao, MARQUE a caixinha "Add python.exe to PATH"
echo 3. Abra novamente este arquivo install.bat
echo.

:done
echo.
pause
