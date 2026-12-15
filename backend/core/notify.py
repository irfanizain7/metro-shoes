"""Stand-in for email/SMS. Prints to the Django terminal and appends to notifications.log.
Swap the body of notify() for a real provider later."""
from datetime import datetime
from pathlib import Path

LOG_FILE = Path(__file__).resolve().parents[1] / "notifications.log"


def notify(to, subject, body):
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    entry = f"[{stamp}] TO: {to}\nSUBJECT: {subject}\n{body}\n{'-' * 60}\n"
    print("\n" + entry)
    with LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(entry)
