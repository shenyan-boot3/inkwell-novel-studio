# 墨隐 Inkwell · 停止服务
$port = if ($env:INKWELL_PORT) { [int]$env:INKWELL_PORT } else { 8788 }

$conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if (-not $conns) {
  Write-Host ''
  Write-Host "  没有在运行的服务（端口 $port 空闲）。" -ForegroundColor DarkGray
  Write-Host ''
  Start-Sleep -Seconds 2
  exit 0
}

foreach ($c in $conns) {
  $proc = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
  if ($proc) {
    Write-Host "  结束进程 $($proc.ProcessName) (PID $($c.OwningProcess))" -ForegroundColor Cyan
    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
  }
}

Write-Host ''
Write-Host "  墨隐已停止（端口 $port 已释放）。" -ForegroundColor Green
Write-Host ''
Start-Sleep -Seconds 2
