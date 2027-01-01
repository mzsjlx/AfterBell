# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC07-B'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }
$views = [ordered]@{
  learning = @{role='学生';label='我的学情';ids=@('6-05')}
  score = @{role='学生';label='平时分构成';ids=@('6-06')}
  mastery = @{role='学生';label='章节掌握与专项练习';ids=@('6-07')}
  records = @{role='学生';label='学习档案与表现记录';ids=@('6-08')}
  unpublished = @{role='学生';label='暂无平时分';ids=@('6-09')}
  practice = @{role='学生';label='错题与拓展';ids=@('5-13');note='左侧 5-13 为关联的错题回看，右侧为本组进入错题与拓展的列表。'}
  analysis = @{role='教师';label='班级数据与章节掌握';ids=@('6-15')}
  attention = @{role='教师';label='重点关注与个人分析';ids=@('6-16')}
  questions = @{role='教师';label='跨课次高频提问';ids=@('6-17')}
  topic = @{role='教师';label='按知识点查看学生与错题';ids=@('6-21');note='按原稿中的教师操作归入班级分析。'}
  ledger = @{role='教师';label='平时分台账';ids=@('6-18')}
  individual = @{role='教师';label='个人平时分与近期表现';ids=@('6-19')}
  export = @{role='教师';label='导出筛选确认';ids=@('6-20')}
  large = @{role='教师';label='180 人台账';ids=@('8-29')}
  single = @{role='教师';label='仅一人匹配';ids=@('8-22')}
  none = @{role='教师';label='无人匹配';ids=@('8-23')}
  rules = @{role='教师';label='评分权重与规则试算';ids=@('7-29');note='7-29 是设置页关联原图，本组保留班级权重和试算确认。'}
  preferences = @{role='教师';label='助教偏好';ids=@('8-31');note='仅核对本组评分规则与助教偏好入口。设置导航另归 PC07-F。'}
  editor = @{role='教师';label='分项录入与试算';ids=@()}
  correction = @{role='教师';label='已发布成绩更正';ids=@()}
}
$boards = [ordered]@{
  student = @{title='我的学情与平时分构成';pages=@('learning','score');note='核对课程、权重和各项对综合成绩的贡献。'}
  chapters = @{title='章节掌握与表现记录';pages=@('mastery','records');note='按本人可见的课堂表现、作业成绩和题目记录展示。'}
  practice = @{title='暂无成绩与课后练习';pages=@('unpublished','practice');note='上排核对未发布状态，下排左侧为错题详情，右侧为进入该详情的列表。'}
  analysis = @{title='班级数据与重点关注';pages=@('analysis','attention');note='班级分析、章节得分和成员信息取自本次测试学校。'}
  questions = @{title='高频提问与知识点错题';pages=@('questions','topic');note='上排从同问追溯课堂，下排按失分题查看学生。'}
  teacher = @{title='班级台账与个人平时分';pages=@('ledger','individual');note='分项权重与互动加分按实际规则核算。'}
  export = @{title='导出确认与大班台账';pages=@('export','large');note='核对全量导出范围与大班名单分页。'}
  filter = @{title='单人匹配与空结果';pages=@('single','none');note='按学号、姓名和其他范围筛选。'}
  rules = @{title='评分权重与助教偏好';pages=@('rules','preferences');note='参考设置定稿，当前仅核对课内计分规则与助教偏好。'}
  states = @{title='个人录入与成绩更正';pages=@('editor','correction');note='这两项无独立原稿。左、右列均为联网实拍。'}
}
$full = @('1024×768','1280×720','1366×768','1440×900','1920×1080','2560×1440')
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
$included = @($boards.Values | ForEach-Object { $_.pages } | Sort-Object -Unique)
if ($views.Count -ne 20 -or $ids.Count -ne 18 -or $boards.Count -ne 10 -or $included.Count -ne $views.Count) { throw '原稿或页面不完整' }
foreach ($key in $included) {
  if (!$views.Contains($key)) { throw "大图页面未登记 $key" }
}
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  if ($row.'主组' -ne 'PC07-B' -and $id -notin @('5-13','7-29','8-31')) {throw "原稿分组错误 $id"}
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
  $sizes = if ($page -in @('learning','ledger')) { $full } else { '1440×900' }
  foreach ($expected in $sizes) {
    if (!$view.Contains('shots') -or !$view.shots.Contains($expected)) { throw "缺少实拍 $page $expected" }
  }
  foreach ($size in $view.shots.Keys) {
    if ($view.shots[$size].Count -ne 2) { throw "缺少另一外观 $page $size" }
  }
}
if ($shots.Count -ne 60) { throw "实拍数量不符，应有 60 张，实际 $($shots.Count) 张" }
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
    Write-Label 'PC07-B   ·   桌面复原' 2608 110 28 $grey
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
if (!$template.Contains('<!--PC07B_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC07B_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count * ($themes.Count + 1)) boards."
