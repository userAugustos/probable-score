from datetime import date

from agents.analysis_agent import AnalysisAgent
from agents.defense_agent import DefenseAgent
from agents.injury_agent import InjuryAgent
from agents.nba_common import previous_season, season_for
from agents.player_agent import PlayerAgent
from agents.schedule_agent import ScheduleAgent
from agents.scout_agent import ScoutAgent


class Workflow:
    def main(self, query: str = "Nikola Jokic") -> dict:
        season = season_for(date.today())
        last_season = previous_season(season)
        players = PlayerAgent()
        schedule = ScheduleAgent()

        player = players.profile(name=query)
        player_id = player["player_id"]
        team_id = player["team_id"]

        games = players.game_log(player_id=player_id, season=season)
        previous_games = players.game_log(player_id=player_id, season=last_season)
        team_games = schedule.team_games(team_id=team_id, season=season)
        ratings = DefenseAgent().team_ratings(season=season)
        next_game = schedule.next_game(team_id=team_id, season=season)

        injuries = InjuryAgent().report(
            team_nicknames=[player["team_nickname"], next_game["opponent_nickname"]]
        )

        analysis = AnalysisAgent().project(
            player=player,
            games=games,
            previous_games=previous_games,
            team_games=team_games,
            next_game=next_game,
            ratings=ratings,
            injuries=injuries,
        )
        overview = ScoutAgent().write(analysis=analysis)
        return {"overview": overview, "analysis": analysis}
