import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Peer } from "../api";
import { Cell, Code, Live, Named, Table } from "../parts";
import { full, state, status } from "../state";
import { amount, delay, HERE, seen } from "../text";

function PathOf({ p, more }: { p: Peer; more?: ReactNode }) {
  if (!p.online) return <Live kind="out">Not reachable now</Live>;
  if (p.paths.length)
    return (
      <div className="stack">
        <span>
          <Live kind="good">{p.paths[0].tcp ? "Direct, over TCP" : "Direct"}</Live>
          {more}
        </span>
        <code className="soft">{p.paths[0].address}</code>
      </div>
    );
  return p.relayed ? (
    <span>
      <Live kind="wait">Through a heart</Live>
      {more}
    </span>
  ) : (
    <Live kind="off">No path yet</Live>
  );
}

/** What is not as it should be with the second key exchange, or nothing. A path that is safe says nothing about it. */
function QuantumOf({ p }: { p: Peer }) {
  if (p.quantumSafe === "waiting") return <span className="soft">Waits for a second key, against quantum computers</span>;
  if (p.quantumSafe === "no") return <span className="soft">Older Vein: not safe from later quantum computers</span>;
  if (p.quantumSafe === "lost") return <Live kind="out">Went back to an older Vein: no longer safe from later quantum computers</Live>;
  return false;
}

const ROLES = { AORTA: "Heart of the aorta", ARTERY: "Heart of an artery", HEART: "Heart set by hand", NODE: "Not on a network with us" };

export function PeersView() {
  const hearts = state.peers.filter(p => p.role !== "NODE"),
    others = state.peers
      .filter(p => p.member || p.role === "NODE")
      .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name) || a.address.localeCompare(b.address));
  // A machine can be both, and is then in both lists.
  const rows = (list: Peer[], asHeart: boolean) =>
    list.slice(0, 300).map((p, i) => (
      <tr key={p.address || `new-${i}`} role="row">
        <Cell>
          <div className="stack">
            {seen(p.name) && <Named>{p.name}</Named>}
            {asHeart || !p.member ? <span>{ROLES[p.role]}</span> : !seen(p.name) && <span className="soft">No name</span>}
            <code className="soft">{p.address || "Address not known yet"}</code>
          </div>
        </Cell>
        <Cell label="IPv4 address">
          {p.ipAssignments.length
            ? p.ipAssignments.map(a => (
                <div key={a}>
                  <Code>{a}</Code>
                </div>
              ))
            : "–"}
        </Cell>
        <Cell label="Path">
          <div className="stack">
            <PathOf p={p} />
            <QuantumOf p={p} />
          </div>
        </Cell>
        <Cell label="Round trip">
          <span className="num">{p.online ? delay(p) : "–"}</span>
        </Cell>
        <Cell label="Traffic">
          <span className="num">{`${amount(p.rxBytes)} in, ${amount(p.txBytes)} out`}</span>
        </Cell>
      </tr>
    ));
  const head = ["Name", "IPv4 address", "Path", "Round trip", "Traffic"];
  return (
    <>
      <div className="head">
        <h1 id="title" tabIndex={-1}>
          Peers
        </h1>
        <p className="soft">
          Machines the controller talks to. A direct path is the fastest. When routers in between do not allow one, traffic goes through a heart, which cannot
          read it.
        </p>
      </div>
      <section>
        <h2>Machines</h2>
        {others.length ? (
          <Table label="Machines" head={head}>
            {rows(others, false)}
          </Table>
        ) : (
          <div className="blank">
            <p>
              {!full()
                ? "The controller talks to no other machine now."
                : state.networks.some(n => n.status === "OK")
                  ? "Nobody else is on your networks yet. Send a network ID to another machine and join there."
                  : "Other machines appear here once this one is on a network with them."}
            </p>
            {full() && !state.networks.length && <Link to="/networks">Join a network</Link>}
          </div>
        )}
      </section>
      <section>
        <h2>Hearts</h2>
        {hearts.length ? (
          <Table label="Hearts" head={head}>
            {rows(hearts, true)}
          </Table>
        ) : (
          <div className="blank">
            <p>
              {status().isHeart
                ? `${HERE} is a heart itself, and knows no other.`
                : `${HERE} knows no heart. Hearts are servers that introduce machines to each other, so it needs at least one.`}
            </p>
            {!status().isHeart && full() && <Link to="/arteries">Add hearts with an artery</Link>}
          </div>
        )}
      </section>
    </>
  );
}
