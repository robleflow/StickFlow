param([string]$Destination)
$ErrorActionPreference = 'Stop'
if (-not $Destination) { $Destination = Join-Path (Split-Path -Parent $PSScriptRoot) 'editor\assets' }
New-Item -ItemType Directory -Path $Destination -Force | Out-Null
Add-Type -AssemblyName System.Drawing
foreach ($size in @(256, 512)) {
    $bitmap = New-Object Drawing.Bitmap($size, $size)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    try {
        $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $graphics.Clear([Drawing.Color]::Transparent)
        $graphics.ScaleTransform(($size / 96.0), ($size / 96.0))
        $body = New-Object Drawing.Drawing2D.GraphicsPath
        $body.AddLine(25, 8, 59, 8); $body.AddLine(59, 8, 88, 37); $body.AddLine(88, 37, 88, 71)
        $body.AddBezier(88, 71, 88, 81, 80, 89, 70, 89); $body.AddLine(70, 89, 25, 89)
        $body.AddBezier(25, 89, 15, 89, 7, 81, 7, 71); $body.AddLine(7, 71, 7, 26)
        $body.AddBezier(7, 26, 7, 16, 15, 8, 25, 8); $body.CloseFigure()
        $lavender = New-Object Drawing.SolidBrush([Drawing.ColorTranslator]::FromHtml('#A78BFA'))
        $graphics.FillPath($lavender, $body)
        $fold = New-Object Drawing.Drawing2D.GraphicsPath
        $fold.AddLine(59, 8, 59, 26); $fold.AddBezier(59, 26, 59, 32, 64, 37, 70, 37); $fold.AddLine(70, 37, 88, 37); $fold.CloseFigure()
        $cyan = New-Object Drawing.SolidBrush([Drawing.ColorTranslator]::FromHtml('#2DD4BF'))
        $graphics.FillPath($cyan, $fold)
        $flow = New-Object Drawing.Drawing2D.GraphicsPath
        $flow.AddBezier(54, 32, 48, 26, 31, 27, 29, 37)
        $flow.AddBezier(29, 37, 26, 49, 57, 46, 54, 60)
        $flow.AddBezier(54, 60, 52, 71, 35, 74, 26, 66)
        $pen = New-Object Drawing.Pen([Drawing.ColorTranslator]::FromHtml('#0B1020'), 8)
        $pen.StartCap = [Drawing.Drawing2D.LineCap]::Round; $pen.EndCap = [Drawing.Drawing2D.LineCap]::Round; $pen.LineJoin = [Drawing.Drawing2D.LineJoin]::Round
        $graphics.DrawPath($pen, $flow)
        $file = Join-Path $Destination ('stickflow-mark-' + $size + '.png')
        $bitmap.Save($file, [Drawing.Imaging.ImageFormat]::Png)
        if ($size -eq 256) {
            $png = [IO.File]::ReadAllBytes($file)
            $stream = [IO.File]::Create((Join-Path $Destination 'stickflow.ico'))
            $writer = New-Object IO.BinaryWriter($stream)
            try {
                $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]1)
                $writer.Write([byte]0); $writer.Write([byte]0); $writer.Write([byte]0); $writer.Write([byte]0)
                $writer.Write([uint16]1); $writer.Write([uint16]32); $writer.Write([uint32]$png.Length); $writer.Write([uint32]22); $writer.Write($png)
            } finally { $writer.Dispose(); $stream.Dispose() }
        }
    } finally {
        foreach ($item in @($pen, $flow, $cyan, $fold, $lavender, $body)) { if ($item) { $item.Dispose() } }
        $graphics.Dispose(); $bitmap.Dispose()
    }
}
Write-Output ('Identidad exportada: ' + $Destination)
