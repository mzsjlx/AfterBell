# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC07-F'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }

# 按主稿顺序登记。两套定稿并存时，第一张是默认参照，第二张单独编排一份同外观对照。
$views = [ordered]@{}
$boards = [ordered]@{}
function Add-Pair([string]$key, [string]$title, [string[]]$student, [string[]]$teacher, [string]$note) {
  $views["student-$key"] = @{role='学生';label=$title;ids=$student}
  $views["teacher-$key"] = @{role='教师';label=$title;ids=$teacher}
  $boards[$key] = @{title=$title;pages=@("student-$key","teacher-$key");note="上排学生，下排教师。$note"}
}
Add-Pair home '个人中心' @('7-20','7-70') @('7-21','7-71') '姓名、课程与统计来自测试学校。'
Add-Pair personal '个人资料' @() @() '仅展示隔离环境的虚构身份。'
Add-Pair settings '设置总览' @('7-22','7-68') @('7-23','7-69') '头像与身份依据当前账号展示。'
Add-Pair appearance '个性化预览' @('7-24','7-25') @('7-26','7-27') '比较个人中心缩略图与外观选择。'
Add-Pair goal '学习目标与教学偏好' @('7-28') @('7-29') '学生查看自习目标，教师查看评分权重和助教规则。'
$views['student-goal'].label='学习目标与偏好'
$views['teacher-goal'].label='评分权重与助教规则'
$views['teacher-long']=@{role='教师';label='设置长列表与教师偏好';ids=@('8-31')}
$boards['long']=@{title='教学偏好与长列表';pages=@('teacher-goal','teacher-long');note='两排均为教师。上排核对评分权重，下排核对长列表和操作区。'}
Add-Pair notices '消息通知' @('7-30') @('7-46') '课堂、消息与任务提醒按当前账号读取。'
Add-Pair quiet '免打扰时段' @('7-31') @('7-47') '比较时段选择和跨日显示。'
Add-Pair reading '通用设置' @('7-32') @('7-48') '比较字号、间距和阅读预览。'
Add-Pair device '存储空间与缓存' @('7-33') @('7-49') '容量取决于测试浏览器的静态资源缓存。'
Add-Pair security '账号与安全' @('7-34') @('7-50') '账号状态与可用操作取决于当前身份。'
Add-Pair bind '绑定手机' @('7-35') @('7-51') '仅展示填入验证信息前的页面。'
Add-Pair password '修改登录密码' @('7-36') @('7-52') '仅展示空白表单，不收录口令。'
Add-Pair devices '登录设备管理' @('7-37') @('7-53') '列表来自测试会话。'
Add-Pair privacy '隐私与权限' @('7-38') @('7-54') '按浏览器实际能力展示权限状态。'
Add-Pair policy '隐私政策摘要' @('7-39') @('7-55') '实拍使用项目当前的政策内容。'
Add-Pair help '帮助与反馈' @('7-40') @('7-56') '按角色核对问题列表和反馈入口。'
Add-Pair feedback '意见反馈' @('7-41') @('7-57') '比较反馈分类、内容输入与提交。'
Add-Pair tickets '我的反馈' @() @() '反馈记录来自本机测试学校。'
Add-Pair about '关于铃后' @('7-42') @('7-58') '联网体验版按当前服务状态展示版本与更新能力。'
Add-Pair features '功能介绍' @('7-43') @('7-59') '按实际开放功能展示。'
Add-Pair changelog '版本更新日志' @('7-44') @('7-60') '版本内容以项目记录为准。'
Add-Pair terms '用户服务协议' @('7-45') @('7-61') '实拍使用项目当前的协议内容。'
Add-Pair remove '申请注销' @() @() '展示确认前的操作状态。'
Add-Pair spaces '切换身份' @() @() '按测试账号已加入的空间与身份展示。'

$full = @('1024×768','1280×720','1366×768','1440×900','1920×1080','2560×1440')
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
$included = @($boards.Values | ForEach-Object { $_.pages } | Sort-Object -Unique)
if ($views.Count -ne 49 -or $ids.Count -ne 47 -or $boards.Count -ne 25 -or $included.Count -ne $views.Count) { throw '原稿或页面不完整' }
foreach ($key in $included) {
  if (!$views.Contains($key)) { throw "大图页面未登记 $key" }
}
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  if ($row.'主组' -ne 'PC07-F') {throw "原稿分组错误 $id"}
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
  foreach ($id in $views[$page].ids) {
    if ($source[$id].theme -eq $themes[$theme]) { return $id }
  }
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
  $sizes = if ($page -match '-(home|settings|goal)$') { $full } else { '1440×900' }
  foreach ($expected in $sizes) {
    if (!$view.Contains('shots') -or !$view.shots.Contains($expected)) { throw "缺少实拍 $page $expected" }
  }
  foreach ($size in $view.shots.Keys) {
    if ($view.shots[$size].Count -ne 2) { throw "缺少另一外观 $page $size" }
  }
}
if ($shots.Count -ne 158) { throw "实拍数量不符，应有 158 张，实际 $($shots.Count) 张" }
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
$matchedReferences = [System.Collections.Generic.HashSet[string]]::new()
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
    Write-Label 'PC07-F   ·   桌面复原' 2608 110 28 $grey
    foreach ($i in 0..1) {
      $page=$pages[$i]
      $view=$views[$page]
      $top=195+1008*$i
      $match=$name -like 'matched-*'
      if ($view.ids.Count) {
        $id=$view.ids[0]
        if ($match -and $name -like '*-alternate') {
          $id=$view.ids[1]
        } elseif (!$match) {
          foreach ($candidate in $view.ids) {
            if ($source[$candidate].theme -eq $themes[$theme]) { $id=$candidate; break }
          }
        }
        if ($match) { [void]$matchedReferences.Add($id) }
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
$extraCount=0
foreach ($name in $boards.Keys) {
  $board = $boards[$name]
  $refCount = @($board.pages | Where-Object { $views[$_].ids.Count }).Count
  $mode = if (!$refCount) { '双主题实拍' } elseif ($refCount -eq 2) { '原稿与实拍' } else { '原稿与双主题实拍' }
  $intro = if (!$refCount) { '无独立原稿，左列晴日实拍，右列光序实拍。' } elseif ($refCount -eq 2) { '左列原稿，右列联网实拍。' } else { '' }
  Write-Comparison "matched-$name" "设置   /   $($board.title)   /   $mode" $board 'sunny' "$intro$($board.note)"
  if ($views[$board.pages[0]].ids.Count -eq 2 -and $views[$board.pages[1]].ids.Count -eq 2) {
    $board.alternate=$true
    $extraCount++
    Write-Comparison "matched-$name-alternate" "设置   /   $($board.title)   /   $mode" $board 'opal' "$intro$($board.note)"
  }
}
if ($extraCount -ne 3 -or !$matchedReferences.SetEquals([string[]]$ids)) { throw '同外观大图未覆盖全部原稿' }
foreach ($theme in $themes.Keys) {
  $suffix = if ($theme -eq 'opal') { '-opal' } else { '' }
  foreach ($name in $boards.Keys) {
    $board = $boards[$name]
    $intro = if (!@($board.pages | Where-Object { $views[$_].ids.Count }).Count) { '无独立原稿，两列均为联网实拍。' } else { '' }
    Write-Comparison "$name$suffix" "设置   /   $($board.title)   /   右列$($themes[$theme])" $board $theme "$intro$($board.note)"
  }
}
# 嵌入离线清单，直接用浏览器打开文件时也能选择额外的实拍视口。
$checks = Join-Path $PSScriptRoot 'checks.csv'
$hasChecks = Test-Path -LiteralPath $checks -PathType Leaf
if ($hasChecks) { Copy-Item -LiteralPath $checks -Destination (Join-Path $output 'checks.csv') }
$json = @{ views=$views; source=$source; boards=$boards; themes=$themes; checks=$hasChecks } | ConvertTo-Json -Depth 9 -Compress -EscapeHandling EscapeHtml
$template = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Raw -Encoding UTF8
if (!$template.Contains('<!--PC07F_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC07F_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count * ($themes.Count + 1) + $extraCount) boards."
