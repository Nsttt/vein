import release from "./release.json";
const v = release.version;
/** `page` is where people go for a file that needs more than a download. Agents get its address in the Markdown. */
interface File { name: string; url: string | null; page?: string }
/** A file of the release. Until that is out it has no address, and the page says that it comes. */
const made = (name: string, file: string): File => ({ name, url: release.out ? `https://github.com/Nsttt/vein/releases/download/v${v}/${file}` : null });
/** One command that finds the right package, checks it and installs it. scripts/sources.mjs makes the scripts of those in packaging/get. */
const get = (rest = "") => `curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh${rest}`;
/** The systems that have a package. The names of the packages are the ones that the scripts in packaging/ give them. scripts/sources.mjs makes the compose.yaml. */
export const SYSTEMS = [
  { id: "container", name: "The container", needs: "Docker, on a machine that is always on", files: [{ name: "compose.yaml", url: release.out ? "/compose.yaml" : null, page: "/docs/network/console/#start-the-services" }] as File[],
    command: "docker compose up -d", note: "In the directory with that file. It runs your networks, and the page where you make them and let machines in. One is enough for all your machines. To run it without the page, put node behind the command." },
  { id: "linux", name: "Debian and Ubuntu", needs: "Debian 12, Ubuntu 24.04 or later", files: [made("x86-64", `vein_${v}_amd64.deb`), made("arm64", `vein_${v}_arm64.deb`), made("The app for desktops", `vein-app_${v}_all.deb`)],
    command: get(), note: "On a desktop, put -s -- app behind it for the app in the tray." },
  { id: "other", name: "Other Linux", needs: "Anything with systemd", files: [made("x86-64", `vein-${v}-linux-amd64.tar.gz`), made("arm64", `vein-${v}-linux-arm64.tar.gz`)],
    command: get(), note: "On a desktop, put -s -- app behind it for the app in the tray." },
  { id: "mac", name: "macOS", needs: "macOS 15 or later, Apple silicon", files: [made("Package", `vein-${v}.pkg`)],
    command: get(), note: "In the Terminal. The app in the menu bar comes with it. The Finder refuses to open the package itself." },
  { id: "windows", name: "Windows", needs: "Windows 10 or 11, x86-64", files: [made("Installer", `vein-${v}.msi`), made("Zip", `vein-${v}-windows-x86_64.zip`)],
    command: "irm https://vein.nstlopez.com/install.ps1 | iex", note: "Open the installer, or use this command in a PowerShell that you opened as administrator. The app in the tray comes with both." },
];
export const RELEASE = { version: v, out: release.out };
