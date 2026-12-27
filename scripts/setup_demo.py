"""Run from an interactive terminal. No command-line or clipboard logging."""

from getpass import getpass
from pathlib import Path
import os

if __name__ == "__main__":
    target = Path(__file__).resolve().parents[1] / ".env"
    secret = getpass("Fresh OpenAI key for local tests only (hidden): ").strip()
    if (
        not secret.startswith("sk-")
        or not secret.isascii()
        or any(c.isspace() for c in secret)
    ):
        raise SystemExit("No key written.")
    if target.exists():
        raise SystemExit("Existing .env preserved. Update OPENAI_API_KEY there.")
    with os.fdopen(
        os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w"
    ) as f:
        f.write("OPENAI_API_KEY=" + secret + "\n")
    print("Local demo configured. Close the app and delete .env after recording.")
