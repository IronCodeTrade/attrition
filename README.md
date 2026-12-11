# Attrition: Fearless series prep for League of Legends coaches

**Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 2 (LoL): Macro Scouting & Draft Management System**

Attrition helps a coaching staff prepare a **whole Fearless series**, not a single draft. Under Fearless Draft, every champion picked in a series is gone for both teams for the rest of that series. Coaches therefore have to scout five drafts at once while both champion pools shrink. Attrition replaces the spreadsheets with one live tool:

| Screen | What it answers |
|---|---|
| **Scouting report** | Which pick/ban tendencies repeat for this opponent (presence, phase-1 bans, first-rotation picks, win rate, who plays it), how their draft shifts from Game 1 to Game 3+ in a Fearless series, and their objective control against the league average. |
| **Player pools** | Each player's champion pool with "Fearless depth" (champions played at least twice), comfort share, and an automatic *pressure point*: the player whose win rate falls most when he is off his top-3 champions. |
| **Fearless draft board** | A Bo3/Bo5 board that follows the official 20-step tournament draft order and locks every champion picked in earlier games for both teams. It shows a live predicted win chance with a breakdown, ban/pick recommendations with reasons, the expected opponent action, pool pressure per player, and a replay of real series. |
| **Series plan & export** | A ban and deny ladder for all five games (which champions to ban, and which to take so the opponent loses them for the series), exported as PDF (print), Markdown, CSV or copied for Discord/Notion. |
| **Method & data** | Sources, licences, and held-out accuracy of the win model. |

Every insight shows its evidence (for example "49/96 games"), so coaches can judge how strong a pattern is.

**Live demo:** https://attrition-fearless.vercel.app (static site, no login)

## Data

- **Leaguepedia** (lol.fandom.com) Cargo tables `PicksAndBansS7`, `ScoreboardGames` and `ScoreboardPlayers`, licensed **CC BY-SA 3.0**. 2,650 professional games from 2025–2026: LCK, LEC, LCS, LTA North/South cross-conference, First Stand, MSI and Worlds. 590 games of the eight LCS 2026 teams are used for scouting. The snapshot in `web/public/data/attrition.json` is CC BY-SA 3.0, with attribution shown in the app.
- **GRID official esports data** (optional, *local only*). `pipeline/grid_macro.py` reads the official hackathon GRID feed from a sibling clone of [cloud9esports/stl-hackathon-2026-grid-starter](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter). It adds jungle openings (first Rift Scuttler side by map side), first dragon / void grub / herald / blood / tower rates and timings, and an early-game kill map. Its licence allows use only for building and judging hackathon projects and forbids redistribution, so its output goes to `web/public/local/`. That folder is git-ignored and excluded from deployments. The public demo shows an explanation in its place.
- **Champion images** are loaded at runtime from Riot's Data Dragon CDN under Riot's "Legal Jibber Jabber" policy.

## Run it

Requirements: Python 3.11+ and Node 20+.

```bash
# 1) data pipeline (the snapshot is already committed, so this step is optional)
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python pipeline/fetch_leaguepedia.py      # polite, cached Cargo API download into data/raw/
python pipeline/build_dataset.py          # builds web/public/data/attrition.json + win model
python -m unittest discover tests         # or: pytest

# optional: official GRID layer (local only, never committed)
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git ../stl-hackathon-2026-grid-starter
(cd ../stl-hackathon-2026-grid-starter && git sparse-checkout set --no-cone /meta/ /lol/series.csv && \
  grep "LCS - " lol/series.csv | cut -d, -f6 | sed 's#^#/#' | git sparse-checkout add --stdin)
python pipeline/grid_macro.py

# 2) web app
cd web && npm install && npm run dev      # http://localhost:5173
npm run build                             # static site in web/dist
```

> If you ran the GRID step, delete `web/dist/local` before publishing a build. `.vercelignore` already excludes `web/public/local`.

## How it works

- **Scouting** (`web/src/analytics.ts`) is computed in the browser from the raw game list, so every filter (opponent, window) recomputes all tables and insights live.
- **Fearless shift.** For every pick, the pipeline knows how many pro games that player had on that champion *before* the game. Comparing Game 1 with Game 3+ shows how quickly a roster runs out of comfort.
- **Fearless engine** (`web/src/draft.ts`): the official order is B-ban 1, R-ban 1, B2, R2, B3, R3, then picks B1, R1-R2, B2-B3, R3, then bans R4, B4, R5, B5, then picks R4, B4-B5, R5. Champions picked in earlier games are locked for both teams. Bans do not carry over.
- **Win model** (`pipeline/build_dataset.py`): a logistic regression on three pre-game features computed online in date order, so it never sees future information:
  - team Elo difference;
  - champion strength (time-decayed, empirical-Bayes shrunk win-rate logits);
  - player comfort (log of prior pro games on the champion).

  On the 547 held-out games after 1 July 2026 it scores **AUC 0.671 / log loss 0.642**, against AUC 0.668 / 0.645 for team Elo alone and 0.692 log loss for the blue-side base rate. Draft outcomes are noisy, so the model is used to *compare options*, and the app says so.
- **Recommendations**:
  - bans rank champions by how likely the opponent is to pick them, from team pick rate × player share × open roles;
  - picks rank by the change in predicted win chance plus a Fearless denial bonus that is larger early in a long series;
  - the opponent's expected ban targets the champions our team is most likely to pick.

## JetBrains tools

- **PyCharm 2026.3.1** for the whole Python data pipeline:
  - the project interpreter (venv SDK);
  - the inspection profile `.idea/inspectionProfiles/Project_Default.xml`, run repeatedly with PyCharm's inspector until the pipeline was clean;
  - five run configurations in `.idea/runConfigurations/`: fetch, build, GRID layer, tests, web dev server.

  PyCharm inspections caught a real crash: a loop variable shadowed the helper `champ()` in `build_dataset.py`, which raised `TypeError` and left the app on a stale dataset. The story is in [AI_SHOWCASE.md](AI_SHOWCASE.md).

## Repository layout

```
pipeline/   fetch_leaguepedia.py · build_dataset.py · grid_macro.py (local GRID layer)
tests/      unit tests for cleaning, leakage-free features, Elo and shrinkage
web/        Vite + React + TypeScript app (src/analytics.ts, draft.ts, plan.ts, views/*)
data/       model_report.json (held-out metrics); raw API cache is ignored
docs/       METHODOLOGY.md, DEVPOST_SUBMISSION.md
.idea/      PyCharm project: SDK, inspection profile, run configurations
```

## Licence and legal

Code: MIT (see LICENSE). Data snapshot: CC BY-SA 3.0 (Leaguepedia). GRID data is never included.

Attrition isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc. Not affiliated with or endorsed by Cloud9 or GRID.
