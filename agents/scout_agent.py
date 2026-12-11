import json
import os

import openai

MODEL_URL = os.getenv("CANYONOS_MODEL_URL", "https://app.canyonos.ai/gateway/v1")
MODEL_ID = os.getenv("CANYONOS_MODEL_ID", "deepseek-ai/DeepSeek-V4.1-Flash")


class ScoutAgent:
    def write(self, analysis: dict) -> str:
        if not os.getenv("CANYONOS_MODEL_KEY"):
            print("ScoutAgent: CANYONOS_MODEL_KEY is not set; using templated overview.")
            return _templated(analysis)
        client = openai.OpenAI(
            api_key=os.environ["CANYONOS_MODEL_KEY"],
            base_url=MODEL_URL,
        )
        try:
            response = client.chat.completions.create(
                model=MODEL_ID,
                messages=[
                    {
                        "role": "user",
                        "content": "Scouting data for the player's next game:\n"
                        + json.dumps(analysis, indent=1, default=str),
                    }
                ],
            )
        except openai.OpenAIError as error:
            print(f"ScoutAgent: model call failed ({error}); using templated overview.")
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
