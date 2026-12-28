# ZTNET: its screens beside our console

Looked at on 28 December 2026: [ZTNET](https://github.com/sinamics/ztnet/tree/eacf33e6ec4a1f65e3dce6a71122c35c00c9c627), a few commits after 0.8.11 of the same day, with its
[docs](https://ztnet.network/), security advisories and issues. We read the code of both and ran neither, so what is said here about how something feels is a guess. No code was taken: ZTNET
is GPL-3.0.

## In short

ZTNET is a web page for people who run their own ZeroTier controller. It has more screens than our console, and most of the extra ones are
about **people**: signing up, organizations, roles, mail. Ours goes deeper on **machines and the network**: letting them in, rules, a lost controller, why a connection is slow.

For a small team that runs its own network ours is the better base, and its shape should stay. Four things are missing that such a team would notice:

1. **Nobody hears that a machine waits,** unless they have the page open. ZTNET sends a webhook or a mail.
2. **No invite as a QR code,** so a phone needs somebody to send it the line. #169 has this already.
3. **No history of when a member was away.** We know only when it was last seen.
4. **A password is all that a login takes,** also where the page is on the internet.

## All of its screens

| Screen | What is on it | In our console |
|---|---|---|
| Login | mail and password, one OAuth or OpenID provider, a code from an app, a forgotten password and lost codes by mail, signing up, a text of one's own | name and password. A forgotten one is set by another admin or by a command |
| Dashboard | a welcome text, and nothing about the networks | none. We begin with the networks |
| Networks | name, description, ID, members in and in all. Search, sorting, pages. *Create* makes one at once with a made-up name | the same, and also the range, who gets in, how many wait, and whether two ranges overlap. Making one asks for a name, a range and who reaches whom |
| One network | [below](#one-network) | two pages: *Members* and *Settings* |
| ZT Central | the same for networks at ZeroTier's own service, with an API key | nothing to compare |
| Organization | its networks and users, invites, a chat, a log, webhooks, mail about eight events, the least role that may change settings | none. An *admin of single networks* covers the part that a small team needs |
| Account | name, mail, password, second factor, devices that are signed in, API tokens, language, size of the text | password |
| Account, networks | colours for labels, a question before a member is put out, one name for a machine in all networks | putting out always asks. One name everywhere: no |
| Admin, settings | name of the site, texts of the login page, whether users may make networks, the history of members | none |
| Admin, mail | SMTP, certificates, seven templates in HTML | none, we send no mail |
| Admin, users | sign-up on or off, second factor for all, invites with a number of uses, groups with a limit of networks and an end date, moving networks to another user | add, remove, role, networks, last day, new password |
| Admin, controller | its status, networks that belong to nobody, address and secret of the controller, making a planet | *The controller*, *Peers* and *Arteries*. The key of an artery stays [out of the browser](../web/site/src/content/docs/docs/hearts/run-a-heart.md) |
| Admin, organizations | limits on networks and members | none |
| Admin, log | who did what, by user, kind and date | *Changes*, for one network, for all and for users. Without filters |
| Admin, backup | make, download and put back an archive | *Copies of this controller* |

It is in ten languages, and ours in one. It needs PostgreSQL beside the controller, and we need no database.

## One network

ZTNET has everything about a network on one long page, with the settings above the members.

| | ZTNET | Vein |
|---|---|---|
| Who gets in | private or public | the same, and an open network can ask for approval by itself when it fills up, and forget strangers who went silent |
| A machine that waits | a row without a tick among the members, which are sorted by ID at first | a list of its own at the top, with *Allow* and *Ignore* |
| Adding one | the command, a QR code of the network ID, instructions by mail, or its ID by hand | the steps for its system, an invite, a secret invite that lets it in, or its address beforehand |
| IPv4 | 16 ranges to click, or pools of one's own. Several addresses for a member | one range, any one. One address for a member |
| Changing the range | replaces all routes, after a warning | shows each address, route and rule that will change, and then does just that |
| IPv6 | RFC 4193 and 6PLANE, to switch on | always one fixed address |
| Routes | target, via, **a note** | target, via, the name of the member there, and whether it really forwards |
| DNS | a domain and servers | the same, or no server at all: each machine answers for the names of members |
| Broadcast, MTU | on or off, a limit for multicast, 1280 to 10000 | on or off, MTU |
| Rules | an editor for ZeroTier's language, which marks a wrong line | the same for ours, and *Try it out*: may this machine reach that one, and which line decides |
| Tags, capabilities | ticks and lists for each member | groups, as ticks for each member |
| Hiding members | no | yes |
| Notes | a description, and longer notes that not every role may read | a description |
| History | when a member went off and came back, if an admin turns it on | **no** |
| Connections | how the controller reaches each member | that, and how members reach each other, with the reason and the loss, if the network asks |
| Lost controller | the backup | a copy, or a handover to another member |

And for one member:

| | ZTNET | Vein |
|---|---|---|
| In the list | in or not, name, description, ID, addresses with the round trip, where it is, direct or relayed, its version | the same but for the round trip, which is under *More*, and also owner, groups and end date. The version shows when it is old |
| Labels with a colour | yes, and the row can have it as well | groups, without colour |
| Bridge | yes | yes |
| End date | no, only for users | yes |
| New key for the same machine | no | yes |
| Two machines with one key | no | says so |
| Putting it out | *Stash* also takes its addresses, tags and capabilities | it keeps its address and all else for when it comes back |
| For good | *Remove* or *Force delete*, one or all | *Forget*, one at a time |
| Silent for 90 days | no | a list of its own |

## What is worth taking

### 1. Say that a machine waits

This is the largest gap. An operator who sends an invite has to keep looking at the page. ZTNET calls a webhook on `NETWORK_JOIN`, and organizations can have a mail to all admins.

**One webhook, and no mail.** Mail brings a server, passwords, certificates and templates: ZTNET has a whole screen for it, and one of its holes was in the templates. A webhook reaches
ntfy, Slack, Discord and Home Assistant. It should say only what needs somebody: a machine waits, an open network asks for approval, a copy failed, two machines have one key. All of these are on the page already.

To decide first: whether the node or the console sends it. The node knows, but runs as root and calls nobody today. The console has no rights, and Blood's `tls`, which it serves HTTPS with, has a client too. The address
has to come from an admin of everything, because whoever sets it makes our machine call any address in its LAN.

### 2. An invite as a QR code

The page draws it beside the invite, and the phone app scans it. ZTNET's code has only the network ID, and leads to a website. Ours would have the whole invite, so it also brings the hearts. For a secret
invite the code is as secret as the line, so it goes away with it. The page has no package for that, and drawing one is little code. The app needs the camera, which is the larger half.

### 3. When a member was away

People come to the page to [find out why a machine is offline](../web/console/PRODUCT.md). "Offline, 2 hours" does not say whether that happens every night. ZTNET asks its controller once a minute and writes down what
changed. Its docs say that *Offline* came more than eight minutes late in a test, because of how ZeroTier keeps its peers. Ours hears from each member every minute and calls it offline after three, so we can do better
with less.

Keep the last 20 changes of each member at the controller, and show them under *More*. This is about a machine and its controller, and not about who talks to whom, so it does not go against
[what we refused in Netmaker](NETMAKER.md#what-not-to-take).

### 4. A second factor

Our docs say how to put the page on the internet, and then one password stands between a stranger and all networks. We do slow down whoever guesses. A code from an app (TOTP) also works over
plain HTTP on a Vein network, where browsers refuse passkeys. When somebody loses their phone, an admin takes it off that account. For the last admin a command has to do that, as it does for a password today. Single sign-on can wait: a small team has no provider.

### 5. Smaller ones

- **A role that may only let machines in,** which ZTNET has had since 25 December. `rights_at` in `node/console/console_rights.blood` goes by the path, and this one would have to look into the body as well. Wait until somebody asks.
- **A note for a route,** such as "printer in the attic". Their users asked for it ([563](https://redirect.github.com/sinamics/ztnet/issues/563)). It stays at the controller and does not go into the charter.
- **Sign out everywhere,** without a new password.

## What their security holes teach

ZTNET published 18 [advisories](https://github.com/sinamics/ztnet/security/advisories) from June to December 2026. Nearly all are about one user who reaches what belongs to another. We have fewer kinds of users, and so fewer ways to get
that wrong. That is a reason to add roles slowly.

| what went wrong | where we stand |
|---|---|
| The ID of a member was put into the address of a request to the controller unchecked. With `../../` in it, a user reached the members of any network: [8m68](https://github.com/sinamics/ztnet/security/advisories/GHSA-8m68-jfpc-gqjc), critical | Not possible. The console passes on no path with `..` or `%2f`, and an admin of single networks gets only the paths on a list. `console_gate_tests.blood` and `console_rights_tests.blood` have the tests |
| A user who was turned off could still use their API token: [2mgr](https://github.com/sinamics/ztnet/security/advisories/GHSA-2mgr-rcjc-5cwx) | Our users have no tokens, and an end date ends the session at that moment, with a test. If they ever get tokens, those have to end with the user |
| Templates for mail were run as code: [pvxg](https://github.com/sinamics/ztnet/security/advisories/GHSA-pvxg-qq88-gfg5) | We have none. A webhook should have no template either |
| A webhook could call addresses inside of the LAN: [xm2v](https://github.com/sinamics/ztnet/security/advisories/GHSA-xm2v-wh78-wjqr) | See [the first point](#1-say-that-a-machine-waits) |
| Any user could download the keys that sign the planet: [4pv8](https://github.com/sinamics/ztnet/security/advisories/GHSA-4pv8-grvc-h54r) | The keys of an artery never go through the page. This is why |
| One counter for all who guess, so anybody could lock out everybody: [5p34](https://github.com/sinamics/ztnet/security/advisories/GHSA-5p34-fh6h-7892) | We count by address and by name, with tests for both |
| An invite that was taken back still worked: [9ghj](https://github.com/sinamics/ztnet/security/advisories/GHSA-9ghj-chcf-jw7w) | *Take back* ends the ticket at the controller, which is the only one who can accept it |

## What not to take

- **Organizations, quotas, signing up, chat.** They are for somebody who runs networks for strangers.
- **A planet made in the browser.** Whoever gets into the page would have the key to all machines.
- **A backup with the key in the clear.** Their archive has `identity.secret` in it, and the docs say nothing of encryption. Ours is encrypted for a key that the controller does not have.
- **One page for everything.** We [took that apart](https://github.com/Nsttt/vein/issues/191) already.
- **A button that makes a network without a question.** It is quick, but the range is one of 16, and the name says nothing. Our form proposes a free range, which is nearly as quick.
- **Labels with colours.** Groups do the same and also count in rules.

Languages are a question for later. The words of the page still change too often to have them translated.

## What could come next

Nothing of this is decided. The sizes are guesses.

| | what | size |
|---|---|---|
| 1 | A webhook for what needs somebody | middle |
| 2 | The invite as a QR code on the page, and the camera in the app (#169) | small, then middle |
| 3 | The last times that a member was away | middle |
| 4 | A second factor for the login | middle |
| 5 | A note for a route, and signing out everywhere | small |
