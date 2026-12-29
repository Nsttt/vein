import type { BackupPiece, Restored } from "../api";
import { ask, run, wrong } from "../ask";
import { Button, Code, Command, Copied, ErrorLine, Fact, Field, Fold, Form, Submit, When } from "../parts";
import { busy, drafts, isAdmin, ofSome, open, state, typed } from "../state";
import { clean, plural } from "../text";
import { OnNode } from "./network/add";

/** Sends the file and the key for it. The node checks both, and starts again as the controller in the backup. */
async function restore() {
  const file = (document.getElementById("restore-file") as HTMLInputElement | null)?.files?.[0],
    key = typed("restore-key").trim(),
    piece = 131072;
  if (!file) throw wrong("Choose a backup file.", "restore-file");
  if (!/^AGE-SECRET-KEY-1[0-9A-Z]{58}$/i.test(key)) throw wrong("Paste the last line of backup.key. It starts with AGE-SECRET-KEY-1.", "restore-key");
  const all = new Uint8Array(await file.arrayBuffer());
  for (let at = 0; at < all.length; at += piece)
    await ask("POST", "/controller/restore/piece", { at, data: btoa(all.subarray(at, at + piece).reduce((s, b) => s + String.fromCharCode(b), "")) });
  const v = await ask<Restored>("POST", "/controller/restore", { key });
  return `Restoring controller ${v.address} with ${plural(v.networks, "network", "networks")}, from ${new Date(v.made).toLocaleString()}. Do not run the old controller again.${v.notJoined?.length ? ` It had joined ${plural(v.notJoined.length, "network", "networks")}. Run vein join on this machine to join again.` : ""}`;
}

/** Fetches the newest backup in pieces, and gives it to the browser as a file. */
async function download() {
  const parts = [];
  let name = "",
    at = 0,
    size = 1;
  while (at < size) {
    const p = await ask<BackupPiece>("GET", `/controller/backup/piece/${at}`),
      text = atob(p.data);
    if (!text.length || (name && p.name !== name)) throw wrong("The backup changed during the download. Try again.", "");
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

export function BackupsPart() {
  if (!state.backups || !isAdmin() || ofSome()) return null;
  const c = state.backups,
    id = "backups",
    save = () =>
      run(
        id,
        async () => {
          const hours = Number(typed("backup-hours", String(c.hours)));
          if (!Number.isInteger(hours) || hours < 1 || hours > 8760) throw wrong("Enter 1 to 8760 hours.", "backup-hours");
          await ask("POST", "/controller/backup", { hours });
        },
        "Saved",
        ["backup-hours"],
      );
  const name = (word: string) => <OnNode id={`copy-key-${word}`} line={`backup key ${word}`} />;
  return (
    <section className="rail">
      <div className="head">
        <h2>Backups</h2>
        <p className="soft">Restore this controller on another machine if it fails.</p>
      </div>
      <div className="stack">
        {c.key ? (
          <dl className="facts">
            <Fact name="Last backup">{c.last ? <When at={c.last} /> : "None yet"}</Fact>
            <Fact name="Location">
              <Code>{c.folder}</Code>
            </Fact>
            <Fact name="Public key">
              <Copied text={c.key} what="public key of the backups" />
            </Fact>
          </dl>
        ) : (
          <p>
            <strong>Backups are off.</strong>
            {" If this disk fails, networks can no longer be managed."}
          </p>
        )}
        {c.problem && <p className="notice">{`Last backup failed: ${clean(c.problem)}`}</p>}
        {!c.key && (
          <p>
            Create a key on another machine, not on this controller. This prints a public key and writes the secret one to <Code>backup.key</Code>. Keep that
            file safe.
          </p>
        )}
        {!c.key && <Command id="copy-init" text="vein backup init" />}
        {!c.key && <p>Then set the public key on this controller. This needs the command line, because the key decides who can read the backups.</p>}
        {!c.key && name("age1…")}
        {c.key && (
          <Form id={id} onSend={save}>
            <div className="fields">
              <Field form={id} id="backup-hours" label="Interval in hours" digits narrow saved={String(c.hours)} />
            </div>
            <Submit form={id} busy="Saving…" ready={drafts.has("backup-hours")}>
              Save
            </Submit>
          </Form>
        )}
        {c.key && (
          <div className="row">
            <Button
              onPress={() => run("backup-now", () => ask("POST", "/controller/backup/now"), "Backup started")}
              id="backup-now"
              busy={busy.has("backup-now")}>
              Back up now
            </Button>
            {c.last > 0 && (
              <Button onPress={() => run("backup-get", download, "Backup downloaded")} id="backup-get" busy={busy.has("backup-get")}>
                Download latest
              </Button>
            )}
          </div>
        )}
        <ErrorLine form="backup-now" />
        <ErrorLine form="backup-get" />
        {c.key && <p className="soft">Encrypted and stored on this machine. Keep a second copy elsewhere.</p>}
        {c.key && (
          <Fold name="backup-other" title="Change key or turn off">
            {open.has("backup-other") && (
              <p>
                This needs the command line. To change the key, replace <Code>off</Code> with the new public key.
              </p>
            )}
            {open.has("backup-other") && name("off")}
          </Fold>
        )}
        {c.mayRestore && (
          <Fold name="restore" title="Restore backup">
            {open.has("restore") && (
              <Form id="restore" onSend={() => run("restore", restore, said => said, ["restore-key"])}>
                <p>
                  This node becomes the controller from the backup. The secret key is sent to the console and the node, so use HTTPS or do this on the machine
                  itself.
                </p>
                <div className="fields">
                  <div className="field">
                    <label htmlFor="restore-file">Backup file</label>
                    <input type="file" id="restore-file" accept=".age" />
                  </div>
                  <Field form="restore" id="restore-key" label="Secret key" mono wide secret hint="Last line of backup.key." />
                </div>
                <Submit form="restore" busy="Restoring…" ready={drafts.has("restore-key")}>
                  Restore backup
                </Submit>
              </Form>
            )}
          </Fold>
        )}
      </div>
    </section>
  );
}
