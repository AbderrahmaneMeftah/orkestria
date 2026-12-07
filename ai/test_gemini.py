import os
import sys
import time

from dotenv import load_dotenv
from google import genai
from google.genai import errors

# Load variables from the .env file next to this script
load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    sys.exit("GEMINI_API_KEY is missing: add it to ai/.env")

# Recent Flash-Lite model; override with GEMINI_MODEL in .env if needed.
model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

MAX_ATTEMPTS = 3
WAIT_SECONDS = 5

client = genai.Client(api_key=api_key)

for attempt in range(1, MAX_ATTEMPTS + 1):
    try:
        response = client.models.generate_content(
            model=model,
            contents="Say hello in Moroccan Darija",
        )
        print(response.text)
        break
    except errors.ServerError as e:
        # Retry only on 503 (server overloaded); re-raise anything else
        if e.code != 503 or attempt == MAX_ATTEMPTS:
            raise
        print(f"503 (model busy), attempt {attempt}/{MAX_ATTEMPTS}. "
              f"Retrying in {WAIT_SECONDS}s...")
        time.sleep(WAIT_SECONDS)
