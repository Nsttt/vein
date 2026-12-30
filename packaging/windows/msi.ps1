# What vein-VERSION.msi runs as the system: msi.ps1 install, or msi.ps1 uninstall. It is no script to run by hand.
# install.ps1 and uninstall.ps1 beside it do the work, as for the .zip. What they say goes into a file, since nobody sees it here.
param([Parameter(Mandatory)][ValidateSet('install', 'uninstall')][string]$What)
$ErrorActionPreference = 'Stop'
# Only administrators write there. In Temp any user could have put a link in its place, and the system would write where that leads.
$log = "$env:SystemRoot\Logs\vein-setup.log"
# cmd writes the file, since PowerShell 5 would make errors of its own out of what a program says on stderr. Start-Process hands over the line as it is,
# while & would put quotes of its own around it.
function Run($name) {
    $line = "/d /s /c `"`"$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe`" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$PSScriptRoot\$name.ps1`" >>`"$log`" 2>&1`""
    (Start-Process "$env:SystemRoot\System32\cmd.exe" -ArgumentList $line -NoNewWindow -Wait -PassThru).ExitCode
}
Set-Content -Encoding ascii $log "$What, $([DateTime]::UtcNow.ToString('s'))Z"
$new = -not (Test-Path "$env:ProgramFiles\Vein\vein.exe")
$code = Run $What
# Half a Vein would have no entry in the settings of Windows to remove it. One that was there before stays.
if ($code -and $What -eq 'install' -and $new) { Run 'uninstall' | Out-Null }
exit $code
