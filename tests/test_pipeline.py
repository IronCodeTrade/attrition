"""Unit tests for the data pipeline (run in PyCharm via the "4. Pipeline tests" run configuration)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

import build_dataset as bd  # noqa: E402


def game(gid, date, blue, red, win, bp, rp, players=None):
    return {
        "id": gid, "date": date, "blue": blue, "red": red, "win": win, "bp": bp, "rp": rp,
        "players": players or {"blue": [{} for _ in range(5)], "red": [{} for _ in range(5)]},
    }


class CleaningTests(unittest.TestCase):
    def test_team_disambiguation_suffix_removed(self):
        self.assertEqual(bd.clean_team("LYON (2024 American Team)"), "LYON")
        self.assertEqual(bd.clean_team("Cloud9"), "Cloud9")

    def test_skipped_ban_is_empty(self):
        self.assertEqual(bd.champ("None"), "")
        self.assertEqual(bd.champ(" Azir "), "Azir")

    def test_short_codes(self):
        self.assertEqual(bd.short("Cloud9"), "C9")
        self.assertEqual(bd.short("Team Liquid"), "TL")


class OnlineFeatureTests(unittest.TestCase):
    def test_features_use_only_past_games(self):
        st = bd.Online()
        g1 = game("g1", "2026-01-01 10:00", "A", "B", 0, ["Azir"] * 5, ["Jinx"] * 5)
        f_before = st.features(g1)
        self.assertEqual(f_before, [0.0, 0.0, 0.0])  # nothing known yet: no leakage of g1's own result
        st.update(g1)
        g2 = game("g2", "2026-01-02 10:00", "A", "B", 0, ["Azir"] * 5, ["Jinx"] * 5)
        elo, champ, _ = st.features(g2)
        self.assertGreater(elo, 0)    # A won the previous game
        self.assertGreater(champ, 0)  # Azir won, Jinx lost

    def test_elo_is_zero_sum(self):
        st = bd.Online()
        st.update(game("g1", "2026-01-01 10:00", "A", "B", 1, ["X"] * 5, ["Y"] * 5))
        self.assertAlmostEqual(st.elo["A"] + st.elo["B"], 3000.0)

    def test_champion_strength_is_shrunk(self):
        st = bd.Online()
        st.update(game("g1", "2026-01-01 10:00", "A", "B", 0, ["Azir", "a", "b", "c", "d"], ["e", "f", "g", "h", "i"]))
        s = st.champ_strength("Azir", bd.days("2026-01-01 10:00"))
        self.assertGreater(s, 0)
        self.assertLess(s, 0.1)  # one win must not look like a 100% champion


if __name__ == "__main__":
    unittest.main()
