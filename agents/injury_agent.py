import os

import requests

ESPN_INJURIES_URL = os.getenv(
    "ESPN_INJURIES_URL",
    "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries",
)
REQUEST_TIMEOUT = 20


class InjuryAgent:
    def report(self, team_nicknames: list[str]) -> dict:
        response = requests.get(ESPN_INJURIES_URL, timeout=REQUEST_TIMEOUT)
        response.raise_for_status()
        report = {nickname: [] for nickname in team_nicknames}
        for team in response.json().get("injuries", []):
            nickname = next(
                (n for n in team_nicknames if team["displayName"].endswith(n)), None
            )
            if nickname is not None:
                report[nickname] = [self._entry(item) for item in team["injuries"]]
        return report

    def _entry(self, item: dict) -> dict:
        details = item.get("details") or {}
        injury = " ".join(
            part
            for part in (details.get("side"), details.get("type"), details.get("detail"))
            if part and part != "Not Specified"
        )
        return {
            "player": item["athlete"]["displayName"],
            "status": item.get("status", ""),
            "injury": injury,
            "return_date": details.get("returnDate"),
            "comment": item.get("shortComment", ""),
            "updated": item.get("date"),
        }
