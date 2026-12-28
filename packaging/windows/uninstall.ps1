#Requires -RunAsAdministrator
<#
Removes Vein: the service, its adapters, routes, name server and firewall rules, the program, the app in the tray, and the
TAP driver if install.ps1 added it and nobody else uses it.
  powershell -ExecutionPolicy Bypass -File "C:\Program Files\Vein\uninstall.ps1" [-Purge]
Networks and keys stay in C:\ProgramData\Vein, and who may use the app in C:\ProgramData\Vein App, unless you say -Purge.
Without them this computer gets a new address.
#>
param([switch]$Purge)
$ErrorActionPreference = 'Stop'
$to = "$env:ProgramFiles\Vein"
Set-Location $env:SystemRoot

# The app of everybody who is logged in. When it is asked, it takes its icon along. That works only on this desktop.
$apps = @(Get-Process vein-app -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$to\vein-app.exe" })
foreach ($p in $apps) { & "$env:SystemRoot\System32\cmd.exe" /d /c "taskkill.exe /pid $($p.Id) >nul 2>nul" }
if ($apps) { $apps | Wait-Process -Timeout 3 -ErrorAction SilentlyContinue; $apps | Stop-Process -Force -ErrorAction SilentlyContinue }
Remove-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run -Name Vein -ErrorAction SilentlyContinue
Remove-Item "$([Environment]::GetFolderPath('CommonPrograms'))\Vein.lnk" -Force -ErrorAction SilentlyContinue

if (Test-Path "$to\vein.exe") {
    & "$to\vein.exe" service uninstall
    if ($LASTEXITCODE) { throw 'The service was not removed.' }
    # Some routers keep a port open until somebody removes that, and only the program can. It gives up after a few seconds.
    & "$to\vein.exe" --dir "$env:ProgramData\Vein" take-back | Out-Null
}
# What the apps started, and commands that somebody left open.
Get-Process vein -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$to\vein.exe" } | Stop-Process -Force -ErrorAction SilentlyContinue

if (Test-Path "$to\driver-added.txt") {
    $driver = (Get-Content "$to\driver-added.txt" -First 1).Trim()
    $used = Get-PnpDevice -Class Net -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains 'root\tap0901' -or $_.HardwareID -contains 'tap0901' }
    if ($used) { Write-Host 'The TAP driver stays: another program uses it.' }
    elseif ($driver -match '^oem\d+\.inf$') {
        & "$env:SystemRoot\System32\pnputil.exe" /delete-driver $driver | Out-Host
        # What the driver package leaves behind once no device uses it.
        if (Test-Path HKLM:\SYSTEM\CurrentControlSet\Services\tap0901) { & "$env:SystemRoot\System32\sc.exe" delete tap0901 | Out-Null }
        Remove-Item "$env:SystemRoot\System32\drivers\tap0901.sys" -Force -ErrorAction SilentlyContinue
    }
}

$key = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey('SYSTEM\CurrentControlSet\Control\Session Manager\Environment', $true)
$path = $key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
$rest = ($path -split ';' | Where-Object { $_ -ne $to }) -join ';'
if ($rest -ne $path) { $key.SetValue('Path', $rest, $key.GetValueKind('Path')) }
$key.Close()
[Environment]::SetEnvironmentVariable('VEIN_INSTALL', $null, 'Machine')

# With -Purge it may be gone already.
if (Test-Path $to) { Remove-Item $to -Recurse -Force }
# rd removes a link and leaves alone what it leads to. If Vein was never installed, any user could have put one there.
$kept = foreach ($d in "$env:ProgramData\Vein", "$env:ProgramData\Vein App") {
    if (-not (Get-Item -LiteralPath $d -Force -ErrorAction SilentlyContinue)) { continue }
    if (-not $Purge) { $d; continue }
    & "$env:SystemRoot\System32\cmd.exe" /d /c rd /s /q "$d"
    if (Get-Item -LiteralPath $d -Force -ErrorAction SilentlyContinue) { Write-Warning "$d is still there." }
}
Write-Host 'Vein is gone.'
if ($kept) { Write-Host "These stay, for the next time: $($kept -join ' and '). With -Purge they go too." }
