"""Build the Attrition dataset and the live-draft win model.

Input : data/raw/*.json (Leaguepedia Cargo snapshots, CC BY-SA 3.0)
Output: web/public/data/attrition.json  (scouting games + model, consumed by the web app)
        data/model_report.json            (held-out evaluation of the win model)

Win model (logistic regression, blue-side perspective), features known *before* the
game, all computed online in date order so nothing leaks from the future:
  * elo      : team Elo difference / 400 (K=24, league-local)
  * champ    : sum of champion strength (empirical-Bayes shrunk win-rate logit,
               exponentially time-decayed, half-life 120 days), blue minus red
  * comfort  : sum of log(1 + player's previous pro games on the champion), blue minus red
Train: games before 2026-07-01. Test: games from 2026-07-01 (Summer 2026 splits).
"""
from __future__ import annotations

import json
import math
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss, roc_auc_score

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "web" / "public" / "data" / "attrition.json"
REPORT = ROOT / "data" / "model_report.json"

ROLES = ["Top", "Jungle", "Mid", "Bot", "Support"]
SCOUT_LEAGUES = ("LCS/2026", "LTA North/2025", "LTA/2025")
SPLIT_DATE = "2026-07-01"
HALF_LIFE_DAYS = 120.0
PRIOR_GAMES = 20.0  # shrinkage strength for champion win rates
ELO_K = 24.0

TEAM_SHORT = {
    "Cloud9": "C9", "Team Liquid": "TL", "FlyQuest": "FLY", "Sentinels": "SEN", "Shopify Rebellion": "SR",
    "Disguised": "DSG", "Dignitas": "DIG", "100 Thieves": "100", "LYON": "LYON",
}


def clean_team(name: str) -> str:
    return re.sub(r"\s*\(\d{4} [^)]*\)$", "", name or "").strip()


def short(name: str) -> str:
    if name in TEAM_SHORT:
        return TEAM_SHORT[name]
    words = [w for w in re.split(r"\W+", name) if w]
    return ("".join(w[0] for w in words[:3]) if len(words) > 1 else name[:4]).upper()


def champ(s: str | None) -> str:
    """Leaguepedia writes a skipped ban as 'None'."""
    s = (s or "").strip()
    return "" if s in ("None", "none", "-") else s


def split_list(s: str | None) -> list[str]:
    return [x.strip() for x in (s or "").split(",") if x.strip()]


def num(s: Any, cast: Callable[[Any], Any] = float, default: Any = None) -> Any:
    """Parse a Cargo string field; empty or malformed values become *default*."""
    try:
        return cast(s)
    except (TypeError, ValueError):
        return default


def load():
    pb = {r["GameId"]: r for r in json.loads((RAW / "picks_bans.json").read_text())}
    sg = {r["GameId"]: r for r in json.loads((RAW / "games.json").read_text())}
    sp = defaultdict(list)
    for r in json.loads((RAW / "players.json").read_text()):
        sp[r["GameId"]].append(r)
    return pb, sg, sp


def build_games(pb, sg, sp):
    games = []
    for gid, p in pb.items():
        g = sg.get(gid)
        if not g or p.get("Winner") not in ("1", "2"):
            continue
        blue, red = clean_team(p["Team1"]), clean_team(p["Team2"])
        bp = [p.get(f"Team1Pick{i}") or "" for i in range(1, 6)]
        rp = [p.get(f"Team2Pick{i}") or "" for i in range(1, 6)]
        if not all(bp) or not all(rp):
            continue
        roles = {}
        for side, team_idx in (("blue", 1), ("red", 2)):
            for i in range(1, 6):
                pick, role = p.get(f"Team{team_idx}Pick{i}"), p.get(f"Team{team_idx}Role{i}")
                if pick and role:
                    roles[f"{side}:{pick}"] = role
        players = {"blue": {}, "red": {}}
        for r in sp.get(gid, []):
            side = "blue" if r.get("Side") == "1" else "red"
            role = r.get("Role")
            if role in ROLES:
                players[side][role] = {
                    "p": re.sub(r"\s*\(.*\)$", "", r.get("Link") or ""),
                    "c": r.get("Champion"),
                    "k": num(r.get("Kills"), int, 0), "d": num(r.get("Deaths"), int, 0), "a": num(r.get("Assists"), int, 0),
                }
        dt = g.get("DateTime_UTC") or ""
        games.append({
            "id": gid, "match": p.get("MatchId"), "league": p["OverviewPage"].split("/")[0],
            "event": g.get("Tournament"), "date": dt[:16], "patch": g.get("Patch"),
            "n": num(p.get("N_GameInMatch"), int, 1),
            "blue": blue, "red": red, "win": 0 if p["Winner"] == "1" else 1,
            "bb": [champ(p.get(f"Team1Ban{i}")) for i in range(1, 6)],
            "rb": [champ(p.get(f"Team2Ban{i}")) for i in range(1, 6)],
            "bp": bp, "rp": rp,
            "roles": {"blue": [roles.get(f"blue:{c}", "") for c in bp], "red": [roles.get(f"red:{c}", "") for c in rp]},
            "players": {s: [players[s].get(r, {}) for r in ROLES] for s in ("blue", "red")},
            "len": num(g.get("Gamelength_Number")),
            "obj": {
                "gold": [num(g.get("Team1Gold"), int), num(g.get("Team2Gold"), int)],
                "kills": [num(g.get("Team1Kills"), int), num(g.get("Team2Kills"), int)],
                "drakes": [num(g.get("Team1Dragons"), int), num(g.get("Team2Dragons"), int)],
                "barons": [num(g.get("Team1Barons"), int), num(g.get("Team2Barons"), int)],
                "towers": [num(g.get("Team1Towers"), int), num(g.get("Team2Towers"), int)],
                "heralds": [num(g.get("Team1RiftHeralds"), int), num(g.get("Team2RiftHeralds"), int)],
                "grubs": [num(g.get("Team1VoidGrubs"), int), num(g.get("Team2VoidGrubs"), int)],
            },
        })
    games.sort(key=lambda x: (x["date"], x["id"]))
    return games


def days(d: str) -> float:
    return datetime.fromisoformat(d.replace(" ", "T")).replace(tzinfo=timezone.utc).timestamp() / 86400.0


class Online:
    """Feature state that is updated game by game in date order."""

    def __init__(self):
        self.elo = defaultdict(lambda: 1500.0)
        self.cw = defaultdict(float)   # decayed wins per champion
        self.cn = defaultdict(float)   # decayed games per champion
        self.ct = {}                   # last update day per champion
        self.pc = defaultdict(int)     # player|champion -> games

    def champ_strength(self, c: str, now: float) -> float:
        n, w = self.cn[c], self.cw[c]
        if c in self.ct:
            f = 0.5 ** ((now - self.ct[c]) / HALF_LIFE_DAYS)
            n, w = n * f, w * f
        p = (w + 0.5 * PRIOR_GAMES) / (n + PRIOR_GAMES)
        return math.log(p / (1 - p))

    def features(self, g) -> list[float]:
        now = days(g["date"])
        elo = (self.elo[g["blue"]] - self.elo[g["red"]]) / 400.0
        strength = sum(self.champ_strength(c, now) for c in g["bp"]) - sum(self.champ_strength(c, now) for c in g["rp"])
        comfort = 0.0
        for side, sign in (("blue", 1), ("red", -1)):
            for pl in g["players"][side]:
                if pl.get("p") and pl.get("c"):
                    comfort += sign * math.log1p(self.pc[pl["p"] + "|" + pl["c"]])
        return [elo, strength, comfort]

    def update(self, g):
        now = days(g["date"])
        blue_won = 1.0 if g["win"] == 0 else 0.0
        eb, er = self.elo[g["blue"]], self.elo[g["red"]]
        exp_b = 1.0 / (1.0 + 10 ** ((er - eb) / 400.0))
        self.elo[g["blue"]] = eb + ELO_K * (blue_won - exp_b)
        self.elo[g["red"]] = er - ELO_K * (blue_won - exp_b)
        for champs, won in ((g["bp"], blue_won), (g["rp"], 1.0 - blue_won)):
            for c in champs:
                if c in self.ct:
                    f = 0.5 ** ((now - self.ct[c]) / HALF_LIFE_DAYS)
                    self.cn[c] *= f
                    self.cw[c] *= f
                self.ct[c] = now
                self.cn[c] += 1.0
                self.cw[c] += won
        for side in ("blue", "red"):
            for pl in g["players"][side]:
                if pl.get("p") and pl.get("c"):
                    self.pc[pl["p"] + "|" + pl["c"]] += 1


def train(games):
    st = Online()
    feats, y, is_test = [], [], []
    for g in games:
        feats.append(st.features(g))
        y.append(1 if g["win"] == 0 else 0)
        is_test.append(g["date"] >= SPLIT_DATE)
        st.update(g)
    x_all, y, is_test = np.array(feats), np.array(y), np.array(is_test)
    warm = np.arange(len(games)) >= 150  # skip the cold start where Elo/champion stats are empty
    tr, te = warm & ~is_test, is_test
    model = LogisticRegression().fit(x_all[tr], y[tr])
    elo_only = LogisticRegression().fit(x_all[tr][:, :1], y[tr])
    p, pe = model.predict_proba(x_all[te])[:, 1], elo_only.predict_proba(x_all[te][:, :1])[:, 1]
    base = np.full(te.sum(), y[tr].mean())
    report: dict[str, Any] = {
        "train_games": int(tr.sum()), "test_games": int(te.sum()), "split_date": SPLIT_DATE,
        "features": ["elo", "champ", "comfort"],
        "coef": [round(float(c), 4) for c in model.coef_[0]], "intercept": round(float(model.intercept_[0]), 4),
        "test": {
            "full_model": {"auc": roc_auc_score(y[te], p), "log_loss": log_loss(y[te], p), "brier": brier_score_loss(y[te], p),
                           "accuracy": float(((p > 0.5) == y[te]).mean())},
            "elo_only": {"auc": roc_auc_score(y[te], pe), "log_loss": log_loss(y[te], pe), "brier": brier_score_loss(y[te], pe),
                         "accuracy": float(((pe > 0.5) == y[te]).mean())},
            "blue_side_rate_baseline": {"log_loss": log_loss(y[te], base), "brier": brier_score_loss(y[te], base)},
        },
    }
    # Final state for live use in the browser.
    last = days(games[-1]["date"])
    champs: list[str] = sorted(str(c) for c in st.cn)
    live: dict[str, Any] = {
        "intercept": float(model.intercept_[0]),
        "coef": {"elo": float(model.coef_[0][0]), "champ": float(model.coef_[0][1]), "comfort": float(model.coef_[0][2])},
        "champStrength": {c: round(st.champ_strength(c, last), 4) for c in champs},
        "elo": {t: round(v, 1) for t, v in st.elo.items()},
        "playerChamp": {k: v for k, v in st.pc.items()},
    }
    return report, live


def meta_table(games):
    """League-wide 2026 presence (pick+ban rate) and win rate per champion."""
    recent = [g for g in games if g["date"] >= "2026-01-01"]
    pick, ban, win = defaultdict(int), defaultdict(int), defaultdict(int)
    for g in recent:
        for c in g["bb"] + g["rb"]:
            if c:
                ban[c] += 1
        for c in g["bp"]:
            pick[c] += 1
            win[c] += g["win"] == 0
        for c in g["rp"]:
            pick[c] += 1
            win[c] += g["win"] == 1
    n = len(recent)
    rows = {c: {"pick": pick[c], "ban": ban[c], "pres": round((pick[c] + ban[c]) / n, 4),
                "wr": round(win[c] / pick[c], 4) if pick[c] else None}
            for c in set(pick) | set(ban)}
    return {"games": n, "champs": rows}


def main():
    pb, sg, sp = load()
    games = build_games(pb, sg, sp)
    report, live = train(games)
    REPORT.write_text(json.dumps(report, indent=2))
    dd = json.loads((RAW / "ddragon_champions.json").read_text())
    na_teams = {g[s] for g in games if g["id"].startswith("LCS/2026") for s in ("blue", "red")}
    # North American league games, plus international games (First Stand, MSI, Worlds) played by LCS teams.
    scout = [g for g in games if g["id"].startswith(SCOUT_LEAGUES)
             or (g["id"][:4] in ("2025", "2026") and (g["blue"] in na_teams or g["red"] in na_teams))]
    lcs = [g for g in scout if g["id"].startswith("LCS/2026")]
    teams: list[str] = sorted({str(g["blue"]) for g in lcs} | {str(g["red"]) for g in lcs})
    # keep only player-champion counts of players who appear in the scouting set (keeps the file small)
    scout_players = {pl["p"] for g in scout for s in ("blue", "red") for pl in g["players"][s] if pl.get("p")}
    live["playerChamp"] = {k: v for k, v in live["playerChamp"].items() if k.split("|")[0] in scout_players}
    out = {
        "meta": {
            "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "Leaguepedia (lol.fandom.com) Cargo tables PicksAndBansS7, ScoreboardGames, ScoreboardPlayers - CC BY-SA 3.0",
            "ddragon": dd["version"], "champIds": dd["nameToId"],
            "allGames": len(games), "scoutGames": len(scout),
            "lastGame": games[-1]["date"],
        },
        "teams": [{"name": t, "short": short(t)} for t in teams],
        "games": scout,
        "metaTable": meta_table(games),
        "model": live,
        "modelReport": report,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    missing = sorted({c for g in games for c in g["bp"] + g["rp"] + g["bb"] + g["rb"] if c and c not in dd["nameToId"]})
    print(json.dumps(report, indent=1))
    print(f"games={len(games)} scout={len(scout)} teams={teams} size={OUT.stat().st_size/1e6:.2f}MB missing_icons={missing}")


if __name__ == "__main__":
    main()
