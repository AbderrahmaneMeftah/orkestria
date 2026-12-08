"""One small wrapper around Gemini, with retry when the model is busy."""

import sys
import time

from google import genai
from google.genai import errors, types

from . import config

MAX_ATTEMPTS = 3
WAIT_SECONDS = 5
RETRY_CODES = {429, 500, 503}  # rate limit / server error / model overloaded

_client = None


def _get_client() -> genai.Client:
    global _client
    if _client is None:
        _client = genai.Client(api_key=config.gemini_api_key())
    return _client


def generate(contents: str, system: str, schema=None) -> str:
    """Call Gemini and return the raw text (JSON text when a schema is given)."""
    if schema is not None:
        cfg = types.GenerateContentConfig(
            system_instruction=system,
            response_mime_type="application/json",
            response_schema=schema,
        )
    else:
        cfg = types.GenerateContentConfig(system_instruction=system)

    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            response = _get_client().models.generate_content(
                model=config.GEMINI_MODEL, contents=contents, config=cfg
            )
            return response.text
        except errors.APIError as e:
            if e.code not in RETRY_CODES or attempt == MAX_ATTEMPTS:
                raise
            print(f"Gemini {e.code}, attempt {attempt}/{MAX_ATTEMPTS}. "
                  f"Retrying in {WAIT_SECONDS}s...", file=sys.stderr)
            time.sleep(WAIT_SECONDS)
