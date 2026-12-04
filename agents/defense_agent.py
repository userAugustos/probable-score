from agents import espn

FREE_THROW_POSSESSION = 0.44
ESTIMATE_NOTE = (
    "Estimated from ESPN per-game averages: possessions per game = FGA + 0.44 x FTA "
    "- offensive rebounds + turnovers, used as pace; ratings are points scored or "
    "allowed per 100 of those possessions."
)


class DefenseAgent:
    def team_ratings(self, season: str) -> dict:
        year = espn.season_year(season)
        points = self._points_per_game(year)
        teams = espn.teams()
        stats = espn.get_many(
            [f"{espn.SITE}/teams/{team['id']}/statistics" for team in teams], season=year
        )
        ratings = {
            team["abbreviation"]: self._rating(team, _averages(team_stats), points[team["id"]])
            for team, team_stats in zip(teams, stats)
            if team["id"] in points
        }
        for rank, abbr in enumerate(
            sorted(ratings, key=lambda abbr: ratings[abbr]["def_rating"]), start=1
        ):
            ratings[abbr]["def_rank"] = rank
        return {
            "season": season,
            "estimate": ESTIMATE_NOTE,
            "league": {
                "def_rating": _mean([r["def_rating"] for r in ratings.values()]),
                "pace": _mean([r["pace"] for r in ratings.values()]),
            },
            "teams": ratings,
        }

    def _points_per_game(self, year: int) -> dict:
        standings = espn.get(espn.STANDINGS, season=year)
        return {
            entry["team"]["id"]: {stat["name"]: stat.get("value") for stat in entry["stats"]}
            for conference in standings["children"]
            for entry in conference["standings"]["entries"]
        }

    def _rating(self, team: dict, averages: dict, standing: dict) -> dict:
        pace = (
            averages["avgFieldGoalsAttempted"]
            + FREE_THROW_POSSESSION * averages["avgFreeThrowsAttempted"]
            - averages["avgOffensiveRebounds"]
            + averages["avgTurnovers"]
        )
        def_rating = standing["avgPointsAgainst"] / pace * 100
        off_rating = standing["avgPointsFor"] / pace * 100
        return {
            "name": team["displayName"],
            "games": int(averages["gamesPlayed"]),
            "def_rating": round(def_rating, 1),
            "off_rating": round(off_rating, 1),
            "net_rating": round(off_rating - def_rating, 1),
            "pace": round(pace, 1),
        }


def _averages(team_stats: dict) -> dict:
    return {
        stat["name"]: stat["value"]
        for category in team_stats["results"]["stats"]["categories"]
        for stat in category["stats"]
    }


def _mean(values: list) -> float:
    return round(sum(values) / len(values), 2) if values else 0.0
