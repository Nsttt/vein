// Takes an invite: typed, pasted, shared by another app, or from a link. Nothing happens before the button is pressed.
import { useCallback, useState } from 'react';
import { TextInput } from 'react-native';
import { useColours } from './look';
import { Button, Flag, Head, MONO, Page, Words } from './parts';
import { inviteIn } from './status';
import { join, useInvite, Vein } from './vein';

export function Join() {
  const c = useColours();
  const [text, setText] = useState('');
  const [trouble, setTrouble] = useState('');
  const [busy, setBusy] = useState(false);
  useInvite(useCallback(t => setText(inviteIn(t)), []));

  async function go() {
    const invite = inviteIn(text);
    if (!invite) return setTrouble('Paste an invite first.');
    setTrouble('');
    setBusy(true);
    try {
      const wrong = await join(invite);
      if (wrong === null) Vein.open('Main', ''); else setTrouble(wrong);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page typing>
      <Head>Join a network</Head>
      <Words colour="soft" above={8}>Paste the invite that you got from whoever runs the network. If the network is private, they also have to approve this phone.</Words>
      <Words bold above={24}>Invite or network ID</Words>
      {/* An invite is no prose and may be a secret: no help with writing, and nothing for the keyboard to remember. */}
      <TextInput value={text} onChangeText={setText} accessibilityLabel="Invite or network ID" multiline autoCapitalize="none" autoCorrect={false}
        autoComplete="off" spellCheck={false} importantForAutofill="no" keyboardType="visible-password" disableFullscreenUI textAlignVertical="top"
        style={{ marginTop: 5, minHeight: 88, maxHeight: 200, paddingHorizontal: 11, paddingVertical: 10, borderWidth: 1, borderRadius: 5, borderColor: c.edge, color: c.ink, fontSize: 15, fontFamily: MONO }} />
      {trouble ? <Flag>{trouble}</Flag> : null}
      <Button above={20} main off={busy} onPress={go}>{busy ? 'Joining…' : 'Join'}</Button>
    </Page>
  );
}
