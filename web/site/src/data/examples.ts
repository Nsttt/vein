// The examples of an agent at work on the home page. Nothing is run there: these are the commands that the prompts lead to, and a test looks whether the docs have them.
import { full, GROUPS, plain } from "./prompts.mjs";

export interface Example { id: string; name: string; says: string; does: string[]; asks?: string; shows?: string; yes?: string; then?: string[]; end: string; no?: string; prompt: string }
const prompt = (id: string) => { const p = GROUPS.flatMap(g => g.prompts).find(p => p.id === id)!; return (site: string) => plain(full(p, site)) as string; };
export const examples = (site: string): Example[] => [
  { id: "set-up", name: "Set it up", says: "Make a network called home.", does: ["vein net new home 10.77.0.0/24", "vein net invite home", "vein net members home"], asks: "A laptop wants in. Does it show this address?", shows: "36sths6fhygysp9a",
    yes: "Yes, approve it", then: ["vein net approve home 36sths6fhygysp9a"], end: "The laptop is in.", no: "Then it stays out.", prompt: prompt("first-network")(site) },
  { id: "rules", name: "Write the rules", says: "Laptops may SSH to servers. Nothing else.", does: ["vein net rules home", "vein net groups home"], asks: "Shall I load these two rules?", shows: "accept tcp from @laptops to @servers dport 22\ndrop",
    yes: "Yes, load them", then: ["vein net rules home rules.txt", "vein net test home laptop web tcp 22", "vein net test home web laptop tcp 22"], end: "Laptops get through to the servers. The servers do not get through to the laptops.", no: "Nothing has changed.", prompt: prompt("rules")(site) },
  { id: "fault", name: "Find the fault", says: "Why is the NAS so slow?", does: ["vein status", "vein networks", "vein path nas"], end: "The NAS is reached by a detour, because its router blocks the direct way. I only looked, and changed nothing.", prompt: prompt("slow")(site) },
];
