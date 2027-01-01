# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC05-D'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }
$views = [ordered]@{
  code = @{ label='签到口令'; ids=@('3-02') }
  quiz = @{ label='随堂快答'; ids=@('3-07') }
  idle = @{ label='投影待机'; ids=@() }
  long = @{ label='长题展示'; ids=@() }
}
$boards = [ordered]@{
  sunny = @{ title='晴日投影'; pages=@('code','quiz'); skins=@('sunny','sunny'); note='上排为签到口令，下排为随堂快答。' }
  opal  = @{ title='光序投影'; pages=@('code','quiz'); skins=@('opal','opal'); note='上排为签到口令，下排为随堂快答。' }
  code  = @{ title='签到口令'; pages=@('code','code'); skins=@('sunny','opal'); note='上排为晴日，下排为光序。' }
  quiz  = @{ title='随堂快答'; pages=@('quiz','quiz'); skins=@('sunny','opal'); note='上排为晴日，下排为光序。' }
}
$full = @('1024×768','1280×720','1366×768','1440×900','1672×941','1920×1080','2560×1440')
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  if ($row.'主组' -ne 'PC05-D' -or $row.'示例外观' -ne '共用') { throw "原稿分组或外观不符 $id" }
  $source[$id] = @{ theme=$row.'示例外观'; kind='原稿'; title=$row.'画面'; path=$row.'评审册内路径' }
}
function Get-ReferenceLabel($page) {
  if (!$views[$page].ids.Count) { return '无独立原稿' }
  "$($views[$page].ids[0])（共用）"
}

# 主图与两张共用原稿等宽等高。额外状态也需覆盖两种外观。
$old = $index.'SHA-256'
$files = Get-ChildItem -LiteralPath (Join-Path $output 'shots') -File -Filter '*.png' | Sort-Object Name
$shots = @(foreach ($file in $files) {
  if ($file.Name -cnotmatch '^(sunny|opal)-([a-z]+(?:-[a-z]+)*)(?:-([1-9][0-9]{2,3}))?\.png$') { throw "实拍命名异常 $($file.Name)" }
  $theme=$Matches[1]; $page=$Matches[2]; $width=[int]$Matches[3]
  if (!$views.Contains($page)) { throw "未登记实拍状态 $page" }
  $view=$views[$page]
  $image = [Drawing.Image]::FromFile($file.FullName)
  try {
    if (($width -and ($image.Width -ne $width -or $width -eq 1672)) -or (!$width -and ($image.Width -ne 1672 -or $image.Height -ne 941))) {
      throw "实拍尺寸有误 $($file.Name)，实际 $($image.Width)×$($image.Height)"
    }
    $size="$($image.Width)×$($image.Height)"
    if ($size -notin $full) { throw "未登记视口 $page $size" }
  } finally { $image.Dispose() }
  $hash = (Get-FileHash -LiteralPath $file.FullName).Hash.ToLowerInvariant()
  if ($hash -in $old) { throw "请勿以原稿代替实拍 $($file.Name)" }
  if (!$view.Contains('shots')) { $view.shots = [ordered]@{} }
  if (!$view.shots.Contains($size)) { $view.shots[$size] = @{} }
  $pair=$view.shots[$size]
  if ($pair.Contains($theme)) { throw "实拍重复 $page $theme $size" }
  $pair[$theme]="shots/$($file.Name)"
  [pscustomobject]@{
    '身份'='公共投影'; '外观'=$themes[$theme]; '页面'=$page; '视口'=$size
    '参考图'=(Get-ReferenceLabel $page); '路径'=$pair[$theme]; 'SHA-256'=$hash
  }
})
foreach ($page in $views.Keys) {
  $view = $views[$page]
  $sizes = if ($view.ids.Count) { $full } else { '1672×941' }
  foreach ($expected in $sizes) {
    if (!$view.Contains('shots') -or !$view.shots.Contains($expected)) { throw "缺少实拍 $page $expected" }
  }
  foreach ($size in $view.shots.Keys) {
    if ($view.shots[$size].Count -ne 2) { throw "缺少另一外观 $page $size" }
  }
}
if ($shots.Count -ne 32) { throw "实拍数量不符，应有 32 张，实际 $($shots.Count) 张" }
if (@($shots.'SHA-256' | Sort-Object -Unique).Count -ne $shots.Count) { throw '实拍重复，请核对页面和主题' }
New-Item -ItemType Directory -Path (Join-Path $output 'original') -Force | Out-Null
foreach ($id in $ids) {
  Copy-Item -LiteralPath (Join-Path $archive $source[$id].path) -Destination (Join-Path $output "original/$id.png")
}
$shots | Export-Csv -Encoding UTF8 -LiteralPath (Join-Path $output 'captures.csv')

# 四张对照大图均以 1:1 绘制原稿和投影窗口实拍。
function Write-Label([string]$label, [int]$x, [int]$y, [int]$size, [string]$color, [switch]$Bold) {
  $weight = if ($Bold) { [Drawing.FontStyle]::Bold } else { [Drawing.FontStyle]::Regular }
  $font = [Drawing.Font]::new('Microsoft YaHei UI',$size,$weight,[Drawing.GraphicsUnit]::Pixel)
  $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($color))
  try { $g.DrawString($label,$font,$brush,[single]$x,[single]$y) }
  finally { $brush.Dispose(); $font.Dispose() }
}
function Draw-Screen([string]$file, [int]$x, [int]$y) {
  $image = [Drawing.Image]::FromFile((Join-Path $output $file))
  $edge = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#DADCE1'),1)
  try {
    if ($image.Width -ne 1672 -or $image.Height -ne 941) { throw "主图尺寸不符 $file" }
    $g.DrawRectangle($edge,$x-1,$y-1,1673,942)
    $g.DrawImageUnscaled($image,$x,$y)
  } finally { $image.Dispose(); $edge.Dispose() }
}
function Write-Comparison([string]$name,[string]$title,[string[]]$pages,[string[]]$skins,[string]$note) {
  $sheet = [Drawing.Bitmap]::new(3520,2322)
  $g = [Drawing.Graphics]::FromImage($sheet)
  try {
    $g.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
    $g.Clear([Drawing.ColorTranslator]::FromHtml('#F4F5F7'))
    $ink='#202126'; $grey='#565C6B'; $orange='#985003'; $blue='#485776'
    Write-Label $title 54 40 52 $ink -Bold
    Write-Label $note 60 120 28 $grey
    Write-Label '铃后   /   AFTERBELL' 3070 48 32 $ink -Bold
    Write-Label 'PC05-D   ·   桌面复原' 3072 110 28 $grey
    foreach ($i in 0..1) {
      $page = $pages[$i]
      $view = $views[$page]
      $id = $view.ids[0]
      $top = 195 + 1049*$i
      $ref=$source[$id]
      $theme = $skins[$i]
      $left = "$($ref.theme)$($ref.kind)    /    $id    /    $($ref.title)"
      $right = "$($themes[$theme])实拍    /    $($view.label)    /    1672 × 941"
      $tint = if ($theme -eq 'sunny') { $orange } else { $blue }
      Write-Label $left 59 $top 32 $ink -Bold
      Write-Label $right 1779 $top 32 $tint -Bold
      Draw-Screen "original/$id.png" 64 ($top+67)
      Draw-Screen $view.shots['1672×941'][$theme] 1784 ($top+67)
    }
    $path = Join-Path $output "$name.png"
    $sheet.Save($path,[Drawing.Imaging.ImageFormat]::Png)
    Write-Output $path
  } finally { $g.Dispose(); $sheet.Dispose() }
}
foreach ($name in $boards.Keys) {
  $board = $boards[$name]
  Write-Comparison $name "公共投影   /   $($board.title)" $board.pages $board.skins "左列为共用原稿，右列为独立投影窗口联网实拍。$($board.note)$(if ('code' -in $board.pages) { '口令已替换为无效示例。' })"
}
# 嵌入离线清单，直接用浏览器打开文件时也能选择额外的实拍视口。
$checks = Join-Path $PSScriptRoot 'checks.csv'
$hasChecks = Test-Path -LiteralPath $checks -PathType Leaf
if ($hasChecks) { Copy-Item -LiteralPath $checks -Destination (Join-Path $output 'checks.csv') }
$json = @{ views=$views; source=$source; boards=$boards; themes=$themes; checks=$hasChecks } | ConvertTo-Json -Depth 9 -Compress -EscapeHandling EscapeHtml
$template = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Raw -Encoding UTF8
if (!$template.Contains('<!--PC05D_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC05D_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count) boards."
