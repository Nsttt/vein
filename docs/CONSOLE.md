# The console

`vein console` is a web page with a login, for the networks this machine controls. It is what ztncui is for ZeroTier. You
can open it from another machine, several people can have an account, and you can put a page of your own in place of ours.

It differs from `vein ui`, which has no login and only works on the machine itself, and which can also join networks.

## Start

### In a container

This works wherever Docker does, also on a Mac or on Windows. It runs a node that controls your networks and the console
beside it:

```sh
packaging/container/build.sh
docker compose -f packaging/container/compose.yaml up -d
docker compose -f packaging/container/compose.yaml logs console
```

The log has the password of the user `admin`. Open `http://localhost:9798`. Commands go to the node in the container:

```sh
docker compose -f packaging/container/compose.yaml exec node vein artery init 203.0.113.7:9797
```

The volume `node` holds the identity of the controller. Without it the networks cannot be changed any more, so keep a copy.

**For a node that runs outside of the container,** start the console alone. On Linux:

```sh
docker run -d --name vein-console --network host --user vein-console -e CREDENTIALS_DIRECTORY=/run/vein \
  -v /etc/vein-console-token:/run/vein/token:ro -v vein-console:/var/lib/vein-console vein console
```

`/etc/vein-console-token` is a copy of `/var/lib/vein/controllertoken.secret` that the user 9798 may read:

```sh
sudo install -m 400 -o 9798 /var/lib/vein/controllertoken.secret /etc/vein-console-token
```

On a Mac or on Windows, leave out `--network host` and add `-p 127.0.0.1:9798:9798 -e VEIN_NODE=host.docker.internal:9797`.

### As a service on Linux

With systemd:

```sh
sudo vein console install
```

This starts the console as a service and makes a user `admin`. It prints the address and the password. Change it on the page
under *Users*. The service starts at boot, and again after a crash. If the node or its token is not there yet, it waits for it.

- **Again.** `sudo vein console install` after a new version, or after a change of `console.conf`, restarts it. Users and settings
  stay. An upgrade of the `.deb`, or another run of `install.sh`, does the restart by itself.
- **Away.** `sudo vein console uninstall` takes the service away. Users and settings stay in `/var/lib/vein-console` until you
  purge the package.
- **The node.** The console stops and starts with `vein.service`, so it always has the current token. Whoever is logged in has
  to log in again after that. For a node with another state directory, say `sudo vein --dir DIR console install`.
- **The log** is in `journalctl -u vein-console`.

The service needs systemd 247 or later. It runs as a user that systemd makes up for it, who has no rights, sees no home
directories, and cannot read the state of the node. Three things follow from that:

- A page of your own has to be readable for everybody, and not in `/home` or `/root`.
- `console.conf` has to be readable for the service. So do a certificate and its key: put them into `/var/lib/vein-console`, and
  give them to the owner of that directory with `sudo chown --reference=/var/lib/vein-console/ FILE`.
- It cannot listen on a port below 1024. For port 443, use a web server in front.

`sudo vein console user ...` works while the service runs, and while it does not.

### By hand

To try it, run it in a terminal as somebody who may read the token of the node:

```sh
sudo vein console user add admin
sudo vein console
```

Then open `http://127.0.0.1:9798`.

## From another machine

The console listens on this machine only, until you say otherwise in `console.conf`. Passwords must not cross a network in
the clear, so there are three ways.

**Over the Vein network itself.** Everything in it is encrypted. Listen on the address that this machine has there:

```json
{ "listen": ["127.0.0.1:9798", "10.77.0.1:9798"], "https": "off", "plainHttp": true }
```

**Behind a web server that does HTTPS,** such as Caddy, nginx or a Cloudflare Tunnel. With Caddy, this is all of it:

```
vein.example.com {
    reverse_proxy 127.0.0.1:9798
}
```

```json
{ "hosts": ["vein.example.com"], "https": "proxy" }
```

**With HTTPS of its own.** The console makes a certificate that no browser knows, so the first visit has a warning. Or give it
a certificate you have:

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["192.168.1.5"], "https": "self-signed" }
```

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["vein.example.com"], "https": { "certificate": "/etc/vein/cert.pem", "key": "/etc/vein/key.pem" } }
```

Blood's TLS is young and nobody has audited it. On the open internet, use a web server in front.

## console.conf

It is in the directory of the console: `/var/lib/vein-console` on Linux, `/Library/Application Support/Vein Console` on macOS and
`C:\ProgramData\Vein Console` on Windows. `--console-dir` names another. Every key may be left out. Restart the console after a
change. A mistake in it stops the console, and it says what is wrong.

| key | default | |
|---|---|---|
| `listen` | `["127.0.0.1:9798"]` | where to listen, up to 8 |
| `hosts` | `[]` | names or addresses people type to get here. `localhost`, `127.0.0.1` and those in `listen` always work |
| `https` | `"off"` | `"off"`, `"proxy"`, `"self-signed"`, or a certificate and its key |
| `plainHttp` | `false` | allows `"off"` on an address other machines can reach |
| `node` | `"127.0.0.1:9797"` | the API of the node |
| `token` | | a file with the token. Left out, the console looks for `token` in its own directory, then for `controllertoken.secret` of the node |
| `ui` | | a directory with a page of your own |

## Users

```
vein console user add NAME [viewer]     asks for a password, or makes one if you enter nothing
vein console user password NAME
vein console user remove NAME
vein console user list
```

An admin can do everything, also with other users. A viewer can look and change nothing but their own password. A new
password ends every session of that user. After several wrong passwords the console makes people wait.

Passwords are kept as Argon2id hashes in `users.json`.

## Your own page

Put a directory with an `index.html` into `ui`. The console serves it at `/`, after a login on our page. Ours stays at
`/console/`.

Your page calls the API at `/api/`, on its own origin. The cookie of the login goes along by itself, so this is a whole
UI:

```html
<!doctype html>
<meta charset="utf-8">
<title>My networks</title>
<ul id="list"></ul>
<script src="app.js"></script>
```

```js
const list = document.getElementById("list");
for (const net of await (await fetch("/api/controller/network")).json()) {
  const li = document.createElement("li");
  li.textContent = `${net.name}: ${net.authorizedMembers} in, ${net.waitingMembers} waiting`;
  list.append(li);
}
```

[examples/ui](../examples/ui) has a longer one that approves members.

- `/api/PATH` is what [API.md](API.md) has at `/PATH`. The console sends the token. The page never sees it.
- An answer of 401 means the login is over: go to `/console/login?to=/`.
- `GET /console/session` says who is here: `{"user": "admin", "role": "admin"}`. `POST /console/logout` ends it.
- A path without a file and without a dot in its last part gets your `index.html`, so routers of single-page apps work.
- Scripts have to be files. The page may load from its own origin only, so bring your fonts and libraries along.
- A viewer gets 403 for every change.

Names come from other machines. Put them into a page as text, never as HTML.

## What it protects

The console is a program of its own that needs no rights. The node runs as root and moves packets, so it never sees a
password or a request from the network. The console has the token for the controller only: somebody who breaks into it can
change your networks, but not this machine.
