#Requires -RunAsAdministrator
<#
Installs Vein as a service that starts with Windows. Run it again to update.
  powershell -ExecutionPolicy Bypass -File install.ps1
It puts the program in "C:\Program Files\Vein" and on the PATH, adds the TAP driver if this Windows does not have it, and
installs and starts the service. Networks and keys are in C:\ProgramData\Vein, which only administrators can read.
#>
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$to = "$env:ProgramFiles\Vein"
if ($env:PROCESSOR_ARCHITECTURE -ne 'AMD64' -or [Environment]::OSVersion.Version.Major -lt 10) { throw 'Vein needs Windows 10 or 11 on x86-64.' }

# The copy of our driver that Windows keeps, if it has one. OpenVPN installs the same files.
function Find-Driver {
    $ours = (Get-FileHash "$here\driver\OemVista.inf").Hash
    Get-ChildItem "$env:SystemRoot\INF\oem*.inf" | Where-Object { (Get-FileHash $_.FullName).Hash -eq $ours } | Select-Object -First 1 -ExpandProperty Name
}

New-Item -ItemType Directory -Force $to | Out-Null
if (Test-Path "$to\vein.exe") { & "$to\vein.exe" service stop; if ($LASTEXITCODE) { throw 'The service does not stop.' } }

if (-not (Find-Driver)) {
    & "$env:SystemRoot\System32\pnputil.exe" /add-driver "$here\driver\OemVista.inf" | Out-Host
    $driver = Find-Driver
    if (-not $driver) { throw 'Windows did not take the TAP driver.' }
    # Tells uninstall.ps1 that it may remove the driver again.
    Set-Content -Encoding ascii "$to\driver-added.txt" $driver
}

Copy-Item "$here\vein.exe", "$here\uninstall.ps1", "$here\README.txt" $to -Force
Copy-Item "$here\driver", "$here\doc" $to -Recurse -Force

# Read and written without expanding %NAMES% in it.
$key = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey('SYSTEM\CurrentControlSet\Control\Session Manager\Environment', $true)
$path = $key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
if (($path -split ';') -notcontains $to) { $key.SetValue('Path', ($path.TrimEnd(';') + ";$to"), $key.GetValueKind('Path')) }
$key.Close()
# Changing any variable this way tells running programs to read the PATH again.
[Environment]::SetEnvironmentVariable('VEIN_INSTALL', $null, 'Machine')

& "$to\vein.exe" service install
if ($LASTEXITCODE) { throw 'The service was not installed.' }
Write-Host 'Vein is running. Open a new elevated prompt and try: vein status'
