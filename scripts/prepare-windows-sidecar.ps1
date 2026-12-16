$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$bin = Join-Path $root 'src-tauri/binaries'
$notices = Join-Path $bin 'yt-dlp-notices'
New-Item -ItemType Directory -Force -Path $bin, $notices | Out-Null
function Get-VerifiedFile([string]$Url, [string]$Destination, [string]$Sha256) {
    $temp = "$Destination.download"
    try {
        Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $temp
        $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $temp).Hash.ToLowerInvariant()
        if ($actual -ne $Sha256.ToLowerInvariant()) { throw "SHA-256 mismatch for $Url" }
        Move-Item -LiteralPath $temp -Destination $Destination -Force
        Write-Host "Verified SHA-256: $actual ($([IO.Path]::GetFileName($Destination)))"
    } finally {
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force }
    }
}
# Digests independently recorded from the immutable official release asset
# and the tagged upstream license source, 17 December 2026.
Get-VerifiedFile 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe' `
    (Join-Path $bin 'yt-dlp-x86_64-pc-windows-msvc.exe') `
    '4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6'
Get-VerifiedFile 'https://raw.githubusercontent.com/yt-dlp/yt-dlp/2026.12.12/LICENSE' `
    (Join-Path $notices 'LICENSE') `
    '7e12e5df4bae12cb21581ba157ced20e1986a0508dd10d0e8a4ab9a4cf94e85c'
Get-VerifiedFile 'https://raw.githubusercontent.com/yt-dlp/yt-dlp/2026.12.12/THIRD_PARTY_LICENSES.txt' `
    (Join-Path $notices 'THIRD_PARTY_LICENSES.txt') `
    '510233b06ab5222b087d3384ac82ee3f369fde9991fb71e08175d88b72383584'
@'
yt-dlp 2026.12.12, upstream Windows x64 release
Source: https://github.com/yt-dlp/yt-dlp/tree/2026.12.12
Release: https://github.com/yt-dlp/yt-dlp/releases/tag/2026.12.12
'@ | Set-Content -LiteralPath (Join-Path $notices 'SOURCE.txt') -Encoding UTF8
