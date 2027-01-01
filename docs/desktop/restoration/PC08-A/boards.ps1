# Render the project screenshots unchanged at 1440 × 900, with the original baseline
# on the left and the freshly logged-in PC08-A sessions on the right.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$play = Join-Path $root 'output/playwright'
$out = Join-Path $play 'pc-restoration/PC08-A'
$refs = Import-Csv -LiteralPath (Join-Path $PSScriptRoot 'screens.csv') -Encoding UTF8
$baseline = Import-Csv -LiteralPath (Join-Path $PSScriptRoot '../baseline.csv') -Encoding UTF8
function Draw-TextBlock([string]$value, [int]$x,[int]$y,[int]$size,[string]$color,[switch]$Bold) {
  $weight=if($Bold){[Drawing.FontStyle]::Bold}else{[Drawing.FontStyle]::Regular}
  $font=[Drawing.Font]::new('Microsoft YaHei UI',$size,$weight,[Drawing.GraphicsUnit]::Pixel)
  $brush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($color))
  try{$g.DrawString($value,$font,$brush,[single]$x,[single]$y)}finally{$brush.Dispose();$font.Dispose()}
}
function Draw-Capture([string]$path,[int]$x,[int]$y) {
  $image=[Drawing.Image]::FromFile($path)
  try{
    $scale=[Math]::Min(1440/$image.Width,900/$image.Height)
    $w=[int][Math]::Round($image.Width*$scale)
    $h=[int][Math]::Round($image.Height*$scale)
    $g.DrawImage($image,$x,$y,$w,$h)
  }finally{$image.Dispose()}
}
function Write-EntryBoard([string]$key,[string]$title,$items){
  $sheet=[Drawing.Bitmap]::new(3056,2240)
  $g=[Drawing.Graphics]::FromImage($sheet)
  try{
    $g.Clear([Drawing.ColorTranslator]::FromHtml('#F5F5F7'))
    $g.TextRenderingHint=[Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    Draw-TextBlock $title 55 36 55 '#1D2027' -Bold
    Draw-TextBlock '铃后     /     AFTERBELL' 2580 47 33 '#222731' -Bold
    Draw-TextBlock 'PC08-A     ·     本机隔离学校     /     正式登录     /     1440 × 900' 60 119 27 '#59636F'
    for($i=0;$i -lt 2;$i++){
      $v=$items[$i]
      $y=194+$i*1006
      $ref=$refs|Where-Object 图号 -eq $v.id
      $file=Join-Path $out $ref.原图
      $left='定稿   /   '+$v.id+'    '+$ref.原稿画面
      if ($v.prior) {
        $row=$baseline|Where-Object 图册内路径 -eq $v.prior
        $file=Join-Path $play ('pc-plan/'+$v.prior)
        if ((Get-FileHash -LiteralPath $file).Hash -ne $row.'SHA-256'){throw '首页基线不符'}
        $left='复原前   /   联网首页    ·    4446eeb'
      }
      $dest=if($v.path){$v.path}else{$ref.本轮实拍}
      Draw-TextBlock $left 60 $y 34 '#363941' -Bold
      Draw-TextBlock ('本轮实拍   /   '+$v.name) 1552 $y 34 $v.tone -Bold
      Draw-Capture $file 64 ($y+61)
      Draw-Capture (Join-Path $out $dest) 1552 ($y+61)
    }
    $sheet.Save((Join-Path $out ($key+'.png')),[Drawing.Imaging.ImageFormat]::Png)
  } finally {$g.Dispose();$sheet.Dispose()}
}
foreach($role in 'teacher','student'){
  $t=$role -eq 'teacher'
  $ids=if($t){'H-03','H-04'}else{'H-01','H-02'}
  $label=if($t){'教师 · 教学工作台'}else{'学生 · 学习首页'}
  $items=for($i=0;$i -lt 2;$i++){
    $theme=@('sunny','opal')[$i]
    $mode=@('晴日','光序')[$i]
    @{id=$ids[$i];name=$mode+'    '+$label;tone=@('#9B5103','#455D86')[$i];path="boundaries/$role-$theme-home-1440.png"}
  }
  Write-EntryBoard "home-$role" $label $items
  for($i=0;$i -lt 2;$i++){$items[$i].prior="online-$role-"+@('sunny','studio')[$i]+'-1440.png'}
  Write-EntryBoard "before-$role" "$label    /    登录后第一屏" $items
}
Write-EntryBoard 'classroom' '教学过程    /    签到与上传资料' @(
  @{id='3-01';name='晴日    签到与补签';tone='#9B5103'},
  @{id='8-07';name='光序    上传请求进行中';tone='#455D86'}
)
