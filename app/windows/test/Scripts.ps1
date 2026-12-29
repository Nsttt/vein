# Reads install.ps1 and uninstall.ps1, and runs them on Linux with stand-ins for what only Windows has. This shows what they do in which
# order and what happens when something fails. It does not show that Windows does what they ask for.
#   pwsh Scripts.ps1 DIRECTORY-OF-THE-SCRIPTS
param($from)
$ErrorActionPreference = 'Stop'
$passed = 0

foreach ($f in 'install.ps1', 'uninstall.ps1') {
    $wrong = $null
    [void][Management.Automation.Language.Parser]::ParseFile("$from/$f", [ref]$null, [ref]$wrong)
    if ($wrong) { throw "$f`: $wrong" }
    # Windows PowerShell 5.1 reads a script without a mark as the code page of the machine.
    if ((Get-Content -Raw "$from/$f") -match '[^\x00-\x7f]') { throw "$f has letters that are not ASCII" }
}

$global:log = [Collections.Generic.List[string]]::new()
function global:Note($what) { $global:log.Add($what) }

# ---- Stand-ins ----

function global:Get-Process($Name, $Id, $ErrorAction) {
    if ($Id) { return [pscustomobject]@{ SessionId = 3 } }
    if ($Name -eq 'vein-app' -and $global:started) { return [pscustomobject]@{ Id = 77; Path = "$env:ProgramFiles\Vein\vein-app.exe" } }
    if ($global:running) { [pscustomobject]@{ Id = 42; Path = "$env:ProgramFiles\Vein\$Name.exe" }; [pscustomobject]@{ Id = 43; Path = "C:\elsewhere\$Name.exe" } }
}
function global:Wait-Process { param([Parameter(ValueFromPipeline)]$p, $Timeout) process { } }
function global:Stop-Process { param([Parameter(ValueFromPipeline)]$p, [switch]$Force) process { Note "stop $($p.Path -replace '.*\\') $($p.Id)"; $global:running = $global:running -and $p.Path -notlike '*vein.exe' } }
function global:Get-CimInstance($Class, $Filter) {
    if ($Class -eq 'Win32_ComputerSystem') { return [pscustomobject]@{ UserName = $global:console } }
    if ($Filter -ne "Name='explorer.exe' AND SessionId=3") { throw "asked for $Filter" }
    $global:desktop
}
function global:Invoke-CimMethod { param($InputObject, $MethodName) [pscustomobject]@{ ReturnValue = 0; Domain = 'PC'; User = $InputObject } }
function global:New-ScheduledTaskSettingsSet { param([switch]$AllowStartIfOnBatteries, [switch]$DontStopIfGoingOnBatteries, $Priority, $ExecutionTimeLimit) "battery=$AllowStartIfOnBatteries,$DontStopIfGoingOnBatteries priority=$Priority limit=$ExecutionTimeLimit" }
function global:New-ScheduledTaskPrincipal($UserId, $LogonType, $RunLevel) { "$UserId $LogonType $RunLevel" }
function global:New-ScheduledTaskAction($Execute, $Argument) { "[$Execute] [$Argument]" }
function global:Register-ScheduledTask { param($TaskName, $Action, $Principal, $Settings, [switch]$Force) if ($global:fail -contains 'task') { throw 'no scheduler' }; Note "task $Action as $Principal $Settings" }
function global:Start-ScheduledTask($TaskName) { Note 'task starts'; $global:started = $true }
function global:Unregister-ScheduledTask { param($TaskName, [switch]$Confirm) Note 'task goes' }
function global:Start-Sleep { }
function global:Get-PnpDevice { }
function global:New-ItemProperty { param($Path, $Name, $Value, $PropertyType, [switch]$Force) Note "run $Value" }
function global:Remove-ItemProperty { param($Path, $Name, $ErrorAction) Note "run goes" }
function global:New-Object { param($TypeName, $ComObject)
    if ($global:fail -contains 'link') { throw 'no shell' }
    $shell = [pscustomobject]@{}
    $shell | Add-Member -PassThru ScriptMethod CreateShortcut { param($at) $l = [pscustomobject]@{ TargetPath = ''; Description = ''; At = $at }; $l | Add-Member -PassThru ScriptMethod Save { Note "link to $($this.TargetPath)"; Set-Content $this.At link } }
}
function global:Get-Acl($LiteralPath) { [pscustomobject]@{} | Add-Member -PassThru ScriptMethod GetOwner { param($t) [pscustomobject]@{ Value = $global:owner } } }
function global:Get-FakeRegistry { [pscustomobject]@{} | Add-Member -PassThru ScriptMethod OpenSubKey { param($k, $w) $o = [pscustomobject]@{}
    $o | Add-Member ScriptMethod GetValue { $global:path }; $o | Add-Member ScriptMethod GetValueKind { 'ExpandString' }; $o | Add-Member ScriptMethod SetValue { param($n, $v, $kind) $global:path = $v }
    $o | Add-Member -PassThru ScriptMethod Close { } } }

# ---- A machine for each run ----

function New-Machine {
    $global:root = "/tmp/m$([guid]::NewGuid())"
    $env:ProgramFiles = "$root/pf"; $env:ProgramData = "$root/pd"; $env:SystemRoot = "$root/win"; $env:PROCESSOR_ARCHITECTURE = 'AMD64'
    foreach ($d in 'pf', 'pd', 'win/System32', 'win/INF', 'programs', 'pack/driver', 'pack/doc') { New-Item -ItemType Directory "$root/$d" | Out-Null }
    'inf' | Set-Content "$root/pack/driver/OemVista.inf"; 'inf' | Set-Content "$root/win/INF/oem7.inf"
    'readme' | Set-Content "$root/pack/README.txt"; 'app' | Set-Content "$root/pack/vein-app.exe"
    # vein.exe writes down its arguments, and fails when there is a file "fail-app".
    "#!/bin/sh`nprintf '%s\n' `"vein `$*`" >>$root/native`ncase `$1 in app) [ ! -e $root/fail-app ];; --dir) [ ! -e $root/fail-list ];; esac" | Set-Content "$root/pack/vein.exe"
    # cmd.exe removes directories as rd does: a link, and not what it leads to.
    "#!/bin/sh`nprintf '%s\n' `"cmd `$*`" >>$root/native`ncase `"`$*`" in *' rd /s /q '*) for d; do :; done; d=`$(printf %s `"`$d`" | tr '\\\\' /); if [ -L `"`$d`" ]; then rm `"`$d`"; else rm -rf `"`$d`"; fi;; esac" | Set-Content "$root/win/System32/cmd.exe"
    foreach ($f in 'install.ps1', 'uninstall.ps1') {
        (Get-Content -Raw "$from/$f").Replace('[Microsoft.Win32.Registry]::LocalMachine', '(Get-FakeRegistry)').Replace("[Environment]::GetFolderPath('CommonPrograms')", "'$root/programs'").Replace('[Environment]::OSVersion.Version.Major', '10') | Set-Content "$root/pack/$f"
    }
    chmod +x "$root/pack/vein.exe" "$root/win/System32/cmd.exe"
    $global:running = $false; $global:started = $false; $global:fail = @(); $global:desktop = @('Ann Lee'); $global:console = $null; $global:owner = 'S-1-5-32-544'; $global:path = '%SystemRoot%;C:\tools'
}
# Runs a script and answers everything that it did, in order: what programs did is put in where it happened.
function Invoke-It($script, [switch]$Purge) {
    $global:log.Clear(); Remove-Item "$root/native" -ErrorAction SilentlyContinue
    $global:said = ''
    try { $out = if ($Purge) { & $script -Purge *>&1 } else { & $script *>&1 } ; $global:said = ($out | Out-String) } catch { $global:said = "THROWS $_" }
    $global:native = if (Test-Path "$root/native") { (Get-Content -Raw "$root/native").Replace("$root/", '').Replace('\', '/') } else { '' }
}
function Has($what, $text) { if (-not $text.Contains($what)) { throw "missing: $what`nin: $text`nsaid: $said`nlog: $($log -join "`n")" } }
function Hasnt($what, $text) { if ($text.Contains($what)) { throw "should not be: $what`nin: $text" } }
function Log { ($log -join "`n").Replace("$root/", '').Replace('\', '/') }
function Check($name, $do) { New-Machine; & $do; Write-Host "ok  $name"; $script:passed++; Set-Location /; Remove-Item -Recurse -Force $root }

Check 'the first time: service, shortcut, start at login, who may use it, and the window' {
    Invoke-It "$root/pack/install.ps1"
    Hasnt 'THROWS' $said; Hasnt 'WARNING' $said
    Has "vein service install`nvein app allow PC\Ann Lee".Replace('\', '/') $native
    Has 'link to pf/Vein/vein-app.exe' (Log); Has 'run "pf/Vein/vein-app.exe" --at-login' (Log)
    Has 'task [pf/Vein/vein-app.exe] [] as PC/Ann Lee Interactive Limited battery=True,True priority=5 limit=00:00:00' (Log); Has "task starts`ntask goes" (Log)
    if ((Get-Content "$root/pf/Vein/vein-app.exe") -ne 'app') { throw 'no app' }
    Hasnt 'start-with' $native
}
Check 'a list of common hearts in the package goes to the node before it starts' {
    'list' | Set-Content "$root/pack/aorta"
    Invoke-It "$root/pack/install.ps1"
    Hasnt 'THROWS' $said; Hasnt 'WARNING' $said
    Has "vein --dir pd/Vein start-with pack/aorta`nvein service install" $native
    New-Item "$root/fail-list" | Out-Null
    Invoke-It "$root/pack/install.ps1"
    Hasnt 'THROWS' $said; Has 'was not taken' $said; Has 'vein service install' $native
}
Check 'an update stops the app first, lets nobody new in, and starts it without a window' {
    Invoke-It "$root/pack/install.ps1"
    $global:running = $true; $global:started = $false
    Invoke-It "$root/pack/install.ps1"
    Hasnt 'THROWS' $said; Hasnt 'app allow' $native
    Has "cmd /d /c taskkill.exe /pid 42 >nul 2>nul`nvein service stop`nvein service install" $native
    Has 'stop vein-app.exe 42' (Log); Has 'stop vein.exe 42' (Log); Hasnt '43' (Log)
    Has '[--at-login] as' (Log)
    if (($path -split ';' -like '*Vein').Count -ne 1) { throw "PATH is $path" }
}
Check 'what fails about the app is said, and Vein is there all the same' {
    $global:fail = 'task', 'link'; New-Item "$root/fail-app" | Out-Null; Remove-Item "$root/pack/vein-app.exe"
    Invoke-It "$root/pack/install.ps1"
    Hasnt 'THROWS' $said; Has 'vein service install' $native
    foreach ($w in 'The app in the tray was not copied', 'The Start menu has no Vein: no shell', 'may not use the app in the tray yet: try vein app allow "PC\Ann Lee"', 'did not start. It is in the Start menu: no scheduler', 'Vein itself is installed and works') { Has $w ($said -replace '\s*\r?\n\s*', ' ' -replace '\x1b\[[\d;]*m') }
}
Check 'a directory that another user put in our way goes before the service sees it' {
    New-Item -ItemType Directory "$root/pd/Vein App", "$root/precious" | Out-Null; 'x' | Set-Content "$root/precious/file"
    $global:owner = 'S-1-5-21-1-2-3-1001'
    Invoke-It "$root/pack/install.ps1"
    Has "rd /s /q pd/Vein App`nvein service install" $native
    Remove-Item -Recurse "$root/pd/Vein App" -ErrorAction SilentlyContinue
    # A link, also when it leads to something of an administrator.
    New-Item -ItemType SymbolicLink "$root/pd/Vein App" -Target "$root/precious" | Out-Null; $global:owner = 'S-1-5-32-544'
    Invoke-It "$root/pack/install.ps1"
    Has "rd /s /q pd/Vein App`nvein service install" $native
    if (-not (Test-Path "$root/precious/file")) { throw 'it removed what the link led to' }
    # And ours stays.
    New-Item -ItemType Directory "$root/pd/Vein App" | Out-Null
    Invoke-It "$root/pack/install.ps1"
    Hasnt 'rd /s' $native
}
Check 'who is at the desktop: the screen when this has none, and nobody' {
    $global:desktop = @(); $global:console = 'CORP\bob'
    Invoke-It "$root/pack/install.ps1"; Has 'vein app allow CORP/bob' $native
    Remove-Item -Recurse "$root/pf/Vein"; $global:console = $null
    Invoke-It "$root/pack/install.ps1"; Hasnt 'app allow' $native; Has 'Nobody is at the desktop' $said; Hasnt 'WARNING' $said; Hasnt 'task' (Log)
}
Check 'uninstall takes it back, and keeps who may use it unless told otherwise' {
    Invoke-It "$root/pack/install.ps1"
    New-Item -ItemType Directory "$root/pd/Vein", "$root/pd/Vein App" | Out-Null
    $global:running = $true; $global:started = $false
    Invoke-It "$root/pf/Vein/uninstall.ps1"
    Hasnt 'THROWS' $said; Has "taskkill.exe /pid 42 >nul 2>nul`nvein service uninstall" $native; Hasnt 'rd /s' $native
    Has 'run goes' (Log); Has 'With -Purge they go too' $said
    if ((Test-Path "$root/pf/Vein") -or (Test-Path "$root/programs/Vein.lnk")) { throw 'something is left' }
    if (-not (Test-Path "$root/pd/Vein App")) { throw 'it did not stay' }
    if ($path -like '*Vein*') { throw "PATH is $path" }
    Invoke-It "$root/pack/install.ps1"
    Invoke-It "$root/pf/Vein/uninstall.ps1" -Purge
    Hasnt 'THROWS' $said; if ((Test-Path "$root/pd/Vein") -or (Test-Path "$root/pd/Vein App")) { throw 'it is still there' }
}
Check 'purge works also when the program is gone already' {
    Invoke-It "$root/pack/install.ps1"
    New-Item -ItemType Directory "$root/pd/Vein", "$root/pd/Vein App" -Force | Out-Null
    Invoke-It "$root/pf/Vein/uninstall.ps1"
    Hasnt 'THROWS' $said
    # The installed copy went with the program, so this is the one of the package.
    Invoke-It "$root/pack/uninstall.ps1" -Purge
    Hasnt 'THROWS' $said; if ((Test-Path "$root/pd/Vein") -or (Test-Path "$root/pd/Vein App")) { throw 'it is still there' }
}
Check 'whom an administrator has forbidden stays out when the program comes back' {
    Invoke-It "$root/pack/install.ps1"
    Has 'vein app allow PC' $native
    # As vein app forbid leaves it: the directory is there, and nobody is in it.
    New-Item -ItemType Directory "$root/pd/Vein", "$root/pd/Vein App" -Force | Out-Null
    Invoke-It "$root/pf/Vein/uninstall.ps1"
    Invoke-It "$root/pack/install.ps1"
    Hasnt 'THROWS' $said; Hasnt 'app allow' $native
}
Write-Host "scripts: $passed passed"
