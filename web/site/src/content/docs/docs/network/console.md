---
title: Controller and console
description: Run the controller and web console with Docker Compose, configure remote access and manage console users.
---

The [first network tutorial](/docs/start/first-network/) connects two machines. See [Controller screenshots](/docs/network/controller-screenshots/)
for a tour of the web console.

A single Docker image provides three Compose services.

| Service | Role |
|---|---|
| `node` | Runs Vein and controls the networks you create. Use this service for `vein net` commands. |
| `console` | Serves the web interface, signs in users and forwards authorized requests to the node. |
| `net` | Holds the network namespace and published ports so the console keeps its network when the node restarts. |

You can also run the [controller directly on a machine](/docs/start/first-network/#without-the-container).

<a id="start-it"></a>

## Start the services

In a new, empty directory, download the Compose file. If Vein already runs on the Docker host, first set `VEIN_PORT=9799`
in `.env` to avoid a conflict with the host's port 9797.

```sh
curl -fsSLO https://vein.nstlopez.com/compose.yaml
docker compose up -d
docker compose logs console
```

The console log contains the initial password for `admin`. On the Docker host, open `http://localhost:9798` and change the
password under **Account**. For a remote server, use [SSH port forwarding](/docs/network/console/#ssh-port-forwarding).

Run the Compose commands below from the same directory. Check the node's status with this command.

```sh
docker compose exec node vein status
```

<a id="only-the-controller-without-the-page"></a>

## Run the controller without the console

To run the controller without the console, start `node` and its `net` dependency in a new deployment.

```sh
docker compose up -d node
```

Use the [controller commands](/docs/reference/commands/#networks) to create a network and print the invite.

```sh
docker compose exec node vein net new home 10.77.0.0/24
docker compose exec node vein net invite home
```

After a machine requests access, run `docker compose exec node vein net members home`. Compare the pending address with
`vein id` on that machine. Replace `ADDRESS` below with the verified 16-character address.

```sh
docker compose exec node vein net approve home ADDRESS
```

`docker compose up -d` adds the page later, with the same networks.

<a id="what-is-on-the-page"></a>

## Console navigation

A network has two pages:

- **Members:** who is on it, which machines are pending, and *Add machine* with the invite. [Manage members](/docs/network/members/) explains it.
- **Settings:** one row each for the name, the access, [groups and rules](/docs/network/rules/), [routes](/docs/reach/routes/), [DNS](/docs/reach/names/) and the rest.
  *Edit* opens the form in that row.

The page manages the networks of one controller. It cannot make another machine join or leave. The app and the commands there do that.

<a id="settings-of-the-container"></a>

## Compose environment variables

Put these into a file `.env` beside `compose.yaml`, and run `docker compose up -d` again:

| Environment variable | Effect |
|---|---|
| `VEIN_PORT` | the port of the host for Vein, if 9797 is taken. That is so if Vein is installed there too: take 9799 |
| `VEIN_CONSOLE_PORT` | the port of the host for the page, if not 9798 |
| `VEIN_JOIN` | invites to networks that the node is to be on itself, with spaces or commas between them |
| `VEIN_HEART` | the public address of the host, with the port from `VEIN_PORT` if you set that. It makes the [container a heart](/docs/network/console/#run-a-heart-in-compose) |
| `VEIN_CONSOLE_HOSTS` | other names that people type to get to the page, such as `vein.example.com,nas`. Only for the first start. Later `hosts` in [`console.conf`](/docs/network/console/#consoleconf) counts |
| `VEIN_UI` | a directory with [a custom console UI](/docs/network/own-page/) |
| `VEIN_IMAGE` | another image. `ghcr.io/nsttt/vein` is the one of the newest release |

## Update

```sh
curl -O https://vein.nstlopez.com/compose.yaml
docker compose up -d
```

The new `compose.yaml` names the image of the newest release. The volumes stay, and with them the networks and the users. If you have changed something in
`compose.yaml`, change it again, or keep your file and put the new version into it.

<a id="put-the-container-on-its-own-networks"></a>

## Join a network from the controller

The container controls networks without being on them. Join one if you want to reach the page over it, for example. Then approve it on the page:

```sh
docker compose exec node vein join NETWORK
```

<a id="reach-the-page-from-another-machine"></a>

## Remote console access

At first, only the machine that runs the container reaches the page. Passwords must not cross a network in the clear, so there are four ways to
change that:

| way | good for |
|---|---|
| [SSH port forwarding](/docs/network/console/#ssh-port-forwarding) | a look now and then, with nothing to set up |
| [Access over Vein](/docs/network/console/#access-over-vein) | every day, for people who are on the network |
| [HTTPS reverse proxy](/docs/network/console/#https-reverse-proxy) | an address on the internet |
| [Built-in HTTPS](/docs/network/console/#built-in-https) | a LAN |

All but the first need a change in [`console.conf`](/docs/network/console/#consoleconf).

<a id="through-ssh"></a>

### SSH port forwarding

```sh
ssh -L 9798:localhost:9798 you@SERVER
```

While this is open, the page is at `http://localhost:9798` on your computer.

<a id="over-your-vein-network"></a>

### Access over Vein

Everything on the network is encrypted already. Put the container on it, as above, and add its address there to `hosts`:

```json
{ "listen": ["0.0.0.0:9798"], "plainHttp": true, "hosts": ["10.77.0.1"] }
```

The page is then at `http://10.77.0.1:9798`.

<a id="behind-a-web-server"></a>

### HTTPS reverse proxy

Let Caddy, nginx or a Cloudflare Tunnel on the host do HTTPS:

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["vein.example.com"], "https": "proxy" }
```

With Caddy, this is all of it:

```
vein.example.com {
    reverse_proxy 127.0.0.1:9798
}
```

nginx has to be told to use HTTP/1.1:

```
location / {
    proxy_pass http://127.0.0.1:9798;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

The web server has to set `X-Forwarded-For`, since the console slows down whoever guesses passwords by that address. Caddy and Cloudflare do so by
themselves.

<a id="with-https-of-its-own"></a>

### Built-in HTTPS

This is meant for a LAN. On the open internet, use a web server in front.

Take `127.0.0.1:` away from the port of the page in `compose.yaml`, so that other machines reach it. Then:

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["192.168.1.5"], "https": "self-signed" }
```

The page makes a certificate that no browser knows, so the first visit has a warning. Compare the SHA-256 fingerprint that the browser shows with
the one in the log. The certificate lasts a year, and the page makes a new one in time, or when `hosts` changes. To have a browser trust it, take
`self-signed.pem` from the volume.

If you have a certificate, put it on the volume beside `console.conf`, readable for the user 9798:

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["vein.example.com"], "https": { "certificate": "cert.pem", "key": "key.pem" } }
```

## Users

An admin adds others under *Users*, with one of three roles:

| role | may |
|---|---|
| **Admin** | do everything, also with other users |
| **Network admin** | change the networks that an admin has assigned to them, and see no others. They cannot create or delete networks |
| **Viewer** | see everything, also who talks to whom where a network asks for that. They change nothing but their own password |

Each user can have an expiry date. After that day their session ends, and nobody signs in with that name until an admin changes it. One admin without
an expiry date always remains.

<a id="if-nobody-can-sign-in-any-more"></a>

### Reset the admin password

```sh
docker compose exec console vein console user password admin
```

It asks for a new password, or makes one if you enter nothing. The other commands for users are `user add NAME [viewer]`, `user remove NAME` and
`user list`.

A new password ends all sessions of that user, except the one in which they changed it themselves. A restart of the console ends the sessions of
everybody.

<a id="who-changed-what"></a>

## Activity log

*Activity* in the settings of a network lists who approved or revoked a machine or changed something, and when. The page *Networks* has the changes of
all networks, also of deleted ones, and *Users* those of the users.

Each line has the name that somebody was signed in with, or *Command line* for a command on the machine itself. `vein net log` prints the same.

The node keeps the last 500 changes of each network, and 2000 in all.

<a id="make-the-container-a-heart"></a>

## Run a heart in Compose

You need no heart of your own, since there is [a common one](/docs/hearts/#the-common-heart). If you want one, a [server of its own](/docs/hearts/run-a-heart/) is
the safer choice. The container can be one too, which is less work.

:::caution[Warning]
Heart and controller are then one node with one key, and a heart has to be open to the whole internet. Whoever breaks into it and steals the key
can add members to your networks and read what they send to those. On a heart alone they would only see who talks to whom.
:::

Do this on Linux only. On a Mac or on Windows, Docker stands in between, and the heart sees one address for everybody. Then no direct paths open.

**1.** Open port 9797 for UDP and TCP in the firewall.

**2.** Write the public address of the host into `.env`, and run `docker compose up -d`:

```
VEIN_HEART=203.0.113.7:9797
```

**3.** This made an artery, the signed list of your hearts. Two files can change it. Take both out of the container, and keep them in two safe
places:

```sh
for f in artery.json artery-next.json; do
  (umask 077; set -C; docker compose exec -T node cat $f >$f) && docker compose exec -T node rm $f
done
```

With `set -C` this never writes over a file that you have already.

**If the address changes later,** put both files back, write the new address into `.env`, and start again. Then take them out once more, since
`artery-next.json` is a new one:

```sh
for f in artery.json artery-next.json; do docker compose cp $f node:/var/lib/vein/$f; done
```

## console.conf

The page has its own settings in a file on the volume `console`. Take it out, change it, and put it back:

```sh
docker compose exec -T console cat /var/lib/vein-console/console.conf >console.conf
docker compose run --rm -T --entrypoint sh console -c 'cat >/var/lib/vein-console/console.conf' <console.conf
docker compose restart console
```

Keep `listen` and `plainHttp` as they are, or nobody gets in from outside of the container. Who reaches that port is up to Docker, and
`compose.yaml` says: this machine only.

If the page does not come back, `docker compose logs console` says what is wrong in the file.

| Key | Default | Effect |
|---|---|---|
| `listen` | `["127.0.0.1:9798"]` | where to listen, up to 8. In the container `["0.0.0.0:9798"]` |
| `hosts` | `[]` | names or addresses that people type to get here, up to 32. `localhost`, `127.0.0.1` and those in `listen` always work. With `"proxy"`, add the port if people type one that the web server does not pass on |
| `https` | `"off"` | `"off"`, `"proxy"`, `"self-signed"`, or a certificate and its key |
| `plainHttp` | `false` | allows `"off"` on an address that other machines can reach. In the container `true` |
| `node` | `"127.0.0.1:9797"` | the API of the node: an address or a name, with the port |
| `token` | | a file with the token, in place of the one that the container gets from its node |
| `ui` | | a directory in the container with a page of your own. `VEIN_UI` wins over it, and is easier |

A path that does not start at the root is from the directory of the console on.

<a id="use-the-page-with-a-node-outside-of-the-container"></a>

## Connect the console to an external node

If a node that is not in the container controls your networks already, the page alone is enough. On Linux:

```sh
sudo install -m 400 -o 9798 /var/lib/vein/controllertoken.secret /etc/vein-console-token
docker run -d --name vein-console --restart unless-stopped --network host --user vein-console -e CREDENTIALS_DIRECTORY=/run/vein \
  -v /etc/vein-console-token:/run/vein/token:ro -v vein-console:/var/lib/vein-console ghcr.io/nsttt/vein console
```

The first line makes a copy of the token that the page may read.

**On a Mac or on Windows,** the token is in `/Library/Application Support/Vein` or `C:\ProgramData\Vein`. Copy it as an administrator to a place that
Docker can read, and name that in `-v`. Leave out `--network host`, and add this:

```
-p 127.0.0.1:9798:9798 -e VEIN_CONSOLE_LISTEN=0.0.0.0:9798 -e VEIN_NODE=host.docker.internal:9797
```

**A node in another container** has to listen for the page there, with `apiListen` and `allowManagementFrom` in its `vein.conf`:
[From another machine or a container](/docs/reference/api/#from-another-machine-or-a-container). `VEIN_NODE` is then the name of that container with the port of
`apiListen`.

<a id="how-the-page-is-kept-apart-from-the-node"></a>

## Console and node isolation

The node runs as root and moves packets, so it never sees a password or a request from a browser. The page comes from another program, the console,
which has no rights. It has a token for the controller only. Somebody who breaks into the console can change your networks, but not take over the
machine.

Before the console sends that token, the node has to prove that it knows it. So a program that takes the port of a node that is off gets nothing.

:::note
The way between the two is plain HTTP. Keep it inside one machine, between containers, or on a Vein network. A machine that takes the address of
your node could otherwise pass everything on and read along.
:::

A node that is too old to give the proof does not get the token. The page and the log then say that it needs an update.

The console keeps passwords as Argon2id hashes in `users.json`. After several wrong ones, whoever guesses has to wait.
