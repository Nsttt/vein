import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Joined } from "../api";
import { ask, memberPath, networkId, run } from "../ask";
import { Button, careful, Code, Copied, ErrorLine, Fact, Field, Fold, Form, LabelOf, Live, Named, Submit, Tick } from "../parts";
import { busy, mayChange, state, status, typed } from "../state";
import { clean, nameOf, sentence } from "../text";

function NetworkState({ n }: { n: Joined }) {
  switch (n.status) {
    case "OK":
      return n.portError ? <Live kind="wait">Connected, with a problem</Live> : <Live kind="good">Connected</Live>;
    case "AUTHORIZATION_PENDING":
      return <Live kind="wait">Waiting for approval</Live>;
    case "ACCESS_DENIED":
      return <Live kind="bad">Refused</Live>;
    case "REQUESTING_CONFIGURATION":
      return <Live kind="wait">Looking for the network</Live>;
    case "ENDED":
      return <Live kind="bad">Access has ended</Live>;
    case "VEIN_TOO_OLD":
      return <Live kind="bad">Needs a newer Vein</Live>;
    case "OUT_OF_TOUCH":
      return <Live kind="bad">Off, out of touch</Live>;
    case "PORT_STARTING":
      return <Live kind="wait">Setting up the interface</Live>;
    case "PORT_ERROR":
      return <Live kind="bad">No interface</Live>;
    default:
      return <Live kind="off">{clean(n.status)}</Live>;
  }
}

function NetworkHelp({ n }: { n: Joined }) {
  const own = state.hosted.find(x => x.id === n.id);
  if (n.status === "AUTHORIZATION_PENDING" && own && mayChange())
    return (
      <div className="notice">
        <p>You run this network from this machine, so you can let it in.</p>
        <div className="row">
          <Button
            onPress={() => run(`own-${n.id}`, () => ask("POST", memberPath(n.id, status().address), { authorized: true }), "This machine is on the network.")}
            className="main"
            busy={busy.has(`own-${n.id}`)}>
            Let this machine in
          </Button>
        </div>
        <ErrorLine form={`own-${n.id}`} />
      </div>
    );
  if (n.status === "AUTHORIZATION_PENDING")
    return (
      <div className="notice">
        <p>Whoever runs this network has to let this machine in. Send them its address:</p>
        <Copied text={status().address} what="address of this machine" />
      </div>
    );
  if (n.status === "ACCESS_DENIED")
    return (
      <p className="notice bad">
        The network refused this machine. Ask whoever runs it to check that the network is not full, and that no other machine has a copy of this one's
        identity file.
      </p>
    );
  if (n.status === "REQUESTING_CONFIGURATION")
    return (
      <p className="notice">
        {status().online
          ? "The machine that runs this network has not answered yet. Check the ID, and that this machine is on and connected. The page changes by itself when it answers."
          : "This machine has no connection to a heart, so it cannot find the network. See the problem at the top."}
      </p>
    );
  if (n.status === "ENDED")
    return <p className="notice bad">Whoever runs this network gave this machine an end date, and it has passed. Ask them for a later one.</p>;
  if (n.status === "VEIN_TOO_OLD")
    return (
      <p className="notice bad">
        This network has a setting that the Vein on this machine is too old for, so it is off here. Update Vein, and it comes back by itself.
      </p>
    );
  if (n.status === "OUT_OF_TOUCH")
    return (
      <p className="notice bad">
        This machine has heard from nobody on this network for longer than the network allows, so it is off here. It comes back by itself when the controller
        answers, or another member that has news. If it does not, check the date and time of this machine.
      </p>
    );
  if (n.portError) return <p className={n.status === "PORT_ERROR" ? "notice bad" : "notice"}>{clean(sentence(n.portError))}</p>;
  return null;
}

function Permissions({ n }: { n: Joined }) {
  const allow = (setting: "allowManaged" | "allowGlobal" | "allowDefault" | "allowDNS", label: string, hint: ReactNode) => (
    <Tick
      id={`${setting}-${n.id}`}
      label={label}
      hint={hint}
      on={n[setting]}
      save={on => ask("POST", `/network/${n.id}`, { [setting]: on })}
      done={on => (on ? "Allowed." : "No longer allowed.")}
    />
  );
  const now = [n.allowManaged && "addresses", n.allowGlobal && "public ranges", n.allowDefault && "all internet traffic", n.allowDNS && "names"].filter(
    Boolean,
  );
  const id = `may-${n.id}`;
  return (
    <Fold
      name={id}
      title={
        <>
          {"Permissions on this machine: "}
          {now.length ? now.join(", ") : "nothing"}
        </>
      }>
      <fieldset className="ticks">
        <legend className="unseen">Permissions on this machine</legend>
        {allow("allowManaged", "Assign an address and private routes", "Without this permission, this machine has no IPv4 address on the network.")}
        {allow(
          "allowGlobal",
          "Use public IP ranges",
          "Whoever runs the network can then pick public addresses, and your traffic to them goes through the network. Allow it only if you trust them with that.",
        )}
        {allow(
          "allowDefault",
          "Send all internet traffic through the network",
          n.routes.some(r => r.target.endsWith("/0")) || !n.allowDefault
            ? "Works if the network has a way out. The machine there sees where your traffic goes."
            : "The network has no way out now, so your traffic goes where it went before.",
        )}
        {allow(
          "allowDNS",
          "Use the network's DNS names",
          n.dns.domain
            ? (
                <>
                  {"Names that end in "}<Named>{n.dns.domain}</Named>
                  {n.dns.builtIn ? " then lead to the machines on the network. This machine answers for them itself." : ` are then looked up at ${n.dns.servers.join(", ")}.`}
                </>
              )
            : "The network has no names now.",
        )}
      </fieldset>
    </Fold>
  );
}

function JoinedItem({ n }: { n: Joined }) {
  const leave = `leave-${n.id}`,
    [press, asks] = careful({
      id: leave,
      label: "Leave",
      why: `This machine loses its connection to ${nameOf(n)}. To come back you need the network ID.`,
      yes: "Leave the network",
      doing: "Leaving…",
      act: () => run(leave, () => ask("DELETE", `/network/${n.id}`), `Left ${nameOf(n)}.`, [], "join-id"),
      about: nameOf(n),
    });
  return (
    <li>
      <div className="row apart">
        <div className="stack">
          <h2 className="name">
            <LabelOf n={n} />
          </h2>
          <NetworkState n={n} />
        </div>
      </div>
      <NetworkHelp n={n} />
      <dl className="facts">
        <Fact name="Network ID">
          <Copied text={n.id} what="network ID" />
        </Fact>
        {n.assignedAddresses.length > 0 && (
          <Fact name={n.assignedAddresses.length === 1 ? "IP address" : "IP addresses"}>
            <div className="stack">
              {n.assignedAddresses.map(a => (
                <Copied key={a} text={a.split("/")[0]!} what="IP address" />
              ))}
            </div>
          </Fact>
        )}
        {n.portDeviceName && n.status === "OK" && (
          <Fact name="Interface">
            <Code>{n.portDeviceName}</Code>
          </Fact>
        )}
        {n.members > 0 && <Fact name="Members">{n.hides ? `${n.members}, with this machine. It sees only those that it may reach, or that may reach it` : String(n.members)}</Fact>}
        {n.routes.length > 0 && (
          <Fact name="Routes used">
            <div className="stack">
              {n.routes.map(r => (
                <span key={r.target}>
                  <Code>{r.target}</Code>
                  {r.via ? (
                    <>
                      {" through "}
                      <Code>{r.via}</Code>
                    </>
                  ) : (
                    " on the network"
                  )}
                </span>
              ))}
            </div>
          </Fact>
        )}
        {n.askLinks && (
          <Fact name="Connections">{`The network asks its members whom they talk to and how. This machine ${n.tellsLinks ? "tells it" : "does not tell it"}`}</Fact>
        )}
      </dl>
      {mayChange() && <Permissions n={n} />}
      {mayChange() && (
        <>
          <div className="row">{press}</div>
          {asks}
        </>
      )}
    </li>
  );
}

export function NetworksView() {
  return (
    <>
      <div className="head">
        <h1 id="title" tabIndex={-1}>
          Joined networks
        </h1>
        <p className="soft">Networks the controller has joined itself. Machines on the same network reach each other wherever they are.</p>
      </div>
      {mayChange() && (
        <Form
          id="join"
          onSend={() =>
            run(
              "join",
              async () => {
                const id = networkId(typed("join-id"), "join-id");
                await ask("POST", `/network/${id}`, {});
                return id;
              },
              () => "Joined. The network appears below.",
              ["join-id"],
              "join-id",
            )
          }>
          <div className="fields">
            <Field form="join" id="join-id" label="Join a network by its ID" mono wide hint="20 characters. You get it from whoever runs the network." />
          </div>
          <Submit form="join" busy="Joining…">
            Join
          </Submit>
        </Form>
      )}
      {state.networks.length ? (
        <section>
          <h2 className="unseen">List of networks</h2>
          <ul className="items">{state.networks.map(n => <JoinedItem key={n.id} n={n} />)}</ul>
        </section>
      ) : (
        <div className="blank">
          <h2>This machine is not on a network yet</h2>
          <p>If somebody gave you a network ID, type it above. To connect machines of your own, make a network first, then join it from each of them.</p>
          <Link to="/hosted">Make a network</Link>
        </div>
      )}
    </>
  );
}
