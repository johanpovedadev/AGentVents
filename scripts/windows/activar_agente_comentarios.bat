@echo off
REM 12 dic 2026: activa el agente de comentarios (Instagram y Facebook) en el servidor de Oracle. Doble clic.
REM Te pide 2 llaves (no se ven al pegarlas y nunca van a GitHub ni al chat):
REM   1) Clave secreta de la app "Lion Agente Redes" (Meta for Developers > Configuracion > Informacion basica > Clave secreta)
REM   2) Token de usuario del Explorador de la API Graph (con la app Lion Agente Redes y los permisos de pagina e Instagram)
REM Inventa la frase del timbre (verify token), la guarda en el servidor y la deja copiada para pegarla en Meta > Webhooks.
setlocal EnableDelayedExpansion
set LOG=%~dp0activar_agente_comentarios.log
set DOCS=%USERPROFILE%\Documents
echo ==== %date% %time% ==== > "%LOG%"
for /f "usebackq tokens=1,* delims==" %%a in ("%DOCS%\lion-platform-api\.env.oracle") do set "%%a=%%b"
if "!ORACLE_IP!"=="" ( echo FALTA ORACLE_IP en lion-platform-api\.env.oracle & goto fin )
set KEY=%TEMP%\oracle_av_key
if exist "%KEY%" ( icacls "%KEY%" /grant "%USERNAME%:F" >nul & del /q "%KEY%" )
copy /y "%DOCS%\empanadas\.oracle\oracle_lion" "%KEY%" >nul
icacls "%KEY%" /inheritance:r /grant:r "%USERNAME%:R" >nul
set SSH=-i "%KEY%" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20 -o BatchMode=yes -o ServerAliveInterval=30
set JSON=%TEMP%\agente_comentarios.json

echo Pega las llaves cuando te las pida (no se ven en pantalla).
powershell -NoProfile -Command ^
  "$s=Read-Host 'Clave secreta de la app' -AsSecureString; $t=Read-Host 'Token de usuario (Explorador Graph)' -AsSecureString;" ^
  "$p=[Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s));" ^
  "$u=[Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($t));" ^
  "$b=New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $v='lion-'+[Convert]::ToBase64String($b).Replace('+','x').Replace('/','y').Replace('=','');" ^
  "Set-Clipboard -Value $v; @{appSecret=$p.Trim(); userToken=$u.Trim(); verifyToken=$v; pageId='575993766076127'} | ConvertTo-Json -Compress | Out-File -Encoding ascii '%JSON%'"
if not exist "%JSON%" ( echo No se crearon las llaves & goto fin )

echo Guardando en el servidor...
type "%JSON%" | ssh %SSH% ubuntu@!ORACLE_IP! "cd ~/agentvents && node scripts/activarComentarios.js && (pm2 restart agentvents-webhooks --update-env >/dev/null 2>&1 || pm2 start deploy/oracle/ecosystem.oracle.config.js --only agentvents-webhooks >/dev/null) && pm2 save >/dev/null && sleep 4 && V=$(grep '^META_WEBHOOK_VERIFY_TOKEN=' .env | cut -d= -f2-) && echo Timbre local: $(curl -s -o /dev/null -w '%%{http_code}' \"127.0.0.1:3100/hooks/meta?hub.mode=subscribe&hub.verify_token=$V&hub.challenge=ok\") (debe decir 200)" >> "%LOG%" 2>&1
del /q "%JSON%"
type "%LOG%"
echo.
echo LISTO. La frase del timbre quedo COPIADA: pegala en Meta for Developers ^> Webhooks como "Token de verificacion".
echo URL de devolucion de llamada: https://149-130-188-163.sslip.io/hooks/meta
:fin
if exist "%KEY%" ( icacls "%KEY%" /grant "%USERNAME%:F" >nul & del /q "%KEY%" )
pause
