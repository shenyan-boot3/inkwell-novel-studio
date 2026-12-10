# 墨隐 Inkwell · 备份稿子
# 把 data\ 整个打包到 备份\data-时间.zip，只在本机，不进 Git。
# 由「备份数据.cmd」调用。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$data = Join-Path $root 'data'
$dest = Join-Path $root '备份'

if (-not (Test-Path $data)) {
  Write-Host '  [x] 找不到 data 目录，先启动一次墨隐再来。' -ForegroundColor Red
  exit 1
}

New-Item -ItemType Directory -Path $dest -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$zip = Join-Path $dest "data-$stamp.zip"

# 先写一份「当前进度」小抄，方便日后翻备份时一眼认出是哪一版
$bookFile = Get-ChildItem (Join-Path $data 'projects') -Recurse -Filter project.json -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
$lines = @("备份时间：$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')")
if ($bookFile) {
  try {
    $m = Get-Content $bookFile.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
    $words = ($m.chapters | Measure-Object -Property words -Sum).Sum
    $lines += "当前书：$($m.title)"
    $lines += "章节：$($m.chapters.Count) 章，$words 字"
    $lines += "记忆条目：$($m.memory.Count) 条"
  } catch {
    $lines += '（project.json 读不出来，原样打包）'
  }
}
$lines | Set-Content -Path (Join-Path $dest '最后一次备份.txt') -Encoding UTF8

Compress-Archive -Path (Join-Path $data '*') -DestinationPath $zip -CompressionLevel Optimal -Force

# 只留最近 20 份，老的自动清掉
Get-ChildItem $dest -Filter 'data-*.zip' | Sort-Object LastWriteTime -Descending | Select-Object -Skip 20 |
  ForEach-Object { Remove-Item $_.FullName -Force }

$size = [math]::Round((Get-Item $zip).Length / 1KB, 1)
Write-Host ''
Write-Host '  备份好了' -ForegroundColor Green
Write-Host "  $zip  ($size KB)"
Write-Host ''
Write-Host '  恢复：退出墨隐，把这个 zip 解回 data\ 覆盖即可。' -ForegroundColor DarkGray
Write-Host '  备份目录不进 Git，只在你本机。' -ForegroundColor DarkGray
Write-Host ''
