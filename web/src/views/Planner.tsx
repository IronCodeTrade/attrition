import { useMemo, useState } from "react";
import { ROLES, type Dataset } from "../data";
import { seriesBetween, type TeamGame } from "../analytics";
import {
  ORDER, assignRoles, emptyGame, fearlessLocks, nextStep, picksOf, poolPressure, recommend, usedInGame, winProb,
  type Ctx, type Series, type Side,
} from "../draft";
import { Bar, Card, Champ } from "../ui";

interface Props {
  ds: Dataset; ctx: Ctx; series: Series; setSeries: (s: Series) => void;
  ourShort: string; oppShort: string; ourTg: TeamGame[]; oppTg: TeamGame[]; champs: string[];
}

export function Planner({ ds, ctx, series, setSeries, ourShort, oppShort, ourTg, oppTg, champs }: Props) {
  const [gi, setGi] = useState(0);
  const [q, setQ] = useState("");
  const [role, setRole] = useState<string>("All");
  const g = series.games[gi];
  const locks = useMemo(() => fearlessLocks(series, gi), [series, gi]);
  const used = usedInGame(g);
  const step = nextStep(g);
  const wp = winProb(ctx, series, g);
  const rec = useMemo(() => recommend(ctx, series, gi, ourTg, oppTg, champs), [ctx, series, gi, ourTg, oppTg, champs]);
  const oppPressure = poolPressure(ctx, series.opp, series, gi);
  const ourPressure = poolPressure(ctx, series.our, series, gi);
  const realSeries = useMemo(() => seriesBetween(ds, series.our, series.opp), [ds, series.our, series.opp]);

  const update = (fn: (s: Series) => void) => {
    const copy: Series = structuredClone(series);
    fn(copy);
    setSeries(copy);
  };
  const act = (c: string | null) => {
    if (step < 0) return;
    if (c && (locks.has(c) || used.has(c))) return;
    update((s) => { s.games[gi].actions[step] = c; });
  };
  const undo = () => update((s) => {
    const a = s.games[gi].actions;
    const last = a.findIndex((x) => x === null);
    const idx = last < 0 ? 19 : last - 1;
    if (idx >= 0) a[idx] = null;
  });
  const setSide = (side: Side) => update((s) => { s.games[gi].ourSide = side; });
  const setResult = (r: "win" | "loss") => update((s) => { s.games[gi].result = s.games[gi].result === r ? undefined : r; });
  const loadReal = (match: string) => {
    const rs = realSeries.find((x) => x.match === match);
    if (!rs) return;
    const s: Series = { ...series, bestOf: rs.games.length > 3 || series.bestOf === 5 ? 5 : 3, games: [] };
    s.games = Array.from({ length: s.bestOf }, (_, i) => emptyGame(i % 2 === 0 ? "blue" : "red"));
    rs.games.forEach((rg, i) => {
      const ourSide: Side = rg.blue === series.our ? "blue" : "red";
      const bb = [...rg.bb], rb = [...rg.rb], bp = [...rg.bp], rp = [...rg.rp];
      s.games[i] = {
        ourSide,
        result: (ourSide === "blue") === (rg.win === 0) ? "win" : "loss",
        actions: ORDER.map((st) => ((st.side === "blue" ? (st.type === "ban" ? bb : bp) : st.type === "ban" ? rb : rp).shift() || null)),
      };
    });
    setSeries(s);
    setGi(0);
  };

  const blueName = g.ourSide === "blue" ? ourShort : oppShort;
  const redName = g.ourSide === "blue" ? oppShort : ourShort;
  const list = champs.filter((c) => c.toLowerCase().includes(q.toLowerCase()) && (role === "All" || (ctx.shares[c]?.[role as (typeof ROLES)[number]] ?? 0) >= 0.2));
  const recMap = new Map(rec.recs.map((r, i) => [r.champ, i]));
  const likeMap = new Map(rec.oppLikely.map((l) => [l.champ, l.score]));
  const stepInfo = step >= 0 ? ORDER[step] : null;
  const ourTurn = stepInfo && stepInfo.side === g.ourSide;

  const slot = (side: Side, type: "ban" | "pick") =>
    ORDER.map((s, i) => ({ s, i })).filter(({ s }) => s.side === side && s.type === type).map(({ s, i }) => {
      const c = g.actions[i];
      const roles = type === "pick" ? assignRoles(picksOf(g, side), ctx.shares) : {};
      const r = c ? ROLES.find((x) => roles[x as keyof typeof roles] === c) : undefined;
      return (
        <div key={i} className={"slot " + type + (i === step ? " active" : "")}>
          {c ? <Champ ds={ds} name={c} size={type === "pick" ? 44 : 30} dim={type === "ban"} /> : <span className="slot-empty">{s.label.split(" ")[1]}</span>}
          {type === "pick" && <span className="slot-name">{c ?? "—"}{r && <em>{r}</em>}</span>}
        </div>
      );
    });

  return (
    <div className="planner">
      <div className="series-bar">
        <div className="series-games">
          {series.games.map((x, i) => {
            const done = nextStep(x) < 0;
            return (
              <button key={i} className={"game-tab" + (i === gi ? " on" : "") + (x.result ? " " + x.result : "")} onClick={() => setGi(i)}>
                <b>Game {i + 1}</b>
                <span>{x.result ? (x.result === "win" ? ourShort + " win" : oppShort + " win") : done ? "drafted" : picksOf(x, "blue").length + picksOf(x, "red").length ? "in draft" : "empty"}</span>
              </button>
            );
          })}
        </div>
        <div className="series-opts">
          <label>Format <select value={series.bestOf} onChange={(e) => update((s) => {
            const bo = Number(e.target.value) as 3 | 5;
            s.bestOf = bo;
            s.games = Array.from({ length: bo }, (_, i) => s.games[i] ?? emptyGame(i % 2 === 0 ? "blue" : "red"));
            if (gi >= bo) setGi(0);
          })}><option value={3}>Bo3</option><option value={5}>Bo5</option></select></label>
          <label>Rules <select value={series.fearless} onChange={(e) => update((s) => { s.fearless = e.target.value as "hard" | "off"; })}><option value="hard">Fearless</option><option value="off">Standard</option></select></label>
          <label>Replay real series <select value="" onChange={(e) => e.target.value && loadReal(e.target.value)}>
            <option value="">{realSeries.length ? "Choose…" : "none in data"}</option>
            {realSeries.map((r) => <option key={r.match} value={r.match}>{r.date.slice(0, 10)} · {r.event} ({r.games.length} g)</option>)}
          </select></label>
          <button className="ghost" onClick={() => { setSeries({ ...series, games: Array.from({ length: series.bestOf }, (_, i) => emptyGame(i % 2 === 0 ? "blue" : "red")) }); setGi(0); }}>Reset series</button>
        </div>
      </div>

      <div className="board">
        <div className="team-col blue">
          <div className="team-head"><span className="side blue">blue</span><b>{blueName}</b></div>
          <div className="bans">{slot("blue", "ban")}</div>
          <div className="picks">{slot("blue", "pick")}</div>
        </div>

        <div className="center-col">
          <div className="turn">
            {stepInfo ? (
              <>
                <span className={"side " + stepInfo.side}>{stepInfo.side}</span>
                <b>{stepInfo.side === "blue" ? blueName : redName}</b> {stepInfo.type === "ban" ? "bans" : "picks"} <span className="muted">({stepInfo.label}, action {step + 1}/20)</span>
              </>
            ) : <b>Draft complete</b>}
            <span className="turn-actions">
              <button className="ghost" onClick={undo}>Undo</button>
              {stepInfo?.type === "ban" && <button className="ghost" onClick={() => act("")}>No ban</button>}
              <button className={"ghost" + (g.ourSide === "blue" ? " on" : "")} onClick={() => setSide("blue")}>{ourShort} blue</button>
              <button className={"ghost" + (g.ourSide === "red" ? " on" : "")} onClick={() => setSide("red")}>{ourShort} red</button>
            </span>
          </div>
          <div className="winprob">
            <div className="wp-label"><b>{ourShort}</b> predicted win chance</div>
            <div className="wp-gauge"><div className="wp-fill" style={{ width: (wp.p * 100).toFixed(1) + "%" }} /><span>{(wp.p * 100).toFixed(1)}%</span></div>
            <div className="wp-parts">
              <span>Team strength <b className={wp.elo >= 0 ? "good" : "bad"}>{(wp.elo >= 0 ? "+" : "") + wp.elo.toFixed(2)}</b></span>
              <span>Champions <b className={wp.champ >= 0 ? "good" : "bad"}>{(wp.champ >= 0 ? "+" : "") + wp.champ.toFixed(2)}</b></span>
              <span>Player comfort <b className={wp.comfort >= 0 ? "good" : "bad"}>{(wp.comfort >= 0 ? "+" : "") + wp.comfort.toFixed(2)}</b></span>
              <span className="muted">log-odds</span>
            </div>
            <div className="result-row">Result: <button className={"ghost" + (g.result === "win" ? " on" : "")} onClick={() => setResult("win")}>{ourShort} won</button><button className={"ghost" + (g.result === "loss" ? " on" : "")} onClick={() => setResult("loss")}>{oppShort} won</button></div>
          </div>
          <div className="pool-filter">
            <input placeholder="Search champion…" value={q} onChange={(e) => setQ(e.target.value)} />
            {["All", ...ROLES].map((r) => <button key={r} className={"chip" + (role === r ? " on" : "")} onClick={() => setRole(r)}>{r}</button>)}
            <span className="muted small">{locks.size} locked by Fearless</span>
          </div>
          <div className="champ-grid">
            {list.map((c) => {
              const lockedIn = locks.get(c);
              const taken = used.has(c);
              const ri = recMap.get(c);
              const like = likeMap.get(c) ?? 0;
              return (
                <button key={c} className={"cg" + (lockedIn ? " locked" : "") + (taken ? " taken" : "") + (ri !== undefined && ri < 3 && ourTurn ? " hot" : "")}
                  onClick={() => act(c)} disabled={!!lockedIn || taken || step < 0}
                  title={lockedIn ? c + " — locked (picked in Game " + lockedIn + ")" : c}>
                  <Champ ds={ds} name={c} size={46} dim={!!lockedIn || taken} badge={lockedIn ? "G" + lockedIn : undefined} />
                  <span className="cg-name">{c}</span>
                  {!lockedIn && !taken && like > 0.08 && <span className="cg-threat" title={oppShort + " likely pick"}>{Math.round(like * 100)}%</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="team-col red">
          <div className="team-head"><span className="side red">red</span><b>{redName}</b></div>
          <div className="bans">{slot("red", "ban")}</div>
          <div className="picks">{slot("red", "pick")}</div>
        </div>
      </div>

      <div className="planner-bottom">
        <Card title={rec.mode === "ourBan" ? "Recommended bans for " + ourShort : rec.mode === "ourPick" ? "Recommended picks for " + ourShort : rec.mode === "done" ? "Draft complete" : rec.mode === "oppBan" ? "Expected " + oppShort + " ban" : "Expected " + oppShort + " pick"} kicker="Live recommendation">
          <div className="recs">
            {(rec.mode !== "oppPick" ? rec.recs : rec.oppLikely.map((l) => ({ champ: l.champ, score: l.score, reasons: [Math.round(l.score * 100) + "% likely", l.why] }))).slice(0, 6).map((r) => (
              <button key={r.champ} className="rec" onClick={() => act(r.champ)} disabled={step < 0}>
                <Champ ds={ds} name={r.champ} size={40} />
                <span className="rec-body"><b>{r.champ}</b>{r.reasons.map((x, i) => <span key={i} className="muted small">{x}</span>)}</span>
              </button>
            ))}
            {rec.mode === "done" && <div className="muted">All 20 actions made. Mark the result, then move to the next game — its picks become Fearless locks.</div>}
          </div>
        </Card>
        <Card title="Pool pressure" kicker={"Comfort pool still available in Game " + (gi + 1)}>
          <div className="pressure">
            <div className="pressure-team"><div className="mini-label">{oppShort}</div>{oppPressure.map((p) => (
              <div key={p.player} className="pressure-row"><span className="pr-name">{p.player}<em>{p.role}</em></span><Bar value={p.remaining} tone={p.remaining < 0.5 ? "red" : p.remaining < 0.8 ? "gold" : "green"} /><b>{Math.round(p.remaining * 100)}%</b>
                <span className="icons tight">{p.lost.slice(0, 4).map((c) => <Champ key={c} ds={ds} name={c} size={18} dim />)}</span></div>))}</div>
            <div className="pressure-team"><div className="mini-label">{ourShort}</div>{ourPressure.map((p) => (
              <div key={p.player} className="pressure-row"><span className="pr-name">{p.player}<em>{p.role}</em></span><Bar value={p.remaining} tone={p.remaining < 0.5 ? "red" : p.remaining < 0.8 ? "gold" : "green"} /><b>{Math.round(p.remaining * 100)}%</b>
                <span className="icons tight">{p.lost.slice(0, 4).map((c) => <Champ key={c} ds={ds} name={c} size={18} dim />)}</span></div>))}</div>
          </div>
        </Card>
      </div>
    </div>
  );
}
