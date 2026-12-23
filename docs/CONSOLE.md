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

The log has the password of the user `admin`. Open `http://localhost:9798` or `http://127.0.0.1:9798`.

**Make an artery,** so that other machines can find this one. Its address has to be one that they reach from outside, with port
9797 open for UDP and TCP. Do this once:

```sh
on_node() { docker compose -f packaging/container/compose.yaml exec -T node "$@"; }
on_node vein artery init 203.0.113.7:9797
on_node vein artery sign artery.json
on_node sh -c 'mv ./*.artery arteries.d/ && vein graft "$(vein id | sed -n "s/^address *//p")"'
```

Then *Add a machine* on the page of a network has the commands for the others. `artery.json` holds the key that can change the
artery. Take it out of the container and keep it somewhere safe:

```sh
(umask 077; on_node cat artery.json >artery.json) && on_node rm artery.json
```

Every other command goes to the node in the same way, such as `on_node vein status`.

The volume `node` holds the identity of the controller. Without it the networks cannot be changed any more, so keep a copy.

These variables may be in the environment or in a file `.env` beside `compose.yaml`: `VEIN_PORT` and `VEIN_CONSOLE_PORT` for
other ports of this machine, and `VEIN_CONSOLE_HOSTS=vein.example.com,nas` for other names that people type to get here. The
last one, like the other `VEIN_` variables of the console below, only goes into the first `console.conf`. Later the file counts,
which is in the volume `console`. To put one of your own there:

```sh
docker compose -f packaging/container/compose.yaml run --rm -T --entrypoint sh console \
  -c 'cat >/var/lib/vein-console/console.conf' <console.conf
docker compose -f packaging/container/compose.yaml restart console
```

**For a node that runs outside of the container,** start the console alone. On Linux:

```sh
docker run -d --name vein-console --network host --user vein-console -e CREDENTIALS_DIRECTORY=/run/vein \
  -v /etc/vein-console-token:/run/vein/token:ro -v vein-console:/var/lib/vein-console vein console
```

`/etc/vein-console-token` is a copy of `/var/lib/vein/controllertoken.secret` that the user 9798 may read:

```sh
sudo install -m 400 -o 9798 /var/lib/vein/controllertoken.secret /etc/vein-console-token
```

On a Mac or on Windows, leave out `--network host` and add this:

```
-p 127.0.0.1:9798:9798 -e VEIN_CONSOLE_LISTEN=0.0.0.0:9798 -e VEIN_NODE=host.docker.internal:9797
```

A node in another container has to listen for the console there: `apiListen` and `allowManagementFrom` in its `vein.conf`, as
[API.md](API.md#from-another-machine-or-a-container) says. Then `VEIN_NODE` is the name of that container with the port of
`apiListen`.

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

nginx talks HTTP/1.0 to what is behind it unless you say otherwise, and the console does not:

```
location / {
    proxy_pass http://127.0.0.1:9798;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

**With HTTPS of its own.** The console makes a certificate that no browser knows, so the first visit has a warning. The log has
the SHA-256 fingerprint of the certificate, to compare with what the browser shows. It is in `self-signed.pem` in the directory
of the console, for whoever wants to tell a browser to trust it. It lasts a year and is made again in time, or when `hosts`
changes. Or give the console a certificate you have:

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["192.168.1.5"], "https": "self-signed" }
```

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["vein.example.com"], "https": { "certificate": "/etc/vein/cert.pem", "key": "/etc/vein/key.pem" } }
```

Blood's TLS is young and nobody has audited it. On the open internet, use a web server in front.

## console.conf

It is in the directory of the console: `/var/lib/vein-console` on Linux, `/Library/Application Support/Vein Console` on macOS and
`C:\ProgramData\Vein Console` on Windows. `--console-dir` or the variable `VEIN_CONSOLE_DIR` names another. Every key may be left out. Restart the console after a
change. A mistake in it stops the console, and it says what is wrong.

| key | default | |
|---|---|---|
| `listen` | `["127.0.0.1:9798"]` | where to listen, up to 8 |
| `hosts` | `[]` | names or addresses people type to get here, up to 32, with or without a port. `localhost`, `127.0.0.1` and those in `listen` always work |
| `https` | `"off"` | `"off"`, `"proxy"`, `"self-signed"`, or a certificate and its key |
| `plainHttp` | `false` | allows `"off"` on an address other machines can reach |
| `node` | `"127.0.0.1:9797"` | the API of the node: an address or a name, with the port. A name is looked up again when the node is no longer there |
| `token` | | a file with the token |
| `ui` | | a directory with a page of your own |

A path that does not start at the root is from the directory of the console on. A port in `hosts` matters with `"proxy"`, when
people type one that the web server in front does not pass on.

Without `token`, the console takes the first of these that is there:

1. `token` in the directory that `$CREDENTIALS_DIRECTORY` names. systemd sets that, and so does the container.
2. `token` in the directory of the console.
3. `controllertoken.secret` in the state directory of the node.
4. `authtoken.secret` there, if the node is older than the other one. This can also make the machine join networks.

It reads the file at each request, and the log says which one it was.

## Users

```
vein console user add NAME [viewer]     asks for a password, or makes one if you enter nothing
vein console user password NAME
vein console user remove NAME
vein console user list
```

An admin can do everything, also with other users. A viewer can look and change nothing but their own password. A new
password ends every session of that user, except the one in which they changed it themselves. After several wrong passwords the
console makes whoever guesses wait, by the address they come from. Behind a web server that is the last one in
`X-Forwarded-For`, so the server has to set it. Caddy and Cloudflare do. A restart of the console ends all sessions.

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
<script type="module" src="/app.js"></script>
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
- An answer of 401 means the login is over. Go to `/console/login?to=PLACE`, where `PLACE` is
  `encodeURIComponent(location.pathname + location.search + location.hash)`. After the login people are back there.
- `GET /console/session` says who is here: `{"user": "admin", "role": "admin", "node": true, "version": "0.1.0"}`. `node` is
  whether the node answers, and `version` that of the console. `POST /console/logout` ends the session.
- An answer of 502 or 503 means that the console could not ask the node, and says why.
- A path without a file and without a dot in its last part gets your `index.html`, so routers of single-page apps work. Start the
  addresses of your files with `/`, because on such a path `app.js` would be another file.
- Scripts have to be files. The page may load from its own origin only, so bring your fonts and libraries along.
- A file may have up to 16 MiB. Names that start with a dot are not served, nor links that lead out of the directory.
- A viewer gets 403 for every change.

To work on a page without a node, `node tools/mock_console.mjs --ui DIR` plays a console with made-up data.

Names come from other machines. Put them into a page as text, never as HTML.

## What it protects

The console is a program of its own that needs no rights. The node runs as root and moves packets, so it never sees a
password or a request from the network. The console has the token for the controller only: somebody who breaks into it can
change your networks, but not this machine.

Before the node gets the token it has to prove that it knows it, at least once a second. So a program that takes the port of a
node that is off gets nothing. The proof has the port in it, and the console has to reach the node at the port on which it
listens. A machine that takes the *address* of a node on another machine could still pass everything on to the real one, and
read along, since this is plain HTTP. Keep that way inside one machine, between containers, or in a Vein network.

A node from before there was such a proof does not get the token. The page and the log then say that it needs an update.
