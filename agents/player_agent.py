from difflib import SequenceMatcher

from agents import espn
from agents.nba_common import normalize_name

FUZZY_CUTOFF = 0.8
FUZZY_MARGIN = 0.05
REGULAR_SEASON = "Regular Season"


class PlayerAgent:
    def profile(self, name: str) -> dict:
        player = self._resolve(name)
        team = player["team"]
        return {
            "player_id": int(player["id"]),
            "name": player["displayName"],
            "searched_as": name,
            "name_match": player["match"],
            "position": (player.get("position") or {}).get("displayName", ""),
            "height": player.get("displayHeight", ""),
            "team_id": int(team["id"]),
            "team_abbr": team["abbreviation"],
            "team_name": team["displayName"],
            "team_nickname": team["name"],
        }

    def game_log(self, player_id: int, season: str) -> list:
        log = espn.get(
            f"{espn.SITE_WEB}/athletes/{player_id}/gamelog", season=espn.season_year(season)
        )
        columns = {name: index for index, name in enumerate(log.get("names", []))}
        rows = [
            row
            for season_type in log.get("seasonTypes", [])
            if season_type["displayName"].endswith(REGULAR_SEASON)
            for category in season_type["categories"]
            for row in category.get("events", [])
        ]
        games = [self._game(log["events"][row["eventId"]], row["stats"], columns) for row in rows]
        return sorted(games, key=lambda game: game["date"])

    def _resolve(self, name: str) -> dict:
        wanted = normalize_name(name)
        if not wanted:
            raise ValueError("Send a player name, such as 'Nikola Jokic'.")
        candidates = self._active_players()
        exact = [p for p in candidates if normalize_name(p["displayName"]) == wanted]
        if exact:
            return {**exact[0], "match": "exact"}
        partial = [p for p in candidates if wanted in normalize_name(p["displayName"])]
        if len(partial) == 1:
            return {**partial[0], "match": "partial"}
        if len(partial) > 1:
            options = ", ".join(p["displayName"] for p in partial[:5])
            raise ValueError(f"{name!r} matches several players: {options}.")
        return self._closest(name, wanted, candidates)

    def _active_players(self) -> list:
        teams = espn.teams()
        rosters = espn.get_many([f"{espn.SITE}/teams/{team['id']}/roster" for team in teams])
        return [
            {**athlete, "team": team}
            for team, roster in zip(teams, rosters)
            for athlete in roster.get("athletes", [])
        ]

    def _closest(self, name: str, wanted: str, candidates: list) -> dict:
        scored = sorted(
            (
                (self._similarity(wanted, normalize_name(p["displayName"])), p)
                for p in candidates
            ),
            key=lambda pair: pair[0],
            reverse=True,
        )
        best_score, best = scored[0]
        if best_score < FUZZY_CUTOFF:
            raise ValueError(f"No active NBA player matches {name!r}.")
        runner_up_score, runner_up = scored[1]
        if best_score - runner_up_score < FUZZY_MARGIN:
            raise ValueError(
                f"{name!r} is close to several players: "
                f"{best['displayName']}, {runner_up['displayName']}."
            )
        return {**best, "match": "closest", "similarity": round(best_score, 2)}

    def _similarity(self, wanted: str, full_name: str) -> float:
        whole = SequenceMatcher(None, wanted, full_name).ratio()
        if " " in wanted:
            return whole
        last_name = full_name.split()[-1] if full_name else ""
        return max(whole, SequenceMatcher(None, wanted, last_name).ratio())

    def _game(self, event: dict, stats: list, columns: dict) -> dict:
        def number(column: str) -> int:
            return int(float(stats[columns[column]] or 0))

        def made_attempted(column: str) -> tuple[int, int]:
            made, attempted = stats[columns[column]].split("-")
            return int(made), int(attempted)

        fgm, fga = made_attempted("fieldGoalsMade-fieldGoalsAttempted")
        fg3m, _ = made_attempted("threePointFieldGoalsMade-threePointFieldGoalsAttempted")
        ftm, fta = made_attempted("freeThrowsMade-freeThrowsAttempted")
        return {
            "game_id": event["id"],
            "date": espn.game_day(event["gameDate"]),
            "opponent_abbr": event["opponent"]["abbreviation"],
            "home": event["atVs"] == "vs",
            "won": event["gameResult"] == "W",
            "minutes": number("minutes"),
            "pts": number("points"),
            "reb": number("totalRebounds"),
            "ast": number("assists"),
            "fg3m": fg3m,
            "stl": number("steals"),
            "blk": number("blocks"),
            "tov": number("turnovers"),
            "fgm": fgm,
            "fga": fga,
            "ftm": ftm,
            "fta": fta,
        }
