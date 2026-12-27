// What the screens can ask of the phone. app/android and app/phone/ios each have a VeinModule that does it, and React Native writes the code between
// from this file. So its types have to stay as plain as these.
import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type Answer = { good: boolean; text: string };

/** `view` is what `vein look` says, or empty if it says nothing. `trouble` is why the VPN ended by itself, or empty. */
export type Look = { on: boolean; trouble: string; view: string };

export interface Spec extends TurboModule {
  /** How the node is. */
  look(): Promise<Look>;
  /** Runs words as `vein` would, one after the other: what it says, or what is wrong. */
  run(words: string[]): Promise<Answer>;
  /** Asks the user whether Vein may be the VPN of this phone, if they have not agreed yet. */
  allow(): Promise<boolean>;
  /** Starts the node and its VPN, and stops them. */
  begin(): Promise<void>;
  end(): Promise<void>;
  /** Opens a screen: Network, with the ID of one, Join or Log. Main goes back to the first, also if there is nothing behind this one. */
  open(screen: string, id: string): void;
  /** The text of the link or of another app that opened Join, once. Empty if there is none. */
  takeInvite(): Promise<string>;
  /** Another one came while Join was open. */
  readonly onInvite: CodegenTypes.EventEmitter<void>;
  copy(text: string): void;
  /** The end of the log of the node. */
  readLog(): Promise<string>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('Vein');
