$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$archive = Join-Path $project 'output/playwright/pc-plan/review'
$output = Join-Path $project 'output/playwright/pc-restoration/PC04-B'
$sizes = [ordered]@{ '1024'=768; '1280'=720; '1366'=768; '1440'=900; '1920'=1080; '2560'=1440 }
$themes = [ordered]@{ sunny='晴日'; studio='光序' }
$views = [ordered]@{
  'agenda'     = @{ label='单科授课安排'; ids=@('1-01'); widths=@('1440') }
  'class'      = @{ label='班级主页'; ids=@('1-02'); widths=$sizes.Keys }
  'members'    = @{ label='成员名单与预览'; ids=@('1-03'); widths=$sizes.Keys }
  'profile'    = @{ label='个人明细'; ids=@('6-19','1-03'); widths=$sizes.Keys }
  'band'       = @{ label='分数段筛选'; ids=@('1-03','8-22'); widths=@('1440') }
  'large'      = @{ label='180 人教学班'; ids=@('1-03'); widths=@('1440') }
  'empty'      = @{ label='空班'; ids=@(); widths=@('1440') }
  'single'     = @{ label='单人班'; ids=@(); widths=@('1440') }
  'no-results' = @{ label='筛选无结果'; ids=@('8-23'); widths=@('1440') }
}
$ids = @($views.Values | ForEach-Object { $_.ids } | Sort-Object -Unique)
$source = @{}
$index = Import-Csv -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../screens.csv')
foreach ($id in $ids) {
  $rows = @($index | Where-Object { $_.'图号' -eq $id })
  if ($rows.Count -ne 1) { throw "原稿索引缺失或重复 $id" }
  $file = Join-Path $archive $rows[0].'评审册内路径'
  if ((Get-FileHash -LiteralPath $file).Hash -ne $rows[0].'SHA-256') { throw "原稿校验失败 $id" }
  $source[$id] = $rows[0]
}
$old = $index.'SHA-256'
$shots = foreach ($page in $views.Keys) {
  $view = $views[$page]
  foreach ($theme in $themes.Keys) {
    foreach ($width in $view.widths) {
      $height = $sizes[$width]
      $name = "shots/$theme-$page-$width.png"
      $file = Join-Path $output $name
      $image = [Drawing.Image]::FromFile($file)
      try {
        if ($image.Width -ne [int]$width -or $image.Height -ne $height) {
          throw "实拍尺寸有误 $name，实际 $($image.Width)×$($image.Height)"
        }
      } finally { $image.Dispose() }
      $hash = (Get-FileHash -LiteralPath $file).Hash
      if ($hash -in $old) { throw "请勿以原稿代替实拍 $name" }
      $reference = if (!$view.ids.Count) { '无独立原稿' }
        elseif ($page -eq 'profile') { '6-19（PC07-B 辅助参考）、1-03（成员预览）' }
        elseif ($page -eq 'no-results') { '8-23（PC07-B 无匹配参考）' }
        elseif ($page -eq 'band') { '1-03（名单布局）、8-22（单人筛选辅助参考）' }
        elseif ($page -eq 'large') { '1-03（名单布局参考）' }
        elseif ($themes[$theme] -ne $source[$view.ids[0]].'示例外观') { $view.ids[0] + '（跨外观参考）' }
        else { $view.ids[0] }
      [pscustomobject]@{
        '身份'='教师端'; '外观'=$themes[$theme]; '页面'=$page; '视口'="$width×$height"
        '参考图'=$reference; '路径'=$name; 'SHA-256'=$hash.ToLowerInvariant()
      }
    }
  }
}
if ($shots.Count -ne 48 -or @($shots.'SHA-256' | Sort-Object -Unique).Count -ne 48) {
  throw '实拍缺失或重复，请核对页面和主题'
}
New-Item -ItemType Directory -Path (Join-Path $output 'original') -Force | Out-Null
foreach ($id in $ids) {
  Copy-Item -LiteralPath (Join-Path $archive $source[$id].'评审册内路径') -Destination (Join-Path $output "original/$id.png")
}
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
    Write-Label 'PC04-B   ·   桌面复原' 2608 110 28 $grey
    foreach ($i in 0..1) {
      $page = $pages[$i]
      $view = $views[$page]
      $id = $view.ids[0]
      $top = 195 + 1008*$i
      $kind = if ($id -eq '6-19') { '辅助稿 · PC07-B' } else { '原稿' }
      $left = "$($source[$id].'示例外观')$kind    /    $id    /    $($source[$id].'画面')"
      $right = "$($themes[$theme])实拍    /    $($view.label)    /    1440 × 900"
      $tint = if ($theme -eq 'sunny') { $orange } else { $blue }
      Write-Label $left 59 $top 32 $ink -Bold
      Write-Label $right 1547 $top 32 $tint -Bold
      Draw-Screen "original/$id.png" 64 ($top+67)
      Draw-Screen "shots/$theme-$page-1440.png" 1552 ($top+67)
    }
    $path = Join-Path $output "$name.png"
    $sheet.Save($path,[Drawing.Imaging.ImageFormat]::Png)
    Write-Output $path
  } finally { $g.Dispose(); $sheet.Dispose() }
}
foreach ($theme in $themes.Keys) {
  $suffix = if ($theme -eq 'studio') { '-studio' } else { '' }
  $note = if ($theme -eq 'studio') { '左列为晴日原稿，供核对布局和功能位置。右列为光序联网实拍。' }
    else { '左列为晴日原稿，右列为晴日联网实拍。排课和人数来自测试学校。' }
  Write-Comparison "class$suffix" "授课安排与班级主页   /   $($themes[$theme])" @('agenda','class') $theme $note
  Write-Comparison "members$suffix" "班级成员与个人明细   /   $($themes[$theme])" @('members','profile') $theme '左列为光序设计，右列为联网实拍。下排 6-19 仅作个人明细参考，平时分台账在 PC07-B 验收。'
  Write-Comparison "filters$suffix" "分数段与大班名单   /   $($themes[$theme])" @('band','large') $theme '左列两行均参考光序 1-03 的名单布局。右列分别展示按分数段筛选和 180 人教学班。'
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Destination (Join-Path $output 'index.html')
Write-Output "$($shots.Count) captures, $($source.Count) originals, 6 boards."
