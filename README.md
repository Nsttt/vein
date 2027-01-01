# Vein

Vein connects machines on different networks to one virtual Ethernet switch. They exchange traffic over encrypted connections, even
behind routers and firewalls. You run the network and decide which machines can join.

With Vein you can:

- run coding agents on several servers, and work with all of them from your laptop
- connect T3 Code, Orca or another agent development environment (ADE) to your machines
- [connect your homelab](web/site/src/content/docs/docs/reach/routes.md), with the devices in it that cannot run Vein
- [share a service](web/site/src/content/docs/docs/network/service.md) with the network that you control, and nobody else

**Coming from Tailscale?** [Compare Tailscale and Vein](web/site/src/content/docs/docs/reference/from-tailscale.md) to see how
tailnets, MagicDNS, access policies and SSH map to a network you control. Vein grants access to machines. Your SSH server
still authenticates each user.

## Get started

| If you use… | Start here |
|---|---|
| A published release | [Download Vein](https://vein.nstlopez.com/get/) and follow the [release documentation](https://vein.nstlopez.com/docs/). |
| The source in this checkout | [Build Vein](#build) and use the [guides in this repository](web/site/src/content/docs/docs/index.md). The [main preview](https://main-vein-site.nstsh.workers.dev/docs/) shows the latest merged changes. |

The source can be ahead of the published release. Use matching versions for the controller and members.
Before 1.0, releases can change commands and network formats. Installer scripts and Compose files on the public site target the published release.

### Connect two machines

On the current source version, use the [web console](web/site/src/content/docs/docs/start/first-network.md) or the CLI below.
For the CLI, start the Vein service on both machines. Choose one as the controller and a private subnet that neither LAN uses.
These commands assume Linux or macOS.

1. On the controller, create a private network and copy the regular invite.

   ```sh
   sudo vein net new work 10.77.0.0/24
   sudo vein net invite work
   ```

2. On each machine, including the controller, replace `INVITE` with the line you copied. Record each machine's address.

   ```sh
   sudo vein join INVITE
   sudo vein id
   ```

3. On the controller, list pending requests. Compare each 16-character address with the output of `vein id` on that machine.

   ```sh
   sudo vein net members work
   ```

4. Run this command once per matching address. Replace `ADDRESS` with the verified value.

   ```sh
   sudo vein net approve work ADDRESS
   ```

5. Run `sudo vein networks` on each machine. When both show `ok`, ping the other machine's assigned IPv4 address without the `/24` suffix.

## Documentation

- [Connect to a server over SSH](web/site/src/content/docs/docs/start/laptop-to-server.md) and [restrict traffic with groups and rules](web/site/src/content/docs/docs/network/rules.md).
- [Use DNS names](web/site/src/content/docs/docs/reach/names.md) such as `web.work.internal`, [route to a LAN](web/site/src/content/docs/docs/reach/routes.md) or [bridge a LAN](web/site/src/content/docs/docs/reach/bridge.md) for Ethernet discovery.
- [Manage members](web/site/src/content/docs/docs/network/members.md), [back up the controller](web/site/src/content/docs/docs/network/lost-controller.md) and [run a heart](web/site/src/content/docs/docs/hearts/run-a-heart.md).
- [Troubleshoot connections](web/site/src/content/docs/docs/start/troubleshooting.md) or look up [CLI commands](web/site/src/content/docs/docs/reference/commands.md), [node settings](web/site/src/content/docs/docs/reference/settings.md) and the [local HTTP API](web/site/src/content/docs/docs/reference/api.md).

The [documentation index](web/site/src/content/docs/docs/index.md) also covers the desktop and Android apps, Docker, UniFi, TrueNAS and platform limits.
For contributors, start with the [architecture](docs/ARCHITECTURE.md), [protocol](docs/SPEC.md) and [design decisions](docs/adr).

## Security

Vein uses WireGuard's handshake and packet format. A second key exchange with ML-KEM-768 protects member traffic.
The controller signs network configurations with Ed25519 and SLH-DSA. Members verify both signatures.

Nodes connect directly when possible. Otherwise a heart relays encrypted traffic. A heart can observe connection metadata
such as client addresses and timing. It cannot decrypt the member traffic it relays. Vein includes a common heart, and you
can run your own.

Vein and the cryptography in [Blood](https://github.com/anomalyco/blood) have not received an independent security audit.
Vein implements ML-KEM and SLH-DSA itself. Review [the threat model](docs/THREATS.md) before relying on Vein for sensitive traffic.
[Report a vulnerability privately](SECURITY.md).

## Build

You need [Blood](https://github.com/anomalyco/blood/releases), 0.0.19 or later, and Clang 16 or later, on ARM processors 18, or 17 of Apple. Blood fetches the version that
`workspace.blood` pins by itself. Each script says at its top what else it needs.

```sh
blood pkg fetch
packaging/linux/build.sh        # on Linux, or anywhere with Docker
packaging/container/build.sh    # the image of the container, after the line above. compose.yaml beside it uses that one
packaging/macos/build.sh        # on a Mac, with the command line tools of Xcode
packaging/windows/build.sh      # anywhere with Docker and Python, and with the libraries of the Windows SDK
```

The packages land in `out/`. For the program alone, `blood build veind.main -o vein`. `vein up` runs it in the foreground.

The protocol is in `core/`, which does no I/O: packets and the time go in, packets come out. `node/` is the program around it, `app/` has the
apps, and `lab/` the small internets that it is tested in. `tools/test.sh` runs the tests, and [docs/TESTING.md](docs/TESTING.md) has
the rest.

## License

MIT, see [LICENSE](LICENSE). [THIRD-PARTY.md](THIRD-PARTY.md) has what others made and the licenses of that. The Windows package comes with
a driver of the OpenVPN project under the GPL, unchanged and with its source. Vein is not linked with it.
