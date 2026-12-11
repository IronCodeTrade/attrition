import { useMemo } from "react";
import { ROLES, type Dataset } from "../data";
import { fearlessShift, macro, pct, playerPools, tendencies, type TeamGame } from "../analytics";
import type { Ctx } from "../draft";
import { seriesPlan } from "../plan";
import { Card, Champ } from "../ui";

interface Props { ds: Dataset; ctx: Ctx; our: string; opp: string; ourShort: string; oppShort: string; oppTg: TeamGame[]; bestOf: number }

export function PrepSheet({ ds, ctx, our, opp, ourShort, oppShort, oppTg, bestOf }: Props) {
  const plan = useMemo(() => seriesPlan(ctx, our, opp, oppTg, bestOf), [ctx, our, opp, oppTg, bestOf]);
  const tend = useMemo(() => tendencies(oppTg), [oppTg]);
  const pools = useMemo(() => playerPools(ds, oppTg), [ds, oppTg]);
  const shift = useMemo(() => fearlessShift(ds, opp, oppTg), [ds, opp, oppTg]);
  const mac = useMemo(() => macro(ds, oppTg), [ds, oppTg]);
  const n = oppTg.length;

  const markdown = () => {
    const L: string[] = [];
    L.push("# " + ourShort + " vs " + oppShort + " — Fearless prep sheet (Bo" + bestOf + ")", "", "Sample: " + n + " " + oppShort + " games (" + (oppTg[0]?.g.date.slice(0, 10) ?? "") + " to " + (oppTg[n - 1]?.g.date.slice(0, 10) ?? "") + "), source Leaguepedia (CC BY-SA 3.0).", "");
    L.push("## Series plan");
    plan.forEach((p) => {
      L.push("### Game " + p.n);
      L.push("- Ban: " + p.bans.map((b) => b.champ).join(", "));
      if (p.deny.length) L.push("- Deny-pick: " + p.deny.map((d) => d.champ + " (" + d.player + ")").join(", "));
      L.push("- Expected " + oppShort + ": " + ROLES.map((r) => r + " " + (p.oppExpected[r] ?? "?")).join(", "));
      L.push("- " + ourShort + " comfort left: " + ROLES.map((r) => r + " " + (p.ourExpected[r] ?? "?")).join(", "));
    });
    L.push("", "## Repeating tendencies");
    tend.slice(0, 10).forEach((t) => L.push("- " + t.champ + ": presence " + pct(t.presence) + ", picked " + t.picks + " (" + (t.picks ? pct(t.wins / t.picks) : "-") + " WR), banned by them " + t.bans));
    L.push("", "## Player pools");
    pools.forEach((p) => L.push("- " + p.role + " " + p.player + ": " + p.champs.slice(0, 5).map((c) => c.champ + " " + c.games + "g").join(", ") + " (depth " + p.depth + ")"));
    L.push("", "## Fearless shift");
    shift.forEach((b) => L.push("- " + b.label + ": " + b.games + " games, comfort picks " + (b.picks ? pct(b.comfortPicks / b.picks) : "-") + ", first-time picks " + (b.picks ? pct(b.firstTimers / b.picks) : "-")));
    return L.join("\n");
  };
  const download = (name: string, text: string, type: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
  };
  const csv = () => {
    const rows = [["champion", "presence", "picks", "wins", "bans_by_team", "phase1_bans", "first_rotation", "banned_against", "games_in_sample"]];
    tend.forEach((t) => rows.push([t.champ, t.presence.toFixed(3), String(t.picks), String(t.wins), String(t.bans), String(t.phase1Bans), String(t.firstRot), String(t.bannedAgainst), String(n)]));
    return rows.map((r) => r.map((x) => '"' + x.replace(/"/g, '""') + '"').join(",")).join("\n");
  };

  return (
    <div className="grid prep">
      <div className="prep-actions noprint">
        <button onClick={() => window.print()}>Print / Save PDF</button>
        <button className="ghost" onClick={() => download(ourShort + "-vs-" + oppShort + "-prep.md", markdown(), "text/markdown")}>Download Markdown</button>
        <button className="ghost" onClick={() => download(oppShort + "-draft-tendencies.csv", csv(), "text/csv")}>Download CSV</button>
        <button className="ghost" onClick={() => navigator.clipboard.writeText(markdown())}>Copy for Discord / Notion</button>
      </div>
      <Card title={ourShort + " vs " + oppShort + " — Fearless series plan (Bo" + bestOf + ")"} kicker={"Built from " + n + " " + oppShort + " games · bans spend nothing, picks are gone for the series"} className="span2">
        <div className="plan">
          {plan.map((p) => (
            <div key={p.n} className="plan-game">
              <div className="plan-head"><b>Game {p.n}</b><span className="muted small">{p.spentBefore} champions already spent</span></div>
              <div className="mini-label">Ban</div>
              <div className="plan-list">{p.bans.map((b) => <div key={b.champ} className="plan-item"><Champ ds={ds} name={b.champ} size={30} dim /><span><b>{b.champ}</b><span className="muted small">{b.why}</span></span></div>)}</div>
              {p.deny.length > 0 && <><div className="mini-label gold">Deny-pick (take it, they lose it all series)</div>
                <div className="plan-list">{p.deny.map((d) => <div key={d.champ} className="plan-item"><Champ ds={ds} name={d.champ} size={30} /><span><b>{d.champ}</b><span className="muted small">{d.why}</span></span></div>)}</div></>}
              <div className="mini-label">Expected {oppShort}</div>
              <div className="icons">{ROLES.map((r) => p.oppExpected[r] && <Champ key={r} ds={ds} name={p.oppExpected[r]!} size={28} title={r + ": " + p.oppExpected[r]} />)}</div>
              <div className="mini-label">{ourShort} comfort left</div>
              <div className="icons">{ROLES.map((r) => p.ourExpected[r] && <Champ key={r} ds={ds} name={p.ourExpected[r]!} size={28} title={r + ": " + p.ourExpected[r]} />)}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="One-glance notes" kicker="For the coach's whiteboard">
        <ul className="notes">
          <li>Record {mac.wins}–{n - mac.wins}; blue {mac.blue[0]}–{mac.blue[1] - mac.blue[0]}, red {mac.red[0]}–{mac.red[1] - mac.red[0]}.</li>
          <li>Most present: {tend.slice(0, 5).map((t) => t.champ + " " + pct(t.presence)).join(", ")}.</li>
          <li>Game 3+ comfort picks: {shift[2].picks ? pct(shift[2].comfortPicks / shift[2].picks) : "–"} (Game 1: {shift[0].picks ? pct(shift[0].comfortPicks / shift[0].picks) : "–"}).</li>
          <li>Void grubs per game {mac.stat.grubs.team.toFixed(2)} vs league {mac.stat.grubs.league.toFixed(2)}; drakes {mac.stat.drakes.team.toFixed(2)} vs {mac.stat.drakes.league.toFixed(2)}.</li>
          <li>Avg game {mac.avgLen.toFixed(1)} min; {pct(mac.shortGames)} end before 30 min.</li>
        </ul>
      </Card>
      <Card title="Opponent pools" kicker="Top 5 per player in this window">
        <div className="mini-pools">
          {pools.map((p) => (
            <div key={p.player} className="mini-pool"><span className="pr-name">{p.player}<em>{p.role}</em></span>
              <span className="icons tight">{p.champs.slice(0, 5).map((c) => <Champ key={c.champ} ds={ds} name={c.champ} size={26} badge={String(c.games)} />)}</span></div>
          ))}
        </div>
      </Card>
    </div>
  );
}
