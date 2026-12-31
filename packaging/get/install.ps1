<#
Installs the newest Vein, or updates the one that is here, on Windows 10 and 11. In a PowerShell that was opened with "Run as administrator":
  irm https://vein.nstlopez.com/install.ps1 | iex
It takes the package from the releases on GitHub, and installs only what has the sum that the release says.
https://vein.nstlopez.com/docs/start/install/ says how to do the same by hand.
#>
# In a block of its own: what is set here is gone afterwards, and half a script does nothing. `exit` would close the window.
& {
    $ErrorActionPreference = 'Stop'
    $releases = 'https://github.com/Nsttt/vein/releases'
    $list = 'vein-release.txt'
    # web/site/scripts/sources.mjs puts the version here that the site offers. An older one is not the newest, whoever says so.
    $least = 'RELEASE_VERSION'
    $me = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
    if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Open PowerShell with "Run as administrator", and try again.' }
    if ($env:PROCESSOR_ARCHITECTURE -ne 'AMD64' -or [Environment]::OSVersion.Version.Major -lt 10) { throw 'Vein needs Windows 10 or 11 on x86-64.' }
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    # Only administrators can write there, so no other program changes a file between the check and the installation.
    $work = "$env:ProgramFiles\Vein-install-$([Guid]::NewGuid().ToString('N'))"
    New-Item -ItemType Directory $work | Out-Null
    try {
        # At most $most bytes, since nobody has checked yet what comes: it must not fill the disk.
        function Get-Part($from, $name, $most) {
            $answer = $in = $out = $null
            try {
                $answer = [Net.WebRequest]::Create("$releases/$from/$name").GetResponse()
                $in = $answer.GetResponseStream(); $out = [IO.File]::Create("$work\$name")
                $part = New-Object byte[] 65536
                while (($n = $in.Read($part, 0, $part.Length)) -gt 0) { if (($most -= $n) -lt 0) { throw 'it is too large' }; $out.Write($part, 0, $n) }
            } catch { throw "$name was not loaded: $_" }
            finally { foreach ($s in $out, $in, $answer) { if ($s) { $s.Dispose() } } }
        }
        Get-Part 'latest/download' $list 100000
        $lines = [IO.File]::ReadAllText("$work\$list") -split "`n"
        if ($lines[0] -cne 'vein-release 2') { throw 'The list of the newest release has another format: load this script again.' }
        $version = ($lines -cmatch '^version ')[0].Substring(8)
        if ([version]$version -lt [version]$least) { throw "The list names Vein $version as the newest, and $least is out already, so nothing was installed. Look at $releases" }
        $row = @($lines -cmatch '^windows-amd64 [0-9a-f]{64}  [A-Za-z0-9._-]+$')
        if ($row.Count -ne 1) { throw "Vein $version has no package for Windows." }
        $null, $sum, $null, $file = $row[0] -split ' '

        Write-Host "Loading $file"
        Get-Part "download/v$version" $file 100000000
        # Neither Get-FileHash nor Expand-Archive: a Windows that runs no scripts may not load them.
        $sha = [Security.Cryptography.SHA256]::Create()
        $have = [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes("$work\$file"))) -replace '-', ''
        if ($have -ne $sum) { throw "$file is not the file of the release, so nothing was installed." }
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory("$work\$file", "$work\new")
        & "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$work\new\vein\install.ps1" | Out-Host
        if ($LASTEXITCODE) { throw 'Vein was not installed: see above.' }
        Write-Host "Vein $version is installed."
    } finally { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue }
}
