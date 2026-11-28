# Generates the Android launcher icons, adaptive icon foreground, splash screens
# and the notification status icon from assets/icon.png.
#
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/android-assets.ps1
#
# Requires Windows PowerShell (System.Drawing ships with it). The output is
# committed, so this only needs to run again when the master artwork changes.

Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$source = Join-Path $root 'assets\icon.png'
$res = Join-Path $root 'android\app\src\main\res'
$img = [System.Drawing.Image]::FromFile($source)
$W = $img.Width
$H = $img.Height

# ---------------------------------------------------------------- tile bounds
# The master artwork is a lime rounded tile on a near-black field. Find the tile
# so the adaptive icon can show it on Android's own background layer.
$bmp = New-Object System.Drawing.Bitmap $img
$minX = $W; $minY = $H; $maxX = 0; $maxY = 0
for ($y = 0; $y -lt $H; $y += 2) {
  for ($x = 0; $x -lt $W; $x += 2) {
    $c = $bmp.GetPixel($x, $y)
    if ($c.G -gt 140 -and $c.R -gt 100) {
      if ($x -lt $minX) { $minX = $x }
      if ($x -gt $maxX) { $maxX = $x }
      if ($y -lt $minY) { $minY = $y }
      if ($y -gt $maxY) { $maxY = $y }
    }
  }
}
$bmp.Dispose()
if ($maxX -le $minX) { throw 'Could not find the lime tile in assets/icon.png' }
$tile = New-Object System.Drawing.Rectangle $minX, $minY, ($maxX - $minX), ($maxY - $minY)
Write-Host ("tile bounds: {0},{1} {2}x{3}" -f $tile.X, $tile.Y, $tile.Width, $tile.Height)

function New-Canvas([int]$w, [int]$h) {
  $b = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($b)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  return @($b, $g)
}

function Save-Bitmap($bmp, [string]$path) {
  New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

# ------------------------------------------------------------- legacy icons
# Full artwork (dark field included) so the icon looks like the desktop one.
$legacy = @{ 'mdpi' = 48; 'hdpi' = 72; 'xhdpi' = 96; 'xxhdpi' = 144; 'xxxhdpi' = 192 }
foreach ($d in $legacy.Keys) {
  $size = $legacy[$d]
  $pair = New-Canvas $size $size
  $pair[1].DrawImage($img, 0, 0, $size, $size)
  $pair[1].Dispose()
  $dir = Join-Path $res "mipmap-$d"
  Save-Bitmap $pair[0] (Join-Path $dir 'ic_launcher.png')

  # launchers that mask to a circle get the tile only, on the app's background
  $pair = New-Canvas $size $size
  $pair[1].Clear([System.Drawing.ColorTranslator]::FromHtml('#08080A'))
  $clip = New-Object System.Drawing.Drawing2D.GraphicsPath
  $clip.AddEllipse(0, 0, $size, $size)
  $pair[1].SetClip($clip)
  $pair[1].DrawImage($img, 0, 0, $size, $size)
  $pair[1].ResetClip()
  $clip.Dispose()
  $pair[1].Dispose()
  Save-Bitmap $pair[0] (Join-Path $dir 'ic_launcher_round.png')
}

# ----------------------------------------------------------- adaptive icon
# 108dp canvas, artwork inside the central 66dp safe zone.
$fgSizes = @{ 'mdpi' = 108; 'hdpi' = 162; 'xhdpi' = 216; 'xxhdpi' = 324; 'xxxhdpi' = 432 }
foreach ($d in $fgSizes.Keys) {
  $size = $fgSizes[$d]
  $pair = New-Canvas $size $size
  $inner = [int]($size * 0.62)
  $off = [int](($size - $inner) / 2)
  $dest = New-Object System.Drawing.Rectangle $off, $off, $inner, $inner
  $pair[1].DrawImage($img, $dest, $tile.X, $tile.Y, $tile.Width, $tile.Height, [System.Drawing.GraphicsUnit]::Pixel)
  $pair[1].Dispose()
  Save-Bitmap $pair[0] (Join-Path $res "mipmap-$d\ic_launcher_foreground.png")
}

# ------------------------------------------------------------- notification
# Alpha-only glyph; Android tints it with iconColor from capacitor.config.json.
$statSizes = @{ 'mdpi' = 24; 'hdpi' = 36; 'xhdpi' = 48; 'xxhdpi' = 72; 'xxxhdpi' = 96 }
foreach ($d in $statSizes.Keys) {
  $size = $statSizes[$d]
  $pair = New-Canvas $size $size
  $pair[1].Clear([System.Drawing.Color]::Transparent)
  $font = New-Object System.Drawing.Font 'Segoe UI', ([single]($size * 0.92)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = [System.Drawing.StringAlignment]::Center
  $fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
  $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
  $rect = New-Object System.Drawing.RectangleF 0, 0, $size, $size
  $pair[1].DrawString('W', $font, $white, $rect, $fmt)
  $font.Dispose(); $white.Dispose(); $fmt.Dispose()
  $pair[1].Dispose()
  Save-Bitmap $pair[0] (Join-Path $res "drawable-$d\ic_stat_wisespend.png")
}

# ---------------------------------------------------------------- splash
function Save-Splash([int]$w, [int]$h, [string]$path) {
  $pair = New-Canvas $w $h
  $pair[1].Clear([System.Drawing.ColorTranslator]::FromHtml('#08080A'))
  $side = [int]($w * 0.30)
  $x = [int](($w - $side) / 2)
  $y = [int](($h - $side) / 2)
  $dest = New-Object System.Drawing.Rectangle $x, $y, $side, $side
  $pair[1].DrawImage($img, $dest, $tile.X, $tile.Y, $tile.Width, $tile.Height, [System.Drawing.GraphicsUnit]::Pixel)
  $pair[1].Dispose()
  Save-Bitmap $pair[0] $path
}

$portrait = @{ 'mdpi' = @(320, 480); 'hdpi' = @(480, 800); 'xhdpi' = @(720, 1280); 'xxhdpi' = @(960, 1600); 'xxxhdpi' = @(1280, 1920) }
foreach ($d in $portrait.Keys) {
  $p = $portrait[$d]
  Save-Splash $p[0] $p[1] (Join-Path $res "drawable-port-$d\splash.png")
  Save-Splash $p[1] $p[0] (Join-Path $res "drawable-land-$d\splash.png")
}
Save-Splash 720 1280 (Join-Path $res 'drawable\splash.png')

$img.Dispose()
Write-Host 'Android artwork generated.'
