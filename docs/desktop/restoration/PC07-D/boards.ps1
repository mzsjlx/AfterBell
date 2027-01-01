# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC07-D'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }
$views = [ordered]@{
  'student-chat' = @{role='学生';label='师生私信';ids=@('7-07')}
  'teacher-chat' = @{role='教师';label='与学生私信';ids=@('7-19');note='7-19 索引标为学生。根据原稿的「发通知」入口和教师导航，此处按教师视角核对。'}
  'student-class' = @{role='学生';label='课程群聊';ids=@('7-08');note='7-08 展示全专业课程群，实拍使用测试教学班的班级群。'}
  'teacher-class' = @{role='教师';label='班级群聊';ids=@('7-15')}
  'student-info' = @{role='学生';label='群聊详情';ids=@('7-09')}
  'teacher-info' = @{role='教师';label='班级群详情';ids=@('7-75')}
  'student-find' = @{role='学生';label='查找群消息';ids=@('7-10')}
  'teacher-find' = @{role='教师';label='查找群消息';ids=@('7-74')}
  'student-members' = @{role='学生';label='群成员';ids=@('7-11')}
  'teacher-members' = @{role='教师';label='班级群成员';ids=@('7-76')}
  'student-share' = @{role='学生';label='通知与分享';ids=@('7-12')}
  'teacher-share' = @{role='教师';label='通知与分享';ids=@('7-77')}
  'student-clear' = @{role='学生';label='清空记录确认';ids=@('7-13')}
  'teacher-clear' = @{role='教师';label='清空班级群记录确认';ids=@('7-78')}
  'student-tools' = @{role='学生';label='快捷回复与工具';ids=@('7-66')}
  'teacher-tools' = @{role='教师';label='快捷回复与工具';ids=@('7-67')}
  'student-unread' = @{role='学生';label='仅看未读';ids=@('7-72')}
  'teacher-unread' = @{role='教师';label='仅看未读';ids=@('7-80')}
  'student-empty' = @{role='学生';label='未读搜索无结果';ids=@('7-73')}
  'teacher-empty' = @{role='教师';label='未读搜索无结果';ids=@('7-79')}
  'student-ask' = @{role='学生';label='从消息发起同问';ids=@('7-14')}
  failed = @{role='学生';label='私信发送失败';ids=@('8-30');note='模拟发送失败，核对原文保留及重试入口。'}
  notice = @{role='教师';label='编辑班级通知';ids=@('7-16')}
  'notice-preview' = @{role='教师';label='班级通知预览';ids=@('7-17')}
  overdue = @{role='教师';label='未交名单与提醒';ids=@('4-11');note='4-11 是 PC06-C 批阅页的关联原稿，核对从未交名单发起提醒的入口与范围。'}
  targeted = @{role='教师';label='定向私信预览';ids=@('7-18');note='逐人私信提醒，按所选学生核对接收范围。'}
  recipient = @{role='教师';label='群成员与私信入口';ids=@()}
  direct = @{role='教师';label='小铃定向私信审批';ids=@()}
  notifications = @{role='学生';label='系统通知';ids=@()}
  team = @{role='教师';label='新建小组';ids=@()}
}
$boards = [ordered]@{
  chat = @{title='师生私信';pages=@('student-chat','teacher-chat');note='7-19 索引标为学生。根据「发通知」和教师导航，下排按教师视角核对。'}
  'class' = @{title='课程群与班级消息';pages=@('student-class','teacher-class');note='上排参考全专业课程群，实拍使用测试教学班。下排为教师所在班级群。'}
  info = @{title='群聊详情';pages=@('student-info','teacher-info');note='核对群信息、成员入口、置顶及免打扰。'}
  find = @{title='查找群消息';pages=@('student-find','teacher-find');note='对照群内搜索及返回原消息的入口。'}
  members = @{title='群成员';pages=@('student-members','teacher-members');note='按角色核对成员名单、查找及私信入口。'}
  share = @{title='通知与分享';pages=@('student-share','teacher-share');note='按角色核对通知内容与查看原消息的入口。'}
  clear = @{title='清空聊天记录确认';pages=@('student-clear','teacher-clear');note='仅清空本人确认时已看到的记录。'}
  tools = @{title='快捷回复与工具';pages=@('student-tools','teacher-tools');note='按身份核对快捷短语与工具，插入模板后由本人决定是否发送。'}
  unread = @{title='仅看未读';pages=@('student-unread','teacher-unread');note='上排为学生的未读会话，下排为教师的未读会话。'}
  empty = @{title='未读搜索无结果';pages=@('student-empty','teacher-empty');note='核对未读筛选、当前搜索词与清除搜索入口。'}
  'ask-failed' = @{title='发起同问与私信失败';pages=@('student-ask','failed');note='上排从消息发起同问，下排模拟私信发送失败，核对保留的文字与重试入口。'}
  notice = @{title='编辑与预览班级通知';pages=@('notice','notice-preview');note='上排选择班级并编辑通知，下排在发送前复核正文和班级。'}
  reminder = @{title='未交名单与定向私信';pages=@('overdue','targeted');note='上排参考 PC06-C 关联原稿 4-11，下排核对逐人发送提醒的接收范围。'}
  direct = @{title='成员详情与定向私信';pages=@('recipient','direct');note='上排从成员页打开个人私信，下排独立核对小铃选中的两位学生。'}
  extra = @{title='系统通知与新建小组';pages=@('notifications','team');note='上排为学生的系统通知，下排为教师创建小组。'}
}
$full = @('1024×768','1280×720','1366×768','1440×900','1920×1080','2560×1440')
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
$included = @($boards.Values | ForEach-Object { $_.pages } | Sort-Object -Unique)
if ($views.Count -ne 30 -or $ids.Count -ne 26 -or $boards.Count -ne 15 -or $included.Count -ne $views.Count) { throw '原稿或页面不完整' }
foreach ($key in $included) {
  if (!$views.Contains($key)) { throw "大图页面未登记 $key" }
}
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  if ($row.'主组' -ne 'PC07-D' -and !($id -eq '4-11' -and $row.'主组' -eq 'PC06-C')) {throw "原稿分组错误 $id"}
  $source[$id] = @{
    theme = $row.'示例外观'
    kind = if ($id -eq '4-11') { '关联原稿' } else { '原稿' }
    role = if ($id -eq '7-19') { '教师' } else { $row.'角色' }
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
    if ($ref.kind -eq '关联原稿') { $notes += $ref.kind }
    if ($id -eq '7-19') { $notes += '按教师视角' }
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
  $sizes = if ($page -in @('student-chat','teacher-class')) { $full } else { '1440×900' }
  foreach ($expected in $sizes) {
    if (!$view.Contains('shots') -or !$view.shots.Contains($expected)) { throw "缺少实拍 $page $expected" }
  }
  foreach ($size in $view.shots.Keys) {
    if ($view.shots[$size].Count -ne 2) { throw "缺少另一外观 $page $size" }
  }
}
if ($shots.Count -ne 80) { throw "实拍数量不符，应有 80 张，实际 $($shots.Count) 张" }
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
    Write-Label 'PC07-D   ·   桌面复原' 2608 110 28 $grey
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
  Write-Comparison "matched-$name" "师生端   /   $($board.title)   /   $mode" $board 'sunny' "$intro$($board.note)"
}
foreach ($theme in $themes.Keys) {
  $suffix = if ($theme -eq 'opal') { '-opal' } else { '' }
  foreach ($name in $boards.Keys) {
    $board = $boards[$name]
    $intro = if (!@($board.pages | Where-Object { $views[$_].ids.Count }).Count) { '无独立原稿，两列均为联网实拍。' } else { '' }
    Write-Comparison "$name$suffix" "师生端   /   $($board.title)   /   右列$($themes[$theme])" $board $theme "$intro$($board.note)"
  }
}
# 嵌入离线清单，直接用浏览器打开文件时也能选择额外的实拍视口。
$checks = Join-Path $PSScriptRoot 'checks.csv'
$hasChecks = Test-Path -LiteralPath $checks -PathType Leaf
if ($hasChecks) { Copy-Item -LiteralPath $checks -Destination (Join-Path $output 'checks.csv') }
$json = @{ views=$views; source=$source; boards=$boards; themes=$themes; checks=$hasChecks } | ConvertTo-Json -Depth 9 -Compress -EscapeHandling EscapeHtml
$template = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Raw -Encoding UTF8
if (!$template.Contains('<!--PC07D_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC07D_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count * ($themes.Count + 1)) boards."
