"""A small offline guard for selected high-confidence credential formats; not a full scanner."""
import re
import subprocess
from pathlib import Path

PATTERNS = [
    rb"-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----",
    rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    rb"\b(?:ghp_|github_pat_)[A-Za-z0-9_]{30,}\b",
    rb"\bsk_live_[A-Za-z0-9]{20,}\b",
    rb"\bsb_secret_[A-Za-z0-9_-]{20,}\b",
]
def main():
    flagged = []
    for path in subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0"):
        if not path or path == "scripts/check-secrets.py":
            continue
        p = Path(path)
        if p.is_symlink() or not p.is_file() or p.stat().st_size > 2_000_000:
            continue
        data = p.read_bytes()
        if b"\x00" not in data and any(re.search(pattern, data) for pattern in PATTERNS):
            flagged.append(path)
    for path in flagged:
        print("Potential credential in tracked file:", ascii(path))
    if flagged:
        raise SystemExit(1)
    print("Selected credential patterns: no matches")
if __name__ == "__main__":
    main()
