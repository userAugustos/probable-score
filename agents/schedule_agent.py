from datetime import datetime, timedelta, timezone

from agents import espn

SCHEDULED = "pre"
LIVE = "in"
TIPOFF_GRACE = timedelta(hours=4)


class ScheduleAgent:
    def next_game(self, team_id: int, season: str) -> dict:
        cutoff = datetime.now(timezone.utc) - TIPOFF_GRACE
        upcoming = sorted(
            (
                game
                for game in self._games(team_id, season)
                if _state(game) in (SCHEDULED, LIVE) and espn.tipoff(game["date"]) >= cutoff
            ),
            key=lambda game: espn.tipoff(game["date"]),
        )
        if not upcoming:
            raise ValueError(f"No upcoming game found for team {team_id} in {season}.")
        return self._describe(upcoming[0], team_id)

    def team_games(self, team_id: int, season: str) -> list:
        games = [
            {"game_id": game["id"], "date": espn.game_day(game["date"])}
            for game in self._games(team_id, season)
            if game["competitions"][0]["status"]["type"]["completed"]
        ]
        return sorted(games, key=lambda game: game["date"])

    def _games(self, team_id: int, season: str) -> list:
        schedule = espn.get(
            f"{espn.SITE}/teams/{team_id}/schedule", season=espn.season_year(season)
        )
        return schedule.get("events", [])

    def _describe(self, game: dict, team_id: int) -> dict:
        competition = game["competitions"][0]
        sides = {int(side["team"]["id"]): side for side in competition["competitors"]}
        opponent_id = next(side for side in sides if side != team_id)
        opponent = espn.get(f"{espn.SITE}/teams/{opponent_id}")["team"]
        record = next(iter(opponent.get("record", {}).get("items", [])), {})
        notes = competition.get("notes") or [{}]
        return {
            "game_id": game["id"],
            "date": espn.game_day(game["date"]),
            "tipoff_utc": game["date"],
            "label": notes[0].get("headline", ""),
            "arena": (competition.get("venue") or {}).get("fullName", ""),
            "home": sides[team_id]["homeAway"] == "home",
            "in_progress": _state(game) == LIVE,
            "opponent_team_id": opponent_id,
            "opponent_abbr": opponent["abbreviation"],
            "opponent_name": opponent["displayName"],
            "opponent_nickname": opponent["name"],
            "opponent_record": record.get("summary", ""),
        }


def _state(game: dict) -> str:
    return game["competitions"][0]["status"]["type"]["state"]
