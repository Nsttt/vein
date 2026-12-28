#Requires -RunAsAdministrator
<#
Installs Vein as a service that starts with Windows. Run it again to update.
  powershell -ExecutionPolicy Bypass -File install.ps1
It puts the program in "C:\Program Files\Vein" and on the PATH, adds the TAP driver if this Windows does not have it, and
installs and starts the service. Networks and keys are in C:\ProgramData\Vein, which only administrators can read.
It also puts an app in the tray, which starts when somebody logs in, and lets the person at this desktop use it.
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

# Ends the app of everybody who is logged in. Windows does not replace a program that runs.
function Stop-App {
    $ours = @(Get-Process vein-app -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$to\vein-app.exe" })
    # When it is asked, it takes its icon along. That works only on this desktop.
    foreach ($p in $ours) { & "$env:SystemRoot\System32\cmd.exe" /d /c "taskkill.exe /pid $($p.Id) >nul 2>nul" }
    if ($ours) { $ours | Wait-Process -Timeout 3 -ErrorAction SilentlyContinue; $ours | Stop-Process -Force -ErrorAction SilentlyContinue }
}

# Who sits at the desktop where this runs. That may be somebody else than the administrator who let it run. Without a desktop, as over
# SSH, it is who is logged in at the screen, or nobody.
function Find-Person {
    $session = (Get-Process -Id $PID).SessionId
    $people = @(Get-CimInstance Win32_Process -Filter "Name='explorer.exe' AND SessionId=$session" | ForEach-Object { Invoke-CimMethod -InputObject $_ -MethodName GetOwner } |
        Where-Object { $_.ReturnValue -eq 0 -and $_.User } | ForEach-Object { "$($_.Domain)\$($_.User)" } | Select-Object -Unique)
    if ($people.Count -eq 1) { return $people[0] }
    (Get-CimInstance Win32_ComputerSystem).UserName
}

# Starts the app as that person and without the rights of an administrator, which only the task scheduler can do from here.
function Start-App($person, $words) {
    $task = 'Vein app, once'
    $what = @{ Execute = "$to\vein-app.exe" }
    if ($words) { $what.Argument = $words }
    # Otherwise it would not start on a battery, would run behind everything else, and would be ended after three days.
    $how = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -Priority 5 -ExecutionTimeLimit ([TimeSpan]::Zero)
    $who = New-ScheduledTaskPrincipal -UserId $person -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask $task -Action (New-ScheduledTaskAction @what) -Principal $who -Settings $how -Force | Out-Null
    try {
        Start-ScheduledTask $task
        # It starts a moment later. A task that is gone by then starts nothing.
        foreach ($i in 1..20) { if (Get-Process vein-app -ErrorAction SilentlyContinue) { break }; Start-Sleep -Milliseconds 250 }
    } finally { Unregister-ScheduledTask $task -Confirm:$false }
}

# Vein works without the app. So what fails here is said, and stops nothing.
function Try-App($what, $do) { try { & $do } catch { Write-Warning "$what $_"; $script:trouble = $true } }

New-Item -ItemType Directory -Force $to | Out-Null
$update = Test-Path "$to\vein-app.exe"
Try-App 'The app in the tray does not stop:' { Stop-App }
if (Test-Path "$to\vein.exe") { & "$to\vein.exe" service stop; if ($LASTEXITCODE) { throw 'The service does not stop.' } }
# What the apps started, and commands that somebody left open.
Get-Process vein -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$to\vein.exe" } | Stop-Process -Force -ErrorAction SilentlyContinue

if (-not (Find-Driver)) {
    & "$env:SystemRoot\System32\pnputil.exe" /add-driver "$here\driver\OemVista.inf" | Out-Host
    $driver = Find-Driver
    if (-not $driver) { throw 'Windows did not take the TAP driver.' }
    # Tells uninstall.ps1 that it may remove the driver again.
    Set-Content -Encoding ascii "$to\driver-added.txt" $driver
}

Copy-Item "$here\vein.exe", "$here\uninstall.ps1", "$here\README.txt" $to -Force
Try-App 'The app in the tray was not copied:' { Copy-Item "$here\vein-app.exe" $to -Force }
Copy-Item "$here\driver", "$here\doc" $to -Recurse -Force

# Read and written without expanding %NAMES% in it.
$key = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey('SYSTEM\CurrentControlSet\Control\Session Manager\Environment', $true)
$path = $key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
if (($path -split ';') -notcontains $to) { $key.SetValue('Path', ($path.TrimEnd(';') + ";$to"), $key.GetValueKind('Path')) }
$key.Close()
# Changing any variable this way tells running programs to read the PATH again.
[Environment]::SetEnvironmentVariable('VEIN_INSTALL', $null, 'Machine')

# The service writes in this directory if it is there, and any user could have made it before us. rd removes a link and leaves alone what
# it leads to.
$shared = "$env:ProgramData\Vein App"
if (Get-Item -LiteralPath $shared -Force -ErrorAction SilentlyContinue) {
    $owner = (Get-Acl -LiteralPath $shared).GetOwner([Security.Principal.SecurityIdentifier]).Value
    $link = (Get-Item -LiteralPath $shared -Force).Attributes -band [IO.FileAttributes]::ReparsePoint
    if ($link -or $owner -notin 'S-1-5-18', 'S-1-5-32-544') {
        & "$env:SystemRoot\System32\cmd.exe" /d /c rd /s /q "$shared"
        if (Get-Item -LiteralPath $shared -Force -ErrorAction SilentlyContinue) { throw "Another user made $shared. Remove it and try again." }
    }
}

# Before the first start. One that has run, or has a list already, keeps what it has.
if (Test-Path "$here\aorta") {
    # Some hosts of PowerShell 5 take what a program says on stderr for an error.
    try { & "$to\vein.exe" --dir "$env:ProgramData\Vein" start-with "$here\aorta" | Out-Null; if ($LASTEXITCODE) { throw 'see above' } }
    catch { Write-Warning "The list of common hearts was not taken: $_. Vein works without it." }
}

& "$to\vein.exe" service install
if ($LASTEXITCODE) { throw 'The service was not installed.' }
Write-Host 'Vein is running. Open a new elevated prompt and try: vein status'

Try-App 'The Start menu has no Vein:' {
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut("$([Environment]::GetFolderPath('CommonPrograms'))\Vein.lnk")
    $link.TargetPath = "$to\vein-app.exe"
    $link.Description = 'Join and leave Vein networks'
    $link.Save()
}
Try-App 'The app in the tray will not start with Windows:' {
    New-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run -Name Vein -Value "`"$to\vein-app.exe`" --at-login" -PropertyType String -Force | Out-Null
}
$script:person = $null
Try-App 'Cannot find out who is at the desktop:' { $script:person = Find-Person }
if (-not $person) { Write-Host 'Nobody is at the desktop, so nobody may use the app in the tray yet. Allow somebody with: vein app allow USER' }
else {
    # Only the first time. Later an administrator may have decided otherwise, and an uninstall keeps that.
    if (-not $update -and -not (Test-Path $shared)) { Try-App "$person may not use the app in the tray yet:" { & "$to\vein.exe" app allow $person; if ($LASTEXITCODE) { throw "try vein app allow `"$person`"" } } }
    # The first time it shows its window, since Windows hides new icons behind an arrow.
    Try-App 'The app in the tray did not start. It is in the Start menu:' { Start-App $person $(if ($update) { '--at-login' }) }
}
if ($trouble) { Write-Host 'Vein itself is installed and works. Only the app in the tray has the trouble above.' }
