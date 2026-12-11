// Scouting analytics computed in the browser from the game list, so every filter is live.
import { ROLES, type Dataset, type Game, type Role } from "./data";

export interface TeamGame {
  g: Game;
  side: "blue" | "red";
  won: boolean;
  bans: string[]; // this team's bans in order
  oppBans: string[];
  picks: string[]; // this team's picks in pick order
  oppPicks: string[];
  roles: string[]; // role of each pick (same order as picks)
  players: { p?: string; c?: string; k?: number; d?: number; a?: number }[]; // by ROLES
  opp: string;
  firstRotation: string[]; // picks made in the first rotation (B1 or R1+R2)
}

export function teamGames(ds: Dataset, team: string, window: Window): TeamGame[] {
  const out: TeamGame[] = [];
  for (const g of ds.games) {
    if (g.blue !== team && g.red !== team) continue;
    if (!inWindow(g, window)) continue;
    const blue = g.blue === team;
    out.push({
      g,
      side: blue ? "blue" : "red",
      won: blue ? g.win === 0 : g.win === 1,
      bans: blue ? g.bb : g.rb,
      oppBans: blue ? g.rb : g.bb,
      picks: blue ? g.bp : g.rp,
      oppPicks: blue ? g.rp : g.bp,
      roles: blue ? g.roles.blue : g.roles.red,
      players: blue ? g.players.blue : g.players.red,
      opp: blue ? g.red : g.blue,
      firstRotation: blue ? g.bp.slice(0, 1) : g.rp.slice(0, 2),
    });
  }
  if (window.kind === "last") return out.slice(-window.n);
  return out;
}

export type Window = { kind: "season"; year: string } | { kind: "last"; n: number } | { kind: "event"; event: string };

function inWindow(g: Game, w: Window): boolean {
  if (w.kind === "season") return g.date.startsWith(w.year);
  if (w.kind === "event") return g.event === w.event;
  return true;
}

export const pct = (x: number, d = 0) => (Number.isFinite(x) ? (100 * x).toFixed(d) + "%" : "–");

export interface ChampTendency {
  champ: string;
  picks: number;
  wins: number;
  bans: number;
  phase1Bans: number;
  firstRot: number;
  bannedAgainst: number; // how often opponents banned it vs this team
  byPlayer: Record<string, number>;
  byGameN: number[]; // index 0..4 = picks in game 1..5
  presence: number; // (picks+bans)/games
}

export function tendencies(tg: TeamGame[]): ChampTendency[] {
  const m = new Map<string, ChampTendency>();
  const get = (c: string) => {
    let t = m.get(c);
    if (!t) {
      t = { champ: c, picks: 0, wins: 0, bans: 0, phase1Bans: 0, firstRot: 0, bannedAgainst: 0, byPlayer: {}, byGameN: [0, 0, 0, 0, 0], presence: 0 };
      m.set(c, t);
    }
    return t;
  };
  for (const x of tg) {
    x.picks.forEach((c) => {
      const t = get(c);
      t.picks++;
      if (x.won) t.wins++;
      t.byGameN[Math.min(4, x.g.n - 1)]++;
      if (x.firstRotation.includes(c)) t.firstRot++;
    });
    x.players.forEach((pl) => {
      if (pl.p && pl.c) get(pl.c).byPlayer[pl.p] = (get(pl.c).byPlayer[pl.p] ?? 0) + 1;
    });
    x.bans.forEach((c, i) => {
      if (!c) return;
      const t = get(c);
      t.bans++;
      if (i < 3) t.phase1Bans++;
    });
    x.oppBans.forEach((c) => c && get(c).bannedAgainst++);
  }
  const n = Math.max(1, tg.length);
  for (const t of m.values()) t.presence = (t.picks + t.bans) / n;
  return [...m.values()].sort((a, b) => b.presence - a.presence);
}

export interface PlayerPool {
  player: string;
  role: Role;
  games: number;
  champs: { champ: string; games: number; wins: number; k: number; d: number; a: number; career: number }[];
  depth: number; // champions with >= 2 games in window
  top3Share: number;
  winTop3: [number, number]; // wins, games on top-3 comfort
  winOther: [number, number];
}

export function currentRoster(tg: TeamGame[]): Record<Role, string | undefined> {
  const r = {} as Record<Role, string | undefined>;
  for (let i = tg.length - 1; i >= 0; i--) {
    ROLES.forEach((role, ri) => {
      if (!r[role] && tg[i].players[ri]?.p) r[role] = tg[i].players[ri].p;
    });
    if (ROLES.every((role) => r[role])) break;
  }
  return r;
}

export function playerPools(ds: Dataset, tg: TeamGame[]): PlayerPool[] {
  const roster = currentRoster(tg);
  const pools: PlayerPool[] = [];
  ROLES.forEach((role, ri) => {
    const name = roster[role];
    if (!name) return;
    const cm = new Map<string, PlayerPool["champs"][number]>();
    let games = 0;
    for (const x of tg) {
      const pl = x.players[ri];
      if (pl?.p !== name || !pl.c) continue;
      games++;
      let c = cm.get(pl.c);
      if (!c) {
        c = { champ: pl.c, games: 0, wins: 0, k: 0, d: 0, a: 0, career: ds.model.playerChamp[name + "|" + pl.c] ?? 0 };
        cm.set(pl.c, c);
      }
      c.games++;
      if (x.won) c.wins++;
      c.k += pl.k ?? 0;
      c.d += pl.d ?? 0;
      c.a += pl.a ?? 0;
    }
    const champs = [...cm.values()].sort((a, b) => b.games - a.games || b.career - a.career);
    const top3 = new Set(champs.slice(0, 3).map((c) => c.champ));
    let wt = 0, gt = 0, wo = 0, go = 0;
    for (const c of champs) {
      if (top3.has(c.champ)) { wt += c.wins; gt += c.games; } else { wo += c.wins; go += c.games; }
    }
    pools.push({
      player: name, role, games, champs,
      depth: champs.filter((c) => c.games >= 2).length,
      top3Share: games ? gt / games : 0,
      winTop3: [wt, gt], winOther: [wo, go],
    });
  });
  return pools;
}

/** How a team's drafting changes as a Fearless series goes on (game 1, game 2, game 3+). */
export interface FearlessBucket {
  label: string;
  games: number;
  wins: number;
  comfortPicks: number; // picks of a champion the player had already played >= 3 times before this game
  firstTimers: number; // picks of a champion the player had never played before in the data set
  picks: number;
  avgExperience: number; // mean prior games of the player on the picked champion
  topBans: [string, number][];
  topPicks: [string, number][];
}

export function fearlessShift(ds: Dataset, team: string, tg: TeamGame[]): FearlessBucket[] {
  // Prior experience is computed online over *all* of the team's games in the data set, in date order.
  const prior = new Map<string, number>();
  const exp = new Map<string, number>(); // key game.id|player -> prior games on champion at that time
  for (const g of ds.games) {
    for (const side of ["blue", "red"] as const) {
      for (const pl of g.players[side]) {
        if (!pl.p || !pl.c) continue;
        const k = pl.p + "|" + pl.c;
        exp.set(g.id + "|" + pl.p, prior.get(k) ?? 0);
        prior.set(k, (prior.get(k) ?? 0) + 1);
      }
    }
  }
  void team;
  const buckets = [
    { label: "Game 1", test: (n: number) => n === 1 },
    { label: "Game 2", test: (n: number) => n === 2 },
    { label: "Game 3+", test: (n: number) => n >= 3 },
  ];
  return buckets.map(({ label, test }) => {
    const sel = tg.filter((x) => test(x.g.n));
    let comfort = 0, first = 0, picks = 0, expSum = 0;
    const bans = new Map<string, number>(), pk = new Map<string, number>();
    for (const x of sel) {
      for (const pl of x.players) {
        if (!pl.p || !pl.c) continue;
        const e = exp.get(x.g.id + "|" + pl.p) ?? 0;
        picks++;
        expSum += e;
        if (e >= 3) comfort++;
        if (e === 0) first++;
      }
      x.bans.forEach((c) => c && bans.set(c, (bans.get(c) ?? 0) + 1));
      x.picks.forEach((c) => pk.set(c, (pk.get(c) ?? 0) + 1));
    }
    const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return {
      label, games: sel.length, wins: sel.filter((x) => x.won).length,
      comfortPicks: comfort, firstTimers: first, picks, avgExperience: picks ? expSum / picks : 0,
      topBans: top(bans), topPicks: top(pk),
    };
  });
}

export interface MacroProfile {
  games: number;
  wins: number;
  blue: [number, number];
  red: [number, number];
  avgLen: number;
  winLen: number;
  lossLen: number;
  stat: Record<string, { team: number; opp: number; league: number }>;
  grubsWin: [number, number]; // record when the team takes more void grubs than the opponent
  drakeLead: [number, number]; // record when the team out-drakes the opponent
  shortGames: number; // share of games under 30 minutes
}

const OBJ = ["drakes", "grubs", "heralds", "barons", "towers", "kills"] as const;

export function macro(ds: Dataset, tg: TeamGame[]): MacroProfile {
  const n = Math.max(1, tg.length);
  const stat: MacroProfile["stat"] = {};
  const leagueGames = ds.games.filter((g) => g.date.startsWith("2026"));
  for (const k of OBJ) {
    let t = 0, o = 0;
    for (const x of tg) {
      const [b, r] = x.g.obj[k];
      t += (x.side === "blue" ? b : r) ?? 0;
      o += (x.side === "blue" ? r : b) ?? 0;
    }
    let lsum = 0;
    for (const g of leagueGames) lsum += (g.obj[k][0] ?? 0) + (g.obj[k][1] ?? 0);
    stat[k] = { team: t / n, opp: o / n, league: lsum / Math.max(1, 2 * leagueGames.length) };
  }
  const lens = tg.map((x) => x.g.len ?? 0);
  const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  const rec = (f: (x: TeamGame) => boolean): [number, number] => {
    const s = tg.filter(f);
    return [s.filter((x) => x.won).length, s.length];
  };
  const mine = (x: TeamGame, k: (typeof OBJ)[number]) => (x.side === "blue" ? x.g.obj[k][0] : x.g.obj[k][1]) ?? 0;
  const theirs = (x: TeamGame, k: (typeof OBJ)[number]) => (x.side === "blue" ? x.g.obj[k][1] : x.g.obj[k][0]) ?? 0;
  return {
    games: tg.length,
    wins: tg.filter((x) => x.won).length,
    blue: rec((x) => x.side === "blue"),
    red: rec((x) => x.side === "red"),
    avgLen: avg(lens),
    winLen: avg(tg.filter((x) => x.won).map((x) => x.g.len ?? 0)),
    lossLen: avg(tg.filter((x) => !x.won).map((x) => x.g.len ?? 0)),
    stat,
    grubsWin: rec((x) => mine(x, "grubs") > theirs(x, "grubs")),
    drakeLead: rec((x) => mine(x, "drakes") > theirs(x, "drakes")),
    shortGames: tg.filter((x) => (x.g.len ?? 99) < 30).length / n,
  };
}

/** Champion -> most common role in the data set (used to place picks in the draft board). */
export function champRoles(ds: Dataset): Record<string, Role> {
  const counts = new Map<string, Map<string, number>>();
  for (const g of ds.games) {
    for (const side of ["blue", "red"] as const) {
      const picks = side === "blue" ? g.bp : g.rp;
      picks.forEach((c, i) => {
        const r = g.roles[side][i];
        if (!r) return;
        const m = counts.get(c) ?? new Map<string, number>();
        m.set(r, (m.get(r) ?? 0) + 1);
        counts.set(c, m);
      });
    }
  }
  const out: Record<string, Role> = {};
  for (const [c, m] of counts) out[c] = [...m.entries()].sort((a, b) => b[1] - a[1])[0][0] as Role;
  return out;
}

export function champRoleShares(ds: Dataset): Record<string, Partial<Record<Role, number>>> {
  const counts: Record<string, Partial<Record<Role, number>>> = {};
  for (const g of ds.games) {
    for (const side of ["blue", "red"] as const) {
      const picks = side === "blue" ? g.bp : g.rp;
      picks.forEach((c, i) => {
        const r = g.roles[side][i] as Role;
        if (!r) return;
        counts[c] ??= {};
        counts[c][r] = (counts[c][r] ?? 0) + 1;
      });
    }
  }
  for (const c in counts) {
    const tot = Object.values(counts[c]).reduce((s, v) => s + (v ?? 0), 0);
    for (const r in counts[c]) counts[c][r as Role] = (counts[c][r as Role] ?? 0) / tot;
  }
  return counts;
}

export function allChampions(ds: Dataset): string[] {
  const s = new Set<string>(Object.keys(ds.model.champStrength));
  for (const g of ds.games) [...g.bp, ...g.rp, ...g.bb, ...g.rb].forEach((c) => c && s.add(c));
  return [...s].sort((a, b) => a.localeCompare(b));
}

/** Real series (match ids) between two teams, newest first. */
export function seriesBetween(ds: Dataset, a: string, b: string): { match: string; event: string; date: string; games: Game[] }[] {
  const m = new Map<string, Game[]>();
  for (const g of ds.games) {
    if (!((g.blue === a && g.red === b) || (g.blue === b && g.red === a))) continue;
    const arr = m.get(g.match) ?? [];
    arr.push(g);
    m.set(g.match, arr);
  }
  return [...m.entries()]
    .map(([match, games]) => ({ match, event: games[0].event, date: games[0].date, games: games.sort((x, y) => x.n - y.n) }))
    .sort((x, y) => y.date.localeCompare(x.date));
}
