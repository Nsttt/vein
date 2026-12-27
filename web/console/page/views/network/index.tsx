import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Network } from "../../api";
import { refresh } from "../../ask";
import { Code, Copied, LabelOf, Listed } from "../../parts";
import { isAdmin, mayChange, members, modern, ofSome, state } from "../../state";
import { clean, HERE, sharing } from "../../text";
import { LogList } from "../log";
import { AddButton, AddPart } from "./add";
import { CopiedPart, DeleteRow, FollowPart, LostRow, PutOutPart, RivalPart } from "./controller";
import { LinksGlance, LinksPart } from "./links";
import { howIs } from "./member";
import { AwayPart, MembersPart, SilentPart } from "./members";
import { Row, ToSetting } from "./row";
import { GroupsRow, RulesRow } from "./rules";
import { BroadcastsRow, ConnectionsRow, getsIn, HideRow, LimitRow, NameRow, NamesRow, RangeRow, RoutesRow, WhoRow } from "./settings";
import { CrowdPart, RushPart, WaitingPart } from "./waiting";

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
        This network is not here
      </h1>
      <p>{ofSome() ? "It is not one that you manage, or it has been deleted." : `${HERE} does not run a network with this ID. It may have been deleted.`}</p>
    </div>
  </>
);

/** The two pages of a network. The router says which of them is the current one. */
const Pages = ({ n }: { n: Network }) => (
  <nav className="pages" aria-label="Pages of this network">
    <Link to="/hosted/$id" params={{ id: n.id }} activeOptions={{ exact: true }}>
      Members
      {n.waitingMembers > 0 && <span className="count new">{`${n.waitingMembers} waiting`}</span>}
    </Link>
    <Link to="/hosted/$id/settings" params={{ id: n.id }}>
      Settings
    </Link>
  </nav>
);

/** Who is on a network, and who wants to be. */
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
        {glance("Range", <Code>{n.subnet}</Code>)}
        {glance("Who gets in", getsIn(n))}
        {glance("Members", <span className="num">{`${n.authorizedMembers} in${list && !state.problem ? `, ${on} online` : ""}`}</span>)}
        <LinksGlance n={n} />
      </dl>
      {clash.length > 0 && (
        <p className="notice">
          {"The range overlaps with that of "}
          <Listed nets={clash} />. A machine that is on both can reach only one of them there.
          {mayChange() && modern() && (
            <>
              {" You can change it in the "}
              <ToSetting n={n} what="range">settings</ToSetting>.
            </>
          )}
        </p>
      )}
      <RivalPart n={n} />
      <CopiedPart n={n} />
      <FollowPart n={n} />
      <PutOutPart n={n} list={list} />
      <AddPart n={n} list={list} />
      <RushPart n={n} list={list} />
      <CrowdPart n={n} />
      {list ? (
        <>
          <WaitingPart n={n} list={list} />
          <MembersPart n={n} list={list} />
          <SilentPart n={n} list={list} />
          <AwayPart n={n} list={list} />
          <LinksPart n={n} />
        </>
      ) : (
        <p className="soft">{state.problem ? "The members appear when the node answers again." : "Asking for the members…"}</p>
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
          <strong>Another controller has the same key as this one, and has signed something newer.</strong>
          {" Nothing can be changed here until an admin of all networks says how to go on, on the page of the "}
          <Link to="/hosted/$id" params={{ id: n.id }}>
            members
          </Link>
          .
        </p>
      )}
      <ul className="settings">
        <NameRow n={n} />
        <WhoRow n={n} />
        <RulesRow n={n} list={list} />
        <GroupsRow n={n} list={list} />
        <HideRow n={n} list={list} />
        <RoutesRow n={n} list={list} />
        <NamesRow n={n} list={list} />
        <RangeRow n={n} />
        <BroadcastsRow n={n} />
        <ConnectionsRow n={n} />
        <LimitRow n={n} />
        <LostRow n={n} list={list} />
        <Row n={n} what="log" name="Changes" now={() => <span>Who let machines in, put them out, or changed something here</span>} change="Show" about="changes" onOpen={refresh}>
          <LogList id={n.id} title="Changes" />
        </Row>
        {isAdmin() && <DeleteRow n={n} />}
      </ul>
    </>
  );
}
