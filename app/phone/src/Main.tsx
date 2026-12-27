// The first screen: whether this phone is connected, and its networks, each with a switch.
import { Fragment } from 'react';
import { Button, Flag, Head, Line, Page, Part, Row, SwitchRow, Words } from './parts';
import { howIs, isDeaf } from './status';
import { change, isOn, useKnown, Vein } from './vein';

export function Main() {
  const k = useKnown();
  if (!k) return <Page>{null}</Page>;
  const s = k.status;
  return (
    <Page>
      <Head>{s.line}</Head>
      {s.help ? <Words colour="soft" above={8}>{s.help}</Words> : null}
      {s.problems.map(p => <Flag key={p}>{p}</Flag>)}
      {s.networks.length > 0 ? <Line above={20} /> : null}
      {s.networks.map(n => {
        const on = isOn(k, n);
        const how = howIs(n, on, isDeaf(s));
        return (
          <Fragment key={n.id}>
            <SwitchRow title={n.name} below={how.text} bad={how.bad} on={on} onTurn={yes => change(n, yes)} onPress={() => Vein.open('Network', n.id)} />
            <Line />
          </Fragment>
        );
      })}
      <Button above={24} main={s.networks.length === 0} onPress={() => Vein.open('Join', '')}>Join a network</Button>
      {s.slow.length > 0 ? <Part above={32}>Slow connections</Part> : null}
      {s.slow.map(w => <Words key={w} size={15} colour="soft" above={8}>{w}</Words>)}
      <Part above={32}>This phone</Part>
      {s.address ? <><Row title="Address" below={`${s.address} · tap to copy`} onPress={() => Vein.copy(s.address)} /><Line /></> : null}
      <Row title="Log" below="For when something does not work" onPress={() => Vein.open('Log', '')} />
    </Page>
  );
}
