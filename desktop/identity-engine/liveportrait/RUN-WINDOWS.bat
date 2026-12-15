@echo off
setlocal
set "ROOT=%~dp0"
set "ENGINE=%ROOT%LivePortrait"
if not exist "%ENGINE%\app.py" (
  echo LivePortrait n'est pas installe.
  echo Lance INSTALL-WINDOWS.ps1 dans PowerShell.
  pause
  exit /b 1
)
where conda >nul 2>nul
if errorlevel 1 (
  echo Conda est introuvable dans PATH.
  pause
  exit /b 1
)
cd /d "%ENGINE%"
echo LIVE BARA BLACK - moteur de test local
echo Interface liee uniquement a 127.0.0.1.
echo Cette version anime un portrait a partir d'une video de mouvement.
echo Elle ne constitue PAS encore une camera virtuelle temps reel ni un moteur corps entier.
conda run -n livebara-liveportrait python app.py --server_name 127.0.0.1 --server_port 7860
pause
