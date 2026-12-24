Vein for Windows 10 and 11, x86-64

Install, from an elevated PowerShell in this directory:
    powershell -ExecutionPolicy Bypass -File install.ps1
Then paste an invite into the window that opens, or in a new elevated prompt:
    vein join INVITE
Remove:
    powershell -ExecutionPolicy Bypass -File "C:\Program Files\Vein\uninstall.ps1"

The app in the tray
  It shows whether this machine is connected, and joins and leaves networks. Windows hides new icons: click the arrow in the
  taskbar and drag it out. "Vein" in the Start menu opens it too. doc\APP.md says more.
  Whoever sits at the desktop when you install Vein may use it. For somebody else, in an elevated prompt:
    vein app allow "COMPUTER\User Name"
  vein app list shows who may, and vein app forbid takes the name as it is there. The app starts for everybody who logs in,
  and ends at once for those who may not.

The service writes its log to C:\ProgramData\Vein\vein.log, with times in UTC. At 4 MB it starts a new one and keeps the last
as vein.log.old.

What changes in Windows
  Each network gets an adapter named vein0, vein1 and so on. Windows is told that it is a private network, so what you
  allow at home is allowed there, and pings to its address are answered. Every other rule of the firewall still counts.
  The program may receive UDP. With DNS allowed, a rule sends names in the network's domain to its name servers.
  The Start menu of all users gets "Vein", and HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Run starts the app at login.
  uninstall.ps1 takes all of this back. C:\ProgramData\Vein with networks and keys, and C:\ProgramData\Vein App with who may
  use the app, go only with -Purge. The address of the page that you gave to the app stays in HKCU\Software\Vein.

The license
  Vein is free software under the MIT license: see doc\LICENSE.txt. doc\THIRD-PARTY.md has what others made.

The driver
  driver\ holds the TAP driver of the OpenVPN project, tap-windows6 9.27.0, exactly as they released it. It is free
  software under the GNU General Public License, version 2: see COPYING and COPYRIGHT.GPL there, and its source beside
  them. Vein installs it and talks to it, and contains no part of it.
