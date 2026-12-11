// Series-level Fearless plan: who to ban, which picks double as denial, and how both pools erode by game.
import { ROLES, type Role } from "./data";
import type { TeamGame } from "./analytics";
import { pickLikelihood, type Ctx } from "./draft";

export interface PlanGame {
  n: number;
  bans: { champ: string; why: string }[];
  deny: { champ: string; role: Role; player: string; why: string }[];
  oppExpected: Partial<Record<Role, string>>;
  ourExpected: Partial<Record<Role, string>>;
  spentBefore: number;
}

export function seriesPlan(ctx: Ctx, our: string, opp: string, oppTg: TeamGame[], bestOf: number): PlanGame[] {
  const spent = new Set<string>();
  const out: PlanGame[] = [];
  const ourRoster = ctx.rosters[our] ?? {};
  for (let n = 1; n <= bestOf; n++) {
    const likely = pickLikelihood(ctx, opp, oppTg, [...ROLES], spent);
    // Denial candidates: champions the opponent wants that one of our players also plays well.
    const deny: PlanGame["deny"] = [];
    for (const l of likely.slice(0, 25)) {
      for (const r of ROLES) {
        const p = ourRoster[r];
        if (!p || (ctx.shares[l.champ]?.[r] ?? 0) < 0.3) continue;
        const g = ctx.ds.model.playerChamp[p + "|" + l.champ] ?? 0;
        if (g >= 3 && deny.length < 2 && !deny.some((d) => d.role === r)) {
          deny.push({ champ: l.champ, role: r, player: p, why: p + " has " + g + " pro games; " + Math.round(l.score * 100) + "% " + "likely for them" });
        }
      }
    }
    const denySet = new Set(deny.map((d) => d.champ));
    const bans = likely.filter((l) => !denySet.has(l.champ)).slice(0, 3).map((l) => ({ champ: l.champ, why: Math.round(l.score * 100) + "% likely · " + l.why }));
    const banned = new Set([...bans.map((b) => b.champ), ...denySet]);
    // Expected opponent picks: best remaining champion per role.
    const oppExpected: PlanGame["oppExpected"] = {};
    for (const r of ROLES) {
      const c = pickLikelihood(ctx, opp, oppTg, [r], new Set([...spent, ...banned, ...Object.values(oppExpected)])).find((x) => x);
      if (c) oppExpected[r] = c.champ;
    }
    const ourExpected: PlanGame["ourExpected"] = {};
    deny.forEach((d) => (ourExpected[d.role] = d.champ));
    for (const r of ROLES) {
      if (ourExpected[r]) continue;
      const p = ourRoster[r];
      if (!p) continue;
      const taken = new Set([...spent, ...Object.values(oppExpected), ...Object.values(ourExpected), ...bans.map((b) => b.champ)]);
      const best = Object.entries(ctx.ds.model.playerChamp)
        .filter(([k]) => k.startsWith(p + "|"))
        .map(([k, v]) => [k.slice(p.length + 1), v] as [string, number])
        .filter(([c]) => !taken.has(c) && (ctx.shares[c]?.[r] ?? 0) >= 0.3)
        .sort((a, b) => b[1] - a[1])[0];
      if (best) ourExpected[r] = best[0];
    }
    out.push({ n, bans, deny, oppExpected, ourExpected, spentBefore: spent.size });
    [...Object.values(oppExpected), ...Object.values(ourExpected)].forEach((c) => c && spent.add(c));
  }
  return out;
}
