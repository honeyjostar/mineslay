@echo off
chcp 65001 >nul
title MineSlay — привязать mineslay.pro и запустить сайт
echo ================================================================
echo   Удаляю старые записи GitHub в Cloudflare, привязываю
echo   mineslay.pro к ноуту и запускаю сайт. Ничего нажимать не надо.
echo ================================================================
echo.
if not exist "C:\mineslay\package.json" (echo Сначала запусти mineslay.bat — он ставит сайт. & pause & exit /b)
if not exist "%USERPROFILE%\.cloudflared\cert.pem" (echo Нет входа в Cloudflare. Сначала запусти mineslay.bat. & pause & exit /b)
cd /d C:\mineslay
set "CF=C:\mineslay\cloudflared.exe"
if not exist "%CF%" (
  echo Скачиваю cloudflared заново ^(его, похоже, убрал антивирус^)...
  curl -L --fail -s -o "%CF%" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe || (echo Не получилось скачать cloudflared. Проверь интернет. & pause & exit /b)
)

rem свежий запускатор сайта
curl -L --fail -s -o start-public.new https://raw.githubusercontent.com/honeyjostar/mineslay/server/start-public.bat && move /y start-public.new start-public.bat >nul

echo [1/3] Удаляю старые записи, которые ведут на GitHub...
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8) -split ('#'+'PS'+'#'))[-1]"
if errorlevel 1 (
  echo.
  echo Автоматически не вышло. Сфоткай это окно и пришли в чат.
  pause & exit /b
)

echo [2/3] Привязываю mineslay.pro и www.mineslay.pro к туннелю...
"%CF%" tunnel route dns --overwrite-dns mineslay mineslay.pro || (echo Не вышло привязать mineslay.pro. Сфоткай окно и пришли. & pause & exit /b)
"%CF%" tunnel route dns --overwrite-dns mineslay www.mineslay.pro

echo [3/3] Запускаю сайт. Через полминуты открывай https://mineslay.pro
echo.
call start-public.bat
exit /b

#PS#
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try {
  # cert.pem появился при входе в Cloudflare (tunnel login); в нём токен на этот домен — читаем его только тут, на ноуте
  $pem = Get-Content -LiteralPath "$env:USERPROFILE\.cloudflared\cert.pem" -Raw
  if ($pem -notmatch '-----BEGIN ARGO TUNNEL TOKEN-----([\s\S]+?)-----END ARGO TUNNEL TOKEN-----') { throw 'в cert.pem нет токена Cloudflare' }
  $j = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($Matches[1] -replace '\s', ''))) | ConvertFrom-Json
  $h = @{ Authorization = "Bearer $($j.apiToken)" }
  $base = "https://api.cloudflare.com/client/v4/zones/$($j.zoneID)/dns_records"
  $n = 0
  foreach ($name in 'mineslay.pro', 'www.mineslay.pro') {
    $r = Invoke-RestMethod -Uri ($base + '?per_page=100&name=' + $name) -Headers $h
    foreach ($rec in $r.result) {
      $old = ($rec.type -eq 'A' -and $rec.content -like '185.199.1*.153') -or
             ($rec.type -eq 'AAAA' -and $rec.content -like '2606:50c0:80*') -or
             ($rec.type -eq 'CNAME' -and $rec.content -like '*github.io')
      if ($old) {
        Invoke-RestMethod -Method Delete -Uri "$base/$($rec.id)" -Headers $h | Out-Null
        Write-Host "      удалил $($rec.type) $($rec.name) -> $($rec.content)"
        $n++
      }
    }
  }
  Write-Host "      старых записей удалено: $n"
  exit 0
} catch {
  Write-Host "      Ошибка: $($_.Exception.Message)"
  exit 1
}
