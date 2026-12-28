@echo off
setlocal
node "%~dp0estudio.mjs" %*
exit /b %ERRORLEVEL%
