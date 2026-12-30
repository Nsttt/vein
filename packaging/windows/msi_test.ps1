#Requires -RunAsAdministrator
<#
Installs, updates and removes the .msi on a real Windows, without its window, and looks for what is left behind.
  powershell -ExecutionPolicy Bypass -File msi_test.ps1 MSI LATER       LATER is another one with a higher version
It is for a machine that you can throw away, as CI has them: at the end Vein is gone, with its networks and keys. test.ps1 looks at what Vein
does once it is installed.
#>
param([Parameter(Mandatory)][string]$Package, [Parameter(Mandatory)][string]$Later)
$ErrorActionPreference = 'Stop'
$to = "$env:ProgramFiles\Vein"; $pack = "$env:ProgramFiles\Vein Setup*"; $state = "$env:ProgramData\Vein"
if ((Test-Path $to) -or (Test-Path $state)) { throw 'Vein is installed here. This test would remove it, and its keys.' }
$script:failed = 0; $msilog = "$env:TEMP\vein-msi.log"; $setuplog = "$env:SystemRoot\Logs\vein-setup.log"
function Need($true_, $why) { if (-not $true_) { throw $why } }
function Check($what, $do) {
    try { & $do | Out-Null; Write-Host "ok    $what" }
    catch {
        $script:failed++; Write-Host "FAIL  $what"; Write-Host "      $_"
        if (Test-Path $setuplog) { Write-Host "== $setuplog"; Get-Content $setuplog -Tail 30 | Out-Host }
        # That is what the step says that failed. The end of this long file says nothing.
        if (Test-Path $msilog) { Write-Host "== $msilog"; Select-String -Path $msilog -Pattern 'return value 3|Error 1\d\d\d' -Context 6, 1 | Select-Object -First 4 | Out-Host }
    }
}
function Msi($do, $file) { (Start-Process msiexec.exe -ArgumentList $do, "`"$file`"", '/qn', '/norestart', '/l*v', "`"$msilog`"" -Wait -PassThru).ExitCode }
# What the settings of Windows list under the installed apps.
function Entries { @(Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -eq 'Vein' }) }
function Address {
    foreach ($i in 1..100) {
        if (Test-Path "$to\vein.exe") { $said = & cmd.exe /d /c "`"$to\vein.exe`" id 2>&1"; if (-not $LASTEXITCODE) { return ($said | Where-Object { $_ -match '^address' }) } }
        Start-Sleep -Milliseconds 300
    }
    throw "the node does not answer: $said"
}
$version = [regex]::Match((Split-Path $Package -Leaf), '^vein-([0-9.]+)\.msi$').Groups[1].Value
$next = [regex]::Match((Split-Path $Later -Leaf), '^vein-([0-9.]+)\.msi$').Groups[1].Value

Check 'installs, and the service runs' {
    $code = Msi '/i' $Package; Need ($code -eq 0) "msiexec ended with $code"
    $script:id = Address; Need $script:id 'no address'
    Need ((Get-Service vein).Status -eq 'Running') 'it does not run'
}
Check 'only administrators may write its log' {
    foreach ($p in $setuplog, (Split-Path $setuplog)) {
        foreach ($a in (Get-Acl $p).GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
            $writes = [int]($a.FileSystemRights -band ([Security.AccessControl.FileSystemRights]'WriteData, AppendData, Delete, ChangePermissions, TakeOwnership'))
            Need ($a.AccessControlType -eq 'Deny' -or -not $writes -or $a.IdentityReference.Value -match '^S-1-5-(18|32-544|80-.*|21-.*-500)$|^S-1-3-0$') "$($a.IdentityReference.Value) may write to $p"
        }
    }
}
Check 'is among the installed apps' { $e = @(Entries); Need ($e.Count -eq 1 -and $e[0].DisplayVersion -eq $version) "found: $($e | ForEach-Object DisplayVersion)" }
Check 'a newer one goes over it, as the same machine' {
    $code = Msi '/i' $Later; Need ($code -eq 0) "msiexec ended with $code"
    Need ((Address) -eq $script:id) 'another identity'
    $there = @(Get-Item $pack | ForEach-Object Name); Need ("$there" -eq "Vein Setup $next") "these are there: $there"
    $e = @(Entries); Need ($e.Count -eq 1 -and $e[0].DisplayVersion -eq $next) "found: $($e | ForEach-Object DisplayVersion)"
}
Check 'an older one does not go over a newer one' {
    Need ((Msi '/i' $Package) -ne 0) 'it did'
    Need ((Address) -eq $script:id -and @(Entries)[0].DisplayVersion -eq $next) 'something changed'
}
Check 'is removed as other apps are, and the identity stays' {
    $code = Msi '/x' $Later; Need ($code -eq 0) "msiexec ended with $code"
    foreach ($p in $to, $pack, "$([Environment]::GetFolderPath('CommonPrograms'))\Vein.lnk") { Need (-not (Test-Path $p)) "$p is still there" }
    Need (-not (Entries)) 'it is still among the installed apps'
    Need (-not (Get-Service vein -ErrorAction SilentlyContinue)) 'the service is still there'
    Need (Test-Path "$state\identity") 'the identity is gone'
}
Check 'installs again as the same machine' {
    $code = Msi '/i' $Package; Need ($code -eq 0) "msiexec ended with $code"
    Need ((Address) -eq $script:id) 'another identity'
}
Check 'is removed as well when somebody has run uninstall.ps1 before, with -Purge' {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$to\uninstall.ps1" -Purge
    $code = Msi '/x' $Package; Need ($code -eq 0) "msiexec ended with $code"
    foreach ($p in $to, $pack, $state) { Need (-not (Test-Path $p)) "$p is still there" }
    Need (-not (Entries)) 'it is still among the installed apps'
}
exit [int]($script:failed -gt 0)
