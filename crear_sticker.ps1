[CmdletBinding(PositionalBinding = $false)]
param(
    [string]$VisualStart,
    [string]$AudioStart,
    [string]$Duration,
    [string]$OutputDirectory,
    [string]$Crop,
    [string]$TextOverlay,
    [switch]$WithoutAudio,
    [Parameter(Position = 0, ValueFromRemainingArguments = $true)]
    [string[]]$Files
)
$ErrorActionPreference = 'Stop'
$invariant = [Globalization.CultureInfo]::InvariantCulture

function Convert-Time([string]$Value) {
    $parts = $Value.Trim().Replace(',', '.').Split(':')
    if ($parts.Count -gt 3) { throw 'Usa segundos, mm:ss o hh:mm:ss.' }
    $total = 0.0
    for ($index = 0; $index -lt $parts.Count; $index++) {
        $part = $parts[$index]
        if ($part -notmatch '^\d+(\.\d+)?$') { throw 'Tiempo invalido. Ejemplos: 3.5, 01:20, 00:01:20.' }
        $number = [double]::Parse($part, $invariant)
        if ([double]::IsInfinity($number)) { throw 'Tiempo fuera de rango.' }
        if ($index -gt 0 -and $number -ge 60) { throw 'Los segundos y minutos deben ser menores que 60.' }
        $total = $total * 60 + $number
    }
    return $total
}
function Read-Time([string]$Label, [double]$Default, [string]$Preset, [double]$Minimum, [double]$Maximum) {
    while ($true) {
        $text = $Preset
        if ([string]::IsNullOrWhiteSpace($text)) {
            $text = Read-Host ($Label + ' [' + $Default.ToString('0.###', $invariant) + ']')
            if ([string]::IsNullOrWhiteSpace($text)) { $text = $Default.ToString('0.###', $invariant) }
        }
        try {
            $value = Convert-Time $text
            if ($value -lt $Minimum -or $value -gt $Maximum) { throw ('El valor debe estar entre ' + $Minimum + ' y ' + $Maximum + ' segundos.') }
            return $value
        } catch {
            if (-not [string]::IsNullOrWhiteSpace($Preset)) { throw }
            Write-Host $_.Exception.Message -ForegroundColor Yellow
        }
    }
}
function Get-MediaInfo([string]$Path) {
    $json = & ffprobe -v error -show_entries 'format=duration:stream=codec_type' -of json $Path
    if ($LASTEXITCODE -ne 0) { throw ('No se pudo leer: ' + $Path) }
    return (($json -join "`n") | ConvertFrom-Json)
}
function Get-Length($Info) {
    if (-not $Info.format.duration -or $Info.format.duration -eq 'N/A') { throw 'No se pudo determinar la duracion del archivo.' }
    $length = [double]::Parse([string]$Info.format.duration, $invariant)
    if ($length -le 0) { throw 'El archivo no tiene duracion valida.' }
    return $length
}
function Invoke-FFmpeg([string[]]$Arguments) {
    $previous = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & ffmpeg -hide_banner -loglevel error -nostdin @Arguments
        $code = $LASTEXITCODE
    } finally { $ErrorActionPreference = $previous }
    if ($code -ne 0) { throw ('FFmpeg fallo (codigo ' + $code + '). No uses resultados incompletos.') }
}
function Number([double]$Value) { return $Value.ToString('0.######', $invariant) }
function Align-WebpDuration([string]$Path, [int]$Milliseconds) {
    # La rejilla de fps puede dejar un ultimo fotograma mas largo que el tramo.
    # Solo ajusta su tiempo de exposicion; no acelera el resto de la animacion.
    $bytes = [IO.File]::ReadAllBytes($Path)
    $positions = @()
    $durations = @()
    for ($offset = 12; $offset + 8 -le $bytes.Length;) {
        $tag = [Text.Encoding]::ASCII.GetString($bytes, $offset, 4)
        $size = [BitConverter]::ToUInt32($bytes, $offset + 4)
        if ($offset + 8 + $size -gt $bytes.Length) { throw 'WebP incompleto.' }
        if ($tag -eq 'ANMF' -and $size -ge 16) {
            $position = $offset + 20
            $positions += $position
            $durations += [int]($bytes[$position] + 256 * $bytes[$position + 1] + 65536 * $bytes[$position + 2])
        }
        $offset += 8 + $size + ($size % 2)
    }
    if ($positions.Count -eq 0) { return }
    $total = ($durations | Measure-Object -Sum).Sum
    $last = $durations.Count - 1
    $durations[$last] += $Milliseconds - $total
    if ($durations[$last] -lt 8 -and $last -gt 0) {
        $borrow = 8 - $durations[$last]
        $durations[$last - 1] -= $borrow
        $durations[$last] = 8
    }
    for ($index = 0; $index -lt $positions.Count; $index++) {
        $value = [int]$durations[$index]
        if ($value -lt 8 -or $value -gt 16777215) { throw 'No se pudo ajustar la duracion de los fotogramas.' }
        $position = $positions[$index]
        $bytes[$position] = $value -band 255
        $bytes[$position + 1] = ($value -shr 8) -band 255
        $bytes[$position + 2] = ($value -shr 16) -band 255
    }
    [IO.File]::WriteAllBytes($Path, $bytes)
}

try {
    Get-Command ffmpeg, ffprobe -ErrorAction Stop | Out-Null
    if (-not $Files) { throw 'Selecciona una imagen o un video. El audio es opcional.' }
    $visual = $null
    $audio = $null
    $isVideo = $false
    foreach ($file in $Files) {
        $item = Get-Item -LiteralPath $file
        if ($item.PSIsContainer) { throw 'Selecciona archivos, no carpetas.' }
        $extension = $item.Extension.ToLowerInvariant()
        if ($extension -in '.mp4', '.webm', '.mov', '.mkv', '.avi', '.gif', '.png', '.jpg', '.jpeg', '.webp') {
            if ($visual) { throw 'Selecciona un solo archivo visual y, opcionalmente, un audio.' }
            $visual = $item.FullName
            $isVideo = $extension -in '.mp4', '.webm', '.mov', '.mkv', '.avi', '.gif'
        } elseif ($extension -in '.mp3', '.wav', '.m4a', '.ogg', '.opus', '.flac', '.aac') {
            if ($audio) { throw 'Selecciona una sola pista de audio.' }
            $audio = $item.FullName
        } else { throw ('Formato no reconocido: ' + $extension) }
    }
    if (-not $visual) { throw 'Falta una imagen o un video.' }
    $externalAudio = [bool]$audio
    $visualInfo = Get-MediaInfo $visual
    if (-not ($visualInfo.streams | Where-Object codec_type -eq 'video')) { throw 'El archivo visual no tiene imagen decodificable.' }
    if ($WithoutAudio) { $audio = $null; $externalAudio = $false }
    elseif (-not $audio -and $isVideo -and ($visualInfo.streams | Where-Object codec_type -eq 'audio')) { $audio = $visual }
    $includeAudio = [bool]$audio
    $audioLength = [double]::PositiveInfinity
    if ($includeAudio) {
        $audioInfo = Get-MediaInfo $audio
        if (-not ($audioInfo.streams | Where-Object codec_type -eq 'audio')) { throw 'El archivo de audio no contiene sonido.' }
        $audioLength = Get-Length $audioInfo
    }

    Write-Host "`nVisual: $visual"
    Write-Host "Audio:  $audio"
    Write-Host 'Tiempos en segundos o mm:ss. Enter acepta el valor entre corchetes.'
    $visualOffset = 0.0
    $visualRemaining = [double]::PositiveInfinity
    if ($isVideo) {
        $visualLength = Get-Length $visualInfo
        $visualOffset = Read-Time 'Inicio del video' 0 $VisualStart 0 ([Math]::Max(0, $visualLength - 0.2))
        $visualRemaining = $visualLength - $visualOffset
    } elseif ($VisualStart) { throw 'Una imagen fija no necesita inicio de video.' }
    $audioOffset = 0.0
    if ($includeAudio -and $externalAudio) {
        $audioOffset = Read-Time 'Inicio del audio externo' 0 $AudioStart 0 ([Math]::Max(0, $audioLength - 0.2))
    } elseif ($includeAudio) {
        if ($AudioStart) { throw 'Con el sonido original, el inicio del audio coincide con el del video.' }
        $audioOffset = $visualOffset
        Write-Host ('Sonido original: comienza junto al video en ' + (Number $audioOffset) + ' s.')
    }
    $available = [Math]::Min(10.0, [Math]::Min($visualRemaining, $audioLength - $audioOffset))
    if ($available -lt 0.2) { throw 'Queda menos de 0.2 segundos de material. Elige un inicio anterior.' }
    $selected = 1.0
    if ($isVideo -or $includeAudio) { $selected = Read-Time 'Duracion del sticker (maximo 10 s)' $available $Duration 0.2 10 }
    $target = [Math]::Min($selected, $available)
    if ($target -lt $selected) { Write-Host ('Se acorta a ' + (Number $target) + ' s porque uno de los archivos termina antes.') -ForegroundColor Yellow }
    # Milisegundos comunes para WebP y audio; no se alarga ni se cambia la velocidad.
    $target = [Math]::Floor($target * 1000) / 1000
    if ($OutputDirectory) {
        $out = [IO.Path]::GetFullPath($OutputDirectory)
        if (Test-Path -LiteralPath $out) { throw 'La carpeta de salida ya existe. Elige una carpeta nueva.' }
    } else {
        $out = Join-Path (Split-Path -Parent $visual) ('sound-sticker-' + [guid]::NewGuid().ToString('N').Substring(0, 12))
    }
    New-Item -ItemType Directory -Path $out | Out-Null
    $webp = Join-Path $out 'sticker.webp'
    $ogg = Join-Path $out 'audio.ogg'
    $cropBox = $null
    $filter = 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,setsar=1,format=yuva420p'
    if ($Crop) {
        $cropBox = $Crop | ConvertFrom-Json
        foreach ($key in @('x', 'y', 'width', 'height')) {
            $value = $cropBox.$key
            if ($null -eq $value -or $value -is [string] -or $value -is [bool] -or [double]::IsNaN([double]$value) -or [double]::IsInfinity([double]$value)) { throw 'El encuadre no es valido.' }
        }
        if ($cropBox.x -lt 0 -or $cropBox.y -lt 0 -or $cropBox.width -lt 0.001 -or $cropBox.height -lt 0.001 -or ($cropBox.x + $cropBox.width) -gt 1.00000001 -or ($cropBox.y + $cropBox.height) -gt 1.00000001) { throw 'El encuadre debe quedar dentro de la imagen.' }
        $filter = 'crop=iw*' + (Number $cropBox.width) + ':ih*' + (Number $cropBox.height) + ':iw*' + (Number $cropBox.x) + ':ih*' + (Number $cropBox.y) + ':exact=1,' + $filter
    }
    function Visual-FilterArgs([string]$Chain) {
        if ($TextOverlay) { return @('-i', $TextOverlay, '-filter_complex', ('[0:v:0]' + $Chain + '[base];[base][1:v:0]overlay=0:0:format=auto:repeatlast=1,format=yuva420p[out]'), '-map', '[out]') }
        return @('-map', '0:v:0', '-vf', ($Chain + ',format=yuva420p'))
    }
    if ($isVideo) {
        foreach ($profile in @(@(15, 55, 512), @(15, 30, 512), @(15, 20, 384, 64), @(15, 12, 256, 32), @(15, 8, 192, 16), @(15, 4, 128, 8), @(15, 1, 96, 8), @(15, 0, 64, 4))) {
            $profileFilter = $filter
            $selectedDetail = $profile[2]
            if ($profile[2] -lt 512) { $profileFilter += ',scale=' + $profile[2] + ':' + $profile[2] }
            if ($profile.Count -gt 3) {
                $colorSteps = [int]$profile[3] - 1
                $colorExpression = 'round(val*' + $colorSteps + '/255)*255/' + $colorSteps
                $profileFilter += ',format=rgba,lutrgb=r=' + $colorExpression + ':g=' + $colorExpression + ':b=' + $colorExpression
            }
            if ($profile[2] -lt 512) { $profileFilter += ',scale=512:512:flags=bilinear' }
            Write-Host ('Convirtiendo video: ' + $profile[0] + ' fps, calidad ' + $profile[1] + '...')
            Invoke-FFmpeg (@('-y', '-ss', (Number $visualOffset), '-i', $visual) + (Visual-FilterArgs ('fps=' + $profile[0] + ':start_time=0,' + $profileFilter)) + @('-t', (Number $target), '-c:v', 'libwebp', '-lossless', '0', '-q:v', ([string]$profile[1]), '-loop', '0', '-an', $webp))
            if ((Get-Item -LiteralPath $webp).Length -le 511000) { break }
        }
        if ((Get-Item -LiteralPath $webp).Length -gt 511000) { throw 'El archivo supera el limite de 500 KiB incluso con compresion maxima. No se ha recortado tu seleccion.' }
        Align-WebpDuration $webp ([int][Math]::Round($target * 1000))
    } else {
        foreach ($quality in 85, 65, 45, 25, 10) {
            Invoke-FFmpeg (@('-y', '-i', $visual) + (Visual-FilterArgs $filter) + @('-frames:v', '1', '-c:v', 'libwebp', '-lossless', '0', '-q:v', ([string]$quality), '-an', $webp))
            if ((Get-Item -LiteralPath $webp).Length -le 101400) { break }
        }
        if ((Get-Item -LiteralPath $webp).Length -gt 101400) { throw 'La imagen sigue superando 100 KiB.' }
    }
    if ($includeAudio) {
        Write-Host 'Convirtiendo audio Opus mono a 48 kHz...'
        Invoke-FFmpeg @('-n', '-ss', (Number $audioOffset), '-i', $audio, '-t', (Number $target), '-map', '0:a:0', '-vn', '-af', 'aresample=48000:async=1:first_pts=0,apad', '-c:a', 'libopus', '-ac', '1', '-ar', '48000', '-b:a', '64k', '-application', 'audio', '-f', 'ogg', $ogg)
    }
    [ordered]@{ visual = $visual; audio = $audio; includeAudio = $includeAudio; visualStartSeconds = $visualOffset; audioStartSeconds = $audioOffset; durationSeconds = $(if ($isVideo -or $includeAudio) { $target } else { 0 }); animated = $isVideo; externalAudio = $externalAudio; crop = $cropBox; compressionDetail = $selectedDetail } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $out 'seleccion.json') -Encoding UTF8
    Write-Host "`nListo: $out" -ForegroundColor Green
    if ($includeAudio) { Write-Host ('Duracion: ' + (Number $target) + ' s. Imagen y sonido listos.') }
    else { Write-Host 'Sticker sin sonido listo.' }
    exit 0
} catch {
    Write-Host ('ERROR: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
