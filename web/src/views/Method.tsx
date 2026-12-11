import type { Dataset } from "../data";
import { Card } from "../ui";

export function Method({ ds }: { ds: Dataset }) {
  const r = ds.modelReport;
  const f = r.test.full_model, e = r.test.elo_only, b = r.test.blue_side_rate_baseline;
  return (
    <div className="grid">
      <Card title="How Attrition works" kicker="Methodology" className="span2">
        <ol className="method">
          <li><b>Data.</b> {ds.meta.allGames} professional games (LCK, LEC, LCS, LTA North, First Stand, MSI and Worlds; 2025–2026) with full pick/ban order, roles, players and end-of-game objectives, from Leaguepedia's public Cargo tables (CC BY-SA 3.0). {ds.meta.scoutGames} games of North American teams (domestic and international) are used for scouting. Latest game: {ds.meta.lastGame} UTC.</li>
          <li><b>Scouting.</b> Every table and insight is computed live in the browser from the raw games, so changing the opponent or window recomputes everything and each claim carries its sample size.</li>
          <li><b>Fearless shift.</b> For every pick we know how many pro games that player had on that champion <i>before</i> the game. Comparing Game 1 with Game 3+ shows how fast a roster runs out of comfort.</li>
          <li><b>Fearless engine.</b> The planner follows the 20-step tournament draft order and locks every champion picked earlier in the series for both teams (bans do not carry over).</li>
          <li><b>Win model.</b> A logistic regression on three pre-game features computed online in date order (no future information): team Elo difference, champion strength (time-decayed, shrunk win-rate logits) and player comfort (log of prior pro games on the champion). Trained on {r.train_games} games before {r.split_date}, tested on the {r.test_games} games after.</li>
        </ol>
        <table className="tbl compact metrics">
          <thead><tr><th>Held-out test ({r.test_games} games)</th><th>AUC</th><th>Log loss</th><th>Brier</th><th>Accuracy</th></tr></thead>
          <tbody>
            <tr><td>Attrition draft model</td><td>{f.auc.toFixed(3)}</td><td>{f.log_loss.toFixed(3)}</td><td>{f.brier.toFixed(3)}</td><td>{((f.accuracy ?? 0) * 100).toFixed(1)}%</td></tr>
            <tr><td>Team Elo only</td><td>{e.auc.toFixed(3)}</td><td>{e.log_loss.toFixed(3)}</td><td>{e.brier.toFixed(3)}</td><td>{((e.accuracy ?? 0) * 100).toFixed(1)}%</td></tr>
            <tr><td>Blue-side base rate</td><td>0.500</td><td>{b.log_loss.toFixed(3)}</td><td>{b.brier.toFixed(3)}</td><td>–</td></tr>
          </tbody>
        </table>
        <p className="muted small">Draft predictions in pro play are noisy by nature; the model is a guide to compare options, not a verdict. Recommendations always show the evidence behind them.</p>
      </Card>
      <Card title="Data, licences and credits" kicker="Legal">
        <ul className="notes">
          <li>Match data: Leaguepedia (lol.fandom.com), CC BY-SA 3.0. Snapshot generated {ds.meta.generatedAt}.</li>
          <li>Champion images: Riot Games Data Dragon {ds.meta.ddragon}, used under Riot's "Legal Jibber Jabber" policy.</li>
          <li>Optional: GRID official esports data can be loaded locally with <code>pipeline/grid_macro.py</code>; it is never bundled or redistributed.</li>
          <li>Attrition isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.</li>
        </ul>
      </Card>
    </div>
  );
}
