$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$plan = Join-Path $project 'output/playwright/pc-plan'
$output = Join-Path $project 'output/playwright/pc-restoration/PC03-B'
$docs = Join-Path $project 'docs/desktop/restoration'
$original = @{ student=@{ sunny=@('H-01'); studio=@('H-02') } }
$roles = @{ student='学生端' }
$themes = @{ sunny='晴日'; studio='光序' }
$titles = @('学习首页','按日查课与课堂快答','从过渡页到学习首页')
$notes = @(
  '左为原版定稿，右为联网实拍。课前页模拟上海时间 07:30，排课、作业和成绩来自隔离测试学校。',
  '两列均为本轮联网实拍。左侧选择日期查看课表，右侧已签到并收到快答。两种状态均无独立首页定稿。',
  '同一视口，左为 PC02 过渡页，右为 PC03-B。右侧课前页模拟上海时间 07:30，两次测试数据不同。'
)
$sizes = @{ '1024'=768; '1280'=720; '1366'=768; '1440'=900; '1920'=1080; '2560'=1440 }
$source = @{}
foreach ($row in (Import-Csv (Join-Path $docs 'screens.csv'))) {
  if ($row.'图号' -notin @('H-01','H-02')) { continue }
  $id=$row.'图号'
  $file = Join-Path $plan ('review/' + $row.'评审册内路径')
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "不同于定稿清单 $id" }
  $source["original/$id.png"]=$file
}
foreach ($row in (Import-Csv (Join-Path $docs 'PC02/captures.csv'))) {
  if ($row.'路径' -notmatch '^shots/student-(sunny|studio)-1440[.]png$') { continue }
  $name = Split-Path -Leaf $row.'路径'
  $file = Join-Path $project ('output/playwright/pc-restoration/PC02/' + $row.'路径')
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "不同于 PC02 实拍 $name" }
  $source["previous/$name"]=$file
}
if ($source.Count -ne 4) { throw '原稿或上轮实拍缺失' }
foreach ($row in (Import-Csv (Join-Path $docs 'baseline.csv'))) {
  $name=$row.'图册内路径'
  if ($name -notmatch '^(demo|online)-student-(sunny|studio)-[0-9]+[.]png$') { continue }
  $file=Join-Path $plan $name
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "不同于基线清单 $name" }
  $source["baseline/$name"]=$file
}
if ($source.Count -ne 28) { throw '学生基线不齐' }
$shots=@()

$old = @($source.Values | Get-FileHash | Select-Object -ExpandProperty Hash)
foreach ($role in $roles.Keys) {
  foreach ($theme in $themes.Keys) {
    foreach ($view in (@($sizes.Keys) + @('calendar','live'))) {
      $name = "$role-$theme-$view.png"
      $file = Join-Path $output "shots/$name"
      $isHome = $sizes.ContainsKey($view)
      $width = if ($isHome) {[int]$view} else {1440}
      $height = if ($isHome) {$sizes[$view]} else {900}
      $image=[Drawing.Image]::FromFile($file)
      try {
        if ($image.Width -ne $width -or $image.Height -ne $height) { throw "实拍尺寸有误 $name，实际 $($image.Width)×$($image.Height)" }
      } finally { $image.Dispose() }
      $hash=(Get-FileHash -LiteralPath $file).Hash
      if ($hash -in $old) { throw "禁止用原稿或旧实拍代替当前页面 $name" }
      $id = if ($isHome) { $original[$role][$theme][0] } else { '无直接原稿' }
      $shots += [pscustomobject]@{'身份'=$roles[$role];'外观'=$themes[$theme];'页面'=if ($isHome) {'home'} else {$view};'视口'="$width×$height";'参考图'=$id;'路径'="shots/$name";'SHA-256'=$hash.ToLowerInvariant()}
    }
  }
}
if ($shots.Count -ne 16 -or @($shots | Select-Object -ExpandProperty 'SHA-256' -Unique).Count -ne 16) { throw '截图缺失或内容重复' }
foreach ($folder in @('original','previous','baseline')) { New-Item -ItemType Directory -Path (Join-Path $output $folder) -Force | Out-Null }
foreach ($key in $source.Keys) { Copy-Item -LiteralPath $source[$key] -Destination (Join-Path $output $key) }
$shots | Sort-Object 路径 | Export-Csv -Encoding utf8 -LiteralPath (Join-Path $output 'captures.csv')
function Write-Label([string]$label, [int]$x, [int]$y, [int]$size, [string]$color, [switch]$Bold) {
  $weight=if ($Bold) {[Drawing.FontStyle]::Bold} else {[Drawing.FontStyle]::Regular}
  $font=[Drawing.Font]::new('Microsoft YaHei UI',$size,$weight,[Drawing.GraphicsUnit]::Pixel)
  $brush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($color))
  try { $g.DrawString($label,$font,$brush,[single]$x,[single]$y) }
  finally { $brush.Dispose(); $font.Dispose() }
}
function Draw-Screen([string]$file, [int]$x, [int]$y) {
  $image=[Drawing.Image]::FromFile($file)
  $edge=[Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#DADCE1'),1)
  try {
    $scale=[Math]::Min(1440/$image.Width,900/$image.Height)
    $width=[int][Math]::Round($image.Width*$scale)
    $height=[int][Math]::Round($image.Height*$scale)
    $g.DrawRectangle($edge,$x-1,$y-1,$width+1,$height+1)
    if ($scale -eq 1) { $g.DrawImageUnscaled($image,$x,$y) }
    else { $g.DrawImage($image,$x,$y,$width,$height) }
  } finally { $image.Dispose(); $edge.Dispose() }
}
function Write-Comparison([string]$role,[int]$n) {
  $suffix=@('','-states','-changes')[$n]
  $sheet=[Drawing.Bitmap]::new(3056,2240)
  $g=[Drawing.Graphics]::FromImage($sheet)
  try {
    $g.TextRenderingHint=[Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode=[Drawing.Drawing2D.PixelOffsetMode]::Half
    $g.Clear([Drawing.ColorTranslator]::FromHtml('#F4F5F7'))
    $ink='#202126'; $grey='#565C6B'; $orange='#985003'
    $title=$roles[$role]+'   /   '+$titles[$n]
    Write-Label $title 54 40 52 $ink -Bold
    Write-Label $notes[$n] 60 120 28 $grey
    Write-Label '铃后   /   AFTERBELL' 2606 48 32 $ink -Bold
    Write-Label 'PC03-B   ·   桌面复原' 2608 110 28 $grey
    $t=0
    foreach ($theme in @('sunny','studio')) {
      $id=$original[$role][$theme][0]
      $shade=if ($theme -eq 'sunny') {$orange} else {'#485776'}
      $top=195+1008*$t
      Write-Label $themes[$theme] 59 $top 34 $shade -Bold
      $left=@("原版定稿    /    $id",'选择日期','PC02    /    过渡页')[$n]
      $right=@('本轮联网实拍    /    1440 × 900','已签到 · 收到快答','PC03-B    /    学习首页')[$n]
      Write-Label $left 187 ($top+2) 31 $ink -Bold
      Write-Label $right 1547 ($top+2) 31 $ink -Bold
      $a=@("original/$id.png","shots/student-$theme-calendar.png","previous/student-$theme-1440.png")[$n]
      $b=if ($n -eq 1) {"shots/student-$theme-live.png"} else {"shots/student-$theme-1440.png"}
      Draw-Screen (Join-Path $output $a) 64 ($top+67)
      Draw-Screen (Join-Path $output $b) 1552 ($top+67)
      $t++
    }
    $path=Join-Path $output "$role$suffix.png"
    $sheet.Save($path,[Drawing.Imaging.ImageFormat]::Png)
    Write-Output $path
  } finally { $g.Dispose(); $sheet.Dispose() }
}
foreach ($n in 0..2) { Write-Comparison 'student' $n }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Destination (Join-Path $output 'index.html')
Write-Output '16 captures, 2 originals, 2 previous screens, 24 baseline captures, 3 boards.'
