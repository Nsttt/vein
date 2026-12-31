---
name: vein
description: Set up and look after Vein, a private network between machines that people run themselves. Use when somebody wants to install Vein, create or join a network, approve a machine, reach a server or a LAN over Vein, write rules, or find out why a member is slow or not reached.
compatibility: Needs a shell on the machine, with administrator rights for most commands. Linux, macOS or Windows.
---

# Vein

Vein joins machines on different networks into one private Ethernet network, encrypted from end to end.

## Words

- **Controller**: the one machine that decides who is in a network. It can be the container with the web page, or any machine with Vein.
- **Heart**: a server that introduces machines to each other. Vein comes with a common one, so nobody needs their own to start.
- **Member**: a machine that was approved on a network.
- **Invite**: a regular invite (`vein1/` or `vein2/` after a handover) requests membership. An open network accepts requests automatically. A pre-approved invite (`vein1-secret/` or `vein2-secret/`) grants access without a separate approval. Keep it secret.

## First look

These change nothing. Run them before you propose anything:

- `vein status`: how this machine is, and what is wrong
- `vein networks`: the networks that it is on, and the routes that it does not use
- `vein path NAME`: why a member is reached directly, through a heart, or not at all

Add `--json` to read the answer with a program. On Linux and macOS put `sudo` before a command. On Windows use a PowerShell that was opened as administrator. In the container, put
`docker compose exec node` before it.

If there is no `vein` on the machine, follow [Install](https://vein.nstlopez.com/docs/start/install/index.md). It takes one command on each system.

## Create a network

With the web page: [Your first network](https://vein.nstlopez.com/docs/start/first-network/index.md). With commands, on a machine that is always on:

1. `vein net new NAME SUBNET` creates it. Take a private range that no LAN of the machines uses, such as `10.77.0.0/24`.
2. `vein net invite NETWORK` prints the invite.
3. `vein join INVITE` on each machine. The controller is not on the network by itself, so join there too if it is to be a member.
4. `vein id` on each machine that joined shows its address, and `vein net members NETWORK` on the controller shows who is pending.
5. `vein net approve NETWORK ADDRESS` approves one, by that address.

Then ping one member from another, and look at `vein path NAME`.

## Ask the person first

- **Before you approve a machine.** Compare its address with the one that `vein id` shows on that machine, not its name: a machine can say any name.
- **Before you allow a network something on this machine** with `vein set NETWORK SETTING=1`, such as sending all traffic through a member.
- **Before you revoke a machine, replace rules, or move a network to another range.** This can cut the connection that you work through. `vein net test NETWORK FROM TO tcp PORT` says what the rules let
  pass, and `vein net rules NETWORK` shows them, so keep a copy before you replace them.

## Keep secret

- Pre-approved invites, `backup.key`, `handover.json`, and the file `identity` in the state directory. Do not print them, or put them into a file that others get. `vein join -` reads an invite from standard
  input.
- Never copy `identity` to another machine. Two machines with one key push each other off the network.
- `vein status` and `vein path` show addresses of real machines. Take those out before you put the output into a public issue.

## Where to read on

| to do | page |
|---|---|
| Find out why something does not work | https://vein.nstlopez.com/docs/start/troubleshooting/index.md |
| Reach one server with SSH | https://vein.nstlopez.com/docs/start/laptop-to-server/index.md |
| Reach a LAN through a member | https://vein.nstlopez.com/docs/reach/routes/index.md |
| Decide who may reach what | https://vein.nstlopez.com/docs/network/rules/index.md |
| Prepare for the loss of the controller | https://vein.nstlopez.com/docs/network/lost-controller/index.md |
| Look up a command | https://vein.nstlopez.com/docs/reference/commands/index.md |
| Look up what Vein cannot do | https://vein.nstlopez.com/docs/reference/limits/index.md |
| See all pages | https://vein.nstlopez.com/llms.txt |

These pages are about the newest release. `vein help` lists the commands of the one that is installed.
