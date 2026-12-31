---
title: Connect to a server over SSH
description: Sign in to a Linux server by its Vein DNS name and verify private access before closing its public SSH port.
---

This guide uses `work` for the network and `web` for the server. Replace `you` with your SSH username and `SERVER`
with the server's current hostname or IP address. If both machines already belong to `work`, check the server's **DNS name**
under **Members** and [enable DNS on the laptop](/docs/start/laptop-to-server/#enable-dns).

## Before you start

- A Linux server with SSH, Docker Compose and administrator access.
- A laptop with an SSH client and [Vein installed](/docs/start/install/). On Windows, use an administrator PowerShell and omit `sudo` from local Vein commands.
- A working SSH session to the server. Keep it open until you verify the new connection.

The server will run both the controller and a separate Vein node for SSH. Anyone with administrator access to this server can
also change network membership and rules. For a shared network, consider a [dedicated controller](/docs/network/console/).

<a id="1-start-the-page-on-the-server"></a>

## 1. Start the controller on the server

In the server's SSH session, open a new, empty directory. Reserve port 9797 for the server's own Vein node.
Configure the Docker services to use port 9799 before starting them.

```sh
curl -fsSLO https://vein.nstlopez.com/compose.yaml
echo VEIN_PORT=9799 > .env
docker compose up -d
docker compose logs console
```

The console listens on the server's loopback address. The log shows the initial password for `admin`.
In a **second terminal on the laptop**, forward the console port over SSH. Leave this command running.

```sh
ssh -N -L 9798:localhost:9798 you@SERVER
```

Open `http://localhost:9798` on the laptop. Sign in as `admin` and change the password under **Account**.

## 2. Create the network

Under **Networks**, enter `work`. Choose a private IPv4 range that does not overlap either LAN.
Keep **Traffic between members** set to **Allow**. Select **Create network**. The console opens **Add machine**.

## 3. Add the server

In your original SSH session, install Vein on the server.

```sh
curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh
```

:::caution[Warning]
A pre-approved invite grants access without a separate approval. Keep it secret. This single-use invite expires in seven days.
The console displays it only once.
:::

Under **Pre-approved invite**, select **Single use**, enter `web` as the machine name and select **Create invite**.

![The console displays the single-use invite and a server command.](../../../../assets/docs/pre-approved-invite.png)

On the server, run the command below. Paste only the invite when the command reads standard input, then press Enter.
This keeps the secret out of your shell history.

```sh
sudo vein join -
```

Check the interface name and assigned IP address in the output. Your network ID and addresses will differ from this example.

```text
joined wjktp59mv0nxsywn5r3g on vein0 as 10.62.221.1/24
```

## 4. Add your laptop

Copy the **regular** invite starting with `vein1/` from **Add machine**. In the laptop's Vein menu select **Join a network…**
and paste the invite. If you use the CLI, run these commands on the laptop instead.

```sh
sudo vein join INVITE
sudo vein id
```

In the console, open **work → Members**. Compare the pending 16-character address with the address shown by the app or `vein id`.
Machines supply their own names. Select **Approve** only if the addresses match.

![A pending request shows the laptop address beside Approve.](../../../../assets/docs/laptop-pending.png)

### Enable DNS

On the laptop, open **work** in the Vein menu and turn on **Use the network's DNS names**.
For the CLI, run `sudo vein networks` and replace `NETWORK` with the 20-character ID in the **NETWORK** column.

```sh
sudo vein set NETWORK allowDNS=1
sudo vein get NETWORK allowDNS
```

The last command should print `1`. This permission applies only to the laptop.

## 5. Log in by name

On the laptop, open a new terminal. Substitute your SSH username for `you` and the server's **DNS name** from **Members** for
`web.work.internal`. Verify the SSH host key against the server you already trust.

```sh
ssh you@web.work.internal
```

A shell on `web` confirms that DNS and SSH work over Vein. If the name fails, try the server's Vein IP address from **Members**.
If that succeeds, [check DNS](/docs/start/troubleshooting/#a-name-is-not-found). Otherwise
[check the path, rules and firewall](/docs/start/troubleshooting/#a-member-is-not-reached).

## Close port 22 to the internet

This step is optional. Before changing the firewall, confirm you can open the server's console through your provider.
Keep your original SSH session open to restore access if necessary.

1. On the server, run `sudo vein networks`. Find the **INTERFACE** for `work`. For UFW, replace `vein0` below with that interface.

   ```sh
   sudo ufw allow in on vein0 to any port 22 proto tcp
   sudo ufw status numbered
   ```

2. Record the current public SSH rules and how to restore them. Remove public access to TCP port 22 for both IPv4 and IPv6
   in your active firewall and any provider firewall. Keep the Vein interface rule.
3. From a new laptop terminal, open a fresh SSH connection. Disable connection sharing for this test.

   ```sh
   ssh -o ControlPath=none you@web.work.internal
   ```

4. If the new connection fails, restore the previous firewall rules in your original session. Keep that session open until a fresh
   connection succeeds. Verify separately that new connections to the public address on port 22 fail.

Vein does not require public inbound SSH access. To manage the console after closing the public port, forward it again
using `you@web.work.internal` in place of `you@SERVER`.

<a id="let-laptops-reach-servers-and-nothing-else"></a>
<a id="what-you-can-replace"></a>

## Next steps

- [Restrict SSH to the laptop group](/docs/network/rules/). A new network allows all traffic between members by default.
- [Join a single Docker service](/docs/network/service/) to limit which services are reachable. On a server, bind private services
  to the assigned Vein IP and review firewall rules for the other interfaces.
- [Review the metadata a heart sees](/docs/hearts/what-a-heart-learns/) or [run your own heart](/docs/hearts/run-a-heart/).
