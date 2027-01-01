# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC06-C'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }
$views = [ordered]@{
  inbox     = @{ role='教师'; label='作业批阅总览'; ids=@('4-01') }
  roster    = @{ role='教师'; label='提交名单与答卷预览'; ids=@('4-02','L-04') }
  objective = @{ role='教师'; label='选择与填空对照'; ids=@('4-03') }
  photo     = @{ role='教师'; label='放大手写附件'; ids=@('4-04') }
  marks     = @{ role='教师'; label='改分、评语与连续批阅'; ids=@('4-05','L-05') }
  batch     = @{ role='教师'; label='批量采纳确认'; ids=@('4-10'); note='本轮采用客观初核，采纳后仍需单独发布。' }
  scope     = @{ role='教师'; label='核对批量采纳范围'; ids=@('8-27'); note='本轮采用客观初核，采纳后仍需单独发布。' }
  remind    = @{ role='教师'; label='未交名单与提醒'; ids=@('4-11') }
  source    = @{ role='教师'; label='原题与选做拓展'; ids=@('4-12') }
  writing   = @{ role='教师'; label='长文批阅与教师评语'; ids=@('4-13') }
  large     = @{ role='教师'; label='大班与长标题（模拟）'; ids=@('8-10'); note='浏览器模拟大班与长标题，核对分页和布局。' }
  empty     = @{ role='教师'; label='零份提交'; ids=@('8-11') }
  stale     = @{ role='教师'; label='批阅中收到新版答卷'; ids=@('8-21') }
}
$boards = [ordered]@{
  inbox   = @{ title='批阅总览与提交名单'; pages=@('inbox','roster'); note='上排按任务查看进度，下排核对名单与所选答卷。' }
  marks   = @{ title='客观题对照与连续批阅'; pages=@('objective','marks'); note='上排核对选择与填空，下排查看改分、评语和下一份入口。' }
  photo   = @{ title='手写附件与答卷更新'; pages=@('photo','stale'); note='上排放大手写图片，下排核对收到新版后的提示与旧稿保护。' }
  batch   = @{ title='批量采纳与范围核对'; pages=@('batch','scope'); note='右列采用客观初核。采纳与发布分开操作。' }
  roster  = @{ title='已交与未交名单'; pages=@('roster','remind'); note='上排预览已交答卷，下排核对未交名单和提醒范围。' }
  reading = @{ title='阅读原题与长文批阅'; pages=@('source','writing'); note='上排对照原文与选做拓展，下排对照学生作答和教师评语。' }
  classes = @{ title='大班与零份提交'; pages=@('large','empty'); note='上排用浏览器模拟大班和长标题，下排查看尚无答卷的任务。' }
  legacy  = @{ title='早期名单与答卷结构'; pages=@('roster','marks'); refs=@('L-04','L-05'); note='左列为早期结构参考。请以 4-02、4-05 核对定稿外观。' }
}
$full = @('1024×768','1280×720','1366×768','1440×900','1920×1080','2560×1440')
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
$included = @($boards.Values | ForEach-Object { $_.pages } | Sort-Object -Unique)
if ($views.Count -ne 13 -or $ids.Count -ne 15 -or $boards.Count -ne 8 -or $included.Count -ne $views.Count) { throw '原稿或页面不完整' }
foreach ($key in $included) {
  if (!$views.Contains($key)) { throw "大图页面未登记 $key" }
}
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  if ($row.'角色' -ne '教师' -or $row.'主组' -ne 'PC06-C') { throw "原稿分组不符 $id" }
  # L-04、L-05 在索引中只注明「按原图」，不能当成已定稿的光序画面。
  $early = $id -in @('L-04','L-05')
  $source[$id] = @{
    theme = if ($early) { '' } else { $row.'示例外观' }
    kind = if ($early) { '早期结构参考' } else { '原稿' }
    title = $row.'画面'
    path = $row.'评审册内路径'
  }
}
function Get-ReferenceLabel($page,$theme) {
  if (!$views[$page].ids.Count) { return '无独立原稿' }
  $labels = foreach ($id in $views[$page].ids) {
    $ref = $source[$id]
    $notes = @()
    if (!$ref.theme) { $notes += $ref.kind }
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
  $sizes = if ($page -in @('roster','marks')) { $full } else { '1440×900' }
  foreach ($expected in $sizes) {
    if (!$view.Contains('shots') -or !$view.shots.Contains($expected)) { throw "缺少实拍 $page $expected" }
  }
  foreach ($size in $view.shots.Keys) {
    if ($view.shots[$size].Count -ne 2) { throw "缺少另一外观 $page $size" }
  }
}
if ($shots.Count -ne 46) { throw "实拍数量不符，应有 46 张，实际 $($shots.Count) 张" }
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
function Write-Comparison([string]$name,[string]$title,$board,[string]$theme,[string]$note) {
  $pages = $board.pages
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
    Write-Label 'PC06-C   ·   桌面复原' 2608 110 28 $grey
    $legacy = $board.Contains('refs')
    foreach ($i in 0..1) {
      $page = $pages[$i]
      $view = $views[$page]
      $id = if ($legacy) { $board.refs[$i] } else { $view.ids[0] }
      if ($id -notin $view.ids) { throw "参考图不匹配 $id $page" }
      $top = 195 + 1008*$i
      $ref=$source[$id]
      if ($name -like 'matched-*') {
        $theme = if ($legacy) { 'opal' } else {
          $themes.Keys | Where-Object { $themes[$_] -eq $ref.theme } | Select-Object -First 1
        }
        if (!$theme) { throw "未识别原稿外观 $id" }
      }
      $cross = if ($ref.theme -and $ref.theme -ne $themes[$theme]) { '    ·    跨外观参考' } else { '' }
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
  $mode = if ($board.Contains('refs')) { '光序实拍' } else { '同外观对照' }
  $intro = if ($board.Contains('refs')) { '' } else { '左列为原稿，右列为同外观联网实拍。' }
  Write-Comparison "matched-$name" "教师端   /   $($board.title)   /   $mode" $board 'sunny' "$intro$($board.note)"
}
foreach ($theme in $themes.Keys) {
  $suffix = if ($theme -eq 'opal') { '-opal' } else { '' }
  foreach ($name in $boards.Keys) {
    $board = $boards[$name]
    Write-Comparison "$name$suffix" "教师端   /   $($board.title)   /   $($themes[$theme])" $board $theme $board.note
  }
}
# 嵌入离线清单，直接用浏览器打开文件时也能选择额外的实拍视口。
$checks = Join-Path $PSScriptRoot 'checks.csv'
$hasChecks = Test-Path -LiteralPath $checks -PathType Leaf
if ($hasChecks) { Copy-Item -LiteralPath $checks -Destination (Join-Path $output 'checks.csv') }
$json = @{ views=$views; source=$source; boards=$boards; themes=$themes; checks=$hasChecks } | ConvertTo-Json -Depth 9 -Compress -EscapeHandling EscapeHtml
$template = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Raw -Encoding UTF8
if (!$template.Contains('<!--PC06C_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC06C_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count * ($themes.Count + 1)) boards."
