# Generates the app icons that can be chosen in Paramètres → Apparence → Icône de l'application.
# Source: build/app-icons/<id>.png (1024 x 1024, drawn from build/app-icons/<id>.svg).
# Output: assets/app-icons/<id>.png (256, interface) and assets/app-icons/<id>.ico (16 … 256: window,
# taskbar, tray, shortcuts). Same ICO layout as build/make-icons.ps1.
# Run:  powershell -NoProfile -ExecutionPolicy Bypass -File build/make-app-icons.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$srcDir = Join-Path $root 'build\app-icons'
$outDir = Join-Path $root 'assets\app-icons'
New-Item -ItemType Directory -Force $outDir | Out-Null

function Resize([System.Drawing.Image]$img, [int]$size) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $attr = New-Object System.Drawing.Imaging.ImageAttributes
  $attr.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
  $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, $size, $size), 0, 0, $img.Width, $img.Height, [System.Drawing.GraphicsUnit]::Pixel, $attr)
  $g.Dispose()
  return $bmp
}
function PngBytes([System.Drawing.Bitmap]$bmp) {
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  return ,[byte[]]$ms.ToArray()
}
function DibBytes([System.Drawing.Bitmap]$bmp) {
  $w = $bmp.Width; $h = $bmp.Height
  $ms = New-Object System.IO.MemoryStream
  $bw = New-Object System.IO.BinaryWriter $ms
  $bw.Write([int]40); $bw.Write([int]$w); $bw.Write([int]($h * 2)); $bw.Write([int16]1); $bw.Write([int16]32)
  $bw.Write([int]0); $bw.Write([int]0); $bw.Write([int]0); $bw.Write([int]0); $bw.Write([int]0); $bw.Write([int]0)
  $rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h
  $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $row = New-Object byte[] ($w * 4)
  for ($y = $h - 1; $y -ge 0; $y--) {
    [System.Runtime.InteropServices.Marshal]::Copy([IntPtr]($data.Scan0.ToInt64() + $y * $data.Stride), $row, 0, $w * 4)
    $bw.Write($row)
  }
  $bmp.UnlockBits($data)
  $maskRow = [int]([math]::Ceiling($w / 32.0) * 4)
  $bw.Write((New-Object byte[] ($maskRow * $h)))
  $bw.Flush()
  return ,[byte[]]$ms.ToArray()
}

$done = @()
foreach ($file in Get-ChildItem $srcDir -Filter *.png) {
  $id = $file.BaseName
  $img = [System.Drawing.Image]::FromFile($file.FullName)
  try {
    $p = Resize $img 256
    [IO.File]::WriteAllBytes((Join-Path $outDir "$id.png"), (PngBytes $p))
    $p.Dispose()
    $sizes = 16, 24, 32, 48, 64, 128, 256
    $frames = foreach ($s in $sizes) {
      $b = Resize $img $s
      $bytes = if ($s -ge 256) { PngBytes $b } else { DibBytes $b }
      $b.Dispose()
      [pscustomobject]@{ Size = $s; Bytes = [byte[]]$bytes }
    }
    $ms = New-Object System.IO.MemoryStream
    $bw = New-Object System.IO.BinaryWriter $ms
    $bw.Write([int16]0); $bw.Write([int16]1); $bw.Write([int16]$frames.Count)
    $offset = 6 + 16 * $frames.Count
    foreach ($f in $frames) {
      $dim = if ($f.Size -ge 256) { 0 } else { $f.Size }
      $bw.Write([byte]$dim); $bw.Write([byte]$dim); $bw.Write([byte]0); $bw.Write([byte]0)
      $bw.Write([int16]1); $bw.Write([int16]32); $bw.Write([int]$f.Bytes.Length); $bw.Write([int]$offset)
      $offset += $f.Bytes.Length
    }
    foreach ($f in $frames) { $bw.Write($f.Bytes) }
    $bw.Flush()
    [IO.File]::WriteAllBytes((Join-Path $outDir "$id.ico"), $ms.ToArray())
    $done += $id
  } finally { $img.Dispose() }
}
Write-Host "assets\app-icons : $($done -join ', ')"
