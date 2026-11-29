@echo off
chcp 65001 >nul
title MineSlay — всё в одном: обновить сайт, привязать mineslay.pro, запустить
echo ================================================================
echo   MineSlay: обновлю сайт, привяжу mineslay.pro к этому ноуту
echo   и запущу сайт. Просто жми Enter, когда попросит.
echo   Если Windows спросит разрешение — нажми «Да».
echo ================================================================
echo.

set "DIR=C:\mineslay"
set "PATH=%ProgramFiles%\nodejs;%APPDATA%\npm;%PATH%"

rem ---------- 1. Node.js ----------
where node >nul 2>nul && node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" && goto node_ok
echo [1/6] Ставлю Node.js LTS...
where winget >nul 2>nul || (echo Нет winget. Поставь Node.js LTS с https://nodejs.org и запусти этот файл снова. & start https://nodejs.org & pause & exit /b)
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul || (echo Node.js не встал. Поставь с https://nodejs.org и запусти этот файл снова. & start https://nodejs.org & pause & exit /b)
:node_ok
echo [1/6] Node.js есть.

rem ---------- 2. Свежая версия сайта ----------
echo [2/6] Скачиваю свежую версию сайта с GitHub...
set "TMPZ=%TEMP%\mineslay-server.zip"
set "TMPD=%TEMP%\mineslay-unpack"
curl -L --fail -s -o "%TMPZ%" https://github.com/honeyjostar/mineslay/archive/refs/heads/server.zip || (echo Не получилось скачать. Проверь интернет. & pause & exit /b)
if exist "%TMPD%" rmdir /s /q "%TMPD%"
mkdir "%TMPD%"
tar -xf "%TMPZ%" -C "%TMPD%" || (echo Не получилось распаковать. & pause & exit /b)
if not exist "%DIR%" mkdir "%DIR%"
rem база голосов (data), настройки (.env) и cloudflared не трогаются
robocopy "%TMPD%\mineslay-server" "%DIR%" /E /XD data node_modules /XF .env cloudflared.exe /NFL /NDL /NJH /NJS /NP >nul
rmdir /s /q "%TMPD%" & del "%TMPZ%" 2>nul
cd /d "%DIR%"
if not exist .env (
  echo.
  echo Впиши почты админов через запятую ^(твою и друга^):
  set /p ADMINS="Почты админов: "
  call :writeenv
)
echo       Готово, сайт в %DIR%

rem ---------- 3. Пакеты ----------
echo [3/6] Пакеты сайта...
call npm install --no-audit --no-fund --loglevel=error || (echo npm install не прошёл. & pause & exit /b)

rem ---------- 4. Туннель Cloudflare ----------
echo [4/6] Туннель Cloudflare...
if not exist cloudflared.exe (
  curl -L --fail -s -o cloudflared.exe https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe || (echo Не получилось скачать cloudflared. & del cloudflared.exe 2>nul & pause & exit /b)
)
if not exist "%USERPROFILE%\.cloudflared\cert.pem" (
  echo.
  echo Откроется браузер Cloudflare: выбери домен mineslay.pro и нажми Authorize.
  echo Потом вернись в это окно.
  cloudflared.exe tunnel login || (echo Вход в Cloudflare не удался. & pause & exit /b)
)
cloudflared.exe tunnel list --name mineslay 2>nul | findstr /i /c:" mineslay " >nul && goto tunnel_ok
echo       Создаю туннель mineslay...
cloudflared.exe tunnel create mineslay || (echo Не получилось создать туннель. Сфоткай это окно и пришли. & pause & exit /b)
:tunnel_ok
echo       Туннель mineslay есть.

rem ---------- 5. Привязка mineslay.pro к туннелю ----------
echo [5/6] Привязываю mineslay.pro и www.mineslay.pro к ноуту...
set TRY=0
:route
set /a TRY+=1
set OK=1
cloudflared.exe tunnel route dns --overwrite-dns mineslay mineslay.pro || set OK=0
cloudflared.exe tunnel route dns --overwrite-dns mineslay www.mineslay.pro || set OK=0
if "%OK%"=="1" goto route_ok
echo.
echo ================================================================
echo  Cloudflare не дал заменить старые записи, которые ведут на GitHub.
echo  Сейчас откроется Cloudflare. Сделай так:
echo    1. Нажми на mineslay.pro, слева DNS, затем Records.
echo    2. Удали 4 записи типа A ^(185.199.108-111.153^)
echo       и запись CNAME www ^(honeyjostar.github.io^).
echo    3. Вернись сюда и нажми Enter — попробую ещё раз.
echo ================================================================
start https://dash.cloudflare.com/
pause
if %TRY% lss 4 goto route
echo Так и не получилось. Сфоткай это окно и пришли в чат.
pause & exit /b
:route_ok
echo       mineslay.pro теперь ведёт на этот ноут.

rem ---------- 6. Питание, ярлык и запуск ----------
echo [6/6] Настраиваю питание ^(от сети не засыпать^) и ярлык на рабочем столе...
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0 >nul 2>nul
powercfg /setactive SCHEME_CURRENT >nul 2>nul
> "%USERPROFILE%\Desktop\Запустить MineSlay.bat" echo @echo off
>> "%USERPROFILE%\Desktop\Запустить MineSlay.bat" echo cd /d "%DIR%"
>> "%USERPROFILE%\Desktop\Запустить MineSlay.bat" echo call start-public.bat

echo.
echo ================================================================
echo   Всё готово. Запускаю сайт — через полминуты открой https://mineslay.pro
echo   Не закрывай окна, пока сайт должен работать.
echo   В следующий раз запускай ярлык «Запустить MineSlay» на рабочем столе.
echo ================================================================
echo.
call start-public.bat
exit /b

:writeenv
> .env echo # Настройки MineSlay
>> .env echo DEV_LOGIN=1
>> .env echo ADMIN_PASSWORD=
>> .env echo ADMIN_EMAILS=%ADMINS%
>> .env echo PORT=3000
>> .env echo ASSETS_URL=https://honeyjostar.github.io/mineslay
>> .env echo SMTP_HOST=
>> .env echo SMTP_PORT=465
>> .env echo SMTP_USER=
>> .env echo SMTP_PASS=
>> .env echo SMTP_FROM=
>> .env echo GOOGLE_CLIENT_ID=
>> .env echo GOOGLE_CLIENT_SECRET=
>> .env echo VK_CLIENT_ID=
exit /b
