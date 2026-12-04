from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from zoneinfo import ZoneInfo

import requests

from agents.nba_common import with_retries

SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba"
SITE_WEB = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba"
STANDINGS = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings"
REQUEST_TIMEOUT = 20
PARALLEL_REQUESTS = 10
LEAGUE_TIME = ZoneInfo("America/New_York")


def get(url: str, **params) -> dict:
    def fetch():
        response = requests.get(url, params=params, timeout=REQUEST_TIMEOUT)
        response.raise_for_status()
        return response.json()

    return with_retries(fetch)


def get_many(urls: list, **params) -> list:
    with ThreadPoolExecutor(max_workers=PARALLEL_REQUESTS) as pool:
        return list(pool.map(lambda url: get(url, **params), urls))


def season_year(season: str) -> int:
    return int(season[:4]) + 1


def teams() -> list:
    return [entry["team"] for entry in get(f"{SITE}/teams")["sports"][0]["leagues"][0]["teams"]]


def tipoff(text: str) -> datetime:
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def game_day(text: str) -> str:
    return tipoff(text).astimezone(LEAGUE_TIME).date().isoformat()
