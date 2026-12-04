import statistics
from datetime import date

from agents.nba_common import normalize_name

STATS = ("pts", "reb", "ast", "fg3m", "stl", "blk", "tov", "minutes")
PROJECTED = ("pts", "reb", "ast", "fg3m")
STRONG_DEFENSE_RANK = 10
WEAK_DEFENSE_RANK = 21
FULL_SAMPLE = 10
ABSENCE_STREAK = 2
RETURN_WINDOW = 4
OUT_STATUSES = {"out"}
DOUBTFUL_STATUSES = {"doubtful", "questionable", "day-to-day", "game time decision"}


class AnalysisAgent:
    def project(
        self,
        player: dict,
        games: list,
        previous_games: list,
        team_games: list,
        next_game: dict,
        ratings: dict,
        injuries: dict,
    ) -> dict:
        opponent_abbr = next_game["opponent_abbr"]
        status = self._status(player, injuries)
        availability = self._availability(games, team_games)
        schedule = self._schedule(games, team_games, next_game)
        splits = self._splits(games, previous_games, next_game, ratings)
        opponent = self._opponent(player, next_game, ratings, injuries)
        projection = self._projection(
            games, previous_games, ratings, player, opponent_abbr,
            status, availability, schedule,
        )
        return {
            "player": player,
            "next_game": next_game,
            "injury_status": status,
            "availability": availability,
            "schedule": schedule,
            "averages": {
                "season": _averages(games),
                "last_10": _averages(games[-10:]),
                "last_5": _averages(games[-5:]),
                "previous_season": _averages(previous_games),
            },
            "splits": splits,
            "opponent": opponent,
            "projection": projection,
        }

    def _status(self, player: dict, injuries: dict) -> dict:
        wanted = normalize_name(player["name"])
        entry = next(
            (
                item
                for item in injuries.get(player["team_nickname"], [])
                if normalize_name(item["player"]) == wanted
            ),
            None,
        )
        if entry is None:
            return {"listed": False, "status": "Not on injury report"}
        return {"listed": True, **entry}

    def _availability(self, games: list, team_games: list) -> dict:
        played = {game["game_id"] for game in games}
        timeline = [game["game_id"] in played for game in team_games]
        current_absence = len(timeline) - (
            max((i for i, p in enumerate(timeline) if p), default=-1) + 1
        )
        last_return = self._last_return(timeline)
        missed = [game["date"] for game in team_games if game["game_id"] not in played]
        had_absence = last_return["absence"] > 0
        return {
            "team_games": len(team_games),
            "games_played": len(games),
            "games_missed": len(missed),
            "missed_dates": missed,
            "current_absence_games": current_absence,
            "last_absence_games": last_return["absence"],
            "games_since_return": last_return["since"],
            "returning_from_absence": current_absence >= ABSENCE_STREAK
            or (
                current_absence == 0
                and last_return["absence"] >= ABSENCE_STREAK
                and last_return["since"] <= RETURN_WINDOW
            ),
            "avg_minutes_since_return": _mean(
                [g["minutes"] for g in games[len(games) - last_return["since"]:]]
            )
            if had_absence
            else None,
            "avg_minutes_before_absence": _mean(
                [g["minutes"] for g in games[: len(games) - last_return["since"]]]
            )
            if had_absence
            else None,
        }

    def _last_return(self, timeline: list) -> dict:
        index = len(timeline) - 1
        while index >= 0 and not timeline[index]:
            index -= 1
        since = 0
        while index >= 0 and timeline[index]:
            since += 1
            index -= 1
        absence = 0
        while index >= 0 and not timeline[index]:
            absence += 1
            index -= 1
        return {"absence": absence, "since": since}

    def _schedule(self, games: list, team_games: list, next_game: dict) -> dict:
        game_day = date.fromisoformat(next_game["date"])
        past = [g for g in team_games if date.fromisoformat(g["date"]) < game_day]
        last_team_game = date.fromisoformat(past[-1]["date"]) if past else None
        rest_days = (game_day - last_team_game).days - 1 if last_team_game else None
        return {
            "rest_days": rest_days,
            "back_to_back": rest_days == 0,
            "team_games_last_7_days": sum(
                1 for g in past if (game_day - date.fromisoformat(g["date"])).days <= 7
            ),
            "player_games_last_7_days": sum(
                1 for g in games if (game_day - date.fromisoformat(g["date"])).days <= 7
            ),
            "minutes_last_3": _mean([g["minutes"] for g in games[-3:]]),
        }

    def _splits(
        self, games: list, previous_games: list, next_game: dict, ratings: dict
    ) -> dict:
        ranks = {abbr: team["def_rank"] for abbr, team in ratings["teams"].items()}
        venue = [g for g in games if g["home"] == next_game["home"]]
        opponent = next_game["opponent_abbr"]
        return {
            "venue": "home" if next_game["home"] else "away",
            "at_venue": _averages(venue),
            "vs_top_10_defense": _averages(
                [g for g in games if ranks.get(g["opponent_abbr"], 99) <= STRONG_DEFENSE_RANK]
            ),
            "vs_middle_defense": _averages(
                [
                    g
                    for g in games
                    if STRONG_DEFENSE_RANK
                    < ranks.get(g["opponent_abbr"], 0)
                    < WEAK_DEFENSE_RANK
                ]
            ),
            "vs_bottom_10_defense": _averages(
                [g for g in games if ranks.get(g["opponent_abbr"], 0) >= WEAK_DEFENSE_RANK]
            ),
            "vs_opponent_this_season": _averages(
                [g for g in games if g["opponent_abbr"] == opponent]
            ),
            "vs_opponent_last_season": _averages(
                [g for g in previous_games if g["opponent_abbr"] == opponent]
            ),
            "vs_opponent_games": [
                {key: g[key] for key in ("date", "home", "minutes", "pts", "reb", "ast", "won")}
                for g in previous_games + games
                if g["opponent_abbr"] == opponent
            ],
        }

    def _opponent(
        self, player: dict, next_game: dict, ratings: dict, injuries: dict
    ) -> dict:
        teams = ratings["teams"]
        return {
            "team": next_game["opponent_name"],
            "record": next_game["opponent_record"],
            "defense": teams.get(next_game["opponent_abbr"]),
            "own_team": teams.get(player["team_abbr"]),
            "league": ratings["league"],
            "ratings_estimate": ratings["estimate"],
            "opponent_injuries": injuries.get(next_game["opponent_nickname"], []),
            "teammates_injured": [
                item
                for item in injuries.get(player["team_nickname"], [])
                if normalize_name(item["player"]) != normalize_name(player["name"])
            ],
        }

    def _projection(
        self,
        games: list,
        previous_games: list,
        ratings: dict,
        player: dict,
        opponent_abbr: str,
        status: dict,
        availability: dict,
        schedule: dict,
    ) -> dict:
        player_status = (status.get("status") or "").lower()
        if player_status in OUT_STATUSES:
            return {
                "expected_to_play": False,
                "reason": f"Listed as {status['status']}: {status.get('comment', '')}",
            }
        if not games and not previous_games:
            return {"expected_to_play": True, "reason": "No NBA games to project from."}

        league = ratings["league"]
        opponent = ratings["teams"].get(opponent_abbr) or league
        own = ratings["teams"].get(player["team_abbr"]) or league
        defense_factor = opponent["def_rating"] / league["def_rating"]
        pace_factor = ((own["pace"] + opponent["pace"]) / 2) / league["pace"]
        rest_factor = self._rest_factor(schedule)
        minutes_factor = self._minutes_factor(availability)
        factors = {
            "defense": round(defense_factor, 3),
            "pace": round(pace_factor, 3),
            "rest": rest_factor,
            "minutes": minutes_factor,
        }
        stat_factors = {
            "pts": defense_factor,
            "fg3m": defense_factor,
            "ast": 1 + (defense_factor - 1) / 2,
            "reb": 1.0,
        }
        baseline = self._baseline(games, previous_games)
        recent = (games or previous_games)[-15:]
        projection = {}
        for stat in PROJECTED:
            value = (
                baseline[stat] * stat_factors[stat] * pace_factor * rest_factor * minutes_factor
            )
            spread = statistics.pstdev([g[stat] for g in recent]) if len(recent) > 1 else 0
            projection[stat] = {
                "expected": round(value, 1),
                "low": round(max(0.0, value - spread), 1),
                "high": round(value + spread, 1),
                "baseline": round(baseline[stat], 1),
            }
        projection["minutes"] = {"expected": round(baseline["minutes"] * minutes_factor, 1)}
        return {
            "expected_to_play": True,
            "game_status_risk": player_status in DOUBTFUL_STATUSES,
            "stats": projection,
            "factors": factors,
            "confidence": self._confidence(
                games, recent, player_status, availability, projection
            ),
        }

    def _baseline(self, games: list, previous_games: list) -> dict:
        current = {
            stat: 0.45 * _avg(games, stat)
            + 0.35 * _avg(games[-10:], stat)
            + 0.20 * _avg(games[-5:], stat)
            for stat in STATS
        }
        if len(games) >= FULL_SAMPLE or not previous_games:
            return current
        weight = len(games) / FULL_SAMPLE
        return {
            stat: weight * current[stat] + (1 - weight) * _avg(previous_games, stat)
            for stat in STATS
        }

    def _rest_factor(self, schedule: dict) -> float:
        if schedule["back_to_back"]:
            return 0.96
        if schedule["rest_days"] is not None and schedule["rest_days"] >= 2:
            return 1.01
        return 1.0

    def _minutes_factor(self, availability: dict) -> float:
        before = availability["avg_minutes_before_absence"]
        since = availability["avg_minutes_since_return"]
        if availability["current_absence_games"] >= ABSENCE_STREAK:
            return 0.85
        if availability["returning_from_absence"] and before and since:
            return round(min(1.0, max(0.7, since / before)), 3)
        return 1.0

    def _confidence(
        self,
        games: list,
        recent: list,
        player_status: str,
        availability: dict,
        projection: dict,
    ) -> str:
        expected = projection["pts"]["expected"]
        spread = projection["pts"]["high"] - expected
        volatile = expected > 0 and spread / expected > 0.35
        if (
            len(games) < 5
            or player_status in DOUBTFUL_STATUSES
            or availability["returning_from_absence"]
        ):
            return "low"
        if len(games) >= 15 and not volatile:
            return "high"
        return "medium"


def _avg(games: list, stat: str) -> float:
    return sum(g[stat] for g in games) / len(games) if games else 0.0


def _mean(values: list):
    return round(sum(values) / len(values), 1) if values else None


def _averages(games: list) -> dict:
    if not games:
        return {"games": 0}
    averages = {stat: round(_avg(games, stat), 1) for stat in STATS}
    fga = sum(g["fga"] for g in games)
    fta = sum(g["fta"] for g in games)
    shots = 2 * (fga + 0.44 * fta)
    averages["fg_pct"] = round(sum(g["fgm"] for g in games) / fga, 3) if fga else None
    averages["ts_pct"] = round(sum(g["pts"] for g in games) / shots, 3) if shots else None
    return {"games": len(games), **averages}
