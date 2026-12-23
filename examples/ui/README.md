# A UI of one's own

A page in plain JavaScript that lists the networks of a controller and lets machines in or puts them out. Copy it and
change it. [CONSOLE.md](../../docs/CONSOLE.md#your-own-page) has the rules for such a page and [API.md](../../docs/API.md)
has every call.

To use it, name this directory in `console.conf` and restart the console: `{ "ui": "/path/to/examples/ui" }`.

To work on it without a node, with made-up data: `node tools/mock_console.mjs --ui examples/ui`.
