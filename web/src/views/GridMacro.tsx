import { Card, Evidence, Insight } from "../ui";
import { pct } from "../analytics";

export interface GridTeam {
  games: number; wins: number;
  firstScuttle: { top: number; bot: number; securedRate: number | null; avgSec: number | null; n: number; blue: { top: number; bot: number }; red: { top: number; bot: number } };
  firstDrake: { rate: number | null; avgSec: number | null; n: number; types: Record<string, number> };
  firstGrub: { rate: number | null; avgSec: number | null; n: number };
  firstHerald: { rate: number | null; n: number };
  firstBlood: { rate: number | null; avgSec: number | null; n: number };
  firstTower: { rate: number | null; avgSec: number | null; n: number };
  earlyKillsFor: [number, number, number][];
  earlyKillsAgainst: [number, number, number][];
}
export interface GridMacroData { source: string; series: number; games: number; teams: Record<string, GridTeam> }

const mmss = (s: number | null) => (s == null ? "–" : Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0"));

function MiniMap({ t }: { t: GridTeam }) {
  const S = 300;
  const px = (x: number) => (x / 15000) * S;
  const py = (y: number) => S - ((y + 300) / 15000) * S;
  return (
    <svg viewBox={"0 0 " + S + " " + S} className="minimap" role="img" aria-label="Early-game kill map">
      <rect x="0" y="0" width={S} height={S} rx="14" fill="#0b1a2e" />
      <path d={"M 24 " + (S - 24) + " L 24 24 L " + (S - 24) + " 24"} stroke="#24405f" strokeWidth="14" fill="none" strokeLinecap="round" />
      <path d={"M 24 " + (S - 24) + " L " + (S - 24) + " " + (S - 24) + " L " + (S - 24) + " 24"} stroke="#24405f" strokeWidth="14" fill="none" strokeLinecap="round" />
      <path d={"M 24 " + (S - 24) + " L " + (S - 24) + " 24"} stroke="#24405f" strokeWidth="14" fill="none" strokeLinecap="round" />
      <path d={"M 40 40 L " + (S - 40) + " " + (S - 40)} stroke="#173a63" strokeWidth="22" fill="none" strokeLinecap="round" opacity=".7" />
      <circle cx="28" cy={S - 28} r="20" fill="#1d4ed8" opacity=".55" />
      <circle cx={S - 28} cy="28" r="20" fill="#b91c1c" opacity=".55" />
      {t.earlyKillsAgainst.map(([x, y], i) => <circle key={"a" + i} cx={px(x)} cy={py(y)} r="3.2" fill="#ff5d6c" opacity=".55" />)}
      {t.earlyKillsFor.map(([x, y], i) => <circle key={"f" + i} cx={px(x)} cy={py(y)} r="3.2" fill="#2fb4ff" opacity=".7" />)}
      <text x="40" y={S - 12} fill="#8db7ff" fontSize="10">their base (always drawn blue side)</text>
    </svg>
  );
}

export function GridMacroCard({ grid, team, short }: { grid: GridMacroData | null; team: string; short: string }) {
  if (!grid) {
    return (
      <Card title="Early-game footprint (official GRID data)" kicker="Optional · runs locally" className="span2">
        <div className="muted">GRID's official event data is licensed for hackathon use only, so it is never bundled with this public demo. Clone the GRID starter repository next to this project and run <code>python pipeline/grid_macro.py</code> to add jungle openings, first-objective timings and an early-game kill map here.</div>
      </Card>
    );
  }
  const t = grid.teams[team];
  if (!t) return null;
  const fs = t.firstScuttle;
  const blueTop = fs.blue.top / Math.max(1, fs.blue.top + fs.blue.bot);
  const redTop = fs.red.top / Math.max(1, fs.red.top + fs.red.bot);
  const drakeTypes = Object.entries(t.firstDrake.types).sort((a, b) => b[1] - a[1]);
  return (
    <Card title="Early-game footprint (official GRID data)" kicker={"Local GRID feed · " + t.games + " LCS 2026 games"} className="span2">
      <div className="gridmacro">
        <MiniMap t={t} />
        <div className="gm-stats">
          <Insight>
            Jungle opening: on <b>blue side</b> {short} secure their first scuttle in the <b>{blueTop >= 0.5 ? "top" : "bottom"} river {pct(Math.max(blueTop, 1 - blueTop))}</b> of the time <Evidence n={fs.blue.top + fs.blue.bot} />;
            on <b>red side</b> it is <b>{redTop >= 0.5 ? "top" : "bottom"} {pct(Math.max(redTop, 1 - redTop))}</b> <Evidence n={fs.red.top + fs.red.bot} />. Average first scuttle at {mmss(fs.avgSec)}.
          </Insight>
          <div className="gm-grid">
            <div><span className="muted">First scuttle secured</span><b>{pct(fs.securedRate ?? NaN)}</b><Evidence n={fs.n} /></div>
            <div><span className="muted">First blood</span><b>{pct(t.firstBlood.rate ?? NaN)}</b><span className="muted small">avg {mmss(t.firstBlood.avgSec)}</span></div>
            <div><span className="muted">First dragon</span><b>{pct(t.firstDrake.rate ?? NaN)}</b><span className="muted small">avg {mmss(t.firstDrake.avgSec)}</span></div>
            <div><span className="muted">First void grub</span><b>{pct(t.firstGrub.rate ?? NaN)}</b><span className="muted small">avg {mmss(t.firstGrub.avgSec)}</span></div>
            <div><span className="muted">First herald</span><b>{pct(t.firstHerald.rate ?? NaN)}</b><Evidence n={t.firstHerald.n} /></div>
            <div><span className="muted">First tower</span><b>{pct(t.firstTower.rate ?? NaN)}</b><span className="muted small">avg {mmss(t.firstTower.avgSec)}</span></div>
          </div>
          <div className="muted small">Kill map: <span style={{ color: "#2fb4ff" }}>●</span> kills by {short} before 14:00 ({t.earlyKillsFor.length}), <span style={{ color: "#ff5d6c" }}>●</span> deaths ({t.earlyKillsAgainst.length}). First dragon types: {drakeTypes.map(([k, v]) => k.replace("Drake", "") + " " + v).join(", ")}.</div>
        </div>
      </div>
    </Card>
  );
}
