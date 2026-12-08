import os
import sys
import time
from typing import Literal, Optional

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, Field

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

API_KEY = os.getenv("GEMINI_API_KEY")
MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
MAX_ATTEMPTS = 3
WAIT_SECONDS = 5


class UserIntent(BaseModel):
    """What the user wants, extracted from a free-text request."""

    intent: Literal["plan_achat", "analyse_stock", "comparer_fournisseurs", "autre"]
    horizon_jours: int = Field(description="Time horizon in days")
    categories: list[str] = Field(description="Product categories mentioned; empty if none")
    budget_max: Optional[float] = Field(description="Maximum budget; null if not mentioned")
    langue: Literal["fr", "darija", "ar", "en"]


SYSTEM_PROMPT = """You extract purchasing/stock intents for OrkestrIA.
- intent: plan_achat (plan purchases), analyse_stock (analyse inventory),
  comparer_fournisseurs (compare suppliers), autre (anything else).
- horizon_jours: convert to days (1 week = 7, 1 month = 30). If none given, use 30.
- categories: product categories, ALWAYS translated into lowercase French
  whatever the input language (e.g. l7lib -> lait, مواد التنظيف -> produits d'entretien).
  [] if none.
- budget_max: number only (no currency), null if not mentioned.
- langue: language of the request. Moroccan Arabic written in Latin letters
  or in Arabic script with Darija words = darija; Modern Standard Arabic = ar."""

_client = None


def _get_client() -> genai.Client:
    global _client
    if _client is None:
        if not API_KEY:
            sys.exit("GEMINI_API_KEY is missing: add it to ai/.env")
        _client = genai.Client(api_key=API_KEY)
    return _client


def parse_intent(text: str) -> UserIntent:
    config = types.GenerateContentConfig(
        system_instruction=SYSTEM_PROMPT,
        response_mime_type="application/json",
        response_schema=UserIntent,
    )
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            response = _get_client().models.generate_content(
                model=MODEL, contents=text, config=config
            )
            return UserIntent.model_validate_json(response.text)
        except errors.ServerError as e:
            if e.code != 503 or attempt == MAX_ATTEMPTS:
                raise
            print(f"503 (model busy), attempt {attempt}/{MAX_ATTEMPTS}. "
                  f"Retrying in {WAIT_SECONDS}s...", file=sys.stderr)
            time.sleep(WAIT_SECONDS)


if __name__ == "__main__":
    tests = [
        "Prépare-moi un plan d'achat de farine et d'huile pour le mois prochain, budget max 20000 DH.",
        "Bghit n9aren bin les fournisseurs dyal l7lib w lfromage f had simana.",
        "أريد تحليل المخزون الحالي لمواد التنظيف خلال الأسبوعين القادمين.",
    ]
    for text in tests:
        print(f"> {text}")
        print(parse_intent(text).model_dump_json(indent=2))
        print()
