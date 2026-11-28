@echo off
chcp 65001 >nul
cd /d "%~dp0"
title MineSlay
where node >nul 2>nul || (echo Node.js не найден. Установи LTS с https://nodejs.org и запусти снова. & pause & exit /b)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" || (echo Нужен Node.js 22.13 или новее, а у тебя: & node -v & echo Скачай LTS с https://nodejs.org & pause & exit /b)
if not exist node_modules (
  echo Ставлю зависимости, это один раз...
  call npm install || (pause & exit /b)
)
if not exist .env (
  > .env echo DEV_LOGIN=1
  >> .env echo ADMIN_PASSWORD=123
)
rem строка для почт админов: впиши свою почту и почту друга через запятую
findstr /b "ADMIN_EMAILS" .env >nul 2>nul || >> .env echo ADMIN_EMAILS=
echo.
echo Сайт: http://localhost:3000   Админка: http://localhost:3000/admin  (пароль 123)
echo Чтобы остановить — закрой это окно.
echo.
start "" cmd /c "timeout /t 3 >nul & start http://localhost:3000"
call npm start
pause
