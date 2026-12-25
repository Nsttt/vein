import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Code, Copied, LabelOf, Listed } from "../../parts";
import { isAdmin, mayChange, members, modern, ofSome, state } from "../../state";
import { clean, HERE, sharing } from "../../text";
import { LogPart } from "../log";
import { AddButton, AddPart } from "./add";
import { CopiedPart, DeletePart, FollowPart, ReignPart, RivalPart } from "./controller";
import { LinksGlance, LinksPart } from "./links";
import { howIs } from "./member";
import { AwayPart, MembersPart, SilentPart } from "./members";
import { GroupsPart, RulesPart } from "./rules";
import { AboutPart, DnsPart, getsIn, RangePart, RoutesPart } from "./settings";
import { CrowdPart, RushPart, WaitingPart } from "./waiting";

export function NetworkView({ id }: { id: string }) {
  const n = state.hosted.find(x => x.id === id),
    m = members.get(id);
  const back = (
    <p>
      <Link to="/hosted">All networks</Link>
    </p>
  );
  if (!n)
    return (
      <>
        {back}
        <div className="blank">
          <h1 id="title" tabIndex={-1}>
            This network is not here
          </h1>
          <p>
            {ofSome() ? "It is not one that you manage, or it has been deleted." : `${HERE} does not run a network with this ID. It may have been deleted.`}
          </p>
        </div>
      </>
    );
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
        {back}
        <div className="row apart">
          <h1 id="title" tabIndex={-1} className="name">
            <LabelOf n={n} />
          </h1>
          <AddButton n={n} />
        </div>
        {n.description && <p className="soft lines">{clean(n.description, 500, true)}</p>}
      </div>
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
          <Listed nets={clash} />. A machine that is on both can reach only one of them there.{mayChange() && modern() && " You can change it below."}
        </p>
      )}
      <RivalPart n={n} />
      <CopiedPart n={n} />
      <FollowPart n={n} />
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
      <AboutPart n={n} />
      <RangePart n={n} />
      <RoutesPart n={n} list={list || []} />
      <DnsPart n={n} list={list || []} />
      <GroupsPart n={n} list={list || []} />
      <RulesPart n={n} list={list || []} />
      <ReignPart n={n} />
      <LogPart id={n.id} title="Changes" about="Who let a machine in, put it out or changed something here, and when." />
      {isAdmin() && <DeletePart n={n} />}
    </>
  );
}
