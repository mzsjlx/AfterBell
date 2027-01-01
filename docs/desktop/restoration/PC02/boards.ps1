$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$plan = Join-Path $project 'output/playwright/pc-plan'
$output = Join-Path $project 'output/playwright/pc-restoration/PC02'
$docs = Join-Path $project 'docs/desktop/restoration'
$original = @{
  teacher=@{ sunny=@('H-03','7-71','7-27','7-69'); studio=@('H-04','7-21','7-26','7-23') }
  student=@{ sunny=@('H-01','7-20','7-24','7-22'); studio=@('H-02','7-70','7-25','7-68') }
}
$roles = @{ teacher='教师端'; student='学生端' }
$themes = @{ sunny='晴日'; studio='光序' }
$scenes=@('1440','profile','appearance','settings')
$titles=@('桌面框架','个人中心','个性化预览','设置总览')
$notes=@(
  '本组核对左栏、页头和跳转。首页正文仍是过渡布局，PC03 继续还原。',
  '本组核对账户菜单、个人中心和返回路径。PC07-F 继续还原个人资料与设置。',
  '本组核对双主题预览与切换。公共设备上的选择仅在本次会话生效。',
  '本组核对设置入口、身份与外观跳转。PC07-F 继续核对深层设置。'
)
$sizes = @{ '1024'=768; '1280'=720; '1366'=768; '1440'=900; '1920'=1080; '2560'=1440 }
$source = @{}
foreach ($row in (Import-Csv (Join-Path $docs 'screens.csv'))) {
  if ($row.'图号' -notin @('H-01','H-02','H-03','H-04','7-20','7-21','7-22','7-23','7-24','7-25','7-26','7-27','7-68','7-69','7-70','7-71')) { continue }
  $id=$row.'图号'
  $file = Join-Path $plan ('review/' + $row.'评审册内路径')
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "不同于定稿清单 $id" }
  $source["original/$id.png"]=$file
}
foreach ($row in (Import-Csv (Join-Path $docs 'baseline.csv'))) {
  $name = $row.'图册内路径'
  $file = Join-Path $plan $name
  if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256') { throw "不同于基线清单 $name" }
  $source["baseline/$name"]=$file
}
if ($source.Count -ne 64) { throw '原稿或基线缺失' }
$shots=@()

$old = @($source.Values | Get-FileHash | Select-Object -ExpandProperty Hash)
foreach ($role in $roles.Keys) {
  foreach ($theme in $themes.Keys) {
    foreach ($view in (@($sizes.Keys) + @('profile','appearance','settings','search','account'))) {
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
      $id = if ($isHome) { $original[$role][$theme][0] } elseif ($view -in $scenes) { $original[$role][$theme][[Array]::IndexOf($scenes,$view)] } else { '无直接原稿' }
      $shots += [pscustomobject]@{'身份'=$roles[$role];'外观'=$themes[$theme];'页面'=if ($isHome) {'home'} else {$view};'视口'="$width×$height";'参考图'=$id;'路径'="shots/$name";'SHA-256'=$hash.ToLowerInvariant()}
    }
  }
}
foreach ($folder in @('original','baseline')) { New-Item -ItemType Directory -Path (Join-Path $output $folder) -Force | Out-Null }
foreach ($key in $source.Keys) { Copy-Item -LiteralPath $source[$key] -Destination (Join-Path $output $key) }
$shots | Sort-Object 路径 | Export-Csv -NoTypeInformation -Encoding utf8 -LiteralPath (Join-Path $output 'captures.csv')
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
  $scene=$scenes[$n]
  $suffix=if ($n -eq 0) {''} else {"-$scene"}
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
    Write-Label 'PC02     ·     桌面复原' 2608 110 28 $grey
    $t=0
    foreach ($theme in @('sunny','studio')) {
      $id=$original[$role][$theme][$n]
      $shade=if ($theme -eq 'sunny') {$orange} else {'#485776'}
      $top=195+1008*$t
      Write-Label $themes[$theme] 59 $top 34 $shade -Bold
      Write-Label "原版定稿    /    $id" 187 ($top+2) 31 $ink -Bold
      $lab='本轮联网实拍    /    1440 × 900'
      Write-Label $lab 1547 ($top+2) 31 $ink -Bold
      Draw-Screen $source["original/$id.png"] 64 ($top+67)
      $live=Join-Path $output "shots/$role-$theme-$scene.png"
      Draw-Screen $live 1552 ($top+67)
      $t++
    }
    $path=Join-Path $output "$role$suffix.png"
    $sheet.Save($path,[Drawing.Imaging.ImageFormat]::Png)
    Write-Output $path
  } finally { $g.Dispose(); $sheet.Dispose() }
}
foreach ($role in $roles.Keys) { foreach ($n in 0..($scenes.Length-1)) { Write-Comparison $role $n } }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'boards.html') -Destination (Join-Path $output 'index.html')
Write-Output '44 captures, 16 originals, 48 previous screens, 8 boards.'
