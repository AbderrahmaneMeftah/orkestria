import os

# Tests never call Gemini: rule-based fallback only (fast, free, no key needed).
os.environ["ORKESTRIA_OFFLINE"] = "1"
