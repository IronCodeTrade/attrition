import { useMemo } from "react";
import type { Dataset } from "../data";
import { fearlessShift, macro, pct, tendencies, type TeamGame } from "../analytics";
import { Bar, Card, Champ, Evidence, Insight, Stat } from "../ui";
import { GridMacroCard, type GridMacroData } from "./GridMacro";

export function Scouting({ ds, opp, oppShort, tg, grid }: { ds: Dataset; opp: string; oppShort: string; tg: TeamGame[]; grid: GridMacroData | null }) {
  const tend = useMemo(() => tendencies(tg), [tg]);
  const shift = useMemo(() => fearlessShift(ds, opp, tg), [ds, opp, tg]);
  const mac = useMemo(() => macro(ds, tg), [ds, tg]);
  const n = tg.length;
  if (!n) return <div className="empty">No games for {opp} in this window.</div>;
  const blueGames = tg.filter((x) => x.side === "blue");
  const b1 = new Map<string, number>();
  for (const x of blueGames) b1.set(x.picks[0], (b1.get(x.picks[0]) ?? 0) + 1);
  const topB1 = [...b1.entries()].sort((a, b) => b[1] - a[1])[0];
  const topBan = [...tend].sort((a, b) => b.bans - a.bans)[0];
  const topPick = [...tend].sort((a, b) => b.picks - a.picks)[0];
  const g1 = shift[0], g3 = shift[2];
  const comfortRate = (b: typeof g1) => (b.picks ? b.comfortPicks / b.picks : 0);
  const rows = tend.slice(0, 16);
  const maxPres = Math.max(...rows.map((r) => r.presence), 0.01);
  return (
    <div className="grid">
      <div className="kpis">
        <Stat label="Games analysed" value={n} sub={tg[0].g.date.slice(0, 10) + " → " + tg[n - 1].g.date.slice(0, 10)} />
        <Stat label="Record" value={mac.wins + "–" + (n - mac.wins)} sub={pct(mac.wins / n) + " win rate"} />
        <Stat label="Blue / Red" value={pct(mac.blue[0] / Math.max(1, mac.blue[1])) + " / " + pct(mac.red[0] / Math.max(1, mac.red[1]))} sub={mac.blue[1] + " blue · " + mac.red[1] + " red games"} />
        <Stat label="Avg game time" value={mac.avgLen.toFixed(1) + " min"} sub={"wins " + mac.winLen.toFixed(1) + " · losses " + mac.lossLen.toFixed(1)} />
      </div>

      <Card title="What repeats in their draft" kicker="Answers: which pick/ban tendencies repeat most often?" className="span2">
        <div className="insights">
          {topBan && <Insight>{oppShort} banned <b>{topBan.champ}</b> in <b>{pct(topBan.bans / n)}</b> of games <Evidence n={topBan.bans} of={n} /> — {pct(topBan.phase1Bans / Math.max(1, topBan.bans))} of those in the first ban phase.</Insight>}
          {topPick && <Insight tone="gold">Most-played: <b>{topPick.champ}</b> picked {topPick.picks}× ({pct(topPick.wins / Math.max(1, topPick.picks))} WR) <Evidence n={topPick.picks} of={n} />, mostly by {Object.entries(topPick.byPlayer).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—"}.</Insight>}
          {topB1 && <Insight>On blue side their first pick is <b>{topB1[0]}</b> {pct(topB1[1] / Math.max(1, blueGames.length))} of the time <Evidence n={topB1[1]} of={blueGames.length} unit="blue games" />.</Insight>}
        </div>
        <table className="tbl">
          <thead>
            <tr><th>Champion</th><th>Presence</th><th>Picked</th><th>Win%</th><th>Banned by {oppShort}</th><th>1st rotation</th><th>Banned vs {oppShort}</th><th>Played by</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.champ}>
                <td className="champ-cell"><Champ ds={ds} name={r.champ} size={26} />{r.champ}</td>
                <td><div className="barcell"><Bar value={r.presence} max={maxPres} />{pct(r.presence)}</div></td>
                <td>{r.picks}</td>
                <td className={r.picks >= 3 ? (r.wins / r.picks >= 0.6 ? "good" : r.wins / r.picks <= 0.4 ? "bad" : "") : "muted"}>{r.picks ? pct(r.wins / r.picks) : "–"}</td>
                <td>{r.bans}{r.bans ? <span className="muted"> ({r.phase1Bans} P1)</span> : null}</td>
                <td>{r.firstRot || "–"}</td>
                <td>{r.bannedAgainst || "–"}</td>
                <td className="muted small">{Object.entries(r.byPlayer).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([p, c]) => p + " " + c).join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title="Fearless shift: how their draft changes deeper into a series" kicker="Answers: how does the draft shift in Game 3, 4 or 5?" className="span2">
        <div className="insights">
          <Insight tone="gold">
            Comfort picks (player has 3+ prior pro games on the champion) fall from <b>{pct(comfortRate(g1))}</b> in Game 1 to <b>{pct(comfortRate(g3))}</b> in Game 3+, and
            first-ever pro picks rise from <b>{pct(g1.firstTimers / Math.max(1, g1.picks))}</b> to <b>{pct(g3.firstTimers / Math.max(1, g3.picks))}</b>
            <Evidence n={g3.games} unit="Game 3+ games" />. {g3.games >= 3 && (g3.wins / g3.games < g1.wins / Math.max(1, g1.games) ? "Their win rate drops as the pool shrinks — extend the series." : "Their win rate holds up as the pool shrinks — they have depth.")}
          </Insight>
        </div>
        <div className="shift">
          {shift.map((b) => (
            <div key={b.label} className="shift-col">
              <div className="shift-head"><b>{b.label}</b><span className="muted">{b.wins}–{b.games - b.wins} · {b.games ? pct(b.wins / b.games) : "–"}</span></div>
              <div className="shift-metric"><span>Comfort picks</span><Bar value={b.picks ? b.comfortPicks / b.picks : 0} tone="green" /><b>{b.picks ? pct(b.comfortPicks / b.picks) : "–"}</b></div>
              <div className="shift-metric"><span>First-time picks</span><Bar value={b.picks ? b.firstTimers / b.picks : 0} tone="red" /><b>{b.picks ? pct(b.firstTimers / b.picks) : "–"}</b></div>
              <div className="shift-metric"><span>Avg experience</span><Bar value={b.avgExperience} max={20} tone="sky" /><b>{b.avgExperience.toFixed(1)} g</b></div>
              <div className="mini-label">Top bans</div>
              <div className="icons">{b.topBans.map(([c, k]) => <Champ key={c} ds={ds} name={c} size={30} badge={String(k)} />)}</div>
              <div className="mini-label">Top picks</div>
              <div className="icons">{b.topPicks.map(([c, k]) => <Champ key={c} ds={ds} name={c} size={30} badge={String(k)} />)}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Macro context" kicker="Objective control per game vs. LCS 2026 average" className="span2">
        <div className="macro">
          {Object.entries(mac.stat).map(([k, v]) => (
            <div key={k} className="macro-row">
              <span className="macro-name">{k}</span>
              <span className="macro-bars">
                <span className="mb"><Bar value={v.team} max={Math.max(v.team, v.opp, v.league) * 1.15} tone="sky" /><b>{v.team.toFixed(2)}</b> {oppShort}</span>
                <span className="mb"><Bar value={v.opp} max={Math.max(v.team, v.opp, v.league) * 1.15} tone="red" /><b>{v.opp.toFixed(2)}</b> their opponents</span>
                <span className="mb"><Bar value={v.league} max={Math.max(v.team, v.opp, v.league) * 1.15} tone="grey" /><b>{v.league.toFixed(2)}</b> league avg</span>
              </span>
            </div>
          ))}
        </div>
        <div className="insights">
          <Insight>When {oppShort} win the void-grub count they are <b>{mac.grubsWin[0]}–{mac.grubsWin[1] - mac.grubsWin[0]}</b> <Evidence n={mac.grubsWin[1]} />; when they out-drake their opponent they are <b>{mac.drakeLead[0]}–{mac.drakeLead[1] - mac.drakeLead[0]}</b> <Evidence n={mac.drakeLead[1]} />.</Insight>
          <Insight tone="gold">{pct(mac.shortGames)} of their games end before 30 minutes; their wins average {mac.winLen.toFixed(1)} min vs {mac.lossLen.toFixed(1)} min in losses.</Insight>
        </div>
      </Card>

      <GridMacroCard grid={grid} team={opp} short={oppShort} />

      <Card title="Recent games" kicker="Every number above links back to these" className="span2">
        <table className="tbl compact">
          <thead><tr><th>Date</th><th>Event</th><th>G</th><th>Side</th><th>vs</th><th>Result</th><th>Bans</th><th>Picks</th><th>Min</th></tr></thead>
          <tbody>
            {[...tg].reverse().slice(0, 12).map((x) => (
              <tr key={x.g.id}>
                <td className="muted">{x.g.date.slice(0, 10)}</td>
                <td className="muted small">{x.g.event}</td>
                <td>{x.g.n}</td>
                <td><span className={"side " + x.side}>{x.side}</span></td>
                <td>{x.opp}</td>
                <td className={x.won ? "good" : "bad"}>{x.won ? "W" : "L"}</td>
                <td><div className="icons tight">{x.bans.filter(Boolean).map((c) => <Champ key={c} ds={ds} name={c} size={22} dim />)}</div></td>
                <td><div className="icons tight">{x.picks.map((c) => <Champ key={c} ds={ds} name={c} size={22} />)}</div></td>
                <td className="muted">{x.g.len?.toFixed(0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
