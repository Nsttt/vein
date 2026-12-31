#Requires -RunAsAdministrator
<#
Installs Vein with install.ps1 as people do, with iex and from a web server, and has it refuse releases that somebody changed.
  powershell -ExecutionPolicy Bypass -File test.ps1 ZIP       ZIP is the package for Windows
It is for a machine that you can throw away, as CI has them: at the end Vein is gone, with its networks and keys.
The package is real. The release around it is made up.
#>
param([Parameter(Mandatory)][string]$Package)
$ErrorActionPreference = 'Stop'
$Package = (Resolve-Path $Package).Path
$vein = "$env:ProgramFiles\Vein\vein.exe"
if ((Test-Path $vein) -or (Test-Path "$env:ProgramData\Vein")) { throw 'Vein is installed here. This test would remove it, and its keys.' }
$work = "$env:SystemDrive\vein-get-test"; $url = 'http://127.0.0.1:18080'; $list = 'vein-release.txt'
$script:failed = 0
function Check($what, $do) { try { & $do | Out-Null; Write-Host "ok    $what" } catch { $script:failed++; Write-Host "FAIL  $what"; Write-Host "      $_" } }
function Put($path, $text) { New-Item -ItemType Directory -Force (Split-Path $path) | Out-Null; [IO.File]::WriteAllText($path, $text) }

New-Item -ItemType Directory $work | Out-Null
$file = Split-Path $Package -Leaf
$version = [regex]::Match($file, '^vein-([0-9.]+)-windows').Groups[1].Value
$sum = (Get-FileHash $Package).Hash.ToLower()
$script = [IO.File]::ReadAllText("$PSScriptRoot\install.ps1") -replace "`r", ''
function New-Release($name, $format, $add) {
    $latest = "$work\web\$name\latest\download"; $all = "$work\web\$name\download\v$version"
    Put "$latest\$list" "vein-release $format`nversion $version`nreleased 2026-01-01`nwindows-amd64 $sum  $file`n"
    New-Item -ItemType Directory $all | Out-Null
    Copy-Item $Package $all
    if ($add) { $f = [IO.File]::OpenWrite("$all\$file"); $f.SetLength($f.Length + $add); $f.Dispose() }
    Put "$work\web\$name\install.ps1" $script.Replace('https://github.com/Nsttt/vein/releases', "$url/$name").Replace('RELEASE_VERSION', $(if ($name -eq 'before') { '99.0.0' } else { $version }))
}
New-Release good 2 0
New-Release other 99 0
New-Release bent 2 1
New-Release before 2 0
New-Release large 2 200000000

$web = Start-Process python -ArgumentList '-m', 'http.server', '18080', '--bind', '127.0.0.1', '--directory', "$work\web" -PassThru -WindowStyle Hidden
try {
    foreach ($i in 1..50) { try { Invoke-WebRequest -UseBasicParsing $url | Out-Null; break } catch { Start-Sleep -Milliseconds 200 } }
    # In a shell of its own that runs no script files, which is how Windows comes.
    function Get-Vein($name) {
        $before = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        try { $said = (& powershell.exe -NoProfile -ExecutionPolicy Restricted -Command "`$ErrorActionPreference = 'Stop'; irm $url/$name/install.ps1 | iex" 2>&1 | ForEach-Object { "$_" }) -join ' ' } finally { $ErrorActionPreference = $before }
        @{ Good = $LASTEXITCODE -eq 0; Said = $said }
    }
    function Refuse($name, $why) {
        $r = Get-Vein $name
        # The console may have broken the lines anywhere.
        if ($r.Good -or ($r.Said -replace '\s', '') -notmatch ($why -replace '\s', '')) { throw $r.Said }
        if ((Test-Path $vein) -or (Test-Path "$env:ProgramFiles\Vein-install-*")) { throw 'it left something behind' }
    }
    function Install { $r = Get-Vein good; if (-not $r.Good) { throw $r.Said }; if (Test-Path "$env:ProgramFiles\Vein-install-*") { throw 'it left something behind' } }
    function Get-Address {
        foreach ($i in 1..100) { $said = & cmd.exe /d /c "`"$vein`" id 2>&1"; if (-not $LASTEXITCODE) { return ($said | Where-Object { $_ -match '^address' }) }; Start-Sleep -Milliseconds 300 }
        throw "the node does not answer: $said"
    }
    Check 'refuses a list in another format' { Refuse other 'has another format' }
    Check 'refuses a release that is older than the one of the site' { Refuse before '99.0.0 is out already' }
    Check 'refuses a changed package' { Refuse bent 'is not the file of the release' }
    Check 'refuses one that would fill the disk' { Refuse large 'it is too large' }
    Check 'installs, and runs' { Install; $script:id = Get-Address; if (-not $script:id) { throw 'no address' } }
    Check 'the same command again keeps the identity' { Install; if ((Get-Address) -ne $script:id) { throw 'another identity' } }
    Check 'purges' {
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:ProgramFiles\Vein\uninstall.ps1" -Purge
        if (Test-Path $vein) { throw 'it is still there' }
    }
} finally { Stop-Process $web -Force; Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue }
exit [int]($script:failed -gt 0)
