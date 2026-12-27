# The container: manage your networks

One container has everything to manage Vein networks from a browser: a node that controls them, and a page with a login. There you
make networks, invite machines, let them in, and set names, addresses, ranges, routes, name servers, groups and rules. It runs wherever Docker
does, also on a Mac or on Windows. Your own machines join with [the app in the tray](APP.md), and
[a service in a container](#a-service-on-a-network) with one setting.

## Start

```sh
packaging/linux/build.sh && packaging/container/build.sh
cd packaging/container
docker compose up -d
docker compose logs console
```

The log has the password of the user `admin`. Open `http://localhost:9798`, and change the password under *Your account*. All commands
below are for this directory, too.

**A heart.** Machines find each other through a heart: a node with a public address. A new container knows [the common one](ARTERIES.md#the-common-heart), so the page has invites
from the start, and you can go on to the next step. For a heart of your own there are two ways:

- **The container is the heart.** If its host has a public address, write that into a file `.env` beside `compose.yaml`, open port 9797
  for UDP and TCP in the firewall, and run `docker compose up -d` again:

  ```
  VEIN_HEART=203.0.113.7:9797
  ```

  This makes an artery, which is the signed list of your hearts. Two files can change it: `artery.json` has the list and the key
  that signed it, and `artery-next.json` the key for the next version. Take both out of the container and keep them in two safe places:

  ```sh
  for f in artery.json artery-next.json; do
    (umask 077; set -C; docker compose exec -T node cat $f >$f) && docker compose exec -T node rm $f
  done
  ```

  With `set -C` this never writes over a file that you have already. If the address was wrong, or changes later, write the new one into
  `.env` and start again. That takes both, so put them back first, and take them out again after that, since there is a new `artery-next.json` then:

  ```sh
  for f in artery.json artery-next.json; do docker compose cp $f node:/var/lib/vein/$f; done
  ```

  It is the easiest way, and it has a price: heart and controller are then one node with one key. A heart has to be open to the whole
  internet. Whoever breaks into this one and steals the key can add members to your networks and read what they send to those, and not
  only see who talks to whom.

  Do this on Linux only. On a Mac or on Windows Docker stands between the heart and everybody else, and the heart sees one address for all
  of them. Then no direct paths open, and all traffic goes through the heart.
- **The heart is another machine,** such as a small rented server with nothing else on it. Then the container can be at home, behind your
  router. [The README](../README.md#a-heart-on-a-server-of-its-own) has the steps. At the end, tell the container about it:

  ```sh
  docker compose exec node vein graft ID KEY@203.0.113.7:9797
  ```

**A network.** Make one on the page. *Add a machine* then has the invite, one line that you paste into the app on each machine. Whoever
asks to join shows up on the page, and you let them in. A network has two pages: *Members*, with who is on it and who waits, and *Settings*, with one row for its name, who gets in, rules,
groups, routes, names and the rest. *Change* opens the form in that row.

**A machine that nobody sits at** gets a secret invite, on the page below the other one, or with `docker compose exec node vein net invite NETWORK once`. It lets in the first machine that uses it, or all that come within an
hour, without a click. It starts with `vein1-secret/`. Hand it over like a password: whoever has it gets in. The page shows it once, and lists the ones that still work, to take them back.

## Settings of the container

These may be in `.env`, or in the environment:

| | |
|---|---|
| `VEIN_HEART` | the public address of the host with the port, to make the container a heart |
| `VEIN_JOIN` | invites to networks that the node is to be on itself, with spaces or commas between them: [more below](#a-service-on-a-network) |
| `VEIN_PORT`, `VEIN_CONSOLE_PORT` | other ports of the host than 9797 and 9798. If Vein is installed on the host too, as for the app, it has 9797. Then say `VEIN_PORT=9799`, and `VEIN_HEART=ADDRESS:9799` if the container is the heart |
| `VEIN_CONSOLE_HOSTS` | other names that people type to get to the page, such as `vein.example.com,nas`. Only for the first start: later `hosts` in `console.conf` counts |
| `VEIN_UI` | a directory with [a page of your own](#your-own-page) |
| `VEIN_IMAGE` | the image, if it is not called `vein`. From the first release on, `ghcr.io/nsttt/vein` is the one of the newest release: with it there is nothing to build |

**When the controller breaks.** The volume `node` holds the identity of the controller and all networks. Without it nobody can change the networks any more. Prepare two things, since each helps in another case:

| what happened | what you do | what you need |
|---|---|---|
| the disk or the machine broke, or you move to another one | put back a copy. It is the same controller, with everything that it knew | a copy, and `copy.key` |
| somebody stole the key of the controller, or there is no copy | [another member takes over](#another-controller), with a key of its own | `handover.json` |

**While it is off,** the network goes on, and members hear changes from each other. Only if you set a limit in the settings of the network, under *Machines out of touch*, does it stop after that time.

**Copies.** On another machine, not on the controller, run `vein copy init`. It writes `copy.key`. Keep that secret, and where you find it in some years. Then name the public key that it prints
where the controller runs: `docker compose exec node vein copy key age1...`, or `sudo vein copy key age1...` without the container. The page cannot do that, since whoever names the key can read the copies, and an admin of the page
is not always an administrator of the machine. From then on the controller makes a copy every 24 hours, encrypted for that key, and keeps the last seven. It cannot read them itself.

- **Take them elsewhere.** They are in `/var/lib/vein/copies`, on the same disk as the controller. Download them on the page, copy the directory, or put `"copyDirectory": "/mnt/nas/vein"` into `vein.conf`, which has to be a place that the container sees.
- `vein copy` says when the last one was made, `vein copy now` makes one, and `vein copy every 6` changes how often. If one fails, the page and `vein status` say so.
- A copy opens without Vein too: `age -d -i copy.key FILE | tar -xf -`.
- The users of the page are on the volume `console`, and not in it. Neither is `vein.conf`.

**Put a copy back.** Start a new controller that has no networks yet. On its page, open *Copies of this controller*, *Put a copy back*, and give it the file and the last line of `copy.key`. Or, where the node runs:

```sh
vein copy restore vein-ADDRESS-DATE.age copy.key
```

The page works on a machine that is on no network either. If the old one was on networks itself, it says so, and `vein join` brings them back. The command does that by itself.

It starts again as the old controller. Members find it by themselves, and nobody joins again. If it has a public address of its own, change that where you gave it out. If it had no [list of common hearts](ARTERIES.md), the one that the new machine came with goes too. What the new machine had before is in `before-restore`, in its state directory.

- If something was changed after the copy, the controller hears that from the first member that asks. It then says what is different, and changes nothing until you tell it to go on, on the page of the network or with `vein net rival NETWORK theirs`.
- As long as no member has asked, it says how old the copy is.
- Secret invites are gone, since one may have been used after the copy was made. Make new ones.
- **Never run both.** If the old one comes on again, it notices that there is another one, says so and stops changing things. Switch it off, or put `vein net rival NETWORK theirs` on the one that is to stay.

A `tar` of the whole volume still works, and is as secret as the volume:

```sh
(umask 077; docker compose exec -T node tar -C /var/lib/vein -cf - . >vein-node.new) && mv vein-node.new vein-node.tar
docker compose run --rm -T --entrypoint tar node -C /var/lib/vein -xf - <vein-node.tar    # before the first docker compose up -d
```

**A key for when it is lost or stolen.** Without one, that is the end of its networks. On another machine, not on the controller, run `vein handover init`. It writes
`handover.json`. Keep that secret, and where you find it in some years, such as with your passwords. Then name it where the controller runs, with
the line that `init` prints: `docker compose exec node vein net handover NETWORK vein-key1/...`, or `sudo vein net handover NETWORK vein-key1/...` without the container. The page cannot do that, since whoever has the key can take the network
for good. The settings of a network show whether there is one, under *If the controller is lost*. Do this for each network. One key can serve several.

<a id="another-controller"></a>**Another controller.** It has to be a member already, since the others know only who is on the network. If the network [hides its members](GUIDE.md#hide-machines-from-each-other), it also needs the whole
list of them: choose one while the controller is still there, with *Can take over the network* under *More* in the list of members. The settings say so if there is none, or if it has yet to get the list. On that machine, run `vein net take NETWORK` and do what it says. The network keeps its
ID, and nobody joins again. Members that are off follow when they are back. The page of the new controller says who has not. It does not know your notes, whom you
expected and whom you turned away, and it starts with approval for each new machine. If it had missed something, some machines on its list are not in. It says so, and you let in those that belong there. If the key of the old one was stolen, put it out of the network too, and give out new
invites.

**A new version.** Build the image again, or run `docker compose pull` if `VEIN_IMAGE` names one in a registry. Then `docker compose up -d`. The volumes stay.

**Commands** go to the node with `docker compose exec node vein status` and so on.

**The container on its own networks.** It controls networks without being on them. To put it on one, for example to reach the page over
it: `docker compose exec node vein join NETWORK`, and let it in on the page. An invite in `VEIN_JOIN` does the same.

### console.conf

The page has settings of its own in a file on the volume `console`. This takes it out, and puts it back when you have changed it:

```sh
docker compose exec -T console cat /var/lib/vein-console/console.conf >console.conf
docker compose run --rm -T --entrypoint sh console -c 'cat >/var/lib/vein-console/console.conf' <console.conf
docker compose restart console
```

Keep `listen` and `plainHttp` as they are, or nobody gets in from outside of the container. Docker decides who reaches that port, and
`compose.yaml` says: this machine only. A mistake in the file stops the page, and `docker compose logs console` says what is wrong.

| key | default | |
|---|---|---|
| `listen` | `["127.0.0.1:9798"]` | where to listen, up to 8. In the container `["0.0.0.0:9798"]` |
| `hosts` | `[]` | names or addresses people type to get here, up to 32, with or without a port. `localhost`, `127.0.0.1` and those in `listen` always work |
| `https` | `"off"` | `"off"`, `"proxy"`, `"self-signed"`, or a certificate and its key |
| `plainHttp` | `false` | allows `"off"` on an address other machines can reach. In the container `true` |
| `node` | `"127.0.0.1:9797"` | the API of the node: an address or a name, with the port. A name is looked up again when the node is no longer there |
| `token` | | a file with the token, instead of the one that the container gets from its node |
| `ui` | | a directory in the container with a page of your own. `VEIN_UI` wins over it, and is easier |

A path that does not start at the root is from the directory of the console on. A port in `hosts` matters with `"proxy"`, when
people type one that the web server in front does not pass on.

## A service on a network

The same image puts a service of yours on a network. It takes one setting, `VEIN_JOIN`, with an invite from the page:

```yaml
services:
  vein:
    image: vein
    restart: unless-stopped
    cap_add: [NET_ADMIN]
    devices: ["/dev/net/tun"]
    sysctls:
      net.ipv6.conf.default.accept_ra: "0"
    environment:
      VEIN_JOIN: vein1/.../
    volumes:
      - vein:/var/lib/vein
  web:
    image: nginx
    # The network of the node is its own too.
    network_mode: "service:vein"
    depends_on:
      vein:
        condition: service_healthy
        restart: true
volumes:
  vein:
```

**Keep the volume.** It holds the identity of the machine. A container without one is a new machine each time it is made: it has another
address, and somebody has to let it in again. The old one stays in the list of members until you remove it.

**Never run two from one volume or image.** The volume has the key of the machine, and the key is who it is. Two that run with one key push each other off the network, again
and again. The page then says that two machines have the key, and where they are. So give each container a volume of its own, that starts empty, and do not put
`/var/lib/vein` into an image. The same holds for disk images of whole machines, for templates and for copies of a virtual machine: stop Vein and remove the file `identity` from its state directory before
you make the image, or in each copy before its first start. The state directory is `/var/lib/vein` on Linux, `/Library/Application Support/Vein` on a Mac and `C:\ProgramData\Vein` on Windows. A
copy without that file makes a key of its own and asks to join.

**If its key was stolen or lost,** or the volume is gone: give the machine a new one, by starting it with an empty volume or without the file `identity`. On the page, open the
old member with *More* and choose *Replace the key*. The new machine gets its name, IPv4 address, rights, groups, owner, last day and note, and the old key is out. The IPv6 address is a new one. A machine that
talked to the old one just before may take up to a minute to find the new one at the same IPv4 address, since its system remembers the MAC.

**A secret invite** in `VEIN_JOIN` lets it in by itself, so there is nothing more to do. Put it into `.env` and not into a file that others see.

**Or let it in ahead,** or `docker compose up` gives up on `web` while the node waits for approval. This makes the identity and prints its
address:

```sh
docker compose run --rm vein id
```

Then say on the controller, which is `docker compose exec node vein ...` in the container with the page:

```sh
vein net expect NETWORK ADDRESS web
```

**Each invite is used once.** After a restart the node is on the networks that it was on before. If somebody took it off one with
`vein leave`, it stays off. With another value it joins the new networks too, and leaves none: `docker compose exec vein vein leave NETWORK`
does that. The file `invites.json` on the volume remembers what was used, and of a secret invite only a hash.

**The log** has one line for each change, and `docker compose logs vein` shows them:

| | |
|---|---|
| `network ID: looking for its controller` | it has not answered yet. It may be off, or the network may be gone |
| `network ID: waiting for approval. Whoever runs it has to let ADDRESS in` | let it in on the page, or with `vein net allow`. In a container the machine says it is called what `hostname:` in `compose.yaml` says, or a random number |
| `network ID: refused. Whoever runs it does not take ADDRESS` | somebody ignores it on the page. `vein net allow` takes that back |
| `network NAME (ID) is up on vein0 as 10.77.0.2/24` | it works |
| `network ID: the invite does not work any more` | the secret invite was used, is over, or was taken back. Make another one, or let it in |
| `no heart answers: still trying` | the line of this machine or of the heart is down |
| `VEIN_JOIN: a part of this invite is missing` | or whatever else is wrong with an invite. The others are used all the same |

**The health check** runs `vein health` every 10 seconds. The container is healthy when every network in `VEIN_JOIN` is up and a heart
answers, and `docker inspect` shows what is missing otherwise. A lost heart takes about a minute, since the node waits before it is
sure, and Docker asks three times. Networks that somebody joined by hand do not count. A network that somebody left does, as long as
`VEIN_JOIN` names it. A controller that has no heart yet is healthy, and so is a console, which has no networks. Docker only shows this. It does
not restart what is unhealthy, and a restart would not help. A node that dies ends its container, and `restart` in the file above
brings it back.

## From another machine

The page is for the machine that runs the container, until you say otherwise. Passwords must not cross a network in the clear, so there
are three ways.

**Over the Vein network itself.** Everything in it is encrypted. Put the container on the network, as above, and add its address there to
`hosts` in `console.conf`. Then it is at `http://10.77.0.1:9798`:

```json
{ "listen": ["0.0.0.0:9798"], "plainHttp": true, "hosts": ["10.77.0.1"] }
```

**Behind a web server that does HTTPS,** such as Caddy, nginx or a Cloudflare Tunnel, on the host. With Caddy, this is all of it:

```
vein.example.com {
    reverse_proxy 127.0.0.1:9798
}
```

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["vein.example.com"], "https": "proxy" }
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

**With HTTPS of its own.** Take `127.0.0.1:` away from the port of the page in `compose.yaml`, so that other machines reach it. The page
makes a certificate that no browser knows, so the first visit has a warning. The log has the SHA-256 fingerprint of the certificate, to
compare with what the browser shows. It is in `self-signed.pem` on the volume, for whoever wants to tell a browser to trust it. It lasts a
year and is made again in time, or when `hosts` changes:

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["192.168.1.5"], "https": "self-signed" }
```

A certificate you have goes on the volume beside `console.conf`, readable for the user 9798:

```json
{ "listen": ["0.0.0.0:9798"], "hosts": ["vein.example.com"], "https": { "certificate": "cert.pem", "key": "key.pem" } }
```

Blood's TLS is young and nobody has audited it. On the open internet, use a web server in front.

## Users

An admin adds others under *Users*, with one of three roles:

- **Admin:** everything, also with other users.
- **Viewer:** sees everything, also who talks to whom in a network that asks its members, and changes nothing but their own password.
- **Admin of single networks:** changes the networks that an admin has chosen for them, and neither sees nor changes another one, on the page or through `/api/`. They cannot make
  networks or delete one.

Each of them can have a last day. When it is over their session ends, and nobody gets in with that name until an admin changes it. One admin without an end always
remains.

If nobody can log in any more, do it from the host:

```sh
docker compose exec console vein console user password admin
docker compose exec console vein console user add NAME [viewer]
docker compose exec console vein console user remove NAME
docker compose exec console vein console user list
```

The first two ask for a password, or make one if you enter nothing. A new
password ends every session of that user, except the one in which they changed it themselves. After several wrong passwords the
console makes whoever guesses wait, by the address they come from. Behind a web server that is the last one in
`X-Forwarded-For`, so the server has to set it. Caddy and Cloudflare do. A restart of the console ends all sessions.

Passwords are kept as Argon2id hashes in `users.json`.

**A guest.** Under *More* each member has a field *Last day*. At the end of that day it loses the network by itself, also when nobody looks at the page. If the controller is off then, it is seen to as soon as
that runs again, and the other machines stop with it by themselves an hour after its time. It keeps its name and address, and *Let back in* lets it in again without an end date. On the command line that is
`vein net until NETWORK MEMBER 7d`.

**Whose machine it is.** Under *More* each member has a field for its owner: the person who answers for it. It is for you, and members do not see it. Below the members the page
lists those that nobody has seen for 90 days, with their owners, to ask whether they are still needed. Nothing happens to them by itself.

**Who changed what.** The settings of each network have a list *Changes*: who let a machine in, put it out or changed something, and when. The list on the page
*Networks* has those of all networks, also of deleted ones, and the one under *Users* says who added, removed or changed a user. It has the name that
somebody was signed in with, and *The command line* for `vein` on the machine itself. `vein net log` prints it. The node keeps the last 500 changes of each network,
and 2000 in all, in `changes.json`. The console does the same for its users.

## Your own page

Name a directory with an `index.html` in `.env`, and start the container again with `docker compose up -d`:

```
VEIN_UI=./my-page
```

It starts with `./` or `/`, and the files have to be readable for everybody. There is nothing to change in `console.conf`. Your page is
then at `/`, after a login on ours. Ours stays at `/console/`. A change of a file counts at the next load of the page.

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

[web/example](../web/example) has a longer one that approves members.

- `/api/PATH` is what [API.md](API.md) has at `/PATH`. The console sends the token. The page never sees it.
- An answer of 401 means the login is over. Go to `/console/login?to=PLACE`, where `PLACE` is
  `encodeURIComponent(location.pathname + location.search + location.hash)`. After the login people are back there.
- `GET /console/change` has what admins see under *Users*, in the form of [the log of the node](API.md#the-log-of-changes) with the name in `user`.
- `GET /console/session` says who is here: `{"user": "admin", "role": "admin", "node": true, "version": "0.1.0"}`. `node` is
  whether the node answers, and `version` that of the console. `POST /console/logout` ends the session.
- An answer of 502 or 503 means that the console could not ask the node, and says why.
- A path without a file and without a dot in its last part gets your `index.html`, so routers of single-page apps work. Start the
  addresses of your files with `/`, because on such a path `app.js` would be another file.
- Scripts have to be files. The page may load from its own origin only, so bring your fonts and libraries along.
- A file may have up to 16 MiB. Names that start with a dot are not served, nor links that lead out of the directory.
- A viewer gets 403 for every change. An admin of single networks gets it for all that is not about one of theirs. Nobody can name the key for copies or a handover key through the console, not even an admin. `GET /api/controller/network` has only
  theirs, and `GET /api/status` only what is about the controller itself. In `/console/session` the role is `networks` then, with the IDs in `networks`. Whoever has an end date finds it in `until`.
- An admin can do with `/console/user` what the page does. `GET` has all users, `DELETE /console/user/NAME` removes one, and `POST /console/user/NAME` takes `password`, `role` (`admin`, `networks` or `viewer`), `networks` (up to 64 IDs)
  and `until`, a time in Unix milliseconds or 0 for no end.

To work on a page without a node, `node web/console/test/mock_console.mjs --ui DIR` plays a console with made-up data.

Names come from other machines. Put them into a page as text, never as HTML.

## A node outside of the container

If a node that is not in the container controls your networks already, the page alone is enough. On Linux:

```sh
sudo install -m 400 -o 9798 /var/lib/vein/controllertoken.secret /etc/vein-console-token
docker run -d --name vein-console --restart unless-stopped --network host --user vein-console -e CREDENTIALS_DIRECTORY=/run/vein \
  -v /etc/vein-console-token:/run/vein/token:ro -v vein-console:/var/lib/vein-console vein console
```

The first line makes a copy of the token that the page may read. On a Mac the token is in `/Library/Application Support/Vein`, and on
Windows in `C:\ProgramData\Vein`. Copy it as an administrator to a place that Docker can read, and name that in `-v`. There, leave out
`--network host` and add this:

```
-p 127.0.0.1:9798:9798 -e VEIN_CONSOLE_LISTEN=0.0.0.0:9798 -e VEIN_NODE=host.docker.internal:9797
```

A node in another container has to listen for the page there: `apiListen` and `allowManagementFrom` in its `vein.conf`, as
[API.md](API.md#from-another-machine-or-a-container) says. Then `VEIN_NODE` is the name of that container with the port of `apiListen`.

**The console was a service** in earlier versions, with `vein console install`. An update takes the service away and leaves its users. To
take them along, run this before the `docker run` above:

```sh
sudo tar -C /var/lib/vein-console -cf - users.json |
  docker run --rm -i -v vein-console:/c --entrypoint sh vein -c 'tar -C /c -xf - && chown 9798:9798 /c/users.json'
```

## What it protects

The page comes from a program of its own, the console, in a container without rights. The node beside it runs as root and moves packets,
so it never sees a password or a request from a browser. The console has the token for the controller only: somebody who breaks into it can
change your networks, but not this machine.

Before the node gets the token it has to prove that it knows it, at least once a second. So a program that takes the port of a
node that is off gets nothing. The proof has the port in it, and the console has to reach the node at the port on which it
listens. A machine that takes the *address* of a node on another machine could still pass everything on to the real one, and
read along, since this is plain HTTP. Keep that way inside one machine, between containers, or in a Vein network.

A node from before there was such a proof does not get the token. The page and the log then say that it needs an update.
