export type StatLine = {
  games: number;
  pts?: number;
  reb?: number;
  ast?: number;
  fg3m?: number;
  stl?: number;
  blk?: number;
  tov?: number;
  minutes?: number;
  fg_pct?: number | null;
  ts_pct?: number | null;
};

export type Player = {
  player_id: number;
  name: string;
  position: string;
  height: string;
  team_id: number;
  team_abbr: string;
  team_name: string;
  team_nickname: string;
  searched_as?: string;
  name_match?: 'exact' | 'partial' | 'closest';
};

export type NextGame = {
  game_id: string;
  date: string;
  tipoff_utc: string;
  label: string;
  arena: string;
  home: boolean;
  in_progress: boolean;
  opponent_team_id: number;
  opponent_abbr: string;
  opponent_name: string;
  opponent_nickname: string;
  opponent_record: string;
};

export type Injury = {
  player: string;
  status: string;
  injury: string;
  return_date: string | null;
  comment: string;
  updated: string | null;
};

export type InjuryStatus = { listed: false; status: string } | ({ listed: true } & Injury);

export type Availability = {
  team_games: number;
  games_played: number;
  games_missed: number;
  missed_dates: string[];
  current_absence_games: number;
  last_absence_games: number;
  games_since_return: number;
  returning_from_absence: boolean;
  avg_minutes_since_return?: number | null;
  avg_minutes_before_absence?: number | null;
};

export type Schedule = {
  rest_days: number | null;
  back_to_back: boolean;
  team_games_last_7_days: number;
  player_games_last_7_days: number;
  minutes_last_3: number | null;
};

export type VsGame = {
  date: string;
  home: boolean;
  minutes: number;
  pts: number;
  reb: number;
  ast: number;
  won: boolean;
};

export type Splits = {
  venue: 'home' | 'away';
  at_venue: StatLine;
  vs_top_10_defense: StatLine;
  vs_middle_defense: StatLine;
  vs_bottom_10_defense: StatLine;
  vs_opponent_this_season: StatLine;
  vs_opponent_last_season: StatLine;
  vs_opponent_games: VsGame[];
};

export type TeamRating = {
  name: string;
  games: number;
  def_rating: number;
  def_rank: number;
  off_rating: number;
  net_rating: number;
  pace: number;
};

export type Opponent = {
  team: string;
  record: string;
  defense: TeamRating | null;
  own_team: TeamRating | null;
  league: { def_rating: number; pace: number };
  ratings_estimate: string;
  opponent_injuries: Injury[];
  teammates_injured: Injury[];
};

export type ProjectedStat = { expected: number; low: number; high: number; baseline: number };

export type Projection =
  | { expected_to_play: false; reason: string }
  | { expected_to_play: true; reason: string; stats?: undefined }
  | {
      expected_to_play: true;
      game_status_risk: boolean;
      stats: {
        pts: ProjectedStat;
        reb: ProjectedStat;
        ast: ProjectedStat;
        fg3m: ProjectedStat;
        minutes: { expected: number };
      };
      factors: { defense: number; pace: number; rest: number; minutes: number };
      confidence: 'low' | 'medium' | 'high';
    };

export type Analysis = {
  player: Player;
  next_game: NextGame;
  injury_status: InjuryStatus;
  availability: Availability;
  schedule: Schedule;
  averages: { season: StatLine; last_10: StatLine; last_5: StatLine; previous_season: StatLine };
  splits: Splits;
  opponent: Opponent;
  projection: Projection;
};

export type Outlook = { overview: string; analysis: Analysis };
