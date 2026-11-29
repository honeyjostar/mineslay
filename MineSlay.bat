@echo off
chcp 65001 >nul
rem Окно не закрывается само, даже при ошибке: перезапускаем себя в cmd /k
if /i not "%~1"=="go" (start "MineSlay" cmd /k call "%~f0" go & exit /b)
title MineSlay — сайт mineslay.pro
echo ================================================================
echo   MineSlay: один файл на всё. Обновляет сайт, привязывает
echo   mineslay.pro к этому ноуту и запускает сайт.
echo   Запускай его каждый раз, когда нужно включить сайт.
echo ================================================================
echo.
set "DIR=C:\mineslay"
set "CF=C:\mineslay\cloudflared.exe"
set "PATH=%ProgramFiles%\nodejs;%APPDATA%\npm;%PATH%"

rem ---------- 1. Node.js ----------
where node >nul 2>nul && node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" && goto node_ok
echo [1/6] Ставлю Node.js...
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul || (echo Node.js не встал. Поставь LTS с https://nodejs.org и запусти снова. & start https://nodejs.org & goto fail)
:node_ok
echo [1/6] Node.js есть.

rem ---------- 2. Свежая версия сайта ----------
echo [2/6] Обновляю сайт с GitHub...
if not exist "%DIR%" mkdir "%DIR%"
set "TMPZ=%TEMP%\mineslay-server.zip"
set "TMPD=%TEMP%\mineslay-unpack"
curl -L --fail -s -o "%TMPZ%" https://github.com/honeyjostar/mineslay/archive/refs/heads/server.zip || goto upd_fail
if exist "%TMPD%" rmdir /s /q "%TMPD%"
mkdir "%TMPD%"
tar -xf "%TMPZ%" -C "%TMPD%" || goto upd_fail
robocopy "%TMPD%\mineslay-server" "%DIR%" /E /XD data node_modules /XF .env cloudflared.exe /NFL /NDL /NJH /NJS /NP >nul
rmdir /s /q "%TMPD%" & del "%TMPZ%" 2>nul
echo       Сайт обновлён.
goto upd_done
:upd_fail
if not exist "%DIR%\package.json" (echo Не получилось скачать сайт. Проверь интернет. & goto fail)
echo       Скачать не вышло — запускаю версию, которая уже есть.
:upd_done
cd /d "%DIR%"
if not exist .env (
  echo.
  echo Впиши почты админов через запятую ^(твою и друга^):
  set /p ADMINS="Почты админов: "
  call :writeenv
)

rem ---------- 3. Пакеты ----------
echo [3/6] Пакеты сайта...
call npm install --no-audit --no-fund --loglevel=error
if errorlevel 1 if not exist node_modules (echo npm install не прошёл. & goto fail)

rem ---------- 4. Туннель Cloudflare ----------
echo [4/6] Туннель Cloudflare...
if not exist "%CF%" (
  echo       Скачиваю cloudflared...
  curl -L --fail -s -o "%CF%" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe || (echo Не получилось скачать cloudflared. & goto fail)
)
if not exist "%CF%" (echo cloudflared.exe пропал — похоже, его убрал антивирус. Разреши его в Защитнике Windows и запусти снова. & goto fail)
if not exist "%USERPROFILE%\.cloudflared\cert.pem" (
  echo.
  echo Откроется браузер Cloudflare: выбери mineslay.pro и нажми Authorize. Потом вернись сюда.
  "%CF%" tunnel login || (echo Вход в Cloudflare не удался. & goto fail)
)
"%CF%" tunnel list --name mineslay 2>nul | findstr /i /c:" mineslay " >nul && goto tunnel_ok
echo       Создаю туннель mineslay...
"%CF%" tunnel create mineslay || (echo Не получилось создать туннель. & goto fail)
:tunnel_ok
echo       Туннель есть.

rem ---------- 5. Адрес mineslay.pro → этот ноут ----------
echo [5/6] Привязываю mineslay.pro к ноуту...
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8) -split ('#'+'PS'+'#'))[-1]"
"%CF%" tunnel route dns --overwrite-dns mineslay mineslay.pro >nul 2>nul || echo       ^(mineslay.pro: не удалось обновить — если сайт не откроется, пришли фото^)
"%CF%" tunnel route dns --overwrite-dns mineslay www.mineslay.pro >nul 2>nul
echo       Готово.

rem ---------- 6. Питание и ярлык ----------
echo [6/6] Питание ^(от сети не засыпать^) и ярлык на рабочем столе...
powercfg /change standby-timeout-ac 0 >nul 2>nul
powercfg /change hibernate-timeout-ac 0 >nul 2>nul
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0 >nul 2>nul
powercfg /setactive SCHEME_CURRENT >nul 2>nul
copy /y "%~f0" "%DIR%\MineSlay.bat" >nul 2>nul
for %%D in ("%USERPROFILE%\Desktop" "%OneDrive%\Desktop" "%OneDrive%\Рабочий стол") do if exist "%%~D\" copy /y "%~f0" "%%~D\Запустить MineSlay.bat" >nul 2>nul

rem ---------- Запуск ----------
set DEV_LOGIN=0
set NODE_ENV=production
set ASSETS_URL=https://honeyjostar.github.io/mineslay
set PUBLIC_URL=https://mineslay.pro
findstr /r /c:"^ADMIN_PASSWORD=123 *$" .env >nul && set "ADMIN_PASSWORD=%RANDOM%%RANDOM%%RANDOM%-%RANDOM%%RANDOM%%RANDOM%"
netstat -ano | findstr /r /c:":3000 .*LISTENING" >nul && (echo       Сервер уже запущен — использую его.) || start "MineSlay — сервер (не закрывай)" cmd /k npm start
timeout /t 5 >nul
echo.
echo ================================================================
echo   Сайт работает: https://mineslay.pro
echo   Не закрывай это окно и окно «MineSlay — сервер».
echo   Чтобы выключить сайт — закрой оба окна.
echo ================================================================
echo.
rem протокол http2 (TCP): QUIC по UDP часто режется провайдером — из-за этого была ошибка «context deadline exceeded»
:tun
"%CF%" tunnel --no-autoupdate --protocol http2 run --url http://localhost:3000 mineslay
echo.
echo Туннель отвалился — переподключаюсь через 10 секунд. Чтобы выключить сайт, закрой окна.
timeout /t 10 >nul
goto tun

:fail
echo.
echo ================================================================
echo   Что-то пошло не так — сфоткай это окно и пришли в чат.
echo ================================================================
goto :eof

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

#PS#
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try {
  # убираем старые записи GitHub для mineslay.pro (токен берём из cert.pem — он только на этом ноуте)
  $pem = Get-Content -LiteralPath "$env:USERPROFILE\.cloudflared\cert.pem" -Raw
  if ($pem -notmatch '-----BEGIN ARGO TUNNEL TOKEN-----([\s\S]+?)-----END ARGO TUNNEL TOKEN-----') { throw 'в cert.pem нет токена' }
  $j = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($Matches[1] -replace '\s', ''))) | ConvertFrom-Json
  $h = @{ Authorization = "Bearer $($j.apiToken)" }
  $base = "https://api.cloudflare.com/client/v4/zones/$($j.zoneID)/dns_records"
  foreach ($name in 'mineslay.pro', 'www.mineslay.pro') {
    $r = Invoke-RestMethod -Uri ($base + '?per_page=100&name=' + $name) -Headers $h
    foreach ($rec in $r.result) {
      $old = ($rec.type -eq 'A' -and $rec.content -like '185.199.1*.153') -or
             ($rec.type -eq 'AAAA' -and $rec.content -like '2606:50c0:80*') -or
             ($rec.type -eq 'CNAME' -and $rec.content -like '*github.io')
      if ($old) {
        Invoke-RestMethod -Method Delete -Uri "$base/$($rec.id)" -Headers $h | Out-Null
        Write-Host "      убрал старую запись $($rec.type) $($rec.name)"
      }
    }
  }
} catch { Write-Host "      (проверка старых записей пропущена: $($_.Exception.Message))" }
