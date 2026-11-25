# ==========================================================
#  زينة ستور — التبديل إلى وضع التطوير (VS Code)
#  • Postgres + Redis + Mailpit تبقى داخل Docker (استهلاك صغير)
#  • المتجر (Next.js) وخادم اللحظية يعملان على جهازك مباشرة
#  • إيقاف حاويتي web + nginx لتحرير الذاكرة
# ==========================================================
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "`n=== زينة ستور — التبديل إلى وضع التطوير ===`n" -ForegroundColor Cyan

# 1) الخدمات الخلفية داخل Docker (DB + Redis + Mailpit)
Write-Host "[1/5] تشغيل خدمات الخلفية داخل Docker ..." -ForegroundColor Yellow
Push-Location (Join-Path $root "deploy")
docker compose --profile dev up -d db redis mailpit 2>&1 | Out-Null
Pop-Location

# 2) إيقاف المتجر داخل Docker (توفير RAM)
Write-Host "[2/5] إيقاف حاويتي web و nginx ..." -ForegroundColor Yellow
Push-Location (Join-Path $root "deploy")
docker compose stop web nginx 2>&1 | Out-Null
Pop-Location

# 3) ضبط متغيرات البيئة لوضع التطوير
Write-Host "[3/5] ضبط .env.local لوضع التطوير ..." -ForegroundColor Yellow
node (Join-Path $root "deploy\scripts\switch-env.mjs") dev

# 4) تشغيل خادم اللحظية (Socket.io) على المنفذ 3001
Write-Host "[4/5] تشغيل خادم اللحظية (Socket.io :3001) ..." -ForegroundColor Yellow
$realtimeLog = Join-Path $root "deploy\data\logs\realtime-dev.log"
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $realtimeLog) | Out-Null
$env:REDIS_URL = "redis://localhost:6380"
$env:REALTIME_PORT = "3001"
$env:ALLOWED_ORIGINS = "http://localhost:3000"
$realtime = Start-Process -FilePath "node" `
    -ArgumentList (Join-Path $root "deploy\realtime-server.mjs") `
    -WorkingDirectory $root `
    -RedirectStandardOutput $realtimeLog `
    -RedirectStandardError "$realtimeLog.err" `
    -WindowStyle Hidden `
    -PassThru

# 5) تشغيل المتجر (Next.js) على المنفذ 3000
Write-Host "[5/5] تشغيل المتجر (Next.js :3000) ..." -ForegroundColor Yellow
$webLog = Join-Path $root "deploy\data\logs\web-dev.log"
$web = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" `
    -WorkingDirectory $root `
    -RedirectStandardOutput $webLog `
    -RedirectStandardError "$webLog.err" `
    -WindowStyle Hidden `
    -PassThru

# حفظ الـ PIDs لإيقافها لاحقاً
$pids = @{ realtime = $realtime.Id; web = $web.Id }
$pids | ConvertTo-Json | Set-Content -Path (Join-Path $root "deploy\data\dev-pids.json") -Encoding utf8

Start-Sleep -Seconds 6
Write-Host "`n✅ جاهز للتطوير:" -ForegroundColor Green
Write-Host "   المتجر       : http://localhost:3000" -ForegroundColor Green
Write-Host "   اللحظية     : http://localhost:3001" -ForegroundColor Green
Write-Host "   Mailpit     : http://localhost:8025" -ForegroundColor Green
Write-Host "   قاعدة البيانات: localhost:5433 (داخل Docker)" -ForegroundColor Green
Write-Host "   سجل المتجر  : deploy\data\logs\web-dev.log" -ForegroundColor Gray
Write-Host "   سجل اللحظية : deploy\data\logs\realtime-dev.log" -ForegroundColor Gray
Write-Host "`n   للإيقاف: .\deploy\switch-docker.ps1`n" -ForegroundColor Gray
