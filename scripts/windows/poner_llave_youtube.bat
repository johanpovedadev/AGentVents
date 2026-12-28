@echo off
REM 28 dic 2026: pone la llave de YouTube (gratis) para que el investigador de virales tenga donde buscar. Doble clic.
REM Antes: en Google Cloud, Credenciales, "agentvents-youtube", dale Mostrar clave y copiala.
REM La pegas aqui (no se ve), queda en el .env del PC y sube al servidor. Nunca va al chat ni a GitHub.
setlocal EnableDelayedExpansion
for %%I in ("%~dp0..\..") do set AV=%%~fI
for %%I in ("%AV%\..") do set DOCS=%%~fI
set LOG=%~dp0poner_llave_youtube.log
echo ==== %date% %time% ==== > "%LOG%"
cd /d "%AV%"
echo Pega la llave de YouTube (clic derecho para pegar, no se ve) y dale Enter.
powershell -NoProfile -Command "$s=Read-Host 'Llave' -AsSecureString; $b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); [Runtime.InteropServices.Marshal]::PtrToStringAuto($b) | node scripts/guardarLlave.js YOUTUBE_API_KEY; exit $LASTEXITCODE"
if errorlevel 1 ( echo NO SE GUARDO >> "%LOG%" & echo. & echo No se guardo nada. Vuelve a intentar. & pause & exit /b 1 )
echo Llave guardada en el PC >> "%LOG%"
echo.
echo Subiendo al servidor. Tarda unos minutos...
call "%~dp0mudar_agentvents_oracle.bat"
findstr /c:"LISTO_AGENTVENTS" "%~dp0mudar_agentvents_oracle.log" >nul || ( echo FALLO la subida >> "%LOG%" & goto fin )
echo Buscando virales y haciendo el estudio. Te llega a Telegram...
for /f "usebackq tokens=1,* delims==" %%a in ("%DOCS%\lion-platform-api\.env.oracle") do set "%%a=%%b"
set KEY=%TEMP%\oracle_yt_key
if exist "%KEY%" ( icacls "%KEY%" /grant "%USERNAME%:F" >nul & del /q "%KEY%" )
copy /y "%DOCS%\empanadas\.oracle\oracle_lion" "%KEY%" >nul
icacls "%KEY%" /inheritance:r /grant:r "%USERNAME%:R" >nul
ssh -n -i "%KEY%" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20 -o BatchMode=yes ubuntu@!ORACLE_IP! "cd ~/agentvents && node scripts/revisarLlaves.js; node scripts/oficina.js --solo estudio --telegram" >> "%LOG%" 2>&1
icacls "%KEY%" /grant "%USERNAME%:F" >nul
del /q "%KEY%"
:fin
echo FIN >> "%LOG%"
type "%LOG%"
pause
