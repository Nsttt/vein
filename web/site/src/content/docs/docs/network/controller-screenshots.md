---
title: Controller screenshots
description: Explore the Vein web console, from approving a machine to checking the rule that allows an SSH connection.
---

The console shows the networks managed by one controller. These screenshots use sample data from an admin account.
The `work` network has three members and one pending request. For setup instructions, see [Controller and console](/docs/network/console/).

Select a screenshot to view it at full size.

## Networks

The **Networks** page lists network IDs, IPv4 ranges and member counts.
The red **1 pending** indicator identifies `work` as the network that needs attention.

![Networks lists lab and work, with one pending request on work.](/screenshots/controller-networks.webp)

## Members and approval

Open **work → Members**. Compare the pending address with the 16-character address on the joining machine before
selecting **Approve**. The name `design-laptop` and the operating system are self-reported.

![Members shows a pending request with Approve and Deny, followed by build, laptop and web with their IP addresses and connection states.](/screenshots/controller-members.webp)

The **Address** column identifies a node. Use the **IPv4 address** column for a connection test.
For example, the server `web` has the address `10.77.0.1` on this network. See [Members and invites](/docs/network/members/).

## Network settings

Under **Settings**, the **Access** row shows that new machines require approval.
The **Rules** row allows SSH from the `laptops` group to the `servers` group and blocks unmatched traffic.
Under **Visibility**, all members can still see each other.

![Settings shows approval required, one TCP rule for port 22, two groups, visibility for all members and the work.internal DNS domain.](/screenshots/controller-settings.webp)

## Rule test

Under **Rules**, select **Edit or test**. The test below checks TCP port 22 from `laptop` to `web`.
Line 1 allows the connection over both IPv4 and IPv6. The test evaluates the rules without sending packets.

![The Test form shows laptop as the source, web as the destination and an Allowed result for TCP port 22 on both address families.](/screenshots/controller-test.webp)

The result confirms the policy. To verify that the server accepts connections, [connect over SSH](/docs/start/laptop-to-server/).
[Rules and groups](/docs/network/rules/) shows how to test the reverse direction and restore a previous policy.

## Peers

**Peers** shows paths from the controller to its peers. Here, `web` and `laptop` use direct paths.
Traffic to `build` travels through a heart and stays encrypted. For paths between other members, see
[Connection reports](/docs/network/members/#connection-reports).

![Peers shows the path, latency and traffic for each machine, with build relayed and runner unreachable.](/screenshots/controller-peers.webp)

## Controller status

**Controller** shows the node address, public key, reachable hearts, connection counts, UDP port and running version.
**Not forwarded** describes the router's port mapping. This controller is still online and has direct connections.

![The controller is online with one reachable heart, two direct connections, one relayed connection and UDP port 9797.](/screenshots/controller-status.webp)

## Console users

**Users** controls who can sign in to the console. Adding a console account does not join that person's machine to a network.
Choose **Viewer** for read-only access or **Network admin** to delegate specific networks.
See [console roles](/docs/network/console/#users) for the full permissions.

![Users lists admin and viewer accounts above an Add user form with Viewer, Network admin and Admin roles.](/screenshots/controller-users.webp)

For the controls available on an individual machine, see [Desktop screenshots](/docs/machine/app/#desktop-screenshots).
