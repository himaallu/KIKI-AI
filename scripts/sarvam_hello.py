# One Sarvam chat completion, to check that SARVAM_API_KEY works.
# Run from the repo root:  python3 scripts/sarvam_hello.py
import os
from pathlib import Path

from sarvamai import SarvamAI

# Fill in variables from the repo's .env (without overriding ones already set).
env_file = Path(__file__).resolve().parent.parent / ".env"
if env_file.exists():
    for line in env_file.read_text().splitlines():
        key, sep, value = line.partition("=")
        if sep and not key.strip().startswith("#"):
            os.environ.setdefault(key.strip(), value.split(" #")[0].strip())

api_key = os.environ.get("SARVAM_API_KEY", "")
if not api_key or api_key.startswith("your_"):
    raise SystemExit("SARVAM_API_KEY is not set. Paste your key into .env first.")

client = SarvamAI(api_subscription_key=api_key)
response = client.chat.completions(
    model="sarvam-105b-conversations",
    messages=[{"role": "user", "content": "Say hello in Hindi and English, in one short line."}],
)
print(response.choices[0].message.content)
