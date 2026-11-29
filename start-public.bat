@echo off
chcp 65001 >nul
cd /d "%~dp0"
title MineSlay — сайт в интернете
rem Запуск НАСТОЯЩЕГО сайта с этого компьютера: сервер + бесплатный туннель Cloudflare.
rem Пока это окно и окно сервера открыты — сайт доступен всем по ссылке *.trycloudflare.com

where node >nul 2>nul || (echo Node.js не найден. Установи LTS с https://nodejs.org и запусти снова. & pause & exit /b)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" || (echo Нужен Node.js 22.13 или новее. Скачай LTS с https://nodejs.org & pause & exit /b)
if not exist node_modules (
  echo Ставлю зависимости, это один раз...
  call npm install || (pause & exit /b)
)
if not exist .env type nul > .env

rem --- безопасность: в интернете тестовый вход по нику выключен ---
set DEV_LOGIN=0
set NODE_ENV=production
set ASSETS_URL=https://honeyjostar.github.io/mineslay
findstr /r /c:"^ADMIN_PASSWORD=123 *$" .env >nul && (
  echo Пароль админки 123 в интернете небезопасен — вход по паролю отключён.
  echo Админка откроется тем, чьи почты записаны в ADMIN_EMAILS.
  set ADMIN_PASSWORD=%RANDOM%%RANDOM%%RANDOM%%RANDOM%%RANDOM%-%RANDOM%%RANDOM%
)
findstr /r /c:"^ADMIN_EMAILS=..*" .env >nul || (
  echo.
  echo ВНИМАНИЕ: в .env пустая строка ADMIN_EMAILS — админов нет.
  echo Открой .env Блокнотом и впиши: ADMIN_EMAILS=твоя@почта, почта_друга@почта
  echo.
)
findstr /r /c:"^SMTP_HOST=..*" .env >nul || (
  echo ВНИМАНИЕ: почта ^(SMTP^) не настроена — коды не будут приходить, регистрация не заработает.
  echo Как настроить — в README.md, раздел «Почта».
  echo.
)

rem --- туннель Cloudflare: скачиваем один раз с официального GitHub Cloudflare ---
if not exist "%~dp0cloudflared.exe" (
  echo Скачиваю cloudflared ^(туннель Cloudflare, ~60 МБ^)...
  curl -L --fail -o "%~dp0cloudflared.exe" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe || (echo Не получилось скачать cloudflared. Проверь интернет. & del "%~dp0cloudflared.exe" 2>nul & pause & exit /b)
)

rem --- если постоянный туннель mineslay.pro уже настроен (setup-tunnel.bat) — работаем на нём ---
set NAMED=0
if exist "%USERPROFILE%\.cloudflared\cert.pem" "%~dp0cloudflared.exe" tunnel list --name mineslay 2>nul | findstr /i /c:" mineslay " >nul && set NAMED=1
if "%NAMED%"=="1" set PUBLIC_URL=https://mineslay.pro

start "MineSlay — сервер (не закрывай)" cmd /k npm start
timeout /t 4 >nul
if "%NAMED%"=="1" (
  echo.
  echo ================================================================
  echo  Сайт работает по адресу https://mineslay.pro
  echo  Не закрывай оба окна.
  echo ================================================================
  echo.
  "%~dp0cloudflared.exe" tunnel --no-autoupdate --protocol http2 run --url http://localhost:3000 mineslay
  pause
  exit /b
)
echo.
echo ================================================================
echo  Ниже через несколько секунд появится ссылка вида
echo     https://какие-то-слова.trycloudflare.com
echo  Это адрес сайта — кидай её людям. Не закрывай оба окна.
echo  При следующем запуске ссылка будет другой.
echo ================================================================
echo.
"%~dp0cloudflared.exe" tunnel --no-autoupdate --url http://localhost:3000
pause
