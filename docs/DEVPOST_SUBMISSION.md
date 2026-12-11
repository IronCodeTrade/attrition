# Devpost submission: exact field texts

Hackathon: Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026 (cloud9.devpost.com)
Deadline: 12 Jan 2027, 11:00 PST (20:00 Polish time, CET)
Entrant: Krzysztof Michalak (solo)

Only the YouTube link is still open (upload needs a browser).

---

## Project name
Attrition

## Elevator pitch / tagline (max 200 characters)
Fearless series prep for LoL coaches: scout opponents, track shrinking champion pools and plan all five drafts, with a live win model and evidence behind every insight.

## Category / track
Category 2 (LoL): Macro Scouting & Draft Management System

## Built with (tags)
python, pandas, scikit-learn, numpy, react, typescript, vite, playwright, pycharm, jetbrains, leaguepedia, grid, data-dragon, vercel

## Try it out (links)
- Live demo: https://attrition-fearless.vercel.app
- Source code: https://github.com/IronCodeTrade/attrition

## Video demo link
[FILL: YouTube URL, Public, final.mp4 2:34 with English subtitles from final.srt]

## Image gallery
docs/screenshots/scout.png, pools.png, planner.png, prep.png, method.png (1600x1000, no GRID data)

## About the project (Markdown)

### Inspiration
Fearless Draft changed series prep. Every champion picked in a game is gone for both teams for the rest of the series, so a coach no longer prepares one draft but five, while both champion pools shrink. Most staffs still do this in spreadsheets and VOD notes. We wanted one tool that answers the questions a coach actually asks the night before a Bo5: what does this team always do, which player breaks when he is off his comfort picks, and what do we ban or take in each game so that they run out of answers first?

### What it does
Attrition has five screens:

- **Scouting report**: which pick/ban tendencies repeat for the opponent (presence, phase-1 bans, first-rotation picks, win rate, who plays it), how their draft shifts from Game 1 to Game 3+ of a Fearless series, and their objective control against the league average. Every insight shows its evidence, for example "49/96 games".
- **Player pools**: each player's pool with "Fearless depth" (champions played at least twice), comfort share and an automatic *pressure point*, the player whose win rate falls most when he is off his top-3 champions.
- **Fearless draft board**: a Bo3/Bo5 board that follows the official 20-step tournament draft order and locks earlier picks for both teams. It shows a live predicted win chance with a breakdown (team strength, champions, player comfort), ban and pick recommendations with reasons, the expected opponent action, pool pressure, and a replay of real series.
- **Series plan & export**: a ban and deny ladder across all five games (what to ban, and what to take so the opponent loses it for the series), exported as PDF, Markdown, CSV or text for Discord/Notion.
- **GRID macro (local)**: with the official GRID hackathon feed, jungle openings (first Rift Scuttler by side), first dragon/void grub/herald/blood/tower rates and timings, and an early kill map per team.

### How we built it
- **Data**: 2,650 pro games (2025–2026: LCK, LEC, LCS, LTA, First Stand, MSI, Worlds) from the Leaguepedia Cargo API (CC BY-SA 3.0), cached and merged by a Python pipeline. Champion art comes from Riot Data Dragon. The official GRID feed from the hackathon starter repo adds macro events. Under its licence it stays local and is never committed or deployed.
- **Model**: a logistic regression on leakage-free features computed online, in game order: Elo team strength, champion strength and player comfort. It was trained on games before 1 July 2026 and tested on the 547 games after that date.
- **App**: React 19 + TypeScript + Vite, fully static, no login, no backend.
- **JetBrains**: the whole pipeline was developed in PyCharm 2026.3, with shared run configurations (fetch, build, GRID macro, tests, web dev) and an inspection profile committed in .idea/. PyCharm's inspections found a real bug: a loop variable shadowed the champ() helper and crashed the build, which had been silently leaving the app on a stale dataset. We then took inspections from 205 warnings to zero. AI assistance helped with drafting code and docs; the write-up is in AI_SHOWCASE.md.

### Challenges we ran into
- Leaguepedia rate limits. We solved them with per-tournament caching so that a rebuild never re-downloads data.
- Encoding Fearless correctly: locks apply to picks only (bans do not carry over), across all earlier games, for both teams, on the official 20-step order.
- Making the win model honest. Features are computed only from games before the one being predicted, and the test set is strictly later in time.
- Respecting data licences: GRID data must not be redistributed, so the public demo and repository ship only Leaguepedia data, and the GRID layer is generated locally for judging.

### Accomplishments that we're proud of
- A draft board that coaches can use live during a series, not just a stats page.
- Every recommendation is explained ("Threat to C9: 15% likely Jarvan IV pick") and every tendency shows its sample size.
- A held-out win model: AUC 0.671, log loss 0.642 and Brier 0.226 on 547 later games, against log loss 0.692 for the blue-side base rate. We report that Elo alone is almost as strong (AUC 0.668), instead of overselling the draft features.

### What we learned
Draft data on its own predicts results only weakly. Team strength dominates, so the value of draft tooling lies in preparation and denial, not in "draft wins games" claims. Fearless also rewards pool depth far more than peak comfort, and the pressure-point metric makes that visible.

### What's next for Attrition
Live GRID series state during a match day, scrim data import, per-patch champion strength, and shared prep boards for the coaching staff.

## JetBrains / AI tools used (if asked as a separate field)
PyCharm 2026.3 (Community/free): project with shared run configurations, a committed inspection profile and headless code inspection (inspect.sh) on the Python pipeline, plus the unit-test runner. The inspections caught a variable-shadowing bug that crashed dataset builds. See AI_SHOWCASE.md in the repository.

## Bonus / AI showcase link (if a field exists)
https://github.com/IronCodeTrade/attrition/blob/main/AI_SHOWCASE.md

## Data sources & licences (if asked)
Leaguepedia (CC BY-SA 3.0), with attribution in the app. GRID official hackathon data, used locally under the hackathon licence and not redistributed. Riot Data Dragon images under Riot's Legal Jibber Jabber policy. Attrition isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties.

## Testing instructions for judges
1. Open the live demo (no login). Pick "Our team" Cloud9 and "Opponent" Team Liquid.
2. Fearless draft board: choose "Replay real series" to see Fearless locks and the live win chance, or draft manually with recommendations.
3. Series plan & export: download the five-game ban/deny ladder.
4. Optional, for the GRID layer: clone the repository next to the official stl-hackathon-2026-grid-starter, then run "3 GRID macro" in PyCharm (or python pipeline/grid_macro.py) and npm run dev in web/.
