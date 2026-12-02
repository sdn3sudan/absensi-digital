@echo off
cd /d "%~dp0"
echo Menjalankan server Absensi Digital pada http://localhost:3400 ...
start "" "http://localhost:3400"
node src/server.js
pause
