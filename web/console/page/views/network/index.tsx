import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Network } from "../../api";
import { refresh } from "../../ask";
import { Code, Copied, LabelOf, Listed } from "../../parts";
import { isAdmin, mayChange, members, ofSome, state } from "../../state";
import { clean, sharing } from "../../text";
import { LogList } from "../log";
import { AddButton, AddPart } from "./add";
import { DeleteRow, FollowPart, HandoverRow, RestoredPart, RevokedPart, RivalPart } from "./controller";
import { LinksGlance, LinksPart } from "./links";
import { howIs } from "./member";
import { AwayPart, MembersPart, SilentPart } from "./members";
import { Row, ToSetting } from "./row";
import { GroupsRow, RulesRow } from "./rules";
import { accessOf, AccessRow, BroadcastRow, DnsRow, LimitRow, NameRow, RangeRow, ReportsRow, RoutesRow, VisibilityRow } from "./settings";
import { CrowdPart, PendingPart, RushPart } from "./waiting";

const Back = () => (
  <p>
    <Link to="/hosted">All networks</Link>
  </p>
);

const NotHere = () => (
  <>
    <Back />
    <div className="blank">
      <h1 id="title" tabIndex={-1}>
        Network not found
      </h1>
      <p>{ofSome() ? "It was deleted or is not assigned to you." : "It was deleted or has another controller."}</p>
    </div>
  </>
);

/** The two pages of a network. The router says which of them is the current one. */
const Pages = ({ n }: { n: Network }) => (
  <nav className="pages" aria-label="Network">
    <Link to="/hosted/$id" params={{ id: n.id }} activeOptions={{ exact: true }}>
      Members
      {n.waitingMembers > 0 && <span className="count new">{`${n.waitingMembers} pending`}</span>}
    </Link>
    <Link to="/hosted/$id/settings" params={{ id: n.id }}>
      Settings
    </Link>
  </nav>
);

/** The members of a network, and the machines that are pending. */
export function NetworkView({ id }: { id: string }) {
  const n = state.hosted.find(x => x.id === id),
    m = members.get(id);
  if (!n) return <NotHere />;
  const list = m ? m.list : null,
    on = list ? list.filter(x => x.authorized && howIs(x).rank >= 2e15).length : 0,
    clash = sharing(n.subnet, id);
  const glance = (name: string, value: ReactNode) => (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <>
      <div className="head">
        <Back />
        <div className="row apart">
          <h1 id="title" tabIndex={-1} className="name">
            <LabelOf n={n} />
          </h1>
          <AddButton n={n} />
        </div>
        {n.description && <p className="soft lines">{clean(n.description, 500, true)}</p>}
      </div>
      <Pages n={n} />
      <dl className="glance">
        {glance("Network ID", <Copied text={n.id} what="network ID" />)}
        {glance("IPv4 range", <Code>{n.subnet}</Code>)}
        {glance("Access", accessOf(n))}
        {glance("Members", <span className="num">{list && !state.problem ? `${on} of ${n.authorizedMembers} online` : n.authorizedMembers}</span>)}
        <LinksGlance n={n} />
      </dl>
      {clash.length > 0 && (
        <p className="notice">
          {"The IPv4 range overlaps with "}
          <Listed nets={clash} />. A machine on both networks can reach only one of them.
          {mayChange() && (
            <>
              {" Change the range in the "}
              <ToSetting n={n} what="range">settings</ToSetting>.
            </>
          )}
        </p>
      )}
      <RivalPart n={n} />
      <RestoredPart n={n} />
      <FollowPart n={n} />
      <RevokedPart n={n} list={list} />
      <AddPart n={n} list={list} />
      <RushPart n={n} list={list} />
      <CrowdPart n={n} />
      {list ? (
        <>
          <PendingPart n={n} list={list} />
          <MembersPart n={n} list={list} />
          <SilentPart n={n} list={list} />
          <AwayPart n={n} list={list} />
          <LinksPart n={n} />
        </>
      ) : (
        <p className="soft">{state.problem ? "Unavailable until the node responds." : "Loading members…"}</p>
      )}
    </>
  );
}

/** How a network is set up. What is typed here and not saved stays when somebody looks at the members meanwhile. */
export function SettingsView({ id }: { id: string }) {
  const n = state.hosted.find(x => x.id === id),
    list = members.get(id)?.list || [];
  if (!n) return <NotHere />;
  return (
    <>
      <div className="head">
        <Back />
        <h1 id="title" tabIndex={-1}>
          <LabelOf n={n} />
          <span className="unseen">, settings</span>
        </h1>
      </div>
      <Pages n={n} />
      {n.rival && (
        <p className="notice">
          <strong>Another controller uses the same key and has newer changes.</strong>
          {" Editing is locked until an admin resolves this under "}
          <Link to="/hosted/$id" params={{ id: n.id }}>
            Members
          </Link>
          .
        </p>
      )}
      <ul className="settings">
        <NameRow n={n} />
        <AccessRow n={n} />
        <RulesRow n={n} list={list} />
        <GroupsRow n={n} list={list} />
        <VisibilityRow n={n} list={list} />
        <RoutesRow n={n} list={list} />
        <DnsRow n={n} list={list} />
        <RangeRow n={n} />
        <BroadcastRow n={n} />
        <ReportsRow n={n} />
        <LimitRow n={n} />
        <HandoverRow n={n} list={list} />
        <Row n={n} what="log" name="Activity" now={() => <span>Changes to this network</span>} change="Show" about="activity" onOpen={refresh}>
          <LogList id={n.id} />
        </Row>
        {isAdmin() && <DeleteRow n={n} />}
      </ul>
    </>
  );
}
