"""Fetch professional League of Legends draft and scoreboard data from Leaguepedia.

Source: Leaguepedia (https://lol.fandom.com), content licensed CC BY-SA 3.0.
Uses the public Cargo API (action=cargoquery). Responses are cached in data/raw/
so the pipeline is reproducible and polite to the wiki (one request at a time,
with a pause between pages).
"""
from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path

import requests

API = "https://lol.fandom.com/api.php"
HEADERS = {"User-Agent": "Attrition/1.0 (hackathon research tool; contact krzysztof.michalak.biz@gmail.com)"}
RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
PAGE = 500

# Leagues used: Cloud9's own league (LCS / LTA North) for scouting, plus the
# major leagues and international events for champion priors and the win model.
TOURNAMENT_PATTERNS = [
    "LCS/2026%", "LTA North/2025%", "LTA/2025%", "LCK/2026%", "LEC/2026%", "LCK/2025%", "LEC/2025%",
    "2026 First Stand%", "2026 Mid-Season Invitational%", "2026 Season World Championship%",
    "2025 First Stand%", "2025 Mid-Season Invitational%", "2025 Season World Championship%",
]

PB_FIELDS = ",".join(
    ["Team1", "Team2", "Winner", "GameId", "MatchId", "N_GameInMatch", "OverviewPage",
     "Team1PicksByRoleOrder", "Team2PicksByRoleOrder"]
    + [f"Team{t}Ban{i}" for t in (1, 2) for i in range(1, 6)]
    + [f"Team{t}Pick{i}" for t in (1, 2) for i in range(1, 6)]
    + [f"Team{t}Role{i}" for t in (1, 2) for i in range(1, 6)]
)
SG_FIELDS = ("GameId,MatchId,Tournament,OverviewPage,DateTime_UTC,Patch,Team1,Team2,WinTeam,Gamelength_Number,"
             "Team1Gold,Team2Gold,Team1Kills,Team2Kills,Team1Dragons,Team2Dragons,Team1Barons,Team2Barons,"
             "Team1Towers,Team2Towers,Team1RiftHeralds,Team2RiftHeralds,Team1VoidGrubs,Team2VoidGrubs,N_GameInMatch")
SP_FIELDS = "GameId,Link,Team,Role,Champion,Side,PlayerWin,Kills,Deaths,Assists,Gold,CS,DamageToChampions,VisionScore"


def cargo(table: str, fields: str, where: str, order_by: str) -> list[dict]:
    rows: list[dict] = []
    offset = 0
    while True:
        params = {"action": "cargoquery", "format": "json", "tables": table, "fields": fields,
                  "where": where, "limit": PAGE, "offset": offset, "order_by": order_by}
        for attempt in range(6):
            r = requests.get(API, params=params, headers=HEADERS, timeout=60)
            data = r.json() if r.ok else {}
            if "cargoquery" in data:
                break
            wait = 10 * (attempt + 1)
            print(f"  retry {table} offset={offset} in {wait}s: {str(data)[:120]}", file=sys.stderr)
            time.sleep(wait)
        else:
            raise RuntimeError(f"cargo query failed: {table} {where}")
        batch = [{k.replace(" ", "_"): v for k, v in x["title"].items()} for x in data["cargoquery"]]
        rows.extend(batch)
        if len(batch) < PAGE:
            return rows
        offset += PAGE
        time.sleep(2)


def slug(pattern: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "_", pattern).strip("_")


def main() -> None:
    """Fetch every (table, tournament) part that is not cached yet, then merge the parts."""
    parts = RAW / "parts"
    parts.mkdir(parents=True, exist_ok=True)
    jobs = [
        ("picks_bans", "PicksAndBansS7", PB_FIELDS, "OverviewPage", "GameId"),
        ("games", "ScoreboardGames", SG_FIELDS, "OverviewPage", "GameId"),
        ("players", "ScoreboardPlayers", SP_FIELDS, "OverviewPage", "GameId"),
    ]
    refresh = "--refresh" in sys.argv
    for name, table, fields, key, order in jobs:
        merged: list[dict] = []
        for pat in TOURNAMENT_PATTERNS:
            part = parts / f"{name}__{slug(pat)}.json"
            if refresh or not part.exists():
                rows = cargo(table, fields, f"{key} LIKE '{pat}'", order)
                part.write_text(json.dumps(rows, ensure_ascii=False))
                print(f"{table:18s} {pat:45s} {len(rows):5d}", flush=True)
                time.sleep(2)
            merged.extend(json.loads(part.read_text()))
        (RAW / f"{name}.json").write_text(json.dumps(merged, ensure_ascii=False))
        print(f"wrote {name}.json ({len(merged)} rows)", flush=True)


if __name__ == "__main__":
    main()
