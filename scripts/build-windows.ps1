param([string]$FfmpegDirectory)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $project 'package.json') -Raw | ConvertFrom-Json).version
$node = (Get-Command node -ErrorAction Stop).Source
if (-not $FfmpegDirectory) { $FfmpegDirectory = Split-Path -Parent (Get-Command ffmpeg -ErrorAction Stop).Source }
$ffmpeg = Join-Path $FfmpegDirectory 'ffmpeg.exe'
$ffprobe = Join-Path $FfmpegDirectory 'ffprobe.exe'
if (-not (Test-Path -LiteralPath $ffmpeg) -or -not (Test-Path -LiteralPath $ffprobe)) { throw 'Se necesitan ffmpeg.exe y ffprobe.exe para construir el paquete.' }
$stage = Join-Path $project ('dist\windows\build-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$appDir = Join-Path $stage 'StickFlow'
foreach ($sub in @('', 'runtime', 'tools', 'LICENSES')) { New-Item -ItemType Directory -Path (Join-Path $appDir $sub) -Force | Out-Null }
foreach ($name in @('editor-server.cjs', 'crear_sticker.ps1', 'iniciar_editor.ps1', 'sound-sticker-marcador.txt', 'THIRD-PARTY-NOTICES.txt')) { Copy-Item -LiteralPath (Join-Path $project $name) -Destination $appDir }
Copy-Item -LiteralPath (Join-Path $project 'editor') -Destination $appDir -Recurse
Copy-Item -LiteralPath (Join-Path $project 'brand') -Destination $appDir -Recurse
Copy-Item -LiteralPath $node -Destination (Join-Path $appDir 'runtime\node.exe')
Copy-Item -LiteralPath $ffmpeg -Destination (Join-Path $appDir 'tools\ffmpeg.exe')
Copy-Item -LiteralPath $ffprobe -Destination (Join-Path $appDir 'tools\ffprobe.exe')
$ffmpegRoot = Split-Path -Parent $FfmpegDirectory
foreach ($name in @('LICENSE', 'README.txt')) {
    $source = Join-Path $ffmpegRoot $name
    if (-not (Test-Path -LiteralPath $source)) { throw ('Falta ' + $source + '. Usa la distribucion completa de FFmpeg, con sus avisos.') }
    Copy-Item -LiteralPath $source -Destination (Join-Path $appDir ('LICENSES\FFmpeg-' + $name))
}
$nodeVersion = (& $node --version).Trim()
$nodeLicense = Join-Path $appDir 'LICENSES\Node-LICENSE.txt'
Invoke-WebRequest -Uri ('https://raw.githubusercontent.com/nodejs/node/' + $nodeVersion + '/LICENSE') -OutFile $nodeLicense -UseBasicParsing
$binaryInfo = & $ffmpeg -version
$manifest = [ordered]@{
    stickflow = $version
    platform = 'Windows 10/11 x64'
    node = $nodeVersion
    nodeSource = 'https://github.com/nodejs/node/tree/' + $nodeVersion
    ffmpeg = ($binaryInfo -join "`n")
    ffmpegSha256 = (Get-FileHash -LiteralPath $ffmpeg -Algorithm SHA256).Hash
    ffprobeSha256 = (Get-FileHash -LiteralPath $ffprobe -Algorithm SHA256).Hash
    sourceInformation = 'Ver FFmpeg-README.txt: procedencia, commit y configuracion de esta compilacion.'
}
$manifest | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $appDir 'LICENSES\components.json') -Encoding UTF8
@'
StickFlow para Windows

1. Extrae esta carpeta completa.
2. Abre StickFlow.exe.
3. Carga una imagen o video, ajusta el encuadre y pulsa Crear sticker.
El sonido es opcional: activa o desactiva el interruptor Sonido.

No necesitas instalar Node.js, Python, FFmpeg ni ejecutar comandos.
StickFlow abre su editor en tu navegador y procesa los archivos en este equipo.
No muevas StickFlow.exe fuera de esta carpeta: usa los componentes incluidos.

Para enviar el paquete .stickflow, sigue Como enviarlo a WhatsApp dentro del editor.
Ese metodo usa WhatsApp Web en una computadora y un marcador no oficial.

Consulta THIRD-PARTY-NOTICES.txt y LICENSES para los componentes incluidos.
'@ | Set-Content -LiteralPath (Join-Path $appDir 'LEEME.txt') -Encoding UTF8
$launcherCode = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'StickFlow.cs') -Raw).Replace('__STICKFLOW_VERSION__', ($version + '.0'))
$launcherSource = Join-Path $stage 'StickFlow.cs'
$launcherCode | Set-Content -LiteralPath $launcherSource -Encoding UTF8
$compiler = Join-Path ([Runtime.InteropServices.RuntimeEnvironment]::GetRuntimeDirectory()) 'csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) { throw 'No se encontro el compilador de .NET Framework para crear el launcher.' }
& $compiler '/nologo' '/target:winexe' ('/win32icon:' + (Join-Path $project 'editor\assets\stickflow.ico')) ('/out:' + (Join-Path $appDir 'StickFlow.exe')) '/reference:System.Windows.Forms.dll' $launcherSource
if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar StickFlow.exe.' }
$artifacts = Join-Path $project 'artifacts'
New-Item -ItemType Directory -Path $artifacts -Force | Out-Null
$archive = Join-Path $artifacts ('StickFlow-' + $version + '-windows-x64.zip')
Compress-Archive -LiteralPath $appDir -DestinationPath $archive -CompressionLevel Optimal -Force
Write-Output ('Aplicacion: ' + (Join-Path $appDir 'StickFlow.exe'))
Write-Output ('Paquete: ' + $archive)
