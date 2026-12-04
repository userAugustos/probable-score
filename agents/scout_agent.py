import json
import os

import openai

MODEL = os.getenv("OPENAI_MODEL", "gpt-4.1-mini")


class ScoutAgent:
    def write(self, analysis: dict) -> str:
        if not os.getenv("OPENAI_API_KEY"):
            print("ScoutAgent: OPENAI_API_KEY is not set; using templated overview.")
            return _templated(analysis)
        client = openai.OpenAI(
            api_key=os.environ["OPENAI_API_KEY"],
            base_url=os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1"),
        )
        try:
            response = client.chat.completions.create(
                model=MODEL,
                messages=[
                    {
                        "role": "user",
                        "content": "Scouting data for the player's next game:\n"
                        + json.dumps(analysis, indent=1, default=str),
                    }
                ],
            )
        except openai.OpenAIError as error:
            print(f"ScoutAgent: OpenAI call failed ({error}); using templated overview.")
            return _templated(analysis)
        return response.choices[0].message.content or _templated(analysis)


def _templated(analysis: dict) -> str:
    player = analysis["player"]["name"]
    game = analysis["next_game"]
    where = "vs" if game["home"] else "at"
    projection = analysis["projection"]
    header = f"{player} {where} {game['opponent_name']} on {game['date']}."
    if not projection.get("expected_to_play"):
        return f"{header} {projection.get('reason', '')}".strip()
    stats = projection.get("stats")
    if not stats:
        return f"{header} {projection.get('reason', '')}".strip()
    line = ", ".join(
        f"{stats[s]['expected']} {s.upper()} ({stats[s]['low']}-{stats[s]['high']})"
        for s in ("pts", "reb", "ast")
    )
    return f"{header} Projection: {line}. Confidence: {projection['confidence']}."
