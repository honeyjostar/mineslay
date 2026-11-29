@echo off
chcp 65001 >nul
title MineSlay — сайт mineslay.pro
echo ================================================================
echo   MineSlay: сайт с этого ноута напрямую ^(без Cloudflare^).
echo   Обновляет сайт, направляет mineslay.pro на твой домашний IP,
echo   включает HTTPS и запускает сайт. Запускай каждый раз, когда
echo   нужно включить сайт. НЕ кликай мышкой внутри чёрных окон.
echo ================================================================
echo.
set "DIR=C:\mineslay"
set "PATH=%ProgramFiles%\nodejs;%APPDATA%\npm;%PATH%"

rem ---------- 1. Node.js ----------
where node >nul 2>nul && node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" && goto node_ok
echo [1/7] Ставлю Node.js...
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul || (echo Node.js не встал. Поставь LTS с https://nodejs.org и запусти снова. & start https://nodejs.org & goto fail)
:node_ok
echo [1/7] Node.js есть.

rem ---------- 2. Свежая версия сайта ----------
echo [2/7] Обновляю сайт с GitHub...
if not exist "%DIR%" mkdir "%DIR%"
set "TMPZ=%TEMP%\mineslay-server.zip"
set "TMPD=%TEMP%\mineslay-unpack"
curl -L --fail -s -o "%TMPZ%" https://github.com/honeyjostar/mineslay/archive/refs/heads/server.zip || goto upd_fail
if exist "%TMPD%" rmdir /s /q "%TMPD%"
mkdir "%TMPD%"
tar -xf "%TMPZ%" -C "%TMPD%" || goto upd_fail
robocopy "%TMPD%\mineslay-server" "%DIR%" /E /XD data node_modules /XF .env cloudflared.exe caddy.exe /NFL /NDL /NJH /NJS /NP >nul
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
echo [3/7] Пакеты сайта...
call npm install --no-audit --no-fund --loglevel=error
if errorlevel 1 if not exist node_modules (echo npm install не прошёл. & goto fail)

rem ---------- 4. Caddy (HTTPS) ----------
echo [4/7] Программа для HTTPS ^(Caddy^)...
if not exist caddy.exe (
  curl -L --fail -s -o caddy.exe "https://caddyserver.com/api/download?os=windows&arch=amd64" || (echo Не получилось скачать Caddy. & del caddy.exe 2>nul & goto fail)
)
if not exist caddy.exe (echo caddy.exe пропал — похоже, его убрал антивирус. Разреши его в Защитнике Windows и запусти снова. & goto fail)
> Caddyfile echo {
>> Caddyfile echo 	log default {
>> Caddyfile echo 		output file C:/mineslay/caddy.log
>> Caddyfile echo 	}
>> Caddyfile echo }
>> Caddyfile echo mineslay.pro, www.mineslay.pro {
>> Caddyfile echo 	encode zstd gzip
>> Caddyfile echo 	reverse_proxy 127.0.0.1:3000
>> Caddyfile echo }
echo       Caddy есть.

rem ---------- 5. Брандмауэр Windows ----------
echo [5/7] Брандмауэр: разрешаю входящие на порты 80 и 443...
netsh advfirewall firewall show rule name=MineSlay-web >nul 2>nul && goto fw_ok
echo       Windows попросит разрешение — нажми «Да».
powershell -NoProfile -Command "Start-Process netsh -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList 'advfirewall firewall add rule name=MineSlay-web dir=in action=allow protocol=TCP localport=80,443'"
netsh advfirewall firewall show rule name=MineSlay-web >nul 2>nul || (echo       Правило не добавилось. Если сайт не откроется — пришли фото окна.)
:fw_ok
echo       Готово.

rem ---------- 5б. Роутер: открываем порты 80 и 443 на этот ноут (UPnP) ----------
echo       Роутер: открываю порты 80 и 443 на этот ноут...
set MS_MODE=upnp
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8) -split ('#'+'PS'+'#'))[-1]"

rem ---------- 6. mineslay.pro -> домашний IP ----------
echo [6/7] Направляю mineslay.pro на домашний IP...
if not exist "%USERPROFILE%\.cloudflared\cert.pem" (echo Нет доступа к настройкам домена ^(cert.pem^). Пришли фото окна. & goto fail)
set MS_MODE=once
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8) -split ('#'+'PS'+'#'))[-1]"
if errorlevel 1 (echo Не получилось обновить адрес домена. Пришли фото окна. & goto fail)
rem раз в 5 минут проверяем, не сменил ли Дом.ру IP — отдельное свёрнутое окно
set MS_MODE=loop
start "MineSlay — адрес домена (не закрывай)" /min powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8) -split ('#'+'PS'+'#'))[-1]"

rem ---------- 7. Питание, ярлык, запуск ----------
echo [7/7] Питание ^(от сети не засыпать^), ярлык и запуск...
powercfg /change standby-timeout-ac 0 >nul 2>nul
powercfg /change hibernate-timeout-ac 0 >nul 2>nul
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0 >nul 2>nul
powercfg /setactive SCHEME_CURRENT >nul 2>nul
copy /y "%~f0" "%DIR%\MineSlay.bat" >nul 2>nul
for %%D in ("%USERPROFILE%\Desktop" "%OneDrive%\Desktop" "%OneDrive%\Рабочий стол") do if exist "%%~D\" copy /y "%~f0" "%%~D\Запустить MineSlay.bat" >nul 2>nul

set DEV_LOGIN=0
set NODE_ENV=production
set ASSETS_URL=local
set PUBLIC_URL=https://mineslay.pro
findstr /r /c:"^ADMIN_PASSWORD=123 *$" .env >nul && set "ADMIN_PASSWORD=%RANDOM%%RANDOM%%RANDOM%-%RANDOM%%RANDOM%%RANDOM%"
taskkill /im cloudflared.exe /f >nul 2>nul
netstat -ano | findstr /r /c:":3000 .*LISTENING" >nul && (echo       Сервер уже запущен — использую его.) || start "MineSlay — сервер (не закрывай)" /min cmd /k npm start
timeout /t 4 >nul
echo.
echo ================================================================
echo   Сайт: https://mineslay.pro
echo   В первый раз HTTPS-сертификат получается до минуты.
echo   Не закрывай это окно и свёрнутые окна «сервер» и «адрес домена».
echo   Чтобы выключить сайт — закрой их все.
echo ================================================================
echo.
taskkill /im caddy.exe /f >nul 2>nul
:caddy
caddy.exe run --config Caddyfile --adapter caddyfile
echo.
echo Caddy остановился — перезапускаю через 10 секунд. Если повторяется — пришли фото окна и файл C:\mineslay\caddy.log
timeout /t 10 >nul
goto caddy

:fail
echo.
echo ================================================================
echo   Что-то пошло не так — сфоткай это окно и пришли в чат.
echo ================================================================
pause
goto :eof

:writeenv
> .env echo # Настройки MineSlay
>> .env echo DEV_LOGIN=1
>> .env echo ADMIN_PASSWORD=
>> .env echo ADMIN_EMAILS=%ADMINS%
>> .env echo PORT=3000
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
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ErrorActionPreference = 'Stop'
# Доступ к DNS домена: токен из cert.pem (появился при входе в Cloudflare) — читается только здесь, на ноуте.
# Cloudflare теперь только хранит адрес домена (серое облако, без прокси) — трафик идёт напрямую на ноут.
function Get-Cf {
  $pem = Get-Content -LiteralPath "$env:USERPROFILE\.cloudflared\cert.pem" -Raw
  if ($pem -notmatch '-----BEGIN ARGO TUNNEL TOKEN-----([\s\S]+?)-----END ARGO TUNNEL TOKEN-----') { throw 'в cert.pem нет токена' }
  $j = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($Matches[1] -replace '\s', ''))) | ConvertFrom-Json
  @{ H = @{ Authorization = "Bearer $($j.apiToken)" }; Base = "https://api.cloudflare.com/client/v4/zones/$($j.zoneID)/dns_records" }
}
function Get-MyIp {
  # сначала российские сервисы — их VPN обычно пускает напрямую, и мы видим настоящий домашний IP
  foreach ($u in 'https://ipv4-internet.yandex.net/api/v0/ip', 'https://2ip.ru', 'https://api.ipify.org') {
    try { $ip = ((Invoke-WebRequest -Uri $u -UseBasicParsing -UserAgent 'curl/8.0' -TimeoutSec 10).Content | Out-String).Trim().Trim('"'); if ($ip -match '^\d+\.\d+\.\d+\.\d+$') { return $ip } } catch {}
  }
  throw 'не удалось узнать внешний IP'
}
function Sync-Dns($cf, $ip) {
  $changed = $false
  foreach ($name in 'mineslay.pro', 'www.mineslay.pro') {
    $r = Invoke-RestMethod -Uri ($cf.Base + '?per_page=100&name=' + $name) -Headers $cf.H
    $ok = $false
    foreach ($rec in $r.result) {
      if ($rec.type -eq 'A' -and $rec.content -eq $ip -and -not $rec.proxied -and -not $ok) { $ok = $true; continue }
      if ($rec.type -in 'A', 'AAAA', 'CNAME') { Invoke-RestMethod -Method Delete -Uri "$($cf.Base)/$($rec.id)" -Headers $cf.H | Out-Null; $changed = $true }
    }
    if (-not $ok) {
      $body = @{ type = 'A'; name = $name; content = $ip; ttl = 120; proxied = $false } | ConvertTo-Json
      Invoke-RestMethod -Method Post -Uri $cf.Base -Headers $cf.H -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($body)) | Out-Null; $changed = $true
    }
  }
  return $changed
}
if ($env:MS_MODE -eq 'upnp') {
  # IP ноута в домашней сети (адаптер, у которого шлюз — роутер 192.168.x.x)
  $lan = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.IPv4DefaultGateway.NextHop -like '192.168.*' } | Select-Object -First 1
  if (-not $lan) { Write-Host '      Не нашёл домашнюю сеть — сделай переадресацию портов в роутере вручную.'; exit 0 }
  $myIp = @($lan.IPv4Address)[0].IPAddress
  try {
    $col = (New-Object -ComObject HNetCfg.NATUPnP).StaticPortMappingCollection
    if (-not $col) { throw 'роутер не ответил по UPnP' }
    foreach ($port in 80, 443) {
      try { $col.Remove($port, 'TCP') } catch {}
      $col.Add($port, 'TCP', $port, $myIp, $true, "MineSlay $port") | Out-Null
    }
    Write-Host "      Порты 80 и 443 открыты на ноут ($myIp)."
  } catch {
    Write-Host "      Автоматически не вышло ($($_.Exception.Message))."
    Write-Host "      Сделай в роутере вручную: Интернет -> Переадресация портов, порты 80 и 443 (TCP) на $myIp."
    Write-Host "      Если уже сделал — всё в порядке, просто жди."
  }
  exit 0
}
if ($env:MS_MODE -eq 'loop') {
  $host.UI.RawUI.WindowTitle = 'MineSlay — адрес домена (не закрывай)'
  Write-Host 'Раз в 5 минут проверяю, не сменился ли домашний IP. Окно можно держать свёрнутым.'
  while ($true) {
    Start-Sleep -Seconds 300
    try { $cf = Get-Cf; $ip = Get-MyIp; if (Sync-Dns $cf $ip) { Write-Host "$(Get-Date -Format 'dd.MM HH:mm') IP сменился, mineslay.pro теперь -> $ip" } }
    catch { Write-Host "$(Get-Date -Format 'dd.MM HH:mm') ошибка: $($_.Exception.Message)" }
  }
}
try {
  $cf = Get-Cf; $ip = Get-MyIp
  if (Sync-Dns $cf $ip) { Write-Host "      mineslay.pro теперь ведёт на $ip" } else { Write-Host "      mineslay.pro уже ведёт на $ip" }
  exit 0
} catch { Write-Host "      Ошибка: $($_.Exception.Message)"; exit 1 }
