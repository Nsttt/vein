import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Peer } from "../api";
import { Cell, Code, Live, Named, Table } from "../parts";
import { full, state, status } from "../state";
import { amount, delay, seen } from "../text";

function PathOf({ p, more }: { p: Peer; more?: ReactNode }) {
  if (!p.online) return <Live kind="out">Unreachable</Live>;
  if (p.paths.length)
    return (
      <div className="stack">
        <span>
          <Live kind="good">{p.paths[0].tcp ? "Direct (TCP)" : "Direct"}</Live>
          {more}
        </span>
        <code className="soft">{p.paths[0].address}</code>
      </div>
    );
  return p.relayed ? (
    <span>
      <Live kind="wait">Relayed</Live>
      {more}
    </span>
  ) : (
    <Live kind="off">Connecting</Live>
  );
}

const ROLES = { AORTA: "Heart of the aorta", ARTERY: "Heart of an artery", HEART: "Heart added by hand", NODE: "No shared network" };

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
            <code className="soft">{p.address || "Address unknown"}</code>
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
          </div>
        </Cell>
        <Cell label="Latency">
          <span className="num">{p.online ? delay(p) : "–"}</span>
        </Cell>
        <Cell label="Traffic">
          <span className="num">{`${amount(p.rxBytes)} in · ${amount(p.txBytes)} out`}</span>
        </Cell>
      </tr>
    ));
  const head = ["Name", "IPv4 address", "Path", "Latency", "Traffic"];
  return (
    <>
      <div className="head">
        <h1 id="title" tabIndex={-1}>
          Peers
        </h1>
        <p className="soft">Machines connected to this controller. Relayed traffic stays encrypted.</p>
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
                ? "No peers connected"
                : state.networks.some(n => n.status === "OK")
                  ? "No other machines on your networks yet. Join one of them on another machine."
                  : "Machines appear here once this controller shares a network with them."}
            </p>
            {full() && !state.networks.length && <Link to="/networks">Join network</Link>}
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
                ? "This controller is a heart and uses no others."
                : "No hearts configured. Hearts introduce machines to each other, so at least one is required."}
            </p>
            {!status().isHeart && full() && <Link to="/arteries">Add artery</Link>}
          </div>
        )}
      </section>
    </>
  );
}
