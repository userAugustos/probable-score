import re
import time
import unicodedata
from datetime import date

NAME_SUFFIXES = {"jr", "sr", "ii", "iii", "iv", "v"}


def season_for(day: date) -> str:
    start_year = day.year if day.month >= 10 else day.year - 1
    return f"{start_year}-{(start_year + 1) % 100:02d}"


def previous_season(season: str) -> str:
    start_year = int(season[:4]) - 1
    return f"{start_year}-{(start_year + 1) % 100:02d}"


def normalize_name(name: str) -> str:
    ascii_name = (
        unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    )
    words = re.sub(r"[^a-z ]", "", ascii_name.lower()).split()
    return " ".join(word for word in words if word not in NAME_SUFFIXES)


def with_retries(fetch, attempts: int = 3, backoff_seconds: float = 2.0):
    for attempt in range(1, attempts + 1):
        try:
            return fetch()
        except Exception:
            if attempt == attempts:
                raise
            time.sleep(backoff_seconds * attempt)
