"""Optional: early-game macro context from official GRID esports data (local only).

The GRID hackathon data is licensed only for building/judging hackathon projects and
must never be redistributed. This script therefore:
  * reads the data from a sibling clone, set by STL_DATA_DIR (default: ../stl-hackathon-2026-grid-starter),
  * writes its output to web/public/local/grid_macro.json, which is git-ignored and
    excluded from deployments (see .gitignore and .vercelignore).

For each team in LCS 2026 games, it extracts:
  * first Rift Scuttler: which side (top/bottom river) and whether the team secured it
    (a proxy for the jungler's opening path),
  * first dragon / first void grub / first Rift Herald: timing and who took it,
  * first blood timing,
  * early skirmish footprint: positions of kills before 14:00 involving the team.

Usage:  python pipeline/grid_macro.py [--event PREFIX] [--year 2026]
"""
from __future__ import annotations

import argparse
import csv
import json
import os
from collections import defaultdict
from pathlib import Path
from typing import Callable

import zstandard

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(os.environ.get("STL_DATA_DIR", ROOT.parent / "stl-hackathon-2026-grid-starter"))
OUT = ROOT / "web" / "public" / "local" / "grid_macro.json"
EARLY = 14 * 60

# GRID broadcast names -> names used in the Leaguepedia-based app.
ALIASES = {"Cloud9 Kia": "Cloud9", "Team Liquid Alienware": "Team Liquid", "Team Liquid Honda": "Team Liquid"}


def canon(name: str) -> str:
    return ALIASES.get(name, name)


def game_clock(event: dict) -> tuple[str | None, int | None]:
    games = (event.get("seriesState") or {}).get("games") or []
    for g in reversed(games):
        clock = g.get("clock") or {}
        if "currentSeconds" in clock:
            return g.get("id"), int(clock["currentSeconds"])
    return (games[-1].get("id") if games else None), None


def parse_series(path: Path) -> list[dict]:
    team_name: dict[str, str] = {}
    games: dict[str, dict] = {}
    rolled_back: set[str] = set()
    with zstandard.open(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            env = json.loads(line)
            for ev in env["events"]:
                t = ev["type"]
                ss = ev.get("seriesState") or {}
                for team in ss.get("teams") or []:
                    if team.get("name"):
                        team_name[team["id"]] = canon(team["name"])
                actor = ev.get("actor") or {}
                ast = actor.get("state") or {}
                if actor.get("type") == "team" and ast.get("name"):
                    team_name[actor["id"]] = canon(ast["name"])
                if t == "series-!started-game":
                    target_id = (ev.get("target") or {}).get("id")
                    if target_id:
                        rolled_back.add(str(target_id))
                gid, sec = game_clock(ev)
                if not gid:
                    continue
                g = games.setdefault(gid, {"id": gid, "events": [], "sides": {}})
                if ss.get("games"):
                    for gg in ss["games"]:
                        if gg.get("id") == gid:
                            for tm in gg.get("teams") or []:
                                if tm.get("side"):
                                    g["sides"][tm["id"]] = tm["side"]
                if sec is None:
                    continue
                team_id = ast.get("teamId")
                pos = ((ast.get("game") or {}).get("position")) or None
                target = ev.get("target") or {}
                if t.startswith("player-completed-slayRiftScuttler") or t in (
                    "player-completed-slayDragon", "player-completed-slayVoidGrub", "player-completed-slayRiftHerald",
                    "player-killed-player", "player-destroyed-tower",
                ) or (t == "player-killed-ATierNPC"):
                    g["events"].append({"t": t, "sec": sec, "team": team_id, "pos": pos, "target": target.get("id"),
                                        "victimTeam": ((target.get("state") or {}).get("teamId"))})
                if t == "team-won-game":
                    g["winner"] = actor.get("id")
    out = []
    for gid, g in games.items():
        if gid in rolled_back or not g["events"] or "winner" not in g:
            continue
        g["names"] = {tid: team_name.get(tid, tid) for tid in g["sides"]}
        out.append(g)
    return out


def summarise(all_games: list[dict]) -> dict:
    agg: dict[str, dict] = defaultdict(lambda: defaultdict(list))
    for g in all_games:
        teams = list(g["sides"].keys())
        if len(teams) != 2:
            continue
        ev = sorted(g["events"], key=lambda item: item["sec"])

        def first(pred: Callable[[dict], bool]) -> dict:
            """First event matching *pred*, or an empty dict."""
            return next((item for item in ev if pred(item)), {})

        scut = first(lambda it: it["t"].startswith("player-completed-slayRiftScuttler"))
        drake = first(lambda it: it["t"] == "player-completed-slayDragon")
        drake_type = first(lambda it: it["t"] == "player-killed-ATierNPC" and str(it["target"]).endswith("Drake"))
        grub = first(lambda it: it["t"] == "player-completed-slayVoidGrub")
        herald = first(lambda it: it["t"] == "player-completed-slayRiftHerald")
        fb = first(lambda it: it["t"] == "player-killed-player")
        tower = first(lambda it: it["t"] == "player-destroyed-tower")
        for tid in teams:
            name = g["names"][tid]
            a = agg[name]
            a["games"].append(1)
            a["won"].append(g["winner"] == tid)
            a["side"].append(g["sides"][tid])
            if scut:
                a["scuttleOurs"].append(scut["team"] == tid)
            own = first(lambda it, team_id=tid: it["t"].startswith("player-completed-slayRiftScuttler") and it["team"] == team_id)
            if own and own["sec"] <= 6 * 60:
                river = "top" if own["t"].endswith("Top") else "bot"
                a["scuttleSide"].append(river)
                a["scuttleby" + g["sides"][tid]].append(river)
                a["scuttleSec"].append(own["sec"])
            if drake:
                a["drakeOurs"].append(drake["team"] == tid)
                a["drakeSec"].append(drake["sec"])
                if drake_type:
                    a["drakeType"].append(drake_type["target"])
            if grub:
                a["grubOurs"].append(grub["team"] == tid)
                a["grubSec"].append(grub["sec"])
            if herald:
                a["heraldOurs"].append(herald["team"] == tid)
            if fb:
                a["fbOurs"].append(fb["team"] == tid)
                a["fbSec"].append(fb["sec"])
            if tower:
                a["towerOurs"].append(tower["team"] == tid)
                a["towerSec"].append(tower["sec"])
            side = g["sides"][tid]
            for e in ev:
                if e["t"] == "player-killed-player" and e["sec"] <= EARLY and e["pos"]:
                    x, y = e["pos"]["x"], e["pos"]["y"]
                    if side == "red":  # mirror so every team is drawn from the blue-side perspective
                        x, y = 15000 - x, 14400 - y
                    if e["team"] == tid:
                        a["killsFor"].append([round(x), round(y), e["sec"]])
                    else:
                        a["killsAgainst"].append([round(x), round(y), e["sec"]])

    def mean(xs: list) -> float | None:
        return round(sum(xs) / len(xs), 1) if xs else None

    def rate(xs: list) -> float | None:
        return round(sum(1 for v in xs if v) / len(xs), 3) if xs else None

    res = {}
    for name, a in agg.items():
        dt = defaultdict(int)
        for d in a["drakeType"]:
            dt[d] += 1
        res[name] = {
            "games": len(a["games"]), "wins": sum(a["won"]),
            "firstScuttle": {
                "top": a["scuttleSide"].count("top"), "bot": a["scuttleSide"].count("bot"),
                "securedRate": rate(a["scuttleOurs"]), "avgSec": mean(a["scuttleSec"]), "n": len(a["scuttleOurs"]),
                "blue": {"top": a["scuttlebyblue"].count("top"), "bot": a["scuttlebyblue"].count("bot")},
                "red": {"top": a["scuttlebyred"].count("top"), "bot": a["scuttlebyred"].count("bot")},
            },
            "firstDrake": {"rate": rate(a["drakeOurs"]), "avgSec": mean(a["drakeSec"]), "n": len(a["drakeOurs"]), "types": dict(dt)},
            "firstGrub": {"rate": rate(a["grubOurs"]), "avgSec": mean(a["grubSec"]), "n": len(a["grubOurs"])},
            "firstHerald": {"rate": rate(a["heraldOurs"]), "n": len(a["heraldOurs"])},
            "firstBlood": {"rate": rate(a["fbOurs"]), "avgSec": mean(a["fbSec"]), "n": len(a["fbOurs"])},
            "firstTower": {"rate": rate(a["towerOurs"]), "avgSec": mean(a["towerSec"]), "n": len(a["towerOurs"])},
            "earlyKillsFor": a["killsFor"], "earlyKillsAgainst": a["killsAgainst"],
        }
    return res


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--event", default="LCS - ")
    ap.add_argument("--year", default="2026")
    args = ap.parse_args()
    index = DATA / "lol" / "series.csv"
    if not index.exists():
        raise SystemExit(f"GRID data not found at {DATA}. Clone https://github.com/cloud9esports/stl-hackathon-2026-grid-starter next to this repo or set STL_DATA_DIR.")
    rows = [r for r in csv.DictReader(index.open()) if r["event"].startswith(args.event) and args.year in r["event"]]
    games: list[dict] = []
    for r in rows:
        p = DATA / r["file"]
        if p.exists():
            games.extend(parse_series(p))
    teams = summarise(games)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"source": "GRID official esports data (Sky's The Limit 2026 hackathon licence; local use only)",
                               "series": len(rows), "games": len(games), "teams": teams}, separators=(",", ":")))
    print(f"series={len(rows)} games={len(games)} teams={sorted(teams)} -> {OUT}")


if __name__ == "__main__":
    main()
