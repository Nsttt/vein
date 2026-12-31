/**
 * The prompts of /agents/, for the page and its Markdown. `read` has the pages of the docs that an agent needs for one, by their place under /docs/. A word in {braces} is for
 * the reader to fill in. One with `looks` changes nothing on a machine, so it does not ask first. A test looks whether the pages and commands are there.
 */
const ASK = "Before you change anything on a machine or a network, with a command, in a file or over the API, show it to me and wait for my yes. If a command needs a password, let me run it.";
const SKILL = "/.well-known/agent-skills/vein/SKILL.md";

export const GROUPS = [
  { id: "set-up", name: "Set up", about: "From nothing to machines that reach each other.", prompts: [
    { id: "install", name: "Install Vein", about: "On the machine that the agent works on.", read: ["start/install"],
      text: "Install Vein on this machine. First look which system it has, and whether Vein is on it already. If the page does not list this system, stop and tell me. Once Vein is installed, run `vein status` and tell me in a sentence or two how it is." },
    { id: "first-network", name: "Make your first network", about: "On a machine that is always on. It decides who gets in.", read: ["start/first-network", "network/members"],
      text: "Make a Vein network called {NAME}, and have this machine manage it. Use the container if Docker is here, and the commands if not. Take a private range that nothing on this machine uses, and ask me about the LANs of my other machines. Then give me the invite, and tell me what to do on each of the others. When one asks to join, show me its address. Approve it only once I have compared that with the one on the machine itself." },
    { id: "join", name: "Join a network", about: "With the plain invite, which is no secret. Keep one that starts with vein1-secret/ out of the chat.", read: ["start/install", "start/troubleshooting"],
      text: "Join this machine to a Vein network with this invite: {INVITE}. It has to be a plain one, which starts with `vein1/` or `vein2/`. If mine has `-secret` in it, do not ask me for it here: let me run `vein join -` and paste it there myself. Install Vein first if it is missing. Then show me the address that `vein id` prints, so that whoever runs the network can approve it. Once they have, ping {MEMBER} and tell me whether it is reached directly or through a heart." },
    { id: "ssh", name: "Reach a server with SSH", about: "By its name, from your laptop. Port 22 can be closed to the internet after that.", read: ["start/laptop-to-server"],
      text: "I want to reach my server from this laptop with SSH over Vein. Today I log in with `ssh {USER@SERVER}`. Follow the page, on both machines. Leave the firewall and port 22 of the server alone until SSH over Vein works. Then ask me whether to close it, and keep a session open that you can put the old rule back with." },
    { id: "service", name: "Put a service on a network", about: "A container of yours becomes a member by itself, and the server around it does not.", read: ["network/service"],
      text: "Put the service {SERVICE} from the compose file in this directory on my Vein network {NETWORK}, as a member of its own. Show me what you change in the file. The pre-approved invite is a secret: tell me how to create it, let me put it into `.env` myself, and see that git ignores that file. Keep the volume of Vein. Start it, and tell me what the log says." },
    { id: "from-tailscale", name: "Compare my Tailscale setup with Vein", about: "Check SSH access, policies, DNS and routes before switching.", read: ["reference/from-tailscale", "start/laptop-to-server", "network/rules", "reference/limits"], looks: true,
      text: "Compare my current Tailscale setup with Vein. Only inspect the local configuration I can access. Do not print keys, tokens or invites. Identify which access depends on user identities, tags, Tailscale SSH, MagicDNS, subnet routers or exit nodes. Explain what I would need to configure separately and what you could not verify. Suggest a test with one laptop and one server, including a connection that should be blocked. Keep all existing access in place." },
  ] },
  { id: "reach-more", name: "Reach more", about: "Whole LANs, the internet at home, and machines that sleep.", prompts: [
    { id: "lan", name: "Reach a whole LAN", about: "Printers and cameras that cannot run Vein, through one member beside them.", read: ["reach/routes"],
      text: "Let the members of my Vein network {NETWORK} reach the LAN {LAN_RANGE} through the member {GATEWAY}. Say first which step belongs on which machine, and which of them you can get to. Make the forwarding last after a restart. Then ping {IP_IN_THE_LAN} from another member. If nothing answers, go through the list on the page in its order." },
    { id: "exit", name: "Use the internet through home", about: "For the Wi-Fi of a hotel, or for what answers only at home.", read: ["reach/exit", "reach/routes"],
      text: "Let this machine use the internet through the member {GATEWAY} of my Vein network {NETWORK}. Do it for IPv4 and for IPv6, and turn it on for this machine alone. Look up my public addresses before and after, and tell me whether both changed. Then tell me how I turn it off and on again." },
    { id: "wake", name: "Wake a machine that sleeps", about: "Another member in its LAN passes the call on.", read: ["reach/wake"],
      text: "I want to wake {MACHINE} from here over my Vein network {NETWORK}. The member {MEMBER} is in the same LAN and always on. Tell me what to set in the machine that sleeps, and where I find the MAC address of its network card. Allow waking on {MEMBER}, save the machine under a name here, and try it once I say that it sleeps." },
  ] },
  { id: "run", name: "Run a network", about: "Give these to an agent on the controller, the machine that decides who is in.", prompts: [
    { id: "rules", name: "Decide who may reach what", about: "Say it in your own words, and get groups and rules.", read: ["network/rules"],
      text: "Write rules for my Vein network {NETWORK}. This is what I want: {WHO MAY REACH WHAT}. First look at the members, the groups and the rules that are there, and save those rules to a file. Show me the new groups and rules with a sentence on each, and say whether they could cut off the connection that you or I work through. If they could, load them only once we have another way in to the controller that does not go through Vein. Once they are loaded, use `vein net test` for something that has to pass and something that must not. If one is wrong, put the saved rules back." },
    { id: "agent", name: "Let an agent reach one server", about: "On a network of its own, for a limited time. Your other networks stay as they are.", read: ["network/rules", "network/members"],
      text: "Let the AI agent on {MACHINE} reach {SERVER} on TCP port {PORT} over Vein, and nothing else. Make a new network for that with `vein net new {NAME} {RANGE} closed`, and leave my other networks alone. Have me run `vein id` on both machines, and approve those two addresses with `vein net expect`. Put each into a group of its own, and allow that one port from the one group to the other. Have the access of {MACHINE} expire after {DAYS} days with `vein net until`. Once both have joined, use `vein net test` for the port that has to pass, for another one, and for the way back. Then tell me how I end this early, and what else {MACHINE} can still reach without Vein." },
    { id: "members", name: "Look over who has access", about: "A list of what to clean up. It changes nothing.", read: ["network/members", "reference/commands"], looks: true,
      text: "Look over who has access to my Vein network {NETWORK}. List the members with their owners and expiry dates, the machines that are pending, those that have been offline for long, those with an older Vein than the others, and the pre-approved invites that still work. Then tell me what you would revoke or ask about, and why." },
    { id: "controller", name: "Prepare for a lost controller", about: "A backup and a handover key. Nobody can make them afterwards.", read: ["network/lost-controller"],
      text: "Prepare my Vein network {NETWORK} for the loss of its controller, with backups and with a handover key. Make both keys on another machine than the controller. Never print what is in `backup.key` or `handover.json`, and tell me where they are, so that I can put them where I keep my passwords. Have the backups go to a second place too. At the end run `vein backup` and tell me when the last one was made." },
    { id: "heart", name: "Run your own heart", about: "On a small server with a public address.", read: ["hearts/run-a-heart", "hearts"],
      text: "Set up a Vein heart of my own on this server. Its public address is {IP}. See that UDP and TCP port 9797 are open here, and tell me what to open at my provider. Never print what is in `artery.json` or `artery-next.json`, and tell me how to put the two away in separate places. Then give me the command for the controller and for each of my machines, and use `vein status` to see whether they come." },
    { id: "update", name: "Update your machines", about: "One after the other, with a look at each.", read: ["start/install", "network/members"],
      text: "Update Vein on my machines. Look with `vein net members {NETWORK}` which ones have an older version, and tell me which of them you can log in to. Update one at a time, and go on to the next only when `vein status` says that the last one is well. If you reach a machine only through Vein, say so before you update it, since the connection may drop." },
  ] },
  { id: "repair", name: "Find a fault", about: "Both only look. You decide what happens next.", prompts: [
    { id: "slow", name: "A member is slow or missing", about: "The cause in plain words, and the smallest thing that helps.", read: ["start/troubleshooting"], looks: true,
      text: "Find out why {MEMBER} is slow or does not answer on my Vein network. Start with `vein status`, `vein networks` and `vein path {MEMBER}`, and compare what they say with the page. Tell me the cause in plain words, how sure you are, and the smallest change that would help." },
    { id: "report", name: "Write a report of a problem", about: "With the addresses of your machines taken out.", read: ["start/troubleshooting"], looks: true,
      text: "Something is wrong with Vein: {WHAT YOU SEE}. If it looks like a hole in the security, stop: tell me to report it in private, as the page says, and write no issue. If it does not, and the page does not explain it, write an issue for https://github.com/Nsttt/vein/issues, with the system, the version, what I expected, and what `vein status` and `vein path` print. Issues are public. Replace every address, key, invite and name of a machine or a person, show me the text, and do not send it." },
  ] },
  { id: "build", name: "Build on it", about: "Pages and programs that use the same API as Vein's own page.", prompts: [
    { id: "page", name: "Make a page of your own", about: "The container serves it, behind its login.", read: ["network/own-page", "reference/api"],
      text: "Make a page for my Vein container that {WHAT IT SHOWS OR DOES}. Plain HTML, CSS and JavaScript, without a build. It calls the API on its own origin, so no token goes into it. Names come from other machines: put them in as text, and never as HTML. When a login is over, send people to log in again. Tell me how to turn it on, and how to get the old page back." },
    { id: "program", name: "Write a program", about: "It talks to the node on the same machine.", read: ["reference/api"],
      text: "Write a program in {LANGUAGE} that {WHAT IT DOES}, with the local API of Vein. Use the token that may do the least and is still enough, and tell me which one that is. Read it from its file when the program runs, and keep it out of the code and the logs. Ignore fields that you do not know. Say clearly when the node does not answer." },
  ] },
];

/** The whole prompt, as somebody copies it. What is to fill in keeps its braces: `plain` takes them off, and the page makes them stand out. */
export const full = ({ read, text, looks }, site) => `Read these first, and follow them:
${[`${site}${SKILL}`, ...read.map(p => `${site}/docs/${p}/index.md`)].join("\n")}

${text}

${looks ? "Only look, and change nothing on any machine." : ASK}`;
export const plain = text => text.replace(/\{([^}]+)\}/g, "$1");
