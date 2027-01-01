# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC07-A'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }
$views = [ordered]@{
  archive = @{role='学生';label='往期小结';ids=@('6-01')}
  summary = @{role='学生';label='课堂要点与课件';ids=@('6-02')}
  answers = @{role='学生';label='我的快答与答疑';ids=@('6-03')}
  chinese = @{role='学生';label='大学语文小结';ids=@('6-04')}
  journal = @{role='教师';label='教学手记';ids=@('6-10')}
  recap   = @{role='教师';label='本讲复盘与节奏';ids=@('6-11');note='教学内容、同频和疑问使用本课次实际记录。'}
  rounds  = @{role='教师';label='快问与学生原文';ids=@('6-12')}
  points  = @{role='教师';label='互动与加分';ids=@('6-13')}
  doubts  = @{role='教师';label='疑问与巩固';ids=@('6-14')}
  loading = @{role='学生';label='读取小结';ids=@('8-08');note='测试中暂缓网络响应以核对加载状态。'}
  failure = @{role='学生';label='读取失败与重试';ids=@('8-09');note='在浏览器模拟读取失败，随后恢复请求。'}
  empty   = @{role='学生';label='空记录';ids=@()}
  pace    = @{role='教师';label='无节奏反馈';ids=@('8-20');note='同轮课堂互动专项实拍。'}
  retry   = @{role='教师';label='归档失败与重试';ids=@('8-33');note='课堂专项模拟保存失败并核对正文保留。'}
  review  = @{role='教师';label='复盘草稿复核';ids=@('8-34')}
  conflict = @{role='教师';label='保存时已有更新';ids=@();note='另一会话更新复盘后原窗口保留草稿。'}
}
$boards = [ordered]@{
  student = @{title='往期小结与本讲要点';pages=@('archive','summary');note='上排为学生入口，下排核对课堂要点、资料与练习。'}
  subjects = @{title='我的快答与大学语文';pages=@('answers','chinese');note='同一套小结布局中核对不同课程、问答和课件。'}
  teacher = @{title='教学手记与单讲复盘';pages=@('journal','recap');note='进度、出勤、课堂节奏按本讲实际数据展示。'}
  records = @{title='快问原文与互动加分';pages=@('rounds','points');note='按轮次核对学生快答，按实际记录核算互动分数。'}
  doubts = @{title='课堂疑问与节奏反馈';pages=@('doubts','pace');note='上排为单讲疑问，下排核对原课堂暂无反馈时的显示。'}
  network = @{title='加载与读取失败';pages=@('loading','failure');note='在浏览器暂缓响应、模拟网络失败并重试。'}
  save = @{title='复盘归档与草稿复核';pages=@('retry','review');note='复用本轮原课堂实拍，归档失败保留正文和原课次。'}
  states = @{title='空记录与版本冲突';pages=@('empty','conflict');note='两页没有单独原稿。左列和右列均为联网实拍。'}
}
$full = @('1024×768','1280×720','1366×768','1440×900','1920×1080','2560×1440')
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
$included = @($boards.Values | ForEach-Object { $_.pages } | Sort-Object -Unique)
if ($views.Count -ne 16 -or $ids.Count -ne 14 -or $boards.Count -ne 8 -or $included.Count -ne $views.Count) { throw '原稿或页面不完整' }
foreach ($key in $included) {
  if (!$views.Contains($key)) { throw "大图页面未登记 $key" }
}
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  if ($row.'主组' -ne 'PC07-A' -and $id -notin @('8-20','8-33','8-34')) {throw "原稿分组错误 $id"}
  $source[$id] = @{
    theme = $row.'示例外观'
    kind = '原稿'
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
# 同轮课堂归档与反馈专项的实拍，单独存放以免覆盖已确认的旧稿。
foreach ($theme in $themes.Keys) {
  foreach ($mode in 'review','conflict','retry','pace') {
    $pic = if ($mode -eq 'pace') { "interactions-regression/$theme-empty.png" } else { "recap-regression/$theme-$mode.png" }
    Copy-Item -LiteralPath (Join-Path $output $pic) -Destination (Join-Path $output "shots/$theme-$mode.png")
  }
}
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
  $sizes = if ($page -in @('archive','recap')) { $full } else { '1440×900' }
  foreach ($expected in $sizes) {
    if (!$view.Contains('shots') -or !$view.shots.Contains($expected)) { throw "缺少实拍 $page $expected" }
  }
  foreach ($size in $view.shots.Keys) {
    if ($view.shots[$size].Count -ne 2) { throw "缺少另一外观 $page $size" }
  }
}
if ($shots.Count -ne 52) { throw "实拍数量不符，应有 52 张，实际 $($shots.Count) 张" }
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
    Write-Label 'PC07-A   ·   桌面复原' 2608 110 28 $grey
    foreach ($i in 0..1) {
      $page=$pages[$i]
      $view=$views[$page]
      $top=195+1008*$i
      $match=$name -like 'matched-*'
      if ($view.ids.Count) {
        $id=$view.ids[0]
        $ref=$source[$id]
        if ($match) { $theme=$themes.Keys | Where-Object { $themes[$_] -eq $ref.theme } | Select-Object -First 1 }
        if (!$theme) { throw "未识别原稿外观 $id" }
        $cross = if ($ref.theme -ne $themes[$theme]) { '    ·    跨外观参考' } else { '' }
        $left="$($ref.theme)原稿    /    $id    /    $($ref.title)$cross"
        $leftFile="original/$id.png"
      } else {
        if ($match) { $theme='opal' }
        $other=if ($theme -eq 'sunny') { 'opal' } else { 'sunny' }
        $left="$($themes[$other])实拍    /    $($view.label)    /    无独立原稿"
        $leftFile=$view.shots['1440×900'][$other]
      }
      $right = "$($themes[$theme])实拍    /    $($view.label)    /    1440 × 900"
      $tint = if ($theme -eq 'sunny') { $orange } else { $blue }
      Write-Label $left 59 $top 32 $ink -Bold
      Write-Label $right 1547 $top 32 $tint -Bold
      Draw-Screen $leftFile 64 ($top+67)
      Draw-Screen $view.shots['1440×900'][$theme] 1552 ($top+67)
    }
    $path = Join-Path $output "$name.png"
    $sheet.Save($path,[Drawing.Imaging.ImageFormat]::Png)
    Write-Output $path
  } finally { $g.Dispose(); $sheet.Dispose() }
}
foreach ($name in $boards.Keys) {
  $board = $boards[$name]
  $mode = if ($name -eq 'states') { '双主题实拍' } else { '原稿与实拍' }
  $intro = if ($name -in @('states')) { '' } else { '左列原稿，右列联网实拍。' }
  Write-Comparison "matched-$name" "师生端   /   $($board.title)   /   $mode" $board 'sunny' "$intro$($board.note)"
}
foreach ($theme in $themes.Keys) {
  $suffix = if ($theme -eq 'opal') { '-opal' } else { '' }
  foreach ($name in $boards.Keys) {
    $board = $boards[$name]
    Write-Comparison "$name$suffix" "师生端   /   $($board.title)   /   $($themes[$theme])" $board $theme $board.note
  }
}
# 嵌入离线清单，直接用浏览器打开文件时也能选择额外的实拍视口。
$checks = Join-Path $PSScriptRoot 'checks.csv'
$hasChecks = Test-Path -LiteralPath $checks -PathType Leaf
if ($hasChecks) { Copy-Item -LiteralPath $checks -Destination (Join-Path $output 'checks.csv') }
$json = @{ views=$views; source=$source; boards=$boards; themes=$themes; checks=$hasChecks } | ConvertTo-Json -Depth 9 -Compress -EscapeHandling EscapeHtml
$template = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Raw -Encoding UTF8
if (!$template.Contains('<!--PC07A_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC07A_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count * ($themes.Count + 1)) boards."
