#Requires -RunAsAdministrator
<#
Installs, uses, upgrades and removes the package on a real Windows, and looks for what is left behind.
  powershell -ExecutionPolicy Bypass -File test.ps1 DIR       DIR is the unpacked package
It is for a machine that you can throw away, as CI has them: at the end Vein is gone, with its networks and keys. It refuses to run
where Vein is installed already.
#>
param([Parameter(Mandatory)][string]$Package)
$ErrorActionPreference = 'Stop'
$vein = "$env:ProgramFiles\Vein\vein.exe"
$state = "$env:ProgramData\Vein"
if ((Test-Path $vein) -or (Test-Path $state)) { throw 'Vein is installed here. This test would remove it, and its keys.' }
$script:passed = 0; $script:failed = 0

function Check($what, $do) {
    try { & $do | Out-Null; $script:passed++; Write-Host "ok    $what" }
    catch { $script:failed++; Write-Host "FAIL  $what"; Write-Host "      $_" }
}
function Need($true_, $why) { if (-not $true_) { throw $why } }
# A program that writes to stderr is no error to PowerShell 5 this way, and its exit status counts.
function Vein {
    $before = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $said = (& $vein @args 2>&1 | ForEach-Object { "$_" }) -join "`n" } finally { $ErrorActionPreference = $before }
    if ($LASTEXITCODE) { throw "vein $args ended with $LASTEXITCODE`: $said" }
    $said
}
function Wait-For($seconds, $what, $do) {
    $end = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $end) { try { if (& $do) { return } } catch { $script:last = $_ }; Start-Sleep -Milliseconds 300 }
    throw "gave up waiting for $what. $script:last"
}
function Run-Script($file) {
    $before = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $said = (& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $file @args 2>&1 | ForEach-Object { "$_" }) -join "`n" } finally { $ErrorActionPreference = $before }
    if ($LASTEXITCODE) { throw "$file ended with $LASTEXITCODE`: $said" }
    $said
}
function Address { (Vein id) -split "`n" | Where-Object { $_ -match '^address' } }
function Has-Address { [bool](Get-NetIPAddress -IPAddress 10.9.0.1 -ErrorAction SilentlyContinue) }

Check 'installs' { Run-Script "$Package\install.ps1" }
Check 'the service runs' { Wait-For 30 'the node' { Vein status } ; Need ((Get-Service vein).Status -eq 'Running') 'it does not run' }
Check 'the program of the app is there, and in the Start menu' {
    Need (Test-Path "$env:ProgramFiles\Vein\vein-app.exe") 'no vein-app.exe'
    Need (Test-Path "$([Environment]::GetFolderPath('CommonPrograms'))\Vein.lnk") 'nothing in the Start menu'
}
Check 'a network gets an adapter with its address' {
    $script:net = (Vein net new home 10.9.0.0/24 open).Trim()
    Vein join $script:net
    Wait-For 60 'the address' { Has-Address }
}
# Each file by itself: who may not list a directory can still open a file in it by its name.
Check 'only administrators read the keys' {
    $all = @(Get-Item $state) + @(Get-ChildItem $state -Recurse -Force)
    Need ($all.Count -gt 1) 'there are no files'
    foreach ($f in $all) {
        $acl = Get-Acl -LiteralPath $f.FullName
        # An owner may always change who gets in.
        $owner = $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value
        Need ($owner -in 'S-1-5-18', 'S-1-5-32-544') "$($f.FullName) belongs to $owner"
        foreach ($a in $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
            Need ($a.AccessControlType -eq 'Deny' -or $a.IdentityReference.Value -in 'S-1-5-18', 'S-1-5-32-544') "$($a.IdentityReference.Value) may use $($f.FullName)"
        }
    }
}
Check 'this machine answers at it' { Need (Test-Connection 10.9.0.1 -Count 2 -Quiet) 'no answer' }
$script:id = try { Address } catch { '' }
Check 'the network comes back after a restart of the service' {
    Restart-Service vein
    Wait-For 60 'the address' { (Vein status) -and (Has-Address) }
}
Check 'the node comes back when it is killed' {
    $old = (Get-CimInstance Win32_Service -Filter "Name='vein'").ProcessId
    Stop-Process -Id $old -Force
    Wait-For 90 'another process' { $now = (Get-CimInstance Win32_Service -Filter "Name='vein'").ProcessId; $now -and $now -ne $old -and (Vein status) }
}
Check 'an upgrade keeps the identity and the network' {
    Run-Script "$Package\install.ps1"
    Wait-For 60 'the address' { (Vein status) -and (Has-Address) }
    Need ($script:id -and (Address) -eq $script:id) 'another identity'
}
Check 'removes the program, and keeps the identity' {
    Run-Script "$env:ProgramFiles\Vein\uninstall.ps1"
    foreach ($f in 'vein.exe', 'vein-app.exe') { Need (-not (Test-Path "$env:ProgramFiles\Vein\$f")) "$f is still there" }
    Need (-not (Get-Service vein -ErrorAction SilentlyContinue)) 'the service is still there'
    Need (-not (Has-Address)) 'the address is still there'
    Need (Test-Path $state) 'the keys are gone'
}
Check 'installs again, with the same identity' {
    Run-Script "$Package\install.ps1"
    Wait-For 60 'the node' { Vein status }
    Need ($script:id -and (Address) -eq $script:id) 'another identity'
}
Check 'purges, and nothing is left behind' {
    Run-Script "$env:ProgramFiles\Vein\uninstall.ps1" -Purge
    foreach ($p in "$env:ProgramFiles\Vein", $state, "$env:ProgramData\Vein App") { Need (-not (Test-Path $p)) "$p is still there" }
    Need (-not (Get-NetAdapter -Name 'vein*' -ErrorAction SilentlyContinue)) 'an adapter is still there'
    Need (-not (Get-NetFirewallRule -DisplayName 'Vein*' -ErrorAction SilentlyContinue)) 'a rule of the firewall is still there'
}
if ($script:failed) {
    foreach ($log in "$state\vein.log", "$env:SystemRoot\INF\setupapi.dev.log") { if (Test-Path $log) { Write-Host "== $log"; Get-Content $log -Tail 60 } }
}
Write-Host "$script:passed passed, $script:failed failed"
exit [int]($script:failed -gt 0)
