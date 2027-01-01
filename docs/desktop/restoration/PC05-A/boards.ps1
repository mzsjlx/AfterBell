# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC05-A'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }
$views = [ordered]@{
  teacher  = @{ role='教师'; label='课堂口令与出勤名单'; ids=@('3-01') }
  student  = @{ role='学生'; label='输入签到口令'; ids=@('3-03') }
  error    = @{ role='学生'; label='口令有误'; ids=@('8-18') }
  pending  = @{ role='学生'; label='补签等待确认'; ids=@('8-19'); note='申请待审批时不计入已到人数。' }
  approval = @{ role='教师'; label='审批补签申请'; ids=@() }
  closed   = @{ role='教师'; label='签到已关闭'; ids=@() }
  present  = @{ role='学生'; label='签到成功'; ids=@() }
  rejected = @{ role='学生'; label='补签未通过'; ids=@() }
}
$boards = [ordered]@{
  attendance = @{ title='课堂签到 · 教师与学生'; pages=@('teacher','student'); note='左列上排为晴日原稿，下排为光序原稿。右列来自联网测试学校。教师实拍口令已替换为无效示例，学生未填入有效口令。' }
  recovery   = @{ title='口令有误与申请补签'; pages=@('error','pending'); note='左列为晴日原稿。右列为学生联网实拍，上排使用无效口令，下排为补签等待确认，尚未计入已到人数。' }
}
$full = @('1024×768','1280×720','1366×768','1440×900','1920×1080','2560×1440')
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  if ($row.'主组' -ne 'PC05-A') { throw "原稿分组不符 $id" }
  $source[$id] = @{ theme=$row.'示例外观'; kind='原稿'; title=$row.'画面'; path=$row.'评审册内路径' }
}
function Get-ReferenceLabel($page,$theme) {
  if (!$views[$page].ids.Count) { return '无独立原稿' }
  $labels = foreach ($id in $views[$page].ids) {
    $ref = $source[$id]
    $notes = @()
    if ($ref.theme -and $themes[$theme] -ne $ref.theme) { $notes += '跨外观参考' }
    if ($notes.Count) { "$id（$($notes -join '、')）" } else { $id }
  }
  $labels -join '、'
}

# 不带宽度后缀的主图必须为 1440×900。额外状态和其他视口也要求有同尺寸的两种外观。
$old = $index.'SHA-256'
$files = Get-ChildItem -LiteralPath (Join-Path $output 'shots') -File -Filter '*.png' | Sort-Object Name
$shots = @(foreach ($file in $files) {
  if ($file.Name -cnotmatch '^(sunny|opal)-([a-z]+(?:-[a-z]+)*)(?:-([1-9][0-9]{2,3}))?\.png$') { throw "实拍命名异常 $($file.Name)" }
  $theme=$Matches[1]; $page=$Matches[2]; $width=[int]$Matches[3]
  if (!$views.Contains($page)) { throw "未登记实拍状态 $page" }
  $view=$views[$page]
  $image = [Drawing.Image]::FromFile($file.FullName)
  try {
    if (($width -and $image.Width -ne $width) -or (!$width -and ($image.Width -ne 1440 -or $image.Height -ne 900))) {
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
    '身份'="$($view.role)端"; '外观'=$themes[$theme]; '页面'=$page; '视口'=$size
    '参考图'=(Get-ReferenceLabel $page $theme); '路径'=$pair[$theme]; 'SHA-256'=$hash
  }
})
foreach ($page in $views.Keys) {
  $view = $views[$page]
  $sizes = if ($page -in @('teacher','student')) { $full } else { '1440×900' }
  foreach ($expected in $sizes) {
    if (!$view.Contains('shots') -or !$view.shots.Contains($expected)) { throw "缺少实拍 $page $expected" }
  }
  foreach ($size in $view.shots.Keys) {
    if ($view.shots[$size].Count -ne 2) { throw "缺少另一外观 $page $size" }
  }
}
if (@($shots.'SHA-256' | Sort-Object -Unique).Count -ne $shots.Count) { throw '实拍重复，请核对页面和主题' }
New-Item -ItemType Directory -Path (Join-Path $output 'original') -Force | Out-Null
foreach ($id in $ids) {
  Copy-Item -LiteralPath (Join-Path $archive $source[$id].path) -Destination (Join-Path $output "original/$id.png")
}
$shots | Export-Csv -Encoding UTF8 -LiteralPath (Join-Path $output 'captures.csv')

# 每列留出完整的 1440×900 视口。原稿等比缩放，实拍原尺寸嵌入。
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
    $scale = [Math]::Min(1440/$image.Width,900/$image.Height)
    $w = [int][Math]::Round($image.Width*$scale)
    $h = [int][Math]::Round($image.Height*$scale)
    $g.DrawRectangle($edge,$x-1,$y-1,$w+1,$h+1)
    if ($scale -eq 1) { $g.DrawImageUnscaled($image,$x,$y) }
    else { $g.DrawImage($image,$x,$y,$w,$h) }
  } finally { $image.Dispose(); $edge.Dispose() }
}
function Write-Comparison([string]$name,[string]$title,[string[]]$pages,[string]$theme,[string]$note) {
  $sheet = [Drawing.Bitmap]::new(3056,2240)
  $g = [Drawing.Graphics]::FromImage($sheet)
  try {
    $g.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
    $g.Clear([Drawing.ColorTranslator]::FromHtml('#F4F5F7'))
    $ink='#202126'; $grey='#565C6B'; $orange='#985003'; $blue='#485776'
    Write-Label $title 54 40 52 $ink -Bold
    Write-Label $note 60 120 28 $grey
    Write-Label '铃后   /   AFTERBELL' 2606 48 32 $ink -Bold
    Write-Label 'PC05-A   ·   桌面复原' 2608 110 28 $grey
    foreach ($i in 0..1) {
      $page = $pages[$i]
      $view = $views[$page]
      $id = $view.ids[0]
      $top = 195 + 1008*$i
      $ref=$source[$id]
      if ($name -eq 'matched') {
        $theme = $themes.Keys | Where-Object { $themes[$_] -eq $ref.theme } | Select-Object -First 1
        if (!$theme) { throw "未识别原稿外观 $id" }
      }
      $cross = if ($ref.theme -ne $themes[$theme]) { '    ·    跨外观参考' } else { '' }
      $left = "$($ref.theme)$($ref.kind)    /    $id    /    $($ref.title)$cross"
      $right = "$($themes[$theme])实拍    /    $($view.label)    /    1440 × 900"
      $tint = if ($theme -eq 'sunny') { $orange } else { $blue }
      Write-Label $left 59 $top 32 $ink -Bold
      Write-Label $right 1547 $top 32 $tint -Bold
      Draw-Screen "original/$id.png" 64 ($top+67)
      Draw-Screen $view.shots['1440×900'][$theme] 1552 ($top+67)
    }
    $path = Join-Path $output "$name.png"
    $sheet.Save($path,[Drawing.Imaging.ImageFormat]::Png)
    Write-Output $path
  } finally { $g.Dispose(); $sheet.Dispose() }
}
foreach ($theme in $themes.Keys) {
  $suffix = if ($theme -eq 'opal') { '-opal' } else { '' }
  foreach ($name in $boards.Keys) {
    $board = $boards[$name]
    Write-Comparison "$name$suffix" "$($board.title)   /   $($themes[$theme])" $board.pages $theme $board.note
  }
}
Write-Comparison 'matched' '课堂签到   /   教师晴日与学生光序' $boards.attendance.pages 'sunny' '左列为定稿，右列为同一外观的联网实拍。两端取自签到前后的不同时间，人数按实显示。口令已换为无效示例。'
# 嵌入离线清单，直接用浏览器打开文件时也能选择额外的实拍视口。
$checks = Join-Path $PSScriptRoot 'checks.csv'
$hasChecks = Test-Path -LiteralPath $checks -PathType Leaf
if ($hasChecks) { Copy-Item -LiteralPath $checks -Destination (Join-Path $output 'checks.csv') }
$json = @{ views=$views; source=$source; boards=$boards; themes=$themes; checks=$hasChecks } | ConvertTo-Json -Depth 9 -Compress -EscapeHandling EscapeHtml
$template = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Raw -Encoding UTF8
if (!$template.Contains('<!--PC05A_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC05A_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count * $themes.Count + 1) boards."
