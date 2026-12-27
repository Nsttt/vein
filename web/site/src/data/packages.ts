import release from "./release.json";
export interface Package { key: keyof typeof release.files; name: string; file: string; url: string | null }
const v = release.version;
const made = (key: keyof typeof release.files, name: string, file: string): Package => ({ key, name, file, url: release.files[key] as string | null });
/** The systems that have a package. The names of the packages are the ones that the scripts in packaging/ give them.
 * The compose.yaml to publish has to name an image in a registry, where packaging/container/compose.yaml has one that was built here. */
export const SYSTEMS = [
  { id: "container", name: "The container", needs: "Docker, on a machine that is always on", files: [made("container", "compose.yaml", "compose.yaml")],
    command: "docker compose up -d", note: "In the directory with that file. One for all your machines. It has the page where you make networks and let machines in." },
  { id: "linux", name: "Debian and Ubuntu", needs: "Debian 12, Ubuntu 24.04 or later", files: [made("deb-amd64", "x86-64", `vein_${v}_amd64.deb`), made("deb-arm64", "arm64", `vein_${v}_arm64.deb`), made("deb-app", "The app for desktops", `vein-app_${v}_all.deb`)],
    command: "sudo apt install ./vein_*.deb ./vein-app_*.deb", note: "A server does without the app." },
  { id: "other", name: "Other Linux", needs: "Anything with systemd", files: [made("tar-x86_64", "x86-64", `vein-${v}-linux-amd64.tar.gz`), made("tar-aarch64", "arm64", `vein-${v}-linux-arm64.tar.gz`)],
    command: "sudo ./install.sh && sudo ./install.sh app", note: "Unpack it first. The second half is for desktops." },
  { id: "mac", name: "macOS", needs: "macOS 15 or later, Apple silicon", files: [made("pkg", "Package", `vein-${v}.pkg`)],
    command: `sudo installer -pkg vein-${v}.pkg -target /`, note: "It is not signed, so the Finder refuses to open it. The command works." },
  { id: "windows", name: "Windows", needs: "Windows 10 or 11, x86-64", files: [made("zip", "Zip", `vein-${v}-windows-x86_64.zip`)],
    command: "powershell -ExecutionPolicy Bypass -File install.ps1", note: "Unpack it first, and use a PowerShell that you opened as administrator." },
];
export const RELEASE = { version: v, out: release.out };
