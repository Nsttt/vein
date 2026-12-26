#Requires -RunAsAdministrator
<#
Installs, uses, upgrades and removes the package on a real Windows, and looks for what is left behind.
  powershell -ExecutionPolicy Bypass -File test.ps1 DIR       DIR is the unpacked package
It is for a machine that you can throw away, as CI has them: at the end Vein is gone, with its networks and keys. It refuses to run
where Vein is installed already.
#>
param([Parameter(Mandatory)][string]$Package)
$ErrorActionPreference = 'Stop'
$Package = (Resolve-Path $Package).Path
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
Check 'the license is there' { Need ((Get-Content "$env:ProgramFiles\Vein\doc\LICENSE.txt" -TotalCount 1) -eq 'MIT License') 'another license' }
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
Check 'the network moves to another range and back, and the old address goes' {
    $six = @(Get-NetIPAddress -InterfaceIndex (Get-NetIPAddress -IPAddress 10.9.0.1).InterfaceIndex -AddressFamily IPv6 | Where-Object PrefixLength -eq 48).IPAddress
    foreach ($step in @('10.19.0', '10.9.0'), @('10.9.0', '10.19.0')) {
        $new, $old = $step
        # The last word of the preview is the plan.
        $plan = ((Vein net subnet $script:net "$new.0/24").Trim() -split '\s+')[-1]
        Need (Get-NetIPAddress -IPAddress "$old.1" -ErrorAction SilentlyContinue) 'the preview changed something'
        Vein net subnet $script:net "$new.0/24" $plan
        Wait-For 20 "$new.1" { Get-NetIPAddress -IPAddress "$new.1" -ErrorAction SilentlyContinue }
        Wait-For 20 "the end of $old.1" { -not (Get-NetIPAddress -IPAddress "$old.1" -ErrorAction SilentlyContinue) }
        Need (-not (Get-NetRoute -DestinationPrefix "$old.0/24" -ErrorAction SilentlyContinue)) 'the old route is still there'
        Need (Get-NetIPAddress -IPAddress $six -ErrorAction SilentlyContinue) 'the IPv6 address went too'
        Wait-For 10 'an answer' { Test-Connection "$new.1" -Count 1 -Quiet }
    }
}
# With the very commands that the lines end with.
function Idle($family) { (Vein status) -split "`n" | Where-Object { $_ -like "problem: *does not forward $family.*" } }
Check 'a route through this machine is a problem until it forwards, for IPv4 and for IPv6' {
    $at = Get-NetIPAddress -IPAddress 10.9.0.1
    $six = (Get-NetIPAddress -InterfaceIndex $at.InterfaceIndex -AddressFamily IPv6 | Where-Object PrefixLength -eq 48).IPAddress
    Need (-not (Idle 'IPv')) 'a problem without a route'
    Vein net route $script:net add 192.168.77.0/24 via 10.9.0.1
    Vein net route $script:net add 192.168.88.0/24 via 10.9.0.9
    Vein net route $script:net add fd99:7::/64 via $six
    foreach ($family in 'IPv4', 'IPv6') { Wait-For 15 "the line about $family" { Idle $family } }
    Need ((Idle 'IPv4') -like '*sends 192.168.77.0/24 through*') "another route: $(Idle 'IPv4')"
    foreach ($family in 'IPv4', 'IPv6') {
        Need ((Idle $family) -match 'turn it on: (Set-NetIPInterface .+), in PowerShell') "no command: $(Idle $family)"
        Invoke-Expression $Matches[1]
        Wait-For 15 "the end of the line about $family" { (Vein status) -and -not (Idle $family) }
        if ($family -eq 'IPv4') { Need (Idle 'IPv6') 'the line about IPv6 went too' }
    }
}
Check 'a member is found by its name without a name server, and other names go where they went' {
    $me = ((Address) -split '\s+')[1]
    function Finds($name) { try { @(Resolve-DnsName $name -DnsOnly -ErrorAction Stop | Where-Object IPAddress).IPAddress } catch { } }
    Vein net name $script:net $me 'Test PC'
    Need (-not (Finds 'test-pc.home.internal')) 'it is found without leave'
    Vein set $script:net allowDNS=1
    Wait-For 30 'the name' { Clear-DnsClientCache; (Finds 'test-pc.home.internal') -contains '10.9.0.1' }
    Need (@(Finds 'test-pc.home.internal').Count -eq 2) "not both addresses: $(Finds 'test-pc.home.internal')"
    Need (Test-Connection 'test-pc.home.internal' -Count 1 -Quiet) 'programs do not find it'
    Need (-not (Finds 'nobody.home.internal')) 'a name that nobody has is found'
    Need (Finds 'example.com') 'other names are not found any more'
    Vein net name $script:net $me 'Other PC'
    Wait-For 60 'the new name' { Finds 'other-pc.home.internal' }
    Wait-For 60 'the end of the old one' { -not (Finds 'test-pc.home.internal') }
    Vein set $script:net allowDNS=0
    Wait-For 30 'the end of the names' { Clear-DnsClientCache; -not (Finds 'other-pc.home.internal') }
}
$script:id = try { Address } catch { '' }
Check 'the network comes back after a restart of the service' {
    Restart-Service vein
    Wait-For 60 'the address' { (Vein status) -and (Has-Address) }
}
Check 'and it forwards as before' { Start-Sleep 12; Need (-not (Idle 'IPv')) "it does not: $(Idle 'IPv')" }
Check 'the node comes back when it is killed' {
    $old = (Get-CimInstance Win32_Service -Filter "Name='vein'").ProcessId
    Stop-Process -Id $old -Force
    Wait-For 90 'another process' { $now = (Get-CimInstance Win32_Service -Filter "Name='vein'").ProcessId; $now -and $now -ne $old -and (Vein status) }
}
Check 'an upgrade keeps the identity, the network and the settings' {
    Vein set $script:net allowGlobal=1
    # Without a mark at the start, which PowerShell 5 would put there.
    [IO.File]::WriteAllText("$state\vein.conf", '{"machineName": "box"}')
    Run-Script "$Package\install.ps1"
    Wait-For 60 'the address' { (Vein status) -and (Has-Address) }
    Need ($script:id -and (Address) -eq $script:id) 'another identity'
    Need ((Vein get $script:net allowGlobal).Trim() -eq '1') 'the setting of the network is gone'
    Wait-For 20 'the name from vein.conf' { (Vein net members home) -match 'box \(Windows' }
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
# Last, with a machine that is new again. The program makes the list itself, and nobody answers at such an address.
$list = "$env:TEMP\vein-list"
Check 'a package with a list of common hearts' {
    New-Item -ItemType Directory $list | Out-Null
    $vein = "$Package\vein.exe"
    Push-Location $list
    try { Vein --dir "$list\node" artery init --aorta 203.0.113.5:9797; Vein artery sign aorta.json } finally { Pop-Location }
    Copy-Item "$list\aorta" $Package
}
Check 'a new machine starts with it' {
    Run-Script "$Package\install.ps1"
    Wait-For 60 'the node' { Vein status }
    Need ((Get-FileHash "$state\aorta").Hash -eq (Get-FileHash "$list\aorta").Hash) 'another list'
    Need ((Vein status --json) -match '"aorta":"[^"]') 'the node does not use it'
}
Check 'an update does not bring it back to who has taken it away' {
    Remove-Item "$state\aorta"
    Run-Script "$Package\install.ps1"
    Wait-For 60 'the node' { Vein status }
    Need (-not (Test-Path "$state\aorta")) 'it is back'
}
Check 'purges that too' {
    Run-Script "$env:ProgramFiles\Vein\uninstall.ps1" -Purge
    foreach ($p in "$env:ProgramFiles\Vein", $state) { Need (-not (Test-Path $p)) "$p is still there" }
}
Remove-Item $list, "$Package\aorta" -Recurse -Force -ErrorAction SilentlyContinue
if ($script:failed) {
    foreach ($log in "$state\vein.log", "$env:SystemRoot\INF\setupapi.dev.log") { if (Test-Path $log) { Write-Host "== $log"; Get-Content $log -Tail 60 } }
}
Write-Host "$script:passed passed, $script:failed failed"
exit [int]($script:failed -gt 0)
