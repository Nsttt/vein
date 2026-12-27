/** What the console and the node answer, as far as the page reads it. docs/API.md says what each field means. A field with a `?` is
 * missing in the answers of an older node, and `"field" in x` is how the page tells. */

export type Reach = "DIRECT" | "RELAYED" | "NONE" | "MIXED";

export type Role = "admin" | "networks" | "viewer";
export interface Session { user: string; role: Role; until?: number }

export interface User { name: string; user: string; role: Role; networks?: string[]; until?: number }

export interface Status {
  address: string;
  publicIdentity: string;
  version: string;
  apiVersion?: number;
  access?: string;
  online: boolean;
  isHeart: boolean;
  hearts: number;
  heartsOnline: number;
  direct: number;
  relayed: number;
  port: number;
  clock: number;
  tcpFallbackActive: boolean;
  portMapping: string;
  mappedEndpoint: string;
  problems: string[];
  newer?: { newest: string; line: string };
}

export interface Path { address: string; tcp: boolean }

export interface Peer {
  address: string;
  role: "AORTA" | "ARTERY" | "HEART" | "NODE";
  member: boolean;
  name: string;
  ipAssignments: string[];
  online: boolean;
  latency: number;
  relayed: boolean;
  paths: Path[];
  lastReceive: number;
  rxBytes: number;
  txBytes: number;
}

export interface Artery { id: string; waiting: boolean; seed: string; hearts: { address: string; identity: string; stableEndpoints: string[] }[] }

export interface Route { target: string; via: string | null }

/** A network that the controller has joined itself. */
export interface Joined {
  id: string;
  name: string;
  status: string;
  portError: string;
  portDeviceName: string;
  assignedAddresses: string[];
  routes: Route[];
  members: number;
  dns: { domain: string; servers: string[]; builtIn?: boolean };
  allowManaged: boolean;
  allowGlobal: boolean;
  allowDefault: boolean;
  allowDNS: boolean;
  askLinks?: boolean;
  tellsLinks?: boolean;
  /** It hides its members, so `members` counts only this machine, those that it may reach and those that may reach it. */
  hides?: boolean;
}

export interface Ticket { id: string; name: string; once: boolean; until: number; used: number; by: string }
export interface SecretInvite { invite: string; once: boolean; until: number }

/** A network that this controller runs. */
export interface Network {
  id: string;
  name: string;
  description?: string;
  private: boolean;
  subnet: string;
  mtu: number;
  revision: number;
  changes?: number;
  rules: string[];
  closed?: boolean;
  routes: Route[];
  gateways?: { via: string; forwards: boolean | null }[];
  dns: { domain: string; servers: string[]; builtIn?: boolean };
  groups?: { name: string; members: number }[];
  enableBroadcast: boolean;
  askLinks?: boolean;
  limitHours?: number;
  /** A machine sees only those that the rules let it reach, or be reached by. */
  hides?: boolean;
  strangerHours?: number;
  approvalInRush?: boolean;
  approvalSince?: number;
  authorizedMembers: number;
  waitingMembers: number;
  totalMembers: number;
  newestVersion?: string;
  behindMembers?: number;
  turnedAway?: number;
  lastTurnedAway?: number;
  fullShares?: number;
  tickets?: Ticket[];
  invite?: string;
  handoverKey?: string;
  handovers?: number;
  notFollowed?: number;
  rival?: { signed: number; known: boolean; changes: string[] } | null;
  copiedAt?: number;
  /** Who was put out, while a member has not said that it knows. Where members are hidden it says which ones. */
  putOut?: { address: string; name: string; revision: number; time: number; notHeard: number; missedBy?: string[] }[];
}

export interface Member {
  address: string;
  identity: string;
  name: string;
  description?: string;
  authorized: boolean;
  ignored?: boolean;
  stranger?: boolean;
  expected?: boolean;
  activeBridge: boolean;
  ipAssignments: string[];
  ipv6?: string;
  creationTime: number;
  lastSeen?: number;
  online?: boolean;
  physicalAddress?: string;
  claimedName?: string;
  claimedSystem?: string;
  claimedVersion?: string;
  behind?: boolean;
  invitedBy?: string;
  owner?: string;
  until?: number;
  dnsName?: string;
  dnsNameShared?: boolean;
  usedTwice?: string[];
  notFollowed?: boolean;
  /** The first revision of the network that it may not know, or 0. It may still talk to whoever was put out in that one or later. */
  mayMiss?: number;
  /** It gets the whole list of members, whatever it may reach, so that it can take over one day, and it has said that it has it, so it could now. */
  whole?: boolean;
  canTakeOver?: boolean;
  /** How many others it sees, where members are hidden. */
  sees?: number;
  groups?: string[];
  tooOldFor?: string[];
  cutOff?: boolean;
}

/** Whom a machine sees in a revision of its network, where members are hidden. */
export interface Sight { revision: number; sees: Seen[] }
/** Another machine that one sees: by which rule, and whether that is about what this one sends. */
export interface Seen { address: string; name: string; rule: string; sends: boolean }

export interface Said { path: Reach; reason: string; latency: number | null; asked: number; lost: number }
export interface Pair { members: [string, string]; names: [string, string]; path: Reach; says: (Said | null)[] }
export interface Links { direct: number; relayed: number; unconnected: number; mixed: number; telling: number; silent: number; unnamed: number; pairs: Pair[] }

/** What another range would change. */
export interface Move {
  from: string;
  to: string;
  revision: number;
  plan: string;
  problems: string[];
  changes: { kind: string; address: string; name: string; from: string; to: string }[];
}

export interface Verdict { ip: string; passes: boolean; rule: number; text: string; answered: boolean; answerRule: number; answerText: string }

export interface Copies { key: string; hours: number; last: number; folder: string; problem: string; mayRestore: boolean }
export interface CopyPiece { name: string; size: number; data: string }
export interface Restored { address: string; networks: number; made: number; notJoined?: string[] }

export interface Change { at: number; from: string; by: string; text: string; network: string; networkName: string }

export interface Handed { id: string; name: string; controller: string }
export interface Way { id: string; seeds: string[] }
