---
title: Create a network
description: Connect a laptop and a server on a private Vein network, then verify the connection with ping.
---

Already have an invite? [Join the existing network](/docs/machine/app/#join-a-network) instead.
To run the controller on a remote server and connect over SSH, use [Connect to a server over SSH](/docs/start/laptop-to-server/).

## Before you start

- [Install Vein](/docs/start/install/) on both machines. This example uses a Linux or macOS laptop with the desktop app and a Linux server.
- Install Docker with Compose on the laptop, or [use the CLI without Docker](/docs/start/first-network/#without-the-container).
- Keep a terminal open on the server. You need administrator rights to run Vein commands there.

The **controller** manages network membership. The **console** is the web interface you use to configure it.
This tutorial runs both on the laptop. For a shared network, use a machine that stays online so you can approve or revoke access at any time.

<a id="1-start-the-container"></a>

## 1. Start the controller and console

On the **laptop**, open a terminal in a new, empty directory. The laptop already runs Vein on port 9797.
Set the Compose port to 9799 before starting the services to avoid a conflict.

```sh
curl -fsSLO https://vein.nstlopez.com/compose.yaml
echo VEIN_PORT=9799 > .env
docker compose up -d
docker compose logs console
```

The console log contains the initial password for `admin`. Open `http://localhost:9798` on the laptop, sign in and change the
password under **Account**.

## 2. Create a network

In **Networks**, enter `work` as the name. Keep the suggested IPv4 range if it does not overlap either machine's LAN.
Leave **Traffic between members** set to **Allow** so the machines can ping each other. Select **Create network**.

The console opens **Add machine**. Copy the regular invite beginning with `vein1/`. The same invite works on both machines.
On this private network, each machine needs approval.

<a id="3-join-from-each-machine"></a>

## 3. Join from both machines

**On the laptop**, open the Vein menu, select **Join a network…** and paste the invite.
The app shows **Waiting for approval** and the laptop's address. Running the controller in Docker does not join the laptop automatically.

**On the server**, replace `INVITE` with the regular invite you copied.

```sh
sudo vein join INVITE
sudo vein id
```

The join command can print `joined` while approval is still pending. Find the server's 16-character address in the output of `vein id`.

<a id="4-approve-them"></a>

## 4. Approve both machines

In the console, open **work → Members**. Each pending request shows a node address.
Compare it with the address in the laptop app or the output of `vein id` on the server.

:::caution[Warning]
Approve a request only if the addresses match. A machine supplies its own name, so a familiar name alone cannot identify it.
:::

Select **Approve** for each matching request. Both machines should now appear under **Members** with an assigned IPv4 address.

<a id="5-try-it"></a>

## 5. Verify the connection

On the laptop, replace `SERVER_IP` with the server's **IPv4 address** from **Members**.
Use the IP address alone, without a prefix length such as `/24`.

```sh
ping -c 3 SERVER_IP
```

A reply from that address confirms the laptop can reach the server through Vein.
If the ping times out, run `sudo vein networks` on each machine.

| Status | Next step |
|---|---|
| `waiting for approval` | Return to step 4 and compare the pending addresses. |
| `looking for the controller` | [Check the controller and heart](/docs/start/troubleshooting/#a-machine-cannot-join). |
| `ok` on both machines | Check the assigned addresses, [traffic rules and server firewall](/docs/start/troubleshooting/#a-member-is-not-reached). |

<a id="what-you-have-now"></a>

## Controller and heart roles

The controller signs membership and rules. Members can keep communicating while the controller is offline, unless an
[offline limit](/docs/network/lost-controller/#configure-the-offline-limit) expires. Membership changes require the controller.

A **heart** introduces the two nodes and relays encrypted traffic when they cannot connect directly.
The common heart can see connection metadata, including addresses and timing.
See [what a heart learns](/docs/hearts/what-a-heart-learns/) or [run your own heart](/docs/hearts/run-a-heart/).

## Without the container

Choose one machine as the controller. On that machine, create `work` and print a regular invite.
Replace the example subnet if either LAN already uses that range.

```sh
sudo vein net new work 10.77.0.0/24
sudo vein net invite work
```

Join both machines as in step 3, including the controller if it is one of the two.
On the controller, list the pending requests.

```sh
sudo vein net members work
```

Compare each request with `vein id` on the joining machine. Run the following command once per verified address.

```sh
sudo vein net approve work ADDRESS
```

Run `sudo vein networks` on the server. Copy its IPv4 address from **ADDRESSES** and repeat step 5 on the laptop.

## Next steps

- [Connect to a server over SSH](/docs/start/laptop-to-server/) with DNS enabled on the laptop.
- [Manage members](/docs/network/members/) and [restrict traffic with rules](/docs/network/rules/).
- [Route traffic to a LAN](/docs/reach/routes/) through one member.
- [Prepare for controller recovery](/docs/network/lost-controller/) before relying on the network.
