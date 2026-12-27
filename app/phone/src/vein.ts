// What all screens know of the node, and what they can do with it. It is asked only while somebody looks.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import Vein, { type Answer } from '../spec/NativeVein';
import { isDeaf, statusOf, type Net, type Status } from './status';

const EVERY = 2000;

export type Known = { status: Status; /** Whether the VPN runs. */ on: boolean; /** Switches that were moved, until the node has them. */ moved: Record<string, boolean> };

let known: Known | null = null;
let heard = '';
let watchers = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let asking: Promise<Known> | null = null;

function publish(next: Known) {
  known = next;
  for (const w of watchers) w();
}

/** Asks the node how it is, now and then again and again. */
async function look(): Promise<Known> {
  clearTimeout(timer);
  const l = await Vein.look();
  const text = JSON.stringify(l);
  if (!known || text !== heard) {
    heard = text;
    publish({ status: statusOf(l), on: l.on, moved: known?.moved ?? {} });
  }
  clearTimeout(timer);
  if (watchers.size > 0 && AppState.currentState !== 'background') timer = setTimeout(again, known!.status.state === 'starting' ? 200 : EVERY);
  return known!;
}

function again() {
  asking ??= look().finally(() => { asking = null; });
}

AppState.addEventListener('change', s => { if (s === 'active' && watchers.size > 0) again(); });

function watch(w: () => void) {
  watchers.add(w);
  again();
  return () => {
    watchers.delete(w);
    if (watchers.size === 0) clearTimeout(timer);
  };
}

export const useKnown = () => useSyncExternalStore(watch, () => known);

/** Whether network `n` works for the user now, or is on its way to it. */
export const isOn = (k: Known, n: Net) => k.moved[n.id] ?? (k.on && n.on);

function move(key: string, to: boolean | undefined) {
  if (!known) return;
  const { [key]: _, ...rest } = known.moved;
  publish({ ...known, moved: to === undefined ? rest : { ...rest, [key]: to } });
}

/** Shows a switch where the user put it while `work` runs, and then where it really is. */
export async function moving(key: string, to: boolean, work: () => Promise<void>) {
  move(key, to);
  try {
    await work();
    await look();
  } finally {
    move(key, undefined);
  }
}

const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms));

/** Runs a command of `vein`. The node may have been started just now, and then this waits for it. */
export async function tell(...words: string[]): Promise<Answer> {
  let k = await look();
  for (let i = 0; i < 50 && k.on && isDeaf(k.status); i++) {
    await pause(100);
    k = await look();
  }
  const a = await Vein.run(words);
  await look();
  return a;
}

/** Turns network `n` on or off. Vein runs only while one of them is on. */
export const change = (n: Net, yes: boolean) => moving(n.id, yes, async () => {
  let a: Answer;
  if (yes && !(await look()).on) {
    if (!(await allowed())) return;
    // What was on when Vein stopped stays off: only what the user turns on now is on.
    await Vein.run(['rest']);
    a = await Vein.run(['switch', n.id, 'on']);
    if (a.good) await Vein.begin();
  } else {
    a = await tell('switch', n.id, yes ? 'on' : 'off');
    if (a.good && !yes) await stopIfIdle();
  }
  if (!a.good) say(`Could not change “${n.name}”`, a.text);
});

/** Stops Vein if no network is on any more. It would only cost battery. */
export async function stopIfIdle() {
  const k = await look();
  if (k.on && !isDeaf(k.status) && !k.status.networks.some(n => n.on)) await Vein.end();
  await look();
}

/** Joins with an invite: what is wrong, or null. */
export async function join(invite: string): Promise<string | null> {
  if (!(await look()).on) {
    if (!(await allowed())) return '';
    await Vein.run(['rest']);
    await Vein.begin();
  }
  const a = await tell('join', invite);
  if (a.good) return null;
  // It may have been started only for this.
  await stopIfIdle();
  return a.text;
}

/** Whether Vein may be the VPN. If another one is always on, the system does not even ask. */
async function allowed() {
  if (await Vein.allow()) return true;
  say('Vein stays off', Platform.OS === 'ios'
    ? 'Vein needs your permission to add a VPN to this device. Turn a network on again to be asked once more.'
    : 'Vein needs your permission to be the VPN of this phone. If Android did not ask you, another app is set as the always-on VPN. You can change that in the settings of Android, under VPN.');
  return false;
}

export const say = (title: string, text: string) => Alert.alert(title, text, [{ text: 'OK' }], { cancelable: true });

/** Asks before something is done. */
export const ask = (title: string, text: string, yes: string, harm = false) => new Promise<boolean>(done => Alert.alert(title, text, [
  { text: 'Cancel', style: 'cancel', onPress: () => done(false) },
  { text: yes, style: harm ? 'destructive' : 'default', onPress: () => done(true) },
], { cancelable: true, onDismiss: () => done(false) }));

/** Copies a text, and for a moment says so on iOS. Android does that itself. */
export function useCopy(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return [copied, text => { Vein.copy(text); setCopied(Platform.OS === 'ios'); }];
}

/** The text that opened the screen, now and whenever another one comes. */
export function useInvite(take: (text: string) => void) {
  useEffect(() => {
    const look = () => { Vein.takeInvite().then(t => { if (t) take(t); }); };
    look();
    const s = Vein.onInvite(look);
    return () => s.remove();
  }, [take]);
}

export { Vein };
