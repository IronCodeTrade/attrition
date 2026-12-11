import { useMemo } from "react";
import type { Dataset } from "../data";
import { pct, playerPools, type TeamGame } from "../analytics";
import { Bar, Card, Champ, Evidence, Insight } from "../ui";

export function Pools({ ds, team, short, tg }: { ds: Dataset; team: string; short: string; tg: TeamGame[] }) {
  const pools = useMemo(() => playerPools(ds, tg), [ds, tg]);
  if (!pools.length) return <div className="empty">No roster data for {team}.</div>;
  const ranked = pools
    .map((p) => {
      const wt = p.winTop3[1] ? p.winTop3[0] / p.winTop3[1] : 0;
      const wo = p.winOther[1] ? p.winOther[0] / p.winOther[1] : 0;
      return { p, gap: wt - wo };
    })
    .filter((x) => x.p.winOther[1] >= 3 && x.p.winTop3[1] >= 3)
    .sort((a, b) => b.gap - a.gap);
  const target = ranked[0];
  return (
    <div className="grid">
      {target && (
        <Insight tone="red">
          <b>Pressure point:</b> {target.p.player} ({target.p.role}) wins <b>{pct(target.p.winTop3[0] / target.p.winTop3[1])}</b> on their top-3 comfort champions <Evidence n={target.p.winTop3[1]} />{" "}
          but <b>{pct(target.p.winOther[0] / target.p.winOther[1])}</b> on anything else <Evidence n={target.p.winOther[1]} />. Spend bans and Fearless denial picks on{" "}
          {target.p.champs.slice(0, 3).map((c) => c.champ).join(", ")}.
        </Insight>
      )}
      <div className="pools">
        {pools.map((p) => {
          const max = Math.max(...p.champs.map((c) => c.games), 1);
          return (
            <Card key={p.player} title={p.player} kicker={short + " · " + p.role} right={<div className="depth"><span className="muted">Fearless depth</span><b>{p.depth}</b></div>}>
              <div className="pool-meta">
                <span>{p.games} games</span>
                <span>Top-3 share <b>{pct(p.top3Share)}</b></span>
                <span>Top-3 WR <b>{p.winTop3[1] ? pct(p.winTop3[0] / p.winTop3[1]) : "–"}</b> · other <b>{p.winOther[1] ? pct(p.winOther[0] / p.winOther[1]) : "–"}</b></span>
              </div>
              <div className="pool-list">
                {p.champs.slice(0, 8).map((c) => (
                  <div key={c.champ} className="pool-row">
                    <Champ ds={ds} name={c.champ} size={28} />
                    <span className="pool-name">{c.champ}</span>
                    <Bar value={c.games} max={max} tone={c.wins / c.games >= 0.6 ? "green" : c.wins / c.games <= 0.4 ? "red" : "sky"} />
                    <span className="num">{c.games}g</span>
                    <span className="num">{pct(c.wins / c.games)}</span>
                    <span className="num muted">{((c.k + c.a) / Math.max(1, c.d)).toFixed(1)} KDA</span>
                    <span className="num muted" title="All pro games on this champion in the data set (2025–2026, LCK/LEC/LCS/LTA, First Stand/MSI/Worlds)">{c.career} career</span>
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
