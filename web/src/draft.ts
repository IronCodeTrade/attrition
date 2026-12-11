// Fearless draft engine: tournament draft order, Fearless locks, live win model and recommendations.
import { ROLES, type Dataset, type Role } from "./data";
import type { TeamGame } from "./analytics";

export type Side = "blue" | "red";
export interface Step { side: Side; type: "ban" | "pick"; label: string }

// Official tournament draft order (20 actions).
export const ORDER: Step[] = (
  [
    ["blue", "ban"], ["red", "ban"], ["blue", "ban"], ["red", "ban"], ["blue", "ban"], ["red", "ban"],
    ["blue", "pick"], ["red", "pick"], ["red", "pick"], ["blue", "pick"], ["blue", "pick"], ["red", "pick"],
    ["red", "ban"], ["blue", "ban"], ["red", "ban"], ["blue", "ban"],
    ["red", "pick"], ["blue", "pick"], ["blue", "pick"], ["red", "pick"],
  ] as [Side, "ban" | "pick"][]
).map(([side, type], i, arr) => {
  const k = arr.slice(0, i + 1).filter(([s, t]) => s === side && t === type).length;
  return { side, type, label: (side === "blue" ? "B" : "R") + (type === "ban" ? "-ban " : "-pick ") + k };
});

export interface GameDraft { ourSide: Side; actions: (string | null)[]; result?: "win" | "loss" }
export interface Series { our: string; opp: string; bestOf: 3 | 5; fearless: "hard" | "off"; games: GameDraft[] }

export const emptyGame = (ourSide: Side): GameDraft => ({ ourSide, actions: Array(20).fill(null) });

export function newSeries(our: string, opp: string, bestOf: 3 | 5 = 5, fearless: "hard" | "off" = "hard"): Series {
  return { our, opp, bestOf, fearless, games: Array.from({ length: bestOf }, (_, i) => emptyGame(i % 2 === 0 ? "blue" : "red")) };
}

export function picksOf(g: GameDraft, side: Side): string[] {
  return ORDER.map((s, i) => (s.side === side && s.type === "pick" ? g.actions[i] : null)).filter((c): c is string => !!c);
}
export function bansOf(g: GameDraft, side: Side): string[] {
  return ORDER.map((s, i) => (s.side === side && s.type === "ban" ? g.actions[i] : null)).filter((c): c is string => !!c);
}
export const nextStep = (g: GameDraft): number => g.actions.findIndex((a) => a === null);

/** Champions unavailable in game gi because they were picked (by either team) in an earlier game. */
export function fearlessLocks(s: Series, gi: number): Map<string, number> {
  const m = new Map<string, number>();
  if (s.fearless === "off") return m;
  for (let i = 0; i < gi; i++) for (const side of ["blue", "red"] as Side[]) for (const c of picksOf(s.games[i], side)) m.set(c, i + 1);
  return m;
}

export function usedInGame(g: GameDraft): Set<string> {
  return new Set(g.actions.filter((a): a is string => !!a));
}

// ---------- roles & rosters ----------

export function assignRoles(picks: string[], shares: Record<string, Partial<Record<Role, number>>>): Partial<Record<Role, string>> {
  // Greedy assignment by role certainty: the most role-certain champion claims its role first.
  const cand: { c: string; r: Role; p: number }[] = [];
  for (const c of picks) for (const r of ROLES) cand.push({ c, r, p: shares[c]?.[r] ?? 0.01 });
  cand.sort((a, b) => b.p - a.p);
  const out: Partial<Record<Role, string>> = {};
  const done = new Set<string>();
  for (const x of cand) {
    if (done.has(x.c) || out[x.r]) continue;
    out[x.r] = x.c;
    done.add(x.c);
  }
  return out;
}

// ---------- win model ----------

export interface WinBreakdown { p: number; elo: number; champ: number; comfort: number; side: number }

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export interface Ctx {
  ds: Dataset;
  shares: Record<string, Partial<Record<Role, number>>>;
  rosters: Record<string, Partial<Record<Role, string>>>; // team -> role -> player
}

function comfortSum(ctx: Ctx, team: string, picks: string[]): number {
  const roles = assignRoles(picks, ctx.shares);
  let s = 0;
  for (const r of ROLES) {
    const c = roles[r];
    const p = ctx.rosters[team]?.[r];
    if (c && p) s += Math.log1p(ctx.ds.model.playerChamp[p + "|" + c] ?? 0);
  }
  return s;
}

export function winProb(ctx: Ctx, s: Series, g: GameDraft): WinBreakdown {
  const m = ctx.ds.model;
  const blueTeam = g.ourSide === "blue" ? s.our : s.opp;
  const redTeam = g.ourSide === "blue" ? s.opp : s.our;
  const bp = picksOf(g, "blue"), rp = picksOf(g, "red");
  const str = (cs: string[]) => cs.reduce((a, c) => a + (m.champStrength[c] ?? 0), 0);
  const elo = m.coef.elo * (((m.elo[blueTeam] ?? 1500) - (m.elo[redTeam] ?? 1500)) / 400);
  const champ = m.coef.champ * (str(bp) - str(rp));
  const comfort = m.coef.comfort * (comfortSum(ctx, blueTeam, bp) - comfortSum(ctx, redTeam, rp));
  const zBlue = m.intercept + elo + champ + comfort;
  const pBlue = sigmoid(zBlue);
  const sign = g.ourSide === "blue" ? 1 : -1;
  return { p: g.ourSide === "blue" ? pBlue : 1 - pBlue, elo: sign * elo, champ: sign * champ, comfort: sign * comfort, side: sign * m.intercept };
}

// ---------- opponent likelihood & recommendations ----------

export interface Likely { champ: string; score: number; why: string }

/** How likely team is to pick each available champion in its open roles. */
export function pickLikelihood(ctx: Ctx, team: string, tg: TeamGame[], openRoles: Role[], unavailable: Set<string>): Likely[] {
  const n = Math.max(1, tg.length);
  const teamPick = new Map<string, number>();
  for (const x of tg) for (const c of x.picks) teamPick.set(c, (teamPick.get(c) ?? 0) + 1);
  const roster = ctx.rosters[team] ?? {};
  const totals = new Map<string, number>();
  for (const [k, v] of Object.entries(ctx.ds.model.playerChamp)) {
    const p = k.split("|")[0];
    totals.set(p, (totals.get(p) ?? 0) + v);
  }
  const out: Likely[] = [];
  const champs = new Set<string>([...teamPick.keys()]);
  for (const r of openRoles) {
    const p = roster[r];
    if (!p) continue;
    for (const k of Object.keys(ctx.ds.model.playerChamp)) if (k.startsWith(p + "|")) champs.add(k.slice(p.length + 1));
  }
  for (const c of champs) {
    if (unavailable.has(c)) continue;
    let best = 0, bestWhy = "";
    for (const r of openRoles) {
      const share = ctx.shares[c]?.[r] ?? 0;
      if (share < 0.15) continue;
      const p = roster[r];
      const games = p ? ctx.ds.model.playerChamp[p + "|" + c] ?? 0 : 0;
      const pShare = p ? games / Math.max(1, totals.get(p) ?? 1) : 0;
      const v = share * (0.45 * ((teamPick.get(c) ?? 0) / n) * 5 + 0.55 * pShare * 5);
      if (v > best) {
        best = v;
        bestWhy = (p ? p + " has " + games + " pro game" + (games === 1 ? "" : "s") + " on it" : r) + "; team picked it " + (teamPick.get(c) ?? 0) + "/" + tg.length;
      }
    }
    if (best > 0) out.push({ champ: c, score: best, why: bestWhy });
  }
  const tot = out.reduce((a, x) => a + x.score, 0) || 1;
  out.forEach((x) => (x.score = Math.min(0.95, (x.score / tot) * Math.min(5, openRoles.length) * 1.0)));
  return out.sort((a, b) => b.score - a.score);
}

export interface Rec { champ: string; score: number; reasons: string[]; dWin?: number }

export function openRolesFor(ctx: Ctx, picks: string[]): Role[] {
  const assigned = assignRoles(picks, ctx.shares);
  return ROLES.filter((r) => !assigned[r]);
}

export function recommend(ctx: Ctx, s: Series, gi: number, ourTg: TeamGame[], oppTg: TeamGame[], champs: string[]): { step: number; mode: "ourBan" | "ourPick" | "oppBan" | "oppPick" | "done"; recs: Rec[]; oppLikely: Likely[] } {
  const g = s.games[gi];
  const step = nextStep(g);
  const oppSide: Side = g.ourSide === "blue" ? "red" : "blue";
  const locks = fearlessLocks(s, gi);
  const unavailable = new Set<string>([...locks.keys(), ...usedInGame(g)]);
  const oppOpen = openRolesFor(ctx, picksOf(g, oppSide));
  const oppLikely = pickLikelihood(ctx, s.opp, oppTg, oppOpen, unavailable);
  if (step < 0) return { step, mode: "done", recs: [], oppLikely };
  const st = ORDER[step];
  const ours = st.side === g.ourSide;
  const gamesLeft = s.bestOf - gi; // including this one
  const denialWeight = s.fearless === "hard" ? Math.min(1, (gamesLeft - 1) / 4) : 0;
  if (ours && st.type === "ban") {
    const recs = oppLikely.slice(0, 12).map((l) => ({ champ: l.champ, score: l.score, reasons: ["Opponent likely pick: " + Math.round(l.score * 100) + "%", l.why] }));
    return { step, mode: "ourBan", recs, oppLikely };
  }
  if (ours && st.type === "pick") {
    const base = winProb(ctx, s, g).p;
    const ourOpen = openRolesFor(ctx, picksOf(g, g.ourSide));
    const likeMap = new Map(oppLikely.map((l) => [l.champ, l.score]));
    const ourPicks = new Map<string, number>();
    for (const x of ourTg) for (const c of x.picks) ourPicks.set(c, (ourPicks.get(c) ?? 0) + 1);
    const recs: Rec[] = [];
    for (const c of champs) {
      if (unavailable.has(c)) continue;
      const fits = ourOpen.some((r) => (ctx.shares[c]?.[r] ?? 0) >= 0.2);
      if (!fits) continue;
      const trial: GameDraft = { ...g, actions: g.actions.map((a, i) => (i === step ? c : a)) };
      const dWin = winProb(ctx, s, trial).p - base;
      const deny = (likeMap.get(c) ?? 0) * denialWeight;
      const roles = assignRoles(picksOf(trial, g.ourSide), ctx.shares);
      const role = ROLES.find((r) => roles[r] === c);
      const pl = role ? ctx.rosters[s.our]?.[role] : undefined;
      const exp = pl ? ctx.ds.model.playerChamp[pl + "|" + c] ?? 0 : 0;
      const score = dWin + 0.12 * deny;
      const reasons = [(dWin >= 0 ? "+" : "") + (dWin * 100).toFixed(1) + " pts predicted win chance"];
      if (pl) reasons.push(pl + ": " + exp + " pro game" + (exp === 1 ? "" : "s") + " on " + c);
      if (ourPicks.get(c)) reasons.push(s.our + " drafted it " + ourPicks.get(c) + "x in this window");
      if (deny > 0.05) reasons.push("Fearless denial: removes an opponent target for the rest of the series");
      recs.push({ champ: c, score, reasons, dWin });
    }
    recs.sort((a, b) => b.score - a.score);
    return { step, mode: "ourPick", recs: recs.slice(0, 12), oppLikely };
  }
  if (st.type === "ban") {
    // The opponent bans what *we* are most likely to pick.
    const ourOpen = openRolesFor(ctx, picksOf(g, g.ourSide));
    const ourLikely = pickLikelihood(ctx, s.our, ourTg, ourOpen, unavailable);
    const recs = ourLikely.slice(0, 12).map((l) => ({ champ: l.champ, score: l.score, reasons: ["Threat to " + s.opp + ": " + Math.round(l.score * 100) + "% likely " + s.our + " pick", l.why] }));
    return { step, mode: "oppBan", recs, oppLikely };
  }
  return { step, mode: "oppPick", recs: [], oppLikely };
}

/** Remaining comfort for each roster player after Fearless locks + current-game bans/picks. */
export interface PoolPressure { role: Role; player: string; total: number; remaining: number; lost: string[] }
export function poolPressure(ctx: Ctx, team: string, s: Series, gi: number): PoolPressure[] {
  const locks = fearlessLocks(s, gi);
  const g = s.games[gi];
  const gone = new Set<string>([...locks.keys(), ...(g ? usedInGame(g) : [])]);
  const roster = ctx.rosters[team] ?? {};
  const out: PoolPressure[] = [];
  for (const r of ROLES) {
    const p = roster[r];
    if (!p) continue;
    const pool = Object.entries(ctx.ds.model.playerChamp)
      .filter(([k, v]) => k.startsWith(p + "|") && v >= 3)
      .map(([k, v]) => [k.slice(p.length + 1), v] as [string, number])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    const total = pool.reduce((a, [, v]) => a + v, 0);
    const lostPool = pool.filter(([c]) => gone.has(c));
    const lost = lostPool.reduce((a, [, v]) => a + v, 0);
    out.push({ role: r, player: p, total, remaining: total ? 1 - lost / total : 1, lost: lostPool.map(([c]) => c) });
  }
  return out;
}
