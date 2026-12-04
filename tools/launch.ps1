# 墨隐 Inkwell · 启动器
# 由「启动墨隐.cmd」或桌面快捷方式调用。关闭窗口即停止服务。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$port = if ($env:INKWELL_PORT) { [int]$env:INKWELL_PORT } else { 8788 }
$url = "http://127.0.0.1:$port"

function Write-Banner {
  Write-Host ''
  Write-Host '  ============================================================' -ForegroundColor DarkYellow
  Write-Host '      墨 隐   I N K W E L L   ·   AI 小说工坊' -ForegroundColor Yellow
  Write-Host '  ============================================================' -ForegroundColor DarkYellow
  Write-Host ''
}

function Test-Running {
  try {
    $r = Invoke-WebRequest "$url/api/health" -TimeoutSec 2 -UseBasicParsing -ErrorAction Stop
    return ($r.StatusCode -eq 200)
  } catch {
    return $false
  }
}

function Open-Browser {
  if ($env:INKWELL_NO_OPEN -eq '1') { return }
  Start-Process $url
}

Write-Banner

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host '  [x] 没找到 Node.js。请先安装 Node 20 或更高版本：' -ForegroundColor Red
  Write-Host '      https://nodejs.org' -ForegroundColor DarkGray
  Write-Host ''
  Read-Host '按回车关闭'
  exit 1
}

if (Test-Running) {
  Write-Host '  服务已经在运行，直接打开浏览器。' -ForegroundColor Green
  Open-Browser
  Write-Host ''
  Write-Host '  要停止服务，双击「停止墨隐.cmd」。' -ForegroundColor DarkGray
  Start-Sleep -Seconds 3
  exit 0
}

if (-not (Test-Path (Join-Path $root 'node_modules'))) {
  Write-Host '  [1/3] 首次运行，正在安装依赖（1-2 分钟）...' -ForegroundColor Cyan
  & npm install --no-fund --no-audit
  if ($LASTEXITCODE -ne 0) {
    Write-Host '  [x] 依赖安装失败，检查网络或换 npm 镜像后重试。' -ForegroundColor Red
    Read-Host '按回车关闭'
    exit 1
  }
}

if (-not (Test-Path (Join-Path $root 'dist\index.html'))) {
  Write-Host '  [2/3] 正在构建界面...' -ForegroundColor Cyan
  & npm run build
  if ($LASTEXITCODE -ne 0) {
    Write-Host '  [x] 构建失败。' -ForegroundColor Red
    Read-Host '按回车关闭'
    exit 1
  }
}

Write-Host "  [3/3] 启动服务  $url" -ForegroundColor Cyan
Write-Host ''
Write-Host '  关闭本窗口即停止服务；也可以双击「停止墨隐.cmd」。' -ForegroundColor DarkGray
Write-Host '  ------------------------------------------------------------' -ForegroundColor DarkGray
Write-Host ''

Open-Browser
& npm start