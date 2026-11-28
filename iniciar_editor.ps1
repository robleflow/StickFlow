[CmdletBinding(PositionalBinding = $false)]
param([switch]$Quiet, [Parameter(Position = 0, ValueFromRemainingArguments = $true)][string[]]$Files)
$ErrorActionPreference = 'Stop'
$url = 'http://127.0.0.1:43921'
try {
    $bundledNode = Join-Path $PSScriptRoot 'runtime\node.exe'
    $bundledTools = Join-Path $PSScriptRoot 'tools'
    if (Test-Path -LiteralPath $bundledNode) {
        $node = $bundledNode
        $env:PATH = (Split-Path -Parent $bundledNode) + ';' + $bundledTools + ';' + $env:PATH
    } else { $node = (Get-Command node -ErrorAction Stop).Source }
    Get-Command ffmpeg, ffprobe -ErrorAction Stop | Out-Null
    $health = $null
    try { $health = Invoke-RestMethod "$url/api/health" -TimeoutSec 1 } catch { }
    if ($health -and $health.app -ne 'stickflow') { throw 'El puerto 43921 ya esta ocupado. Cierra la version anterior del editor antes de abrir StickFlow.' }
    if (-not $health) {
        $serverPath = Join-Path $PSScriptRoot 'editor-server.cjs'
        Start-Process -FilePath $node -ArgumentList ('"' + $serverPath + '"') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'editor-server.log') -RedirectStandardError (Join-Path $PSScriptRoot 'editor-server.error.log') | Out-Null
        for ($attempt = 0; $attempt -lt 30; $attempt++) {
            Start-Sleep -Milliseconds 250
            try { $health = Invoke-RestMethod "$url/api/health" -TimeoutSec 1; break } catch { }
        }
        if (-not $health -or $health.app -ne 'stickflow') { throw 'No se pudo iniciar StickFlow. Revisa editor-server.error.log.' }
    }
    if ($Files) {
        $absolute = @($Files | ForEach-Object { (Get-Item -LiteralPath $_).FullName })
        $payload = @{ files = $absolute } | ConvertTo-Json -Compress
        $preset = Invoke-RestMethod "$url/api/preset" -Method Post -ContentType 'application/json; charset=utf-8' -Headers @{ 'X-Sticker-Local' = '1' } -Body ([Text.Encoding]::UTF8.GetBytes($payload))
        $url += '/?preset=' + $preset.preset
    }
    Start-Process $url
    exit 0
} catch {
    Write-Host ('ERROR: ' + $_.Exception.Message) -ForegroundColor Red
    if (-not $Quiet) { Read-Host 'Pulsa Enter para cerrar' }
    exit 1
}
