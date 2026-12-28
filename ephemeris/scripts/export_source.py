"""Pack this directory as the publishable source archive, after a secret scan. Publishes nothing."""
import re
import sys
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP_DIRS = {"__pycache__", ".pytest_cache", ".venv", "venv", "node_modules", ".git", "dist"}
SECRETS = [re.compile(p) for p in (
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
    r"(?m)^\s*(SERVICE_API_KEY|EPHEMERIS_LICENCE_KEY|DATABASE_URL|FIELD_KEY_\d+)=[^\s<$#]+")]


def files():
    for p in sorted(ROOT.rglob("*")):
        rel = p.relative_to(ROOT)
        if p.is_symlink() or not p.is_file() or SKIP_DIRS & set(rel.parts):
            continue
        if (p.name.startswith(".env") and p.name != ".env.example") or p.suffix in (".se1", ".se3", ".pyc", ".gz"):
            continue
        yield p, rel


def main(out: str) -> int:
    chosen = list(files())
    bad = [str(rel) for p, rel in chosen if any(s.search(p.read_text(errors="ignore")) for s in SECRETS)]
    if bad:
        print("Possible secrets, nothing written:", ", ".join(bad), file=sys.stderr)
        return 1
    with tarfile.open(out, "w:gz") as tar:
        for p, rel in chosen:
            tar.add(p, arcname=f"ephemeris/{rel}")
    print(f"{len(chosen)} files -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "ephemeris-source.tar.gz"))
