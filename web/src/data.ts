// Data contract for web/public/data/attrition.json (built by pipeline/build_dataset.py).

export const ROLES = ["Top", "Jungle", "Mid", "Bot", "Support"] as const;
export type Role = (typeof ROLES)[number];

export interface PlayerLine { p?: string; c?: string; k?: number; d?: number; a?: number }

export interface Game {
  id: string;
  match: string;
  league: string;
  event: string;
  date: string;
  patch: string;
  n: number; // game number inside the series
  blue: string;
  red: string;
  win: 0 | 1; // 0 = blue won, 1 = red won
  bb: string[]; // blue bans in order B1..B5
  rb: string[]; // red bans in order R1..R5
  bp: string[]; // blue picks in order
  rp: string[]; // red picks in order
  roles: { blue: string[]; red: string[] };
  players: { blue: PlayerLine[]; red: PlayerLine[] }; // indexed by ROLES
  len: number | null;
  obj: Record<"gold" | "kills" | "drakes" | "barons" | "towers" | "heralds" | "grubs", [number | null, number | null]>;
}

export interface LiveModel {
  intercept: number;
  coef: { elo: number; champ: number; comfort: number };
  champStrength: Record<string, number>;
  elo: Record<string, number>;
  playerChamp: Record<string, number>;
}

export interface ModelMetrics { auc: number; log_loss: number; brier: number; accuracy?: number }

export interface Dataset {
  meta: {
    generatedAt: string;
    source: string;
    ddragon: string;
    champIds: Record<string, string>;
    allGames: number;
    scoutGames: number;
    lastGame: string;
  };
  teams: { name: string; short: string }[];
  games: Game[];
  metaTable: { games: number; champs: Record<string, { pick: number; ban: number; pres: number; wr: number | null }> };
  model: LiveModel;
  modelReport: {
    train_games: number;
    test_games: number;
    split_date: string;
    coef: number[];
    intercept: number;
    test: { full_model: ModelMetrics; elo_only: ModelMetrics; blue_side_rate_baseline: { log_loss: number; brier: number } };
  };
}

export async function loadDataset(): Promise<Dataset> {
  const res = await fetch(import.meta.env.BASE_URL + "data/attrition.json");
  if (!res.ok) throw new Error("Could not load dataset: HTTP " + res.status);
  return (await res.json()) as Dataset;
}

export function champIcon(ds: Dataset, name: string): string | null {
  const id = ds.meta.champIds[name];
  return id ? "https://ddragon.leagueoflegends.com/cdn/" + ds.meta.ddragon + "/img/champion/" + id + ".png" : null;
}
