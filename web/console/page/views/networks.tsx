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
      return n.portError ? <Live kind="wait">Connected with a problem</Live> : <Live kind="good">Connected</Live>;
    case "AUTHORIZATION_PENDING":
      return <Live kind="wait">Waiting for approval</Live>;
    case "ACCESS_DENIED":
      return <Live kind="bad">Denied</Live>;
    case "REQUESTING_CONFIGURATION":
      return <Live kind="wait">Looking for the controller</Live>;
    case "ENDED":
      return <Live kind="bad">Access expired</Live>;
    case "VEIN_TOO_OLD":
      return <Live kind="bad">Update required</Live>;
    case "OUT_OF_TOUCH":
      return <Live kind="bad">Offline limit reached</Live>;
    case "PORT_STARTING":
      return <Live kind="wait">Setting up interface</Live>;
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
        <p>This network is managed by this controller, so you can approve it here.</p>
        <div className="row">
          <Button
            onPress={() => run(`own-${n.id}`, () => ask("POST", memberPath(n.id, status().address), { authorized: true }), "Machine approved")}
            className="main"
            busy={busy.has(`own-${n.id}`)}>
            Approve this machine
          </Button>
        </div>
        <ErrorLine form={`own-${n.id}`} />
      </div>
    );
  if (n.status === "AUTHORIZATION_PENDING")
    return (
      <div className="notice">
        <p>This machine needs approval. Send its address to the operator of the network:</p>
        <Copied text={status().address} what="machine address" />
      </div>
    );
  if (n.status === "ACCESS_DENIED")
    return (
      <p className="notice bad">
        Ask the operator of the network to approve this machine, and to check that the network is not full and that no other machine has a copy of its
        identity file.
      </p>
    );
  if (n.status === "REQUESTING_CONFIGURATION")
    return (
      <p className="notice">
        {status().online
          ? "The controller has not responded yet. Check the network ID, and that the controller is online. This page updates automatically."
          : "This machine cannot reach a heart, so it cannot find the network. See the problem at the top."}
      </p>
    );
  if (n.status === "ENDED")
    return <p className="notice bad">Access for this machine has expired. Ask the operator of the network for a later expiry date.</p>;
  if (n.status === "VEIN_TOO_OLD")
    return (
      <p className="notice bad">
        This network uses a setting that needs a newer Vein, so it is off on this machine. Update Vein to reconnect.
      </p>
    );
  if (n.status === "OUT_OF_TOUCH")
    return (
      <p className="notice bad">
        This machine has had no contact to the network for longer than its offline limit, so the network is off here. It reconnects when the controller or an
        up-to-date member responds. If it does not, check the date and time of this machine.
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
      done={on => (on ? "Permission granted" : "Permission removed")}
    />
  );
  const now = [n.allowManaged && "addresses", n.allowGlobal && "public ranges", n.allowDefault && "all internet traffic", n.allowDNS && "DNS"].filter(
    Boolean,
  );
  const id = `may-${n.id}`;
  return (
    <Fold
      name={id}
      title={
        <>
          {"Permissions on this machine: "}
          {now.length ? now.join(", ") : "none"}
        </>
      }>
      <fieldset className="ticks">
        <legend className="unseen">Permissions on this machine</legend>
        {allow("allowManaged", "Assign an address and private routes", "Without this, the machine has no IPv4 address on the network.")}
        {allow(
          "allowGlobal",
          "Use public IP ranges",
          "The network can use public addresses, and traffic to them goes through it. Allow this only if you trust the operator.",
        )}
        {allow(
          "allowDefault",
          "Send all internet traffic through the network",
          n.routes.some(r => r.target.endsWith("/0")) || !n.allowDefault
            ? "Requires a gateway to the internet on the network. That machine can see where the traffic goes."
            : "The network has no gateway to the internet, so the traffic is not routed through it.",
        )}
        {allow(
          "allowDNS",
          "Use the network's DNS names",
          n.dns.domain
            ? (
                <>
                  {"Names ending in "}<Named>{n.dns.domain}</Named>
                  {n.dns.builtIn ? " lead to machines on the network. Resolved on this machine." : ` are resolved by ${n.dns.servers.join(", ")}.`}
                </>
              )
            : "The network has no DNS domain.",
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
      why: `Leave ${nameOf(n)}? This machine loses access to the network. To join again, you need the network ID.`,
      yes: "Leave network",
      doing: "Leaving…",
      act: () => run(leave, () => ask("DELETE", `/network/${n.id}`), `Left ${nameOf(n)}`, [], "join-id"),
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
                <Copied key={a} text={a.split("/")[0]!} what="IP address" id={`copy-ip-${n.id}-${a}`} />
              ))}
            </div>
          </Fact>
        )}
        {n.portDeviceName && n.status === "OK" && (
          <Fact name="Interface">
            <Code>{n.portDeviceName}</Code>
          </Fact>
        )}
        {n.members > 0 && <Fact name="Members">{n.hides ? `${n.members}, including this machine. Unreachable members are hidden` : String(n.members)}</Fact>}
        {n.routes.length > 0 && (
          <Fact name="Routes">
            <div className="stack">
              {n.routes.map(r => (
                <span key={r.target}>
                  <Code>{r.target}</Code>
                  {r.via ? (
                    <>
                      {" via "}
                      <Code>{r.via}</Code>
                    </>
                  ) : (
                    " on this network"
                  )}
                </span>
              ))}
            </div>
          </Fact>
        )}
        {n.askLinks && (
          <Fact name="Connection reports">{n.tellsLinks ? "Sent to the network" : "Requested by the network, but turned off on this machine"}</Fact>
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
        <p className="soft">Networks that this controller is a member of.</p>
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
              "Network joined",
              ["join-id"],
              "join-id",
            )
          }>
          <div className="fields">
            <Field form="join" id="join-id" label="Network ID" mono wide hint="20 characters. Ask the operator of the network for it." />
          </div>
          <Submit form="join" busy="Joining…">
            Join network
          </Submit>
        </Form>
      )}
      {state.networks.length ? (
        <section>
          <h2 className="unseen">Networks</h2>
          <ul className="items">{state.networks.map(n => <JoinedItem key={n.id} n={n} />)}</ul>
        </section>
      ) : (
        <div className="blank">
          <h2>No joined networks</h2>
          <p>Enter a network ID above to join, or create a network first.</p>
          <Link to="/hosted">Create network</Link>
        </div>
      )}
    </>
  );
}
