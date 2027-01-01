$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC04-A'
$sizes = [ordered]@{ '1024'=768; '1280'=720; '1366'=768; '1440'=900; '1920'=1080; '2560'=1440 }
$themes = [ordered]@{ sunny='晴日'; studio='光序' }
$roles = @{ student='学生端'; teacher='教师端' }
$views = [ordered]@{
  'student-shelf'    = @{ label='学生端 · 我的课程'; ids=@('L-01'); widths=$sizes.Keys }
  'student-detail'   = @{ label='学生端 · 继续学习'; ids=@('5-01','L-02'); widths=@('1440') }
  'student-empty'    = @{ label='学生端 · 新学期暂无课程'; ids=@('8-05'); widths=@('1440') }
  'student-schedule' = @{ label='学生端 · 课程日程'; ids=@(); widths=@('1440') }
  'teacher-course'   = @{ label='教师端 · 单科授课安排'; ids=@('1-01'); widths=$sizes.Keys }
  'teacher-catalog'  = @{ label='教师端 · 全部课程'; ids=@(); widths=@('1440') }
  'teacher-schedule' = @{ label='教师端 · 课程日程'; ids=@(); widths=@('1440') }
}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
$source = @{}
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $file = Join-Path $archive $rows[0].'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $rows[0].'SHA-256') { throw "原稿校验失败 $id" }
  $source[$id] = $file
}
$old = $index.'SHA-256'
$shots = foreach ($key in $views.Keys) {
  $role,$page = $key -split '-'
  $view = $views[$key]
  foreach ($theme in $themes.Keys) {
    foreach ($width in $view.widths) {
      $height = $sizes[$width]
      $name = "shots/$role-$theme-$page-$width.png"
      $file = Join-Path $output $name
      $image = [Drawing.Image]::FromFile($file)
      try {
        if ($image.Width -ne [int]$width -or $image.Height -ne $height) {
          throw "实拍尺寸有误 $name，实际 $($image.Width)×$($image.Height)"
        }
      } finally { $image.Dispose() }
      $hash = (Get-FileHash -LiteralPath $file).Hash
      if ($hash -in $old) { throw "请勿以原稿代替实拍 $name" }
      $reference = if ($view.ids.Count -eq 0) { '无独立原稿' }
        elseif ($theme -eq 'studio') { ($view.ids -join '、') + '（仅参考构图）' }
        else { $view.ids -join '、' }
      [pscustomobject]@{
        '身份'=$roles[$role]; '外观'=$themes[$theme]; '页面'=$page; '视口'="$width×$height"
        '参考图'=$reference; '路径'=$name; 'SHA-256'=$hash.ToLowerInvariant()
      }
    }
  }
}
if ($shots.Count -ne 34 -or @($shots.'SHA-256' | Sort-Object -Unique).Count -ne 34) {
  throw '实拍缺失或重复，请核对页面和主题'
}
New-Item -ItemType Directory -Path (Join-Path $output 'original') -Force | Out-Null
foreach ($id in $ids) { Copy-Item -LiteralPath $source[$id] -Destination (Join-Path $output "original/$id.png") }
$shots | Sort-Object 路径 | Export-Csv -Encoding UTF8 -NoTypeInformation -LiteralPath (Join-Path $output 'captures.csv')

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
    Write-Label 'PC04-A   ·   桌面复原' 2608 110 28 $grey
    foreach ($i in 0..1) {
      $role,$page = $pages[$i] -split '-'
      $view = $views[$pages[$i]]
      $top = 195 + 1008*$i
      if ($theme -eq 'pair') {
        $left = "晴日实拍    /    $($view.label)"
        $original = "shots/$role-sunny-$page-1440.png"
        $rightTheme = 'studio'
        $shade = $orange
      } else {
        $id = $view.ids[0]
        $kind = if ($id.StartsWith('L-')) { '层级示意' } elseif ($id -eq '8-05') { '晴日修订稿' } else { '晴日原稿' }
        $left = "$kind    /    $id    /    $($view.label)"
        $original = "original/$id.png"
        $rightTheme = $theme
        $shade = $ink
      }
      $right = "$($themes[$rightTheme])实拍    /    $($view.label)    /    1440 × 900"
      $tint = if ($rightTheme -eq 'sunny') { $orange } else { $blue }
      Write-Label $left 59 $top 32 $shade -Bold
      Write-Label $right 1547 $top 32 $tint -Bold
      Draw-Screen $original 64 ($top+67)
      Draw-Screen "shots/$role-$rightTheme-$page-1440.png" 1552 ($top+67)
    }
    $path = Join-Path $output "$name.png"
    $sheet.Save($path,[Drawing.Imaging.ImageFormat]::Png)
    Write-Output $path
  } finally { $g.Dispose(); $sheet.Dispose() }
}
foreach ($theme in $themes.Keys) {
  $suffix = if ($theme -eq 'studio') { '-studio' } else { '' }
  $note = if ($theme -eq 'studio') { '左列为原版参考，仅核对构图和功能位置。右列为光序联网实拍，原图册未单列光序设计。' }
    else { '左列为原版参考，右列为晴日联网实拍。课程、排课与人数来自隔离测试学校。' }
  Write-Comparison "courses$suffix" "我的课程与授课安排   /   $($themes[$theme])" @('student-shelf','teacher-course') $theme $note
  Write-Comparison "student$suffix" "继续学习与新学期   /   $($themes[$theme])" @('student-detail','student-empty') $theme $note
}
Write-Comparison 'schedule' '课程日程   /   两种外观' @('student-schedule','teacher-schedule') 'pair' '日程没有独立原稿。两列均为本轮联网实拍，左列晴日，右列光序。'
Write-Comparison 'catalog' '全部课程   /   两种外观' @('student-shelf','teacher-catalog') 'pair' '两列均为本轮联网实拍，左列晴日，右列光序。教师全部课程列表没有独立原稿。'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Destination (Join-Path $output 'index.html')
Write-Output "$($shots.Count) captures, $($source.Count) originals, 6 boards."
