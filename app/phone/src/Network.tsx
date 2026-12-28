// One network: our addresses there, what it may do to this phone, and how to leave it.
import { Fragment, useEffect } from 'react';
import { Button, CopyRow, Flag, Head, Line, Page, Part, TurnRow, Words } from './parts';
import { isDeaf, type Net, type Permission } from './status';
import { ask, change, isOn, moving, say, stopIfIdle, tell, useKnown, Vein } from './vein';

/** What a network may do, with the words of https://vein.nstlopez.com/docs/machine/permissions/. Some are asked before the setting is turned on. */
const SETTINGS: { id: Permission; label: string; question?: (name: string) => string; why?: string }[] = [
  { id: 'allowManaged', label: 'Assign an address and private routes' },
  { id: 'allowGlobal', label: 'Use public IP ranges', question: n => `Let “${n}” use public IP ranges?`,
    why: 'Whoever runs the network can then pick public addresses, and your traffic to them goes through the network.' },
  { id: 'allowDefault', label: 'Send all internet traffic through the network', question: n => `Send all internet traffic through “${n}”?`,
    why: 'The machine at the other end can then see where your traffic goes.' },
  { id: 'allowDNS', label: "Use the network's DNS names" },
];

const permit = (n: Net, w: (typeof SETTINGS)[number], yes: boolean) => moving(n.id + w.id, yes, async () => {
  if (yes && w.question && !(await ask(w.question(n.name), w.why ?? '', 'Turn on'))) return;
  const a = await tell('set', n.id, `${w.id}=${yes ? 1 : 0}`);
  if (!a.good) say('Could not change the setting', a.text);
});

async function leave(n: Net) {
  if (!(await ask(`Leave “${n.name}”?`, 'This phone is then no longer on the network. To come back, join again with an invite.', 'Leave', true))) return;
  const a = await tell('leave', n.id);
  if (a.good) await stopIfIdle(); else say(`Could not leave “${n.name}”`, a.text);
}

export function Network({ id }: { id?: string }) {
  const k = useKnown();
  const n = k?.status.networks.find(x => x.id === id);
  // It was left.
  const gone = k !== null && !n;
  useEffect(() => { if (gone) Vein.open('Main', ''); }, [gone]);
  if (!k || !n) return <Page>{null}</Page>;
  const on = isOn(k, n), waits = on && isDeaf(k.status);
  return (
    <Page>
      <Head>{n.name}</Head>
      <TurnRow label={!on ? 'Off' : waits ? 'Connecting…' : n.line} on={on} onTurn={yes => change(n, yes)} />
      <Line />
      {on && !waits && n.state !== 'ok' ? <Flag>{n.help || n.line}</Flag> : null}
      {n.addresses.length > 0 ? <Part>IP addresses of this phone</Part> : null}
      {n.addresses.map(a => <Fragment key={a}><CopyRow title={a} below="Tap to copy" text={a} /><Line /></Fragment>)}
      <Part>Permissions</Part>
      {SETTINGS.map(w => (
        <Fragment key={w.id}>
          <TurnRow label={w.label} on={k.moved[n.id + w.id] ?? n.allowed[w.id]} onTurn={yes => permit(n, w, yes)} />
          <Line />
        </Fragment>
      ))}
      <Button above={32} onPress={() => leave(n)}>Leave the network</Button>
    </Page>
  );
}
