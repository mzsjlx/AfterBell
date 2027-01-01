# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC07-E'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }
$views = [ordered]@{
  'student-home' = @{role='学生';label='小铃与最近对话';ids=@('7-01')}
  'teacher-home' = @{role='教师';label='小铃教学助理';ids=@('7-04')}
  'student-wrong' = @{role='学生';label='错题讲解';ids=@('7-02');note='原题、作答和讲解来自测试课程，题型和示例题可能不同。'}
  'student-reading' = @{role='学生';label='阅读讨论';ids=@('7-03');note='并排核对获准阅读的资料与小铃回答。'}
  'student-history' = @{role='学生';label='最近对话';ids=@('7-62')}
  'teacher-history' = @{role='教师';label='最近对话';ids=@('7-64')}
  'student-prompts' = @{role='学生';label='常用提问';ids=@('7-63')}
  'student-voice' = @{role='学生';label='听写不可用';ids=@('8-24');note='浏览器模拟语音不可用，核对已输入的文字。'}
  'teacher-points' = @{role='教师';label='高频卡点';ids=@('7-65')}
  'teacher-outline' = @{role='教师';label='复讲提纲';ids=@('7-05')}
  'teacher-roster' = @{role='教师';label='未交名单';ids=@('7-06')}
  'teacher-notice' = @{role='教师';label='班级通知审批';ids=@()}
  'student-search' = @{role='学生';label='搜索词带入小铃';ids=@()}
  'student-courses' = @{role='学生';label='课程查询';ids=@()}
  'student-wait' = @{role='学生';label='等待生成';ids=@()}
  'student-plan' = @{role='学生';label='复习清单';ids=@()}
  'teacher-select' = @{role='教师';label='选择私信接收人';ids=@()}
  'teacher-direct' = @{role='教师';label='定向私信审批';ids=@()}
  'teacher-publish' = @{role='教师';label='发卷预览';ids=@()}
  'teacher-receipt' = @{role='教师';label='发卷回执';ids=@()}
  'teacher-closing' = @{role='教师';label='下课预览';ids=@()}
  'teacher-closed' = @{role='教师';label='下课回执';ids=@()}
  'student-memory' = @{role='学生';label='个人记忆';ids=@()}
  'teacher-weekly' = @{role='教师';label='已授权的私有周报';ids=@()}
  'teacher-paused' = @{role='教师';label='暂停周报';ids=@()}
  'teacher-canceled' = @{role='教师';label='取消周报';ids=@()}
}
$boards = [ordered]@{
  home = @{title='小铃首页';pages=@('student-home','teacher-home');note='上排为学生的提问与最近对话，下排为教师的班级上下文与常用提问。'}
  study = @{title='错题讲解与阅读讨论';pages=@('student-wrong','student-reading');note='上排对照本人作答和讲解，下排对照获准阅读的资料和讨论。试题与资料来自测试课程。'}
  history = @{title='最近对话';pages=@('student-history','teacher-history');note='上排为学生，下排为教师。核对检索、班级范围与新对话入口。'}
  prompts = @{title='常用提问与听写不可用';pages=@('student-prompts','student-voice');note='上排为课程提问，下排模拟语音不可用，核对已输入文字和继续打字的入口。'}
  teaching = @{title='高频卡点与复讲提纲';pages=@('teacher-points','teacher-outline');note='上排核对当前班级的课堂疑问，下排核对提纲与来源。'}
  roster = @{title='未交名单与班级通知';pages=@('teacher-roster','teacher-notice');note='上排为未交名单原稿与实拍。下排是另一项班级通知审批，无独立原稿，两列均为实拍。'}
  search = @{title='搜索与课程查询';pages=@('student-search','student-courses');note='上排为搜索词带入小铃，保留文字等待本人发送。下排为课程查询。'}
  plan = @{title='等待生成与复习清单';pages=@('student-wait','student-plan');note='上排查看等待期间的取消入口，下排查看清单勾选。'}
  direct = @{title='授权发送定向私信';pages=@('teacher-select','teacher-direct');note='上排选择接收人，下排核对私信内容和接收范围。'}
  publish = @{title='授权发卷';pages=@('teacher-publish','teacher-receipt');note='上排为发卷预览，下排为明确确认后的执行回执。'}
  finish = @{title='授权下课';pages=@('teacher-closing','teacher-closed');note='上排核对待结束的课堂，下排查看执行结果。'}
  weekly = @{title='个人记忆与私有周报';pages=@('student-memory','teacher-weekly');note='上排为学生的个人记忆，下排为教师授权后的私有周报。'}
  schedule = @{title='暂停与取消周报';pages=@('teacher-paused','teacher-canceled');note='上排为暂停状态，下排为取消后的记录。'}
}
$full = @('1024×768','1280×720','1366×768','1440×900','1920×1080','2560×1440')
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
$included = @($boards.Values | ForEach-Object { $_.pages } | Sort-Object -Unique)
if ($views.Count -ne 26 -or $ids.Count -ne 11 -or $boards.Count -ne 13 -or $included.Count -ne $views.Count) { throw '原稿或页面不完整' }
foreach ($key in $included) {
  if (!$views.Contains($key)) { throw "大图页面未登记 $key" }
}
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  if ($row.'主组' -ne 'PC07-E') {throw "原稿分组错误 $id"}
  $source[$id] = @{
    theme = $row.'示例外观'
    kind = '原稿'
    role = $row.'角色'
    title = $row.'画面'
    path = $row.'评审册内路径'
  }
}
foreach ($page in $views.Keys) {
  $view = $views[$page]
  foreach ($id in $view.ids) {
    if ($view.role -ne $source[$id].role) { throw "原稿角色不符 $page $id" }
    if ($source[$id].theme -notin $themes.Values) { throw "原稿外观未登记 $id" }
  }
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
  $sizes = if ($page -in @('student-home','teacher-home')) { $full } else { '1440×900' }
  foreach ($expected in $sizes) {
    if (!$view.Contains('shots') -or !$view.shots.Contains($expected)) { throw "缺少实拍 $page $expected" }
  }
  foreach ($size in $view.shots.Keys) {
    if ($view.shots[$size].Count -ne 2) { throw "缺少另一外观 $page $size" }
  }
}
if ($shots.Count -ne 72) { throw "实拍数量不符，应有 72 张，实际 $($shots.Count) 张" }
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
    Write-Label 'PC07-E   ·   桌面复原' 2608 110 28 $grey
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
        $left="$($ref.theme)$($ref.kind)    /    $id    /    $($ref.role)端 · $($ref.title)$cross"
        $leftFile="original/$id.png"
      } else {
        if ($match) { $theme='opal' }
        $other=if ($theme -eq 'sunny') { 'opal' } else { 'sunny' }
        $left="$($themes[$other])实拍    /    $($view.role)端 · $($view.label)    /    无独立原稿"
        $leftFile=$view.shots['1440×900'][$other]
      }
      $right = "$($themes[$theme])实拍    /    $($view.role)端 · $($view.label)    /    1440 × 900"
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
  $refCount = @($board.pages | Where-Object { $views[$_].ids.Count }).Count
  $mode = if (!$refCount) { '双主题实拍' } elseif ($refCount -eq 2) { '原稿与实拍' } else { '原稿与双主题实拍' }
  $intro = if (!$refCount) { '无独立原稿，左列晴日实拍，右列光序实拍。' } elseif ($refCount -eq 2) { '左列原稿，右列联网实拍。' } else { '' }
  Write-Comparison "matched-$name" "小铃   /   $($board.title)   /   $mode" $board 'sunny' "$intro$($board.note)"
}
foreach ($theme in $themes.Keys) {
  $suffix = if ($theme -eq 'opal') { '-opal' } else { '' }
  foreach ($name in $boards.Keys) {
    $board = $boards[$name]
    $intro = if (!@($board.pages | Where-Object { $views[$_].ids.Count }).Count) { '无独立原稿，两列均为联网实拍。' } else { '' }
    Write-Comparison "$name$suffix" "小铃   /   $($board.title)   /   右列$($themes[$theme])" $board $theme "$intro$($board.note)"
  }
}
# 嵌入离线清单，直接用浏览器打开文件时也能选择额外的实拍视口。
$checks = Join-Path $PSScriptRoot 'checks.csv'
$hasChecks = Test-Path -LiteralPath $checks -PathType Leaf
if ($hasChecks) { Copy-Item -LiteralPath $checks -Destination (Join-Path $output 'checks.csv') }
$json = @{ views=$views; source=$source; boards=$boards; themes=$themes; checks=$hasChecks } | ConvertTo-Json -Depth 9 -Compress -EscapeHandling EscapeHtml
$template = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Raw -Encoding UTF8
if (!$template.Contains('<!--PC07E_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC07E_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count * ($themes.Count + 1)) boards."
