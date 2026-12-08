"""Settings read from ai/.env (never commit that file)."""

import os
from pathlib import Path

from dotenv import load_dotenv

AI_DIR = Path(__file__).resolve().parent.parent

# override=True: the value in ai/.env wins over an old GEMINI_API_KEY
# that may still exist in the Windows environment variables.
load_dotenv(AI_DIR / ".env", override=True)

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
DATA_DIR = Path(os.getenv("ORKESTRIA_DATA_DIR", AI_DIR / "data"))


def gemini_api_key() -> str | None:
    return os.getenv("GEMINI_API_KEY")


def offline() -> bool:
    """True = do not call Gemini (backup demo without internet, and tests)."""
    return os.getenv("ORKESTRIA_OFFLINE", "0") == "1" or not gemini_api_key()
