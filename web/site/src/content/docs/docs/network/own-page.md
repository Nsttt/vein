---
title: A page of your own
description: Serve a page that you made, behind the login of the container.
---

The container can serve a page that you made, behind its own login. Your page needs no server and no token: it calls the
[API](/docs/reference/api/) on its own origin, and the console does the rest.

## Your own page

**1.** Make a directory `my-page` beside `compose.yaml`, with these two files. This is a whole UI, which lists your networks.

`index.html`:

```html
<!doctype html>
<meta charset="utf-8">
<title>My networks</title>
<ul id="list"></ul>
<script type="module" src="/app.js"></script>
```

`app.js`:

```js
const list = document.getElementById("list");
for (const net of await (await fetch("/api/controller/network")).json()) {
  const li = document.createElement("li");
  li.textContent = `${net.name}: ${net.authorizedMembers} in, ${net.waitingMembers} waiting`;
  list.append(li);
}
```

**2.** Name the directory in `.env`. It has to start with `./` or `/`, and its files have to be readable for everybody:

```
VEIN_UI=./my-page
```

**3.** Start the container again with `docker compose up -d`, and open `http://localhost:9798`.

Your page is at `/`, after a login. The page that comes with Vein stays at `/console/`. A change of a file counts at the next load.

[web/example](https://github.com/Nsttt/vein/tree/main/web/example) in the repository has a longer one that approves members.

:::caution[Warning]
Names come from other machines. Put them into a page as text, as `textContent` does above, and never as HTML.
:::

## Call the API

`/api/PATH` is what [the API](/docs/reference/api/) has at `/PATH`. The console sends the token, and the page never sees it.

| answer | what it means |
|---|---|
| 401 | the login is over. Go to `/console/login?to=PLACE`, where `PLACE` is `encodeURIComponent(location.pathname + location.search + location.hash)`. After the login people are back there |
| 403 | this user may not do that. A viewer gets it for every change, and an admin of single networks for all that is not about one of theirs |
| 502, 503 | the console could not ask the node. The answer says why |

Nobody can name the key for copies or a handover key through the console, not even an admin.

For an admin of single networks, `GET /api/controller/network` has only theirs, and `GET /api/status` only what is about the controller itself.

## Know who is logged in

`GET /console/session` answers this:

```json
{ "user": "admin", "role": "admin", "node": true, "version": "0.1.0" }
```

| field | |
|---|---|
| `role` | `admin`, `viewer`, or `networks` for an admin of single networks. These have the IDs in `networks` |
| `node` | whether the node answers |
| `version` | the version of the console |
| `until` | the end date, for a user who has one |

`POST /console/logout` ends the session.

## Manage users

Only an admin can call these:

| | |
|---|---|
| GET `/console/user` | all users |
| POST `/console/user/NAME` | adds or changes one. It takes `password`, `role` (`admin`, `networks` or `viewer`), `networks` (up to 64 IDs) and `until`, a time in Unix milliseconds or 0 for no end |
| DELETE `/console/user/NAME` | removes one |
| GET `/console/change` | who changed which user, in the form of [the log of the node](/docs/reference/api/#the-log-of-changes) with the name in `user` |

## Rules for the files

- Scripts have to be files. The page may load from its own origin only, so bring your fonts and libraries along.
- Start the addresses of your files with `/`. A path without a file and without a dot in its last part gets your `index.html`, so that routers of
  single-page apps work. On such a path, `app.js` would be another file.
- A file may have up to 16 MiB. Names that start with a dot are not served, nor links that lead out of the directory.
