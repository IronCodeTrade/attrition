import { useEffect, useMemo, useState } from "react";
import { loadDataset, ROLES, type Dataset, type Role } from "./data";
import { allChampions, champRoleShares, currentRoster, teamGames, type Window } from "./analytics";
import { newSeries, type Ctx, type Series } from "./draft";
import { Scouting } from "./views/Scouting";
import { Pools } from "./views/Pools";
import { Planner } from "./views/Planner";
import { PrepSheet } from "./views/PrepSheet";
import { Method } from "./views/Method";
import type { GridMacroData } from "./views/GridMacro";

type Tab = "scout" | "pools" | "planner" | "prep" | "method";
const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: "scout", label: "Scouting report", hint: "Draft tendencies · Fearless shift · macro" },
  { id: "pools", label: "Player pools", hint: "Comfort, depth, pressure points" },
  { id: "planner", label: "Fearless draft board", hint: "Bo3/Bo5 with live win chance" },
  { id: "prep", label: "Series plan & export", hint: "Ban / deny ladder, PDF, CSV" },
  { id: "method", label: "Method & data", hint: "Model accuracy, sources" },
];

const WINDOWS: { id: string; label: string; w: Window }[] = [
  { id: "2026", label: "2026 season", w: { kind: "season", year: "2026" } },
  { id: "last20", label: "Last 20 games", w: { kind: "last", n: 20 } },
  { id: "all", label: "2025–2026", w: { kind: "last", n: 10000 } },
];

const LS_KEY = "attrition.series.v1";

export default function App() {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => (location.hash.slice(1) as Tab) || "scout");
  const [our, setOur] = useState("Cloud9");
  const [opp, setOpp] = useState("Team Liquid");
  const [win, setWin] = useState("2026");
  const [series, setSeriesState] = useState<Series | null>(null);

  const [grid, setGrid] = useState<GridMacroData | null>(null);
  useEffect(() => { loadDataset().then(setDs).catch((e) => setErr(String(e))); }, []);
  useEffect(() => {
    // Optional local GRID layer; absent on the public deployment by design (licence).
    fetch(import.meta.env.BASE_URL + "local/grid_macro.json")
      .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? r.json() : null))
      .then((d) => setGrid(d as GridMacroData | null))
      .catch(() => setGrid(null));
  }, []);
  useEffect(() => { location.hash = tab; }, [tab]);
  useEffect(() => {
    const saved = localStorage.getItem(LS_KEY);
    const s: Series | null = saved ? (JSON.parse(saved) as Series) : null;
    setSeriesState(s && s.our === our && s.opp === opp ? s : newSeries(our, opp));
  }, [our, opp]);
  const setSeries = (s: Series) => { setSeriesState(s); localStorage.setItem(LS_KEY, JSON.stringify(s)); };

  const window_ = WINDOWS.find((w) => w.id === win)!.w;
  const oppTg = useMemo(() => (ds ? teamGames(ds, opp, window_) : []), [ds, opp, window_]);
  const ourTg = useMemo(() => (ds ? teamGames(ds, our, window_) : []), [ds, our, window_]);
  const ctx: Ctx | null = useMemo(() => {
    if (!ds) return null;
    const rosters: Ctx["rosters"] = {};
    for (const t of ds.teams) {
      const r = currentRoster(teamGames(ds, t.name, { kind: "season", year: "2026" }));
      rosters[t.name] = Object.fromEntries(ROLES.map((x) => [x, r[x]]).filter(([, v]) => v)) as Partial<Record<Role, string>>;
    }
    return { ds, shares: champRoleShares(ds), rosters };
  }, [ds]);
  const champs = useMemo(() => (ds ? allChampions(ds).filter((c) => ds.meta.champIds[c]) : []), [ds]);

  if (err) return <div className="boot">Could not load data: {err}</div>;
  if (!ds || !ctx || !series) return <div className="boot">Loading Attrition…</div>;
  const short = (n: string) => ds.teams.find((t) => t.name === n)?.short ?? n;

  return (
    <div className="app">
      <aside className="side-nav noprint">
        <div className="brand">
          <div className="logo">A</div>
          <div><b>Attrition</b><span>Fearless series prep</span></div>
        </div>
        <nav>
          {TABS.map((t) => (
            <button key={t.id} className={"nav-item" + (tab === t.id ? " on" : "")} onClick={() => setTab(t.id)}>
              <b>{t.label}</b><span>{t.hint}</span>
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <div>{ds.meta.scoutGames} scouting games · {ds.meta.allGames} total</div>
          <div>Data to {ds.meta.lastGame.slice(0, 10)}</div>
        </div>
      </aside>
      <main>
        <header className="topbar noprint">
          <div className="matchup">
            <label>Our team<select value={our} onChange={(e) => setOur(e.target.value)}>{ds.teams.map((t) => <option key={t.name}>{t.name}</option>)}</select></label>
            <span className="vs">vs</span>
            <label>Opponent<select value={opp} onChange={(e) => setOpp(e.target.value)}>{ds.teams.filter((t) => t.name !== our).map((t) => <option key={t.name}>{t.name}</option>)}</select></label>
            <label>Window<select value={win} onChange={(e) => setWin(e.target.value)}>{WINDOWS.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}</select></label>
          </div>
          <div className="elo">
            <span>Elo {short(our)} <b>{Math.round(ds.model.elo[our] ?? 1500)}</b></span>
            <span>Elo {short(opp)} <b>{Math.round(ds.model.elo[opp] ?? 1500)}</b></span>
          </div>
        </header>
        <div className="page-title">
          <h1>{TABS.find((t) => t.id === tab)!.label}</h1>
          <p>{tab === "scout" || tab === "pools" ? short(opp) + " · " + oppTg.length + " games in window" : short(our) + " vs " + short(opp)}</p>
        </div>
        {tab === "scout" && <Scouting ds={ds} opp={opp} oppShort={short(opp)} tg={oppTg} grid={grid} />}
        {tab === "pools" && <Pools ds={ds} team={opp} short={short(opp)} tg={oppTg} />}
        {tab === "planner" && <Planner ds={ds} ctx={ctx} series={series} setSeries={setSeries} ourShort={short(our)} oppShort={short(opp)} ourTg={ourTg} oppTg={oppTg} champs={champs} />}
        {tab === "prep" && <PrepSheet ds={ds} ctx={ctx} our={our} opp={opp} ourShort={short(our)} oppShort={short(opp)} oppTg={oppTg} bestOf={series.bestOf} />}
        {tab === "method" && <Method ds={ds} />}
        <footer className="legal">Attrition isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc. Match data: Leaguepedia, CC BY-SA 3.0.</footer>
      </main>
    </div>
  );
}
