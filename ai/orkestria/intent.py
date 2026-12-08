"""Node 1 helper: understand the manager's request (Gemini, with a rule-based fallback)."""

import re
import sys
from typing import Literal, Optional

from pydantic import BaseModel, Field

from . import config, llm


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
- horizon_jours: convert to days (1 week = 7, 1 month = 30). If none given, use 7.
- categories: product categories, ALWAYS translated into lowercase French singular
  whatever the input language (e.g. l7lib -> lait, مواد التنظيف -> produits d'entretien,
  atay -> thé). [] if none.
- budget_max: number only (no currency), null if not mentioned.
- langue: language of the request. Moroccan Arabic written in Latin letters
  or in Arabic script with Darija words = darija; Modern Standard Arabic = ar."""


# ---------- Fallback without AI (no internet / Gemini down during the demo) ----------
CATEGORY_KEYWORDS = {
    "huile": ["huile", "zit", "زيت"],
    "sucre": ["sucre", "sokkar", "sukkar", "سكر"],
    "farine": ["farine", "t7ina", "dgig", "دقيق", "طحين"],
    "lait": ["lait", "l7lib", "7lib", "حليب"],
    "fromage": ["fromage", "frmaj", "جبن"],
    "thé": ["thé", "atay", "أتاي", "شاي"],
    "produits d'entretien": ["entretien", "nettoyage", "javel", "savon", "tanqiya", "تنظيف"],
}
DARIJA_HINTS = ["bghit", "dyal", "dial", "had ", "simana", "chhar", "l7", "n9", "3la", "wach"]


def _fallback_intent(text: str) -> UserIntent:
    low = text.lower()

    categories = [cat for cat, words in CATEGORY_KEYWORDS.items()
                  if any(w in low for w in words)]

    horizon = 7
    if re.search(r"mois|chhar|شهر|month", low):
        horizon = 30
    m = re.search(r"(\d+)\s*(jours|jour|iyam|يوم|days)", low)
    if m:
        horizon = int(m.group(1))

    budget = None
    m = re.search(r"budget[^\d]{0,15}(\d[\d\s.,]*)", low)
    if m:
        budget = float(re.sub(r"[\s,]", "", m.group(1)).rstrip("."))

    if re.search(r"[؀-ۿ]", text):
        langue = "ar"
    elif any(h in low for h in DARIJA_HINTS):
        langue = "darija"
    else:
        langue = "fr"

    if re.search(r"fournisseur|n9aren|comparer", low):
        intent = "comparer_fournisseurs"
    elif re.search(r"analyse|analyser", low):
        intent = "analyse_stock"
    else:
        intent = "plan_achat"

    return UserIntent(intent=intent, horizon_jours=horizon, categories=categories,
                      budget_max=budget, langue=langue)


def parse_intent(text: str) -> tuple[UserIntent, str]:
    """Return (intent, source). source = "gemini" or "fallback"."""
    if not config.offline():
        try:
            raw = llm.generate(text, SYSTEM_PROMPT, schema=UserIntent)
            return UserIntent.model_validate_json(raw), "gemini"
        except Exception as e:  # network down, quota, bad JSON... -> keep the demo alive
            print(f"Gemini intent failed ({type(e).__name__}), using fallback.", file=sys.stderr)
    return _fallback_intent(text), "fallback"
