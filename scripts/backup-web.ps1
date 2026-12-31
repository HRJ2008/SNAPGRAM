param([string]$Archive, [string]$RestoreTo)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
Add-Type -AssemblyName System.Security
$dir = Join-Path $env:LOCALAPPDATA 'Snapgram\Backups'
$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser
$node = (Get-Command node.exe).Source
if (-not $Archive) {
    if ($RestoreTo) {throw 'Choose a backup to restore'}
    $data = & $node scripts/backup-web.mjs snapshot
    if ($LASTEXITCODE -ne 0 -or !$data) {throw 'Snapshot failed'}
    $encrypted = [System.Security.Cryptography.ProtectedData]::Protect([Convert]::FromBase64String($data),$null,$scope)
    [IO.Directory]::CreateDirectory($dir) | Out-Null
    $Archive = Join-Path $dir ("web-" + [datetime]::UtcNow.ToString("yyyyMMdd-HHmmss") + ".dpapi")
    [IO.File]::WriteAllBytes($Archive,$encrypted)
    Write-Output $Archive
    $created = $true
}
$plain = [System.Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $Archive).Path),$null,$scope)
[Convert]::ToBase64String($plain) | & $node scripts/backup-web.mjs restore $RestoreTo
if ($LASTEXITCODE -ne 0) {throw 'Restore verification failed'}
if ($created) {
    Get-ChildItem -LiteralPath $dir -File | Where-Object { $_.Name -match '^web-\d{8}-\d{6}\.dpapi$' -and $_.LastWriteTimeUtc -lt [datetime]::UtcNow.AddDays(-14) } | ForEach-Object {Remove-Item -LiteralPath $_.FullName}
}
