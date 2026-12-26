@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 start_signal.py
  goto end
)
where python >nul 2>nul
if %errorlevel%==0 (
  python start_signal.py
  goto end
)
echo Python was not found. Install Python 3, then double-click START_SIGNAL.bat again.
pause
:end
endlocal
