@echo off
REM Conecta Google para el blog (Search Console, AdSense, Blogger y Google Ads) UNA vez y sube el permiso a Oracle.
REM Johan, 20 dic 2026: "subamos los del blog". Doble clic. No muestra ninguna llave.
REM 1) Abre Google en tu navegador: entra con la cuenta del blog y acepta.
REM 2) La llave queda en el .env de AGentVents (GOOGLE_BLOG_REFRESH_TOKEN).
REM 3) Corre mudar_agentvents_oracle.bat para que el servidor la tenga (queda en ~/agentvents/.env, solo la lee el usuario ubuntu).
setlocal
for %%I in ("%~dp0..\..") do set AV=%%~fI
cd /d "%AV%"
node scripts\blogAutorizar.js
if errorlevel 1 ( echo. & echo No se conecto Google: no se subio nada. & pause & exit /b 1 )
echo.
echo Subiendo el permiso al servidor de Oracle...
call "%~dp0mudar_agentvents_oracle.bat"
echo Revisa mudar_agentvents_oracle.log: debe terminar en LISTO.
pause
