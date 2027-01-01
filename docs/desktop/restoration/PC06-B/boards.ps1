# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC06-B'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }
$views = [ordered]@{
  tasks     = @{ role='学生'; label='我的作业与近期截止'; ids=@('5-07') }
  source    = @{ role='学生'; label='课程练习与来源资料'; ids=@('5-06') }
  reading   = @{ role='学生'; label='原文与阅读简答'; ids=@('5-05') }
  choice    = @{ role='学生'; label='单选题与资料对照'; ids=@('5-08') }
  photos    = @{ role='学生'; label='简答与多图核对'; ids=@('5-09') }
  review    = @{ role='学生'; label='提交前检查'; ids=@('5-10') }
  blank     = @{ role='学生'; label='补答填空与答题卡'; ids=@('5-11') }
  start     = @{ role='学生'; label='限时练习开始前'; ids=@('5-14'); note='本页用限时练习核对考试概念稿，开答前不展示题面。' }
  timed     = @{ role='学生'; label='限时练习专注作答'; ids=@('5-15'); note='限时练习按服务端时间计时。' }
  offline   = @{ role='学生'; label='断网与本机暂存'; ids=@('5-16'); note='测试模拟断网，检查暂存状态。' }
  check     = @{ role='学生'; label='交卷检查与附件确认'; ids=@('5-17') }
  pending   = @{ role='学生'; label='交卷回执未确认'; ids=@('8-32'); note='测试模拟提交回执暂时不可用，核对查询入口与状态。' }
  receipt   = @{ role='学生'; label='已确认的交卷回执'; ids=@('5-18') }
  extend    = @{ role='学生'; label='拓展问答对照书写'; ids=@('4-15') }
  writing   = @{ role='学生'; label='拓展问答专注书写'; ids=@('4-16') }
  long      = @{ role='学生'; label='长文对照书写'; ids=@('8-12') }
  focus     = @{ role='学生'; label='专注书写'; ids=@('8-28') }
  leave     = @{ role='学生'; label='未保存退出'; ids=@('8-13') }
  local     = @{ role='学生'; label='断网保留正文'; ids=@('8-14'); note='测试模拟断网，核对长文和保存状态。' }
}
$boards = [ordered]@{
  tasks     = @{ title='我的作业与课程练习'; pages=@('tasks','source'); note='上排为作业和截止时间，下排为课程练习与资料来源。' }
  reading   = @{ title='阅读简答与讲义对照'; pages=@('reading','choice'); note='上排对照阅读原文与简答，下排对照单选题与资料。' }
  photos    = @{ title='多图作答与附件核对'; pages=@('photos','check'); note='上排为简答与图片，下排为交卷前的附件检查。' }
  review    = @{ title='提交前检查与补答'; pages=@('review','blank'); note='上排查看答题进度，下排返回填空题和答题卡。' }
  timed     = @{ title='限时练习与专注作答'; pages=@('start','timed'); note='考试概念稿仅用于核对布局和计时，实际业务为限时练习。' }
  recovery  = @{ title='断网暂存与回执未确认'; pages=@('offline','pending'); note='上排模拟断网，下排模拟交卷后暂未收到回执。' }
  receipt   = @{ title='交卷检查与确认回执'; pages=@('check','receipt'); note='上排为交卷前检查，下排为服务端确认后显示的结果。' }
  extension = @{ title='拓展问答与专注书写'; pages=@('extend','writing'); note='上排对照原题书写拓展，下排切换为单栏专注模式。' }
  long      = @{ title='长文对照与专注书写'; pages=@('long','focus'); note='上排查看长文与原文的相对空间，下排为专注书写。' }
  leave     = @{ title='未保存退出与断网保稿'; pages=@('leave','local'); note='上排检查离开前的未保存提醒，下排模拟断网，核对正文保留情况。' }
}
$full = @('1024×768','1280×720','1366×768','1440×900','1920×1080','2560×1440')
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
$included = @($boards.Values | ForEach-Object { $_.pages } | Sort-Object -Unique)
if ($views.Count -ne 19 -or $ids.Count -ne 19 -or $included.Count -ne $views.Count) { throw '原稿或页面不完整' }
foreach ($key in $included) {
  if (!$views.Contains($key)) { throw "大图页面未登记 $key" }
}
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  if ($row.'角色' -ne '学生' -or $row.'主组' -ne 'PC06-B') { throw "原稿分组不符 $id" }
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
    if ($width -eq 1440 -or ($width -and $image.Width -ne $width) -or (!$width -and ($image.Width -ne 1440 -or $image.Height -ne 900))) {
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
  $sizes = if ($page -in @('tasks','photos')) { $full } else { '1440×900' }
  foreach ($expected in $sizes) {
    if (!$view.Contains('shots') -or !$view.shots.Contains($expected)) { throw "缺少实拍 $page $expected" }
  }
  foreach ($size in $view.shots.Keys) {
    if ($view.shots[$size].Count -ne 2) { throw "缺少另一外观 $page $size" }
  }
}
if ($shots.Count -ne 58) { throw "实拍数量不符，应有 58 张，实际 $($shots.Count) 张" }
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
    Write-Label 'PC06-B   ·   桌面复原' 2608 110 28 $grey
    foreach ($i in 0..1) {
      $page = $pages[$i]
      $view = $views[$page]
      $id = $view.ids[0]
      $top = 195 + 1008*$i
      $ref=$source[$id]
      if ($name -like 'matched-*') {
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
foreach ($name in $boards.Keys) {
  $board = $boards[$name]
  Write-Comparison "matched-$name" "学生端   /   $($board.title)   /   同外观对照" $board.pages 'sunny' "左列为原稿，右列为同外观联网实拍。$($board.note)"
}
foreach ($theme in $themes.Keys) {
  $suffix = if ($theme -eq 'opal') { '-opal' } else { '' }
  foreach ($name in $boards.Keys) {
    $board = $boards[$name]
    Write-Comparison "$name$suffix" "学生端   /   $($board.title)   /   $($themes[$theme])" $board.pages $theme $board.note
  }
}
# 嵌入离线清单，直接用浏览器打开文件时也能选择额外的实拍视口。
$checks = Join-Path $PSScriptRoot 'checks.csv'
$hasChecks = Test-Path -LiteralPath $checks -PathType Leaf
if ($hasChecks) { Copy-Item -LiteralPath $checks -Destination (Join-Path $output 'checks.csv') }
$json = @{ views=$views; source=$source; boards=$boards; themes=$themes; checks=$hasChecks } | ConvertTo-Json -Depth 9 -Compress -EscapeHandling EscapeHtml
$template = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Raw -Encoding UTF8
if (!$template.Contains('<!--PC06B_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC06B_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count * ($themes.Count + 1)) boards."
