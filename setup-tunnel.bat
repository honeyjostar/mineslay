@echo off
chcp 65001 >nul
cd /d "%~dp0"
title MineSlay — настройка адреса mineslay.pro (один раз)
rem Делается ОДИН раз, после того как домен mineslay.pro добавлен в Cloudflare.
rem Создаёт постоянный туннель «mineslay» и привязывает к нему mineslay.pro и www.mineslay.pro

if not exist cloudflared.exe (
  echo Скачиваю cloudflared ^(туннель Cloudflare^)...
  curl -L --fail -o cloudflared.exe https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe || (echo Не получилось скачать. Проверь интернет. & pause & exit /b)
)

if not exist "%USERPROFILE%\.cloudflared\cert.pem" (
  echo.
  echo Сейчас откроется браузер Cloudflare. Выбери домен mineslay.pro и нажми Authorize.
  echo.
  cloudflared.exe tunnel login || (echo Вход в Cloudflare не удался. & pause & exit /b)
)

cloudflared.exe tunnel list --name mineslay 2>nul | findstr /i /c:" mineslay " >nul || cloudflared.exe tunnel create mineslay || (echo Не получилось создать туннель. & pause & exit /b)
cloudflared.exe tunnel route dns --overwrite-dns mineslay mineslay.pro
cloudflared.exe tunnel route dns --overwrite-dns mineslay www.mineslay.pro

echo.
echo Готово! Теперь запускай start-public.bat — сайт будет по адресу https://mineslay.pro
pause
