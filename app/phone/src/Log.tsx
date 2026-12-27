// The end of the log of the node, to read or to copy.
import { useEffect, useState } from 'react';
import { Button, Head, Page, Words } from './parts';
import { useCopy, Vein } from './vein';

export function Log() {
  const [copied, copy] = useCopy();
  const [text, setText] = useState<string | null>(null);
  useEffect(() => { Vein.readLog().then(setText); }, []);
  return (
    <Page>
      <Head>Log</Head>
      <Words colour="soft" above={8}>It has the names of your networks and the addresses of other machines, so be careful who you share it with.</Words>
      <Button above={16} off={!text} onPress={() => copy(text ?? '')}>{copied ? 'Copied' : 'Copy'}</Button>
      {text === null ? null : <Words size={13} above={16} code>{text || 'Nothing yet.'}</Words>}
    </Page>
  );
}
