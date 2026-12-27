// What all screens are made of.
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useColours, type Colour } from './look';
import { useCopy } from './vein';

/** `typing` is for a page with a field: it makes room for the keyboard. Any other page would move for one that belongs to the page above it. */
export function Page({ children, typing = false }: { children: ReactNode; typing?: boolean }) {
  const c = useColours();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.sheet }} contentContainerStyle={s.page} contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets={typing} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

type Words = { children: ReactNode; size?: number; colour?: Colour; bold?: boolean; above?: number; code?: boolean };

export function Words({ children, size = 17, colour = 'ink', bold, above = 0, code }: Words) {
  const c = useColours();
  return (
    <Text selectable={code} style={{ color: c[colour], fontSize: size, lineHeight: Math.round(size * 1.4), marginTop: above, fontWeight: bold ? '600' : '400', fontFamily: code ? MONO : undefined }}>
      {children}
    </Text>
  );
}

export const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

export function Head({ children, above = 0 }: { children: string; above?: number }) {
  const c = useColours();
  return <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 28, lineHeight: 36, fontWeight: '600', marginTop: above }}>{children}</Text>;
}

export function Part({ children, above = 28 }: { children: string; above?: number }) {
  const c = useColours();
  return <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 19, lineHeight: 26, fontWeight: '600', marginTop: above }}>{children}</Text>;
}

/** Something that is wrong, or that waits for the user. It is read out when it comes. */
export function Flag({ children, above = 12 }: { children: string; above?: number }) {
  return <View accessibilityLiveRegion="polite"><Words colour="alarm" above={above}>{`⚑ ${children}`}</Words></View>;
}

export function Line({ above = 0 }: { above?: number }) {
  const c = useColours();
  return <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.line, marginTop: above }} />;
}

type Row = { title: string; below?: string; bad?: boolean; onPress?: () => void };

/** One row: what it is, and in smaller letters how it is. Red says that it needs a look. */
export function Row({ title, below, bad, onPress }: Row) {
  const c = useColours();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} android_ripple={{ color: c.line }}
      style={({ pressed }) => [s.row, pressed && Platform.OS === 'ios' && { opacity: 0.6 }]}>
      <Words bold>{title}</Words>
      {below ? <Words size={15} colour={bad ? 'alarm' : 'soft'} bold={bad}>{(bad ? '⚑ ' : '') + below}</Words> : null}
    </Pressable>
  );
}

/** A row with something to copy. */
export function CopyRow({ title, below, text }: { title: string; below: string; text: string }) {
  const [copied, copy] = useCopy();
  return <Row title={title} below={copied ? 'Copied' : below} onPress={() => copy(text)} />;
}

type Turn = { on: boolean; onTurn: (yes: boolean) => void };

function Knob({ label, on, onTurn }: Turn & { label: string }) {
  const c = useColours();
  // On iOS it would go to the top of its row by itself.
  return <Switch style={{ alignSelf: 'center' }} accessibilityLabel={label} value={on} onValueChange={onTurn} trackColor={{ true: c.red, false: c.edge }} thumbColor="#ffffff" />;
}

/** A row with a switch at its end. The row and the switch do different things. */
export function SwitchRow({ on, onTurn, ...row }: Row & Turn) {
  return (
    <View style={s.side}>
      <View style={s.grow}><Row {...row} /></View>
      <Knob label={row.title} on={on} onTurn={onTurn} />
    </View>
  );
}

/** A switch with its words beside it, which turn it as well. */
export function TurnRow({ label, on, onTurn }: Turn & { label: string }) {
  return (
    <Pressable onPress={() => onTurn(!on)} accessible={false} style={[s.side, s.low]}>
      <View style={s.grow} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden><Words>{label}</Words></View>
      <Knob label={label} on={on} onTurn={onTurn} />
    </Pressable>
  );
}

export function Button({ children, main, above, off, onPress }: { children: string; main?: boolean; above: number; off?: boolean; onPress: () => void }) {
  const c = useColours();
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" android_ripple={{ color: main ? c.ink : c.line }}
      style={({ pressed }) => [s.button, { marginTop: above, backgroundColor: main ? c.red : c.sheet, borderColor: main ? c.red : c.edge, opacity: off || (pressed && Platform.OS === 'ios') ? 0.6 : 1 }]}>
      <Text style={{ color: main ? '#ffffff' : c.ink, fontSize: 17, lineHeight: 24, fontWeight: '600' }}>{children}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 32 },
  row: { minHeight: 56, paddingVertical: 10, justifyContent: 'center' },
  side: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  low: { minHeight: 56, paddingVertical: 10 },
  grow: { flex: 1 },
  button: { minHeight: 48, borderRadius: 5, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, overflow: 'hidden' },
});
