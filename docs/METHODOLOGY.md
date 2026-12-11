# Methodology

**Problem.** Since the LCS and other leagues adopted Fearless Draft, a champion picked in one game of a series is unavailable to both teams for the rest of that series. Preparation therefore has to cover five drafts at once, against shrinking pools. Today it lives in spreadsheets that are slow to update and carry no evidence.

**Approach.**

1. **Legal, complete data.** We pull every pro game of 2025–2026 (2,650 games: LCK, LEC, LCS, LTA, First Stand, MSI, Worlds) from Leaguepedia's public Cargo API (CC BY-SA 3.0). This gives the full ordered pick/ban sequence, roles, players and end-of-game objectives. Official GRID data from the hackathon repository is added as an optional *local* layer: jungle openings, first-objective timings and an early-game kill map. It is never redistributed.
2. **Answer the coaches' questions directly.**
   - *"What pick/ban tendencies repeat most often?"* We rank champions by presence (picks + bans per game), with phase-1 bans, first-rotation picks, win rate, "banned against them" and who plays each one, and each figure carries its sample size.
   - *"How does the draft shift in Game 3, 4 or 5?"* For every pick we know the player's number of prior pro games on that champion. We compare comfort picks (3+ prior games), first-ever picks and average experience across Game 1, Game 2 and Game 3+, plus the top bans and picks of each.
3. **A Fearless-native draft board.** It follows the official 20-step order. Champions picked in earlier games are locked for both teams, bans reset each game, and real series can be replayed from the data. Pool pressure shows how much of each player's comfort pool (champions with 3+ pro games) is still available.
4. **Live win chance and recommendations.** A logistic regression on three leakage-free features: team Elo difference, champion strength (time-decayed, shrunk win-rate logits), and player comfort. It was trained on 1,953 games before 1 July 2026 and tested on the 547 games after: AUC 0.671, log loss 0.642, Brier 0.226, compared with 0.668 / 0.645 / 0.228 for Elo alone. Recommendations combine this model with opponent pick likelihood and a Fearless *denial* value: taking a champion the opponent relies on removes it for the rest of the series. That value is weighted more heavily early in long series.
5. **From analysis to the room.** The series plan turns all of this into a per-game ban/deny ladder. It exports to PDF, Markdown or CSV, or copies to Discord/Notion.

**Why it helps Cloud9.** A coach can pick an opponent and immediately see the patterns, the evidence behind them, and a five-game plan. The same plan can then be pressure-tested on the draft board during scrims.

**Limits.** Draft-only win prediction in pro play is inherently noisy, so we show the model's held-out accuracy in the app and use it to compare options, not as a verdict. Leaguepedia has no in-game timelines. Timing and pathing insights therefore come only from the optional GRID layer.
