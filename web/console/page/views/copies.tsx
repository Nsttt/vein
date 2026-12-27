import type { CopyPiece, Restored } from "../api";
import { ask, run, wrong } from "../ask";
import { Button, Code, Command, Copied, ErrorLine, Fact, Field, Fold, Form, Submit, When } from "../parts";
import { busy, drafts, isAdmin, ofSome, open, state, typed } from "../state";
import { clean, plural } from "../text";
import { OnNode } from "./network/add";

/** Sends the file and the key for it. The node checks both, and starts again as the controller in the copy. */
async function putBack() {
  const file = (document.getElementById("restore-file") as HTMLInputElement | null)?.files?.[0],
    key = typed("restore-key").trim(),
    piece = 131072;
  if (!file) throw wrong("Choose the file with the copy.", "restore-file");
  if (!/^AGE-SECRET-KEY-1[0-9A-Z]{58}$/i.test(key)) throw wrong("Paste the last line of copy.key. It starts with AGE-SECRET-KEY-1.", "restore-key");
  const all = new Uint8Array(await file.arrayBuffer());
  for (let at = 0; at < all.length; at += piece)
    await ask("POST", "/controller/restore/piece", { at, data: btoa(all.subarray(at, at + piece).reduce((s, b) => s + String.fromCharCode(b), "")) });
  const v = await ask<Restored>("POST", "/controller/restore", { key });
  return `This node becomes controller ${v.address} in a moment, with ${plural(v.networks, "network", "networks")}, as it was on ${new Date(v.made).toLocaleString()}. Never run the old one beside it.${v.notJoined?.length ? ` The old machine was on ${plural(v.notJoined.length, "network", "networks")} itself. If this one has to be as well, run vein join there.` : ""}`;
}

/** Fetches the newest copy in pieces, and gives it to the browser as a file. */
async function takeCopy() {
  const parts = [];
  let name = "",
    at = 0,
    size = 1;
  while (at < size) {
    const p = await ask<CopyPiece>("GET", `/controller/copy/piece/${at}`),
      text = atob(p.data);
    if (!text.length || (name && p.name !== name)) throw wrong("The copy changed during the download. Try again.", "");
    name = p.name;
    size = p.size;
    at += text.length;
    parts.push(Uint8Array.from(text, c => c.charCodeAt(0)));
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(parts, { type: "application/octet-stream" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export function CopiesPart() {
  if (!state.copies || !isAdmin() || ofSome()) return null;
  const c = state.copies,
    id = "copies",
    save = () =>
      run(
        id,
        async () => {
          const hours = Number(typed("copy-hours", String(c.hours)));
          if (!Number.isInteger(hours) || hours < 1 || hours > 8760) throw wrong("Type a number of hours, from 1 to 8760.", "copy-hours");
          await ask("POST", "/controller/copy", { hours });
        },
        "Saved.",
        ["copy-hours"],
      );
  const name = (word: string) => <OnNode id={`copy-name-${word}`} line={`copy key ${word}`} />;
  return (
    <section className="rail">
      <div className="head">
        <h2>Copies of this controller</h2>
        <p className="soft">If this controller breaks, another machine can take over from a copy. Members do not have to do anything.</p>
      </div>
      <div className="stack">
        {c.key ? (
          <dl className="facts">
            <Fact name="Last copy">{c.last ? <When at={c.last} /> : "None yet"}</Fact>
            <Fact name="Kept in">
              <Code>{c.folder}</Code>
            </Fact>
            <Fact name="Encrypted for">
              <Copied text={c.key} what="public key" />
            </Fact>
          </dl>
        ) : (
          <p>
            <strong>No copies are made.</strong>
            {" When the disk of this controller breaks, its networks cannot be changed any more."}
          </p>
        )}
        {c.problem && <p className="notice">{`The last try failed: ${clean(c.problem)}`}</p>}
        {!c.key && (
          <p>
            Make a key on another machine, never on this controller. This writes the file copy.key, which you keep secret and safe, and prints a public key:
          </p>
        )}
        {!c.key && <Command id="copy-init" text="vein copy init" />}
        {!c.key && (
          <p>Then name that key where this controller runs, in place of age1… The page cannot do it, because whoever names the key can read the copies:</p>
        )}
        {!c.key && name("age1…")}
        {c.key && (
          <Form id={id} onSend={save}>
            <div className="fields">
              <Field form={id} id="copy-hours" label="Hours between copies" digits narrow saved={String(c.hours)} />
            </div>
            <Submit form={id} busy="Saving…" ready={drafts.has("copy-hours")}>
              Save
            </Submit>
          </Form>
        )}
        {c.key && (
          <div className="row">
            <Button
              onPress={() => run("copy-now", () => ask("POST", "/controller/copy/now"), "A copy is being made.")}
              id="copy-now"
              busy={busy.has("copy-now")}>
              Make a copy now
            </Button>
            {c.last > 0 && (
              <Button onPress={() => run("copy-get", takeCopy, "The copy is in your downloads.")} id="copy-get" busy={busy.has("copy-get")}>
                Download the last copy
              </Button>
            )}
          </div>
        )}
        <ErrorLine form="copy-now" />
        <ErrorLine form="copy-get" />
        {c.key && <p className="soft">They are on the disk of the controller until you take them elsewhere, or name another directory in vein.conf.</p>}
        {c.key && (
          <Fold name="copy-other" title="Another key, or no more copies">
            {open.has("copy-other") && <p>Only an administrator of the machine can do that, with the new key in place of off:</p>}
            {open.has("copy-other") && name("off")}
          </Fold>
        )}
        {c.mayRestore && (
          <Fold name="restore" title="Put a copy back">
            {open.has("restore") && (
              <Form id="restore" onSend={() => run("restore", putBack, said => said, ["restore-key"])}>
                <p>
                  This node becomes the controller that is in the copy. The key that you paste goes to the console and the node, so do this on the machine
                  itself or over HTTPS, and take it out of your clipboard.
                </p>
                <div className="fields">
                  <div className="field">
                    <label htmlFor="restore-file">File with the copy</label>
                    <input type="file" id="restore-file" accept=".age" />
                  </div>
                  <Field form="restore" id="restore-key" label="Secret key" mono wide secret hint="The last line of copy.key." />
                </div>
                <Submit form="restore" busy="Putting it back…" ready={drafts.has("restore-key")}>
                  Put it back
                </Submit>
              </Form>
            )}
          </Fold>
        )}
      </div>
    </section>
  );
}
