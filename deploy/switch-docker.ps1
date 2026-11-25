# ==========================================================
#  زينة ستور — التبديل إلى وضع الإنتاج المحلي (Docker)
#  • إيقاف عمليات التطوير على جهازك
#  • بناء وتشغيل الحاويات كاملة (web + nginx + db + redis + realtime)
#  • المتجر على http://localhost:8080
# ==========================================================
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "`n=== زينة ستور — التبديل إلى وضع Docker (الإنتاج المحلي) ===`n" -ForegroundColor Cyan

# 1) إيقاف عمليات التطوير (حسب PID المخزّن)
Write-Host "[1/4] إيقاف عمليات التطوير المحلية ..." -ForegroundColor Yellow
$pidFile = Join-Path $root "deploy\data\dev-pids.json"
if (Test-Path $pidFile) {
    try {
        $pids = Get-Content $pidFile -Raw | ConvertFrom-Json
        foreach ($key in @("web", "realtime")) {
            $procId = $pids.$key
            if ($procId) {
                Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
                Write-Host "   تم إيقاف $key (PID $procId)" -ForegroundColor DarkGray
            }
        }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    } catch {
        Write-Host "   (تعذّر قراءة ملف PIDs — تجاهل)" -ForegroundColor DarkGray
    }
}

# 2) ضبط متغيرات البيئة
Write-Host "[2/4] ضبط .env.local لوضع Docker ..." -ForegroundColor Yellow
node (Join-Path $root "deploy\scripts\switch-env.mjs") docker

# 3) بناء وتشغيل الحاويات كاملة
Write-Host "[3/4] بناء وتشغيل الحاويات (قد تستغرق دقائق) ..." -ForegroundColor Yellow
Push-Location (Join-Path $root "deploy")
$env:COMPOSE_PROFILES = "dev"
docker compose up -d --build 2>&1 | Select-Object -Last 8
Pop-Location

# 4) الحالة النهائية
Start-Sleep -Seconds 10
Write-Host "[4/4] فحص الحالة ..." -ForegroundColor Yellow
Push-Location (Join-Path $root "deploy")
docker compose ps --format "table {{.Name}}`t{{.Status}}"
Pop-Location

Write-Host "`n✅ جاهز (وضع Docker):" -ForegroundColor Green
Write-Host "   المتجر   : http://localhost:8080" -ForegroundColor Green
Write-Host "   Mailpit : http://localhost:8025" -ForegroundColor Green
Write-Host "   الأدمن  : http://localhost:8080/?view=dashboard" -ForegroundColor Green
Write-Host "`n   للتطوير في VS Code: .\deploy\switch-dev.ps1`n" -ForegroundColor Gray
