@echo off
setlocal DisableDelayedExpansion
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0iniciar_editor.ps1" %*
exit /b %errorlevel%
