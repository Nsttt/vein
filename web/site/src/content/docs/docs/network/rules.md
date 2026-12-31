---
title: Rules and groups
description: Allow SSH from laptops to servers, test the policy in both directions and block other new connections.
---

**Access** controls which machines can join. **Rules** control traffic between members. Each member checks the rules when
sending and receiving frames. **Visibility** controls which members a machine can discover.

## Before you start

- Use a private test network called `work` with two approved [members](/docs/network/members/). The examples use `laptop` and `web`.
  Substitute the actual names from **Members**, or use the 16-character addresses if the names are ambiguous.
- Verify that [SSH works](/docs/start/laptop-to-server/#5-log-in-by-name) before changing any rules.
- Sign in to the console with permission to edit `work`. Run the commands below from the Compose directory on the Docker host.
  For a standalone controller, replace `docker compose exec node vein` (including `-T` if present) with `sudo vein`. Skip the `docker compose cp` steps and pass the local file path to `vein net rules`.

:::caution[Warning]
Replacing rules affects every member and can disconnect you. Keep a way to reach the controller outside Vein.
Check the current rules and group assignments before changing either.
:::

<a id="example-laptops-reach-servers-and-nothing-else"></a>

## 1. Save the current rules

Use a new filename on the Docker host. Check that the command succeeds before continuing.
An empty file is expected on a new network with no rules.

```sh
docker compose exec -T node vein net rules work > work-before.txt
docker compose exec node vein net groups work
```

This example starts with no groups or rules. If the network already has a policy, use a separate test network.
The saved rules do not include group assignments.

## 2. Create and assign the groups

In **work → Settings → Groups**, add `laptops` and `servers`. Under **Members**, select **Edit** for each machine.
Assign `laptop` to `laptops` and `web` to `servers`.

Alternatively, run these commands. The `group` command replaces all group assignments for that member.
Omit the group names to clear the assignments.

```sh
docker compose exec node vein net groups work add laptops
docker compose exec node vein net groups work add servers
docker compose exec node vein net group work laptop laptops
docker compose exec node vein net group work web servers
```

## 3. Test the draft

Open **Settings → Rules → Edit or test**. Enter these two lines. The final `drop` sets **Unmatched traffic** to **Block**.

```text
accept tcp from @laptops to @servers dport 22
drop
```

Under **Test**, enter **From**, **To**, **Protocol** and **Port**, then select **Run test** for each row.
The console evaluates unsaved rules without sending packets.

| From | To | Protocol | Port | Expected result |
|---|---|---|---|---|
| `laptop` | `web` | TCP | 22 | Allowed by line 1 |
| `laptop` | `web` | TCP | 443 | Blocked by line 2 |
| `web` | `laptop` | TCP | 22 | Blocked by line 2 |

A reply to the first connection can return. The third row checks a **new** connection initiated by the server.
This example also blocks ping. To allow it only from laptops to servers, insert both lines below **before** `drop`.

```text
accept icmp from @laptops to @servers
accept icmp6 from @laptops to @servers
```

## 4. Apply the rules

Select **Save rules** when the results match. Use **Discard** to cancel unsaved changes.

For a CLI-only workflow, save the two-line example as `rules.txt` on the Docker host.
Copy it into the service first. The CLI reads the file on the machine or in the container where it runs.

```sh
docker compose cp rules.txt node:/tmp/work-rules.txt
docker compose exec node vein net rules work /tmp/work-rules.txt
```

On a standalone controller, use `sudo vein net rules work rules.txt`. This command immediately replaces the saved rules.

## Verify the policy

Check the saved rules in both directions. The CLI uses the controller's current rules.

```sh
docker compose exec node vein net test work laptop web tcp 22
docker compose exec node vein net test work web laptop tcp 22
```

For the two-line example with IPv4 and IPv6, the first command should print the following result.

```text
IPv4: yes, rule 1: accept tcp from @laptops to @servers dport 22
IPv6: yes, rule 1: accept tcp from @laptops to @servers dport 22
```

The reverse test should report `no, rule 2: drop` for each address family. With the optional ping rules, `drop` is rule 4.

Open a fresh SSH session from the laptop. A successful policy test cannot confirm that SSH is listening or the server firewall
allows the connection. If needed, [check the path and firewall](/docs/start/troubleshooting/#a-member-is-not-reached).

### Restore the previous rules

In **Rules**, replace the draft with the contents of `work-before.txt`. For an empty file, clear the editor and check that
**Unmatched traffic** shows **Allow**. In either case, select **Save rules**.

Alternatively, restore the file from the Docker host.

```sh
docker compose cp work-before.txt node:/tmp/work-before.txt
docker compose exec node vein net rules work /tmp/work-before.txt
```

On the Docker host, verify the restored policy with `docker compose exec node vein net rules work`. Remove the test groups under **Groups** if no rule uses them.

## How rules work

Vein evaluates rules from top to bottom. The first matching rule applies. By default, Vein allows unmatched traffic.
A single `drop tcp dport 23` rule blocks Telnet and leaves other ports unchanged.

A final `drop` makes the network **closed**. It blocks unmatched new connections. Replies to allowed TCP, UDP and ping traffic
and subsequent fragments of allowed packets can pass. An earlier explicit block can still reject a reply.
**Allowed · Reply blocked** means the initial packet passes but a rule rejects the response.

To start a new network with unmatched traffic blocked, run `docker compose exec node vein net new NAME SUBNET closed` on the Docker host.
This also enables member hiding for that new network. Changing rules on an existing network does not automatically enable hiding.

## Name machines in a rule

| Selector | Matches |
|---|---|
| `@laptops` | Members of the laptops group |
| `@none` | Members with no group assignment |
| `10.77.0.5` | A specific IP address |

Group matching uses the authenticated member. Machines behind a bridge share that member's groups.
Use a group and an IP range together to distinguish machines behind a bridge. Open **Rule reference** in the editor for the full syntax.

## Hide machines from each other

Under **Settings → Visibility**, select **Hide unreachable members**. A member can then see peers that the rules permit it to
send traffic to or receive traffic from. For example, a guest with access only to a printer receives no name, key or IP address
for the other members.

![A guest, a NAS, a printer and a home PC, each connected to each other one.](../../../../assets/docs/see-1.svg "By default each member sees every other member.")
![The guest is connected to the printer alone. The NAS and the home PC are faint, and have no names.](../../../../assets/docs/see-2.svg "With member hiding and a rule for the printer, the guest sees only the printer.")

To enable hiding and check the laptop's visible peers from the Docker host, run the following commands.

```sh
docker compose exec node vein net hide work on
docker compose exec node vein net sees work laptop
```

The second command lists each visible member and the matching rule.

:::note
A rule without source or destination restrictions, such as `accept icmp`, can make all members visible to each other.
Members can read the rules themselves, including group names and IP addresses. Prefer groups for sensitive policies.
:::

Hidden networks support up to 16,384 members when each sees at most 1,024 others on average.
Members can share updated settings and revocations while the controller is offline. Only the controller can introduce a
new member or distribute changed access rights to newly visible peers.

## Next steps

- [Prepare for controller recovery](/docs/network/lost-controller/#make-a-handover-key). A successor on a hidden network needs the
  whole member list. On the Docker host, run `docker compose exec node vein net whole work ADDRESS on` with the successor's node address.
- [Test a policy through the API](/docs/reference/api/#testing-rules).
