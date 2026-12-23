Vein for Windows 10 and 11, x86-64

Install, from an elevated PowerShell in this directory:
    powershell -ExecutionPolicy Bypass -File install.ps1
Then, in a new elevated prompt:
    vein join NETWORK
Remove:
    powershell -ExecutionPolicy Bypass -File "C:\Program Files\Vein\uninstall.ps1"

The service writes its log to C:\ProgramData\Vein\vein.log, with times in UTC. At 4 MB it starts a new one and keeps the last
as vein.log.old.

What changes in Windows
  Each network gets an adapter named vein0, vein1 and so on. Windows is told that it is a private network, so what you
  allow at home is allowed there, and pings to its address are answered. Every other rule of the firewall still counts.
  The program may receive UDP. With DNS allowed, a rule sends names in the network's domain to its name servers.
  uninstall.ps1 takes all of this back.

The driver
  driver\ holds the TAP driver of the OpenVPN project, tap-windows6 9.27.0, exactly as they released it. It is free
  software under the GNU General Public License, version 2: see COPYING and COPYRIGHT.GPL there, and its source beside
  them. Vein installs it and talks to it, and contains no part of it.
