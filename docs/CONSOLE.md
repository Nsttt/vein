# The console

`vein console` is a web page with a login, for the networks this machine controls. It is what ztncui is for ZeroTier. You
can open it from another machine, several people can have an account, and you can put a page of your own in place of ours.

It differs from `vein ui`, which has no login and only works on the machine itself, and which can also join networks.

## Start

On Linux with systemd:

```sh
sudo vein console install
```

This starts the console as a service and makes a user `admin`. It prints the address and the password. Change it on the page
under *Users*. `sudo vein console uninstall` takes the service away again.

On other systems, or to try it, run it in a terminal as somebody who may read the token of the node:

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
