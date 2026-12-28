import release from "./release.json";
const v = release.version;
/** A file of the release. Until that is out it has no address, and the page says that it comes. */
const made = (name: string, file: string) => ({ name, url: release.out ? `https://github.com/Nsttt/vein/releases/download/v${v}/${file}` : null });
/** The systems that have a package. The names of the packages are the ones that the scripts in packaging/ give them. scripts/sources.mjs makes the compose.yaml. */
export const SYSTEMS = [
  { id: "container", name: "The container", needs: "Docker, on a machine that is always on", files: [{ name: "compose.yaml", url: release.out ? "/compose.yaml" : null }],
    command: "docker compose up -d", note: "In the directory with that file. One for all your machines. It has the page where you make networks and let machines in. Commands do the same without it." },
  { id: "linux", name: "Debian and Ubuntu", needs: "Debian 12, Ubuntu 24.04 or later", files: [made("x86-64", `vein_${v}_amd64.deb`), made("arm64", `vein_${v}_arm64.deb`), made("The app for desktops", `vein-app_${v}_all.deb`)],
    command: "sudo apt install ./vein_*.deb ./vein-app_*.deb", note: "A server does without the app." },
  { id: "other", name: "Other Linux", needs: "Anything with systemd", files: [made("x86-64", `vein-${v}-linux-amd64.tar.gz`), made("arm64", `vein-${v}-linux-arm64.tar.gz`)],
    command: "sudo ./install.sh && sudo ./install.sh app", note: "Unpack it first. The second half is for desktops." },
  { id: "mac", name: "macOS", needs: "macOS 15 or later, Apple silicon", files: [made("Package", `vein-${v}.pkg`)],
    command: `sudo installer -pkg vein-${v}.pkg -target /`, note: "It is not signed, so the Finder refuses to open it. The command works." },
  { id: "windows", name: "Windows", needs: "Windows 10 or 11, x86-64", files: [made("Zip", `vein-${v}-windows-x86_64.zip`)],
    command: "powershell -ExecutionPolicy Bypass -File install.ps1", note: "Unpack it first, and use a PowerShell that you opened as administrator." },
];
export const RELEASE = { version: v, out: release.out };
