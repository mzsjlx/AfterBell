# PowerShell 7，使用实拍截图与 screens.csv 中的定稿离线编排评审册。
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC04-C'
$themes = [ordered]@{ sunny='晴日'; opal='光序' }
$views = [ordered]@{
  course   = @{ role='教师'; label='班级课程资料'; ids=@('1-04') }
  personal = @{ role='教师'; label='我的资料与共享'; ids=@('1-05') }
  upload   = @{ role='教师'; label='上传与多班下发'; ids=@('1-06') }
  pick     = @{ role='教师'; label='多选与合并出题'; ids=@('1-07') }
  error    = @{ role='教师'; label='上传失败'; ids=@('8-06') }
  retry    = @{ role='教师'; label='部分班级下发失败'; ids=@('8-07','8-06'); note='原稿为文件上传流程。实拍为已上传后部分班级下发失败的恢复操作。' }
  detail   = @{ role='教师'; label='资料详情与权限'; ids=@('8-17','1-05') }
  student  = @{ role='学生'; label='课程资料库'; ids=@('5-02','L-03') }
  pdf      = @{ role='学生'; label='PDF 资料详情'; ids=@('5-03'); note='按权限展示可用内容和原件入口。原稿的页码与定位引用不作为本次验收依据。' }
  read     = @{ role='学生'; label='正文阅读与关联练习'; ids=@('5-04','5-06'); note='实拍使用文本资料。课件原稿只参考阅读布局，练习只核对资料与作业的关联。' }
}
$boards = [ordered]@{
  library  = @{ title='班级课程资料与我的资料'; pages=@('course','personal'); note='左列上排为晴日，下排为光序。右列使用虚构测试学校的资料和共享记录。' }
  upload   = @{ title='上传下发与多选出题'; pages=@('upload','pick'); note='左列为光序原稿。右列分别展示上传时选择教学班，以及多选后核对资料。' }
  recovery = @{ title='上传与下发异常'; pages=@('error','retry'); note='下排的光序 8-07 仅供布局参考。右下为原件上传后部分班级下发失败，允许继续下发。' }
  detail   = @{ title='教师资料详情与学生资料库'; pages=@('detail','student'); note='左列均为光序。右列使用各自身份登录，上排查看资料权限，下排查看学生可访问的资料。' }
  reader   = @{ title='学生阅读与练习入口'; pages=@('pdf','read'); note='上排核对 PDF 资料详情，下排以文本阅读对照课件布局。页码、逐页引用和幻灯片播放均不计入本组验收。' }
}
$extra = @{
  school=@('学生','学校资料'); tool=@('学生','资料检索'); empty=@('学生','空资料库')
  restricted=@('学生','只读资料'); search=@('学生','资料搜索'); saved=@('学生','已收藏')
  preview=@('学生','资料预览'); exercise=@('学生','关联练习'); version=@('教师','版本更新')
  cancel=@('教师','取消上传'); filter=@('教师','分类筛选'); permission=@('教师','共享权限')
}
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
$source = [ordered]@{}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $row = $rows[0]
  $file = Join-Path $archive $row.'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "原稿校验失败 $id" }
  $kind = switch ($id) {
    'L-03' { '层级示意' }
    '5-06' { 'PC06-B 辅助稿' }
    '5-04' { '课件布局参考' }
    '8-07' { '上传中布局参考' }
    default { '原稿' }
  }
  $theme = if ($id -eq 'L-03') { '' } else { $row.'示例外观' }
  $source[$id] = @{ theme=$theme; kind=$kind; title=$row.'画面'; path=$row.'评审册内路径' }
}
function Get-ReferenceLabel($page,$theme) {
  if (!$views[$page].ids.Count) { return '无独立原稿' }
  $labels = foreach ($id in $views[$page].ids) {
    $ref = $source[$id]
    $notes = @()
    if ($ref.kind -ne '原稿') { $notes += $ref.kind }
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
  if (!$views.Contains($page)) {
    if (!$extra.Contains($page)) { throw "请补充实拍的角色和中文名称 $page" }
    $views[$page] = @{ role=$extra[$page][0]; label=$extra[$page][1]; ids=@() }
  }
  $view=$views[$page]
  $image = [Drawing.Image]::FromFile($file.FullName)
  try {
    if (($width -and $image.Width -ne $width) -or (!$width -and ($image.Width -ne 1440 -or $image.Height -ne 900))) {
      throw "实拍尺寸有误 $($file.Name)，实际 $($image.Width)×$($image.Height)"
    }
    $size="$($image.Width)×$($image.Height)"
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
  if (!$view.Contains('shots') -or ($view.ids.Count -and !$view.shots.Contains('1440×900'))) { throw "缺少主图 $page" }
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
    Write-Label 'PC04-C   ·   桌面复原' 2608 110 28 $grey
    foreach ($i in 0..1) {
      $page = $pages[$i]
      $view = $views[$page]
      $id = $view.ids[0]
      $top = 195 + 1008*$i
      $ref=$source[$id]
      $left = "$($ref.theme)$($ref.kind)    /    $id    /    $($ref.title)"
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
# 嵌入离线清单，直接用浏览器打开文件时也能选择额外的实拍视口。
$checks = Join-Path $PSScriptRoot 'checks.csv'
$hasChecks = Test-Path -LiteralPath $checks -PathType Leaf
if ($hasChecks) { Copy-Item -LiteralPath $checks -Destination (Join-Path $output 'checks.csv') }
$json = @{ views=$views; source=$source; boards=$boards; themes=$themes; checks=$hasChecks } | ConvertTo-Json -Depth 9 -Compress -EscapeHandling EscapeHtml
$template = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Raw -Encoding UTF8
if (!$template.Contains('<!--PC04C_DATA-->')) { throw '评审页缺少清单占位' }
$template.Replace('<!--PC04C_DATA-->',$json) | Set-Content -LiteralPath (Join-Path $output 'index.html') -Encoding UTF8
Write-Output "$($shots.Count) captures, $($source.Count) originals, $($boards.Count * $themes.Count) boards."
