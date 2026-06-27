# Denmushi — запуск всех сервисов одной командой
# Использование: .\scripts\dev.ps1
# Требуется: Docker (docker compose up -d), Go, Node.js

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "Denmushi dev — запуск gateway, auth, messaging, web..." -ForegroundColor Cyan
Write-Host "Docker должен быть запущен: docker compose up -d" -ForegroundColor Yellow
Write-Host "Остановка: нажмите Ctrl+C один раз и подождите" -ForegroundColor Gray
Write-Host ""

if (-not (Test-Path "$Root\node_modules\concurrently")) {
    Write-Host "Установка concurrently..." -ForegroundColor Yellow
    npm install
}

# npx напрямую — меньше проблем с Ctrl+C на Windows
npx concurrently -k -r -n gateway,auth,messaging,web -c blue,green,yellow,magenta `
  "go run ./services/gateway/cmd/gateway" `
  "go run ./services/auth/cmd/auth" `
  "go run ./services/messaging/cmd/messaging" `
  "npm run dev --prefix apps/web"
