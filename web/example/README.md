# A UI of one's own

A page in plain JavaScript that lists the networks of a controller, approves machines and revokes their access. Copy it and
change it. [A page of your own](https://vein.nstlopez.com/docs/network/own-page/) has the rules for such a page and [The local API](https://vein.nstlopez.com/docs/reference/api/)
has every call.

To use it in [the container](https://vein.nstlopez.com/docs/network/console/), copy this directory beside `compose.yaml` under the name `ui`, say `VEIN_UI=./ui` in the file `.env` there,
and run `docker compose up -d`. Your page is then at `http://localhost:9798`, and ours stays at `/console/`.

To work on it without a node, with made-up data: `node web/console/test/mock_console.mjs --ui web/example`.
