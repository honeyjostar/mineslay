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
set "CADDY=C:\mineslay\caddy.exe"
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

rem ---------- 2б. Личные входы в админку для Тима и Макса (создаются один раз, лежат в файле на рабочем столе) ----------
set "MS_NEWPW="
findstr /r /c:"^ADMIN_USERS=..*" .env >nul || set MS_NEWPW=1
findstr /r /c:"^ADMIN_USERS=Tim:" .env >nul && set MS_NEWPW=1
if defined MS_NEWPW (
  set MS_MODE=adminpw
  powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8) -split ('#'+'PS'+'#'))[-1]"
)

rem ---------- 3. Пакеты ----------
echo [3/7] Пакеты сайта...
call npm install --no-audit --no-fund --loglevel=error
if errorlevel 1 if not exist node_modules (echo npm install не прошёл. & goto fail)

rem ---------- 3б. Почта для кодов регистрации (один раз) ----------
findstr /r /c:"^SMTP_HOST=..*" .env >nul && goto mail_ok
echo.
echo ================================================================
echo   Почта для кодов регистрации. Нужен ящик Яндекса или Mail.ru
echo   и ПАРОЛЬ ПРИЛОЖЕНИЯ ^(не обычный пароль от ящика^).
echo   Просто нажми Enter — пропустить ^(регистрация пока не заработает^).
echo ================================================================
set "MS_MAIL="
set /p MS_MAIL="Адрес ящика: "
if not defined MS_MAIL goto mail_ok
set "MS_PASS="
set /p MS_PASS="Пароль приложения: "
if not defined MS_PASS goto mail_ok
set MS_MODE=smtp
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8) -split ('#'+'PS'+'#'))[-1]"
set "MS_PASS="
:mail_ok

rem ---------- 3в. Вход через Google (ключи вставляются один раз) ----------
findstr /r /c:"^GOOGLE_CLIENT_ID=..*" .env >nul && goto google_ok
echo.
echo ================================================================
echo   Вход через Google. Вставь ключи из Google Cloud Console
echo   ^(Идентификатор клиента и Секрет клиента^).
echo   Просто нажми Enter — пропустить ^(кнопка Google пока не появится^).
echo ================================================================
set "MS_GID="
set /p MS_GID="Идентификатор клиента (...apps.googleusercontent.com): "
if not defined MS_GID goto google_ok
set "MS_GSEC="
set /p MS_GSEC="Секрет клиента (GOCSPX-...): "
if not defined MS_GSEC goto google_ok
set MS_MODE=google
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8) -split ('#'+'PS'+'#'))[-1]"
set "MS_GSEC="
:google_ok

rem ---------- 4. Caddy (HTTPS) ----------
echo [4/7] Программа для HTTPS ^(Caddy^)...
if not exist "%CADDY%" (
  curl -L --fail -s -o "%CADDY%" "https://caddyserver.com/api/download?os=windows&arch=amd64" || (echo Не получилось скачать Caddy. & del "%CADDY%" 2>nul & goto fail)
)
if not exist "%CADDY%" (echo caddy.exe пропал — похоже, его убрал антивирус. Разреши его в Защитнике Windows и запусти снова. & goto fail)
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

echo       Роутер: порты 80 и 443 должны быть переадресованы на этот ноут ^(делается один раз вручную^).

rem ---------- 6. mineslay.pro -> домашний IP ----------
echo [6/7] Направляю mineslay.pro на домашний IP...
if not exist "%USERPROFILE%\.cloudflared\cert.pem" (echo Нет доступа к настройкам домена ^(cert.pem^). Пришли фото окна. & goto fail)
rem закрываем старые окна «адрес домена» от прошлых запусков (старая версия ставила неверный адрес)
set MS_MODE=kill
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8) -split ('#'+'PS'+'#'))[-1]"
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
rem вход через VK ID: приложение MineSlay (ID не секретный)
findstr /r /c:"^VK_CLIENT_ID=..*" .env >nul || set VK_CLIENT_ID=54930309
taskkill /im cloudflared.exe /f >nul 2>nul
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
start "MineSlay — сервер (не закрывай)" /min cmd /k npm start
timeout /t 4 >nul
echo.
echo ================================================================
echo   Сайт: https://mineslay.pro     Админка: https://mineslay.pro/admin
echo   Логины и пароли админки — в файле «MineSlay — пароли админки.txt» на рабочем столе.
echo   В первый раз HTTPS-сертификат получается до минуты.
echo   Не закрывай это окно и свёрнутые окна «сервер» и «адрес домена».
echo   Чтобы выключить сайт — закрой их все.
echo ================================================================
echo.
taskkill /im caddy.exe /f >nul 2>nul
:caddy
"%CADDY%" run --config "%DIR%\Caddyfile" --adapter caddyfile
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
function Test-PublicIp($ip) {
  if ($ip -notmatch '^(\d+)\.(\d+)\.\d+\.\d+$') { return $false }
  $a = [int]$Matches[1]; $b = [int]$Matches[2]
  if ($a -in 0, 10, 127 -or $a -ge 224) { return $false }
  if ($a -eq 100 -and $b -ge 64 -and $b -le 127) { return $false }
  if ($a -eq 169 -and $b -eq 254) { return $false }
  if ($a -eq 172 -and $b -ge 16 -and $b -le 31) { return $false }
  if ($a -eq 192 -and $b -eq 168) { return $false }
  return $true
}
function Get-MyIp {
  # напрямую, мимо системного прокси (VPN вроде v2rayN), иначе увидим не домашний адрес
  foreach ($u in 'https://ipv4-internet.yandex.net/api/v0/ip', 'https://api.ipify.org', 'https://ipv4.icanhazip.com') {
    try {
      $wc = New-Object Net.WebClient; $wc.Proxy = $null; $wc.Headers.Add('User-Agent', 'curl/8.0')
      $ip = $wc.DownloadString($u).Trim().Trim('"')
      if (Test-PublicIp $ip) { return $ip }
    } catch {}
  }
  throw 'не удалось узнать домашний IP (выключи VPN на ноуте и запусти снова)'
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
if ($env:MS_MODE -eq 'adminpw') {
  $abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  function New-Pw { $b = New-Object byte[] 24; $rng.GetBytes($b); (-join ($b | ForEach-Object { $abc[$_ % $abc.Length] })) }
  $tim = New-Pw; $max = New-Pw
  $p = 'C:\mineslay\.env'
  $lines = [Collections.Generic.List[string]](Get-Content -LiteralPath $p -Encoding UTF8)
  # общий пароль больше не нужен — только личные входы
  for ($n = $lines.Count - 1; $n -ge 0; $n--) { if ($lines[$n] -match '^(ADMIN_PASSWORD|ADMIN_USERS)=') { $lines.RemoveAt($n) } }
  $lines.Add('ADMIN_PASSWORD='); $lines.Add("ADMIN_USERS=11111:${tim}:Тим,22222:${max}:Макс")
  [IO.File]::WriteAllLines($p, $lines, (New-Object Text.UTF8Encoding $false))
  $txt = "Админка MineSlay: https://mineslay.pro/admin`r`n(или обычная форма «Войти» на сайте — туда тоже можно ввести эти логин и пароль)`r`n`r`nТим   — логин: 11111   пароль: $tim`r`nМакс  — логин: 22222   пароль: $max`r`n`r`nКаждый входит под своим логином, никому не показывайте.`r`n10 неверных паролей с одного адреса — этот адрес навсегда теряет доступ к админке.`r`nЧтобы сменить пароли — удалите строку ADMIN_USERS в C:\mineslay\.env и перезапустите MineSlay.bat."
  $desk = [Environment]::GetFolderPath('Desktop')
  Remove-Item -LiteralPath (Join-Path $desk 'MineSlay — пароль админки.txt') -ErrorAction SilentlyContinue
  [IO.File]::WriteAllText((Join-Path $desk 'MineSlay — пароли админки.txt'), $txt, (New-Object Text.UTF8Encoding $true))
  Write-Host ''
  Write-Host '      Созданы личные входы в админку:'
  Write-Host "        Тим  — логин 11111, пароль $tim"
  Write-Host "        Макс — логин 22222, пароль $max"
  Write-Host '      Они сохранены в файле «MineSlay — пароли админки.txt» на рабочем столе.'
  exit 0
}
if ($env:MS_MODE -eq 'smtp') {
  $mail = $env:MS_MAIL.Trim(); $pass = ($env:MS_PASS -replace '\s', '')
  $smtpHost = if ($mail -match '@(mail|bk|list|inbox|internet)\.ru$') { 'smtp.mail.ru' } else { 'smtp.yandex.ru' }
  Write-Host "      Проверяю вход в $smtpHost ..."
  $env:H = $smtpHost; $env:U = $mail; $env:P = $pass
  $js = "require('nodemailer').createTransport({host:process.env.H,port:465,secure:true,auth:{user:process.env.U,pass:process.env.P}}).verify().then(()=>{console.log('OK');process.exit(0)},e=>{console.log(e.message);process.exit(1)})"
  $ok = $false
  try { $res = (& node -e $js 2>&1 | Out-String); $ok = ($LASTEXITCODE -eq 0) } catch { $res = $_.Exception.Message }
  if (-not $ok) {
    Write-Host "      Почта не приняла вход: $($res.Trim())"
    Write-Host '      Проверь адрес и что это ПАРОЛЬ ПРИЛОЖЕНИЯ. Почта пока не сохранена — при следующем запуске спрошу снова.'
    exit 0
  }
  $p = 'C:\mineslay\.env'
  $lines = [Collections.Generic.List[string]](Get-Content -LiteralPath $p -Encoding UTF8)
  $set = [ordered]@{ SMTP_HOST = $smtpHost; SMTP_PORT = '465'; SMTP_USER = $mail; SMTP_PASS = $pass; SMTP_FROM = $mail }
  foreach ($k in $set.Keys) {
    $i = -1
    for ($n = 0; $n -lt $lines.Count; $n++) { if ($lines[$n] -match "^$k=") { $i = $n; break } }
    if ($i -ge 0) { $lines[$i] = "$k=$($set[$k])" } else { $lines.Add("$k=$($set[$k])") }
  }
  [IO.File]::WriteAllLines($p, $lines, (New-Object Text.UTF8Encoding $false))
  Write-Host '      Почта работает и сохранена. Коды регистрации будут приходить с неё.'
  exit 0
}
if ($env:MS_MODE -eq 'google') {
  $gid = ($env:MS_GID -replace '\s', ''); $gsec = ($env:MS_GSEC -replace '\s', '')
  if ($gid -notmatch '^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$' -or $gsec -notmatch '^GOCSPX-[A-Za-z0-9_-]{10,}$') {
    Write-Host '      Ключи не похожи на ключи Google: идентификатор заканчивается на .apps.googleusercontent.com, секрет начинается с GOCSPX-.'
    Write-Host '      Ничего не сохранил — при следующем запуске спрошу снова.'
    exit 0
  }
  $p = 'C:\mineslay\.env'
  $lines = [Collections.Generic.List[string]](Get-Content -LiteralPath $p -Encoding UTF8)
  $set = [ordered]@{ GOOGLE_CLIENT_ID = $gid; GOOGLE_CLIENT_SECRET = $gsec }
  foreach ($k in $set.Keys) {
    $i = -1
    for ($n = 0; $n -lt $lines.Count; $n++) { if ($lines[$n] -match "^$k=") { $i = $n; break } }
    if ($i -ge 0) { $lines[$i] = "$k=$($set[$k])" } else { $lines.Add("$k=$($set[$k])") }
  }
  [IO.File]::WriteAllLines($p, $lines, (New-Object Text.UTF8Encoding $false))
  Write-Host '      Ключи Google сохранены. Кнопка «Войти через Google» появится после запуска.'
  exit 0
}
if ($env:MS_MODE -eq 'kill') {
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like "*'PS'*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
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
