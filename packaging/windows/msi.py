#!/usr/bin/env python3
"""msi.py DIR VERSION: says what wixl has to put into a .msi with the files of DIR. msi.sh runs both.

The .msi puts them into "C:\\Program Files\\Vein Setup VERSION" and has msi.ps1 run install.ps1 or uninstall.ps1 there, so there is one way to install Vein.
It asks nothing: the first time, the app opens its window by itself.

Each version has a directory of its own. In an update Windows decides which files to write before it removes the old version, and leaves out those that are
there already, such as the driver, which is the same in all. Then it removes them with the old version.
"""
import hashlib
import sys
import uuid
from pathlib import Path
from xml.sax.saxutils import quoteattr as q

# By this Windows knows that another .msi is a newer Vein. It never changes, and all other IDs are made from it.
VEIN = uuid.UUID("5f0c7e0b-6e0b-4e57-9c39-6b8a3e2d9a41")


def made(*words):
    return str(uuid.uuid5(VEIN, " ".join(words))).upper()


def name(kind, path):
    return kind + hashlib.sha256(path.encode()).hexdigest()[:16]


def files(here, top, version, parts):
    out = []
    for f in sorted(here.iterdir(), key=lambda p: p.name):
        path = f.relative_to(top).as_posix()
        if f.is_dir():
            out += [f"<Directory Id={q(name('d', path))} Name={q(f.name)}>", *files(f, top, version, parts), "</Directory>"]
        else:
            part = name("c", path)
            parts.append(part)
            out.append(f"<Component Id={q(part)} Guid={q(made('file', version, path))} Win64='yes'><File Id={q(name('f', path))} Name={q(f.name)} Source={q(str(f))} KeyPath='yes'/></Component>")
    return out


def describe(top, version):
    """What wixl reads."""
    parts = []
    lines = "\n".join(files(top, top, version, parts))
    run = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "[PACK]msi.ps1" '
    # An update leaves the old one alone: the new install.ps1 goes over it, and keeps the service, the driver and who may use the app.
    gone = 'REMOVE="ALL" AND NOT UPGRADINGPRODUCTCODE'
    return f"""<?xml version="1.0" encoding="utf-8"?>
<Wix xmlns="http://schemas.microsoft.com/wix/2006/wi">
<Product Id={q(made("version", version))} Name="Vein" Version={q(version)} Manufacturer="Vein" Language="1033" UpgradeCode={q(str(VEIN).upper())}>
<Package InstallerVersion="500" Compressed="yes" InstallScope="perMachine" Description={q("Vein " + version)} Comments="https://vein.nstlopez.com"/>
<MajorUpgrade DowngradeErrorMessage="A newer Vein is installed already."/>
<Media Id="1" Cabinet="vein.cab" EmbedCab="yes"/>
<Property Id="ARPNOMODIFY" Value="1"/>
<Property Id="ARPHELPLINK" Value="https://vein.nstlopez.com/docs/"/>
<Property Id="ARPURLINFOABOUT" Value="https://vein.nstlopez.com"/>
<Directory Id="TARGETDIR" Name="SourceDir"><Directory Id="ProgramFiles64Folder"><Directory Id="PACK" Name={q("Vein Setup " + version)}>
{lines}
</Directory></Directory></Directory>
<Feature Id="Vein" Level="1">{"".join(f"<ComponentRef Id={q(p)}/>" for p in parts)}</Feature>
<CustomAction Id="FindShell" Property="SHELL" Value="[System64Folder]WindowsPowerShell\\v1.0\\powershell.exe" Execute="immediate"/>
<CustomAction Id="Put" Property="SHELL" ExeCommand={q(run + "install")} Execute="deferred" Impersonate="no" Return="check"/>
<CustomAction Id="Remove" Property="SHELL" ExeCommand={q(run + "uninstall")} Execute="deferred" Impersonate="no" Return="check"/>
<InstallExecuteSequence>
<Custom Action="FindShell" After="CostFinalize">1</Custom>
<Custom Action="Put" After="InstallFiles">NOT REMOVE</Custom>
<Custom Action="Remove" Before="RemoveFiles">{q(gone)[1:-1]}</Custom>
</InstallExecuteSequence>
</Product>
</Wix>
"""


if __name__ == "__main__":
    print(describe(Path(sys.argv[1]).resolve(), sys.argv[2]), end="")
