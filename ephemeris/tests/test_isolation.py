"""Lint: only app/core/ephemeris.py may import Swiss Ephemeris."""
import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ALLOWED = {ROOT / "app" / "core" / "ephemeris.py"}


def _imports(path: Path):
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            yield from (a.name for a in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            yield node.module
        elif isinstance(node, ast.Constant) and node.value in ("swisseph", "swisseph3"):
            yield node.value  # importlib / __import__ by name


def test_only_the_wrapper_imports_swiss_ephemeris():
    offenders = [str(p.relative_to(ROOT)) for d in ("app", "tests", "scripts") for p in (ROOT / d).rglob("*.py")
                 if p not in ALLOWED and p != Path(__file__).resolve()
                 and any(n.split(".")[0] in ("swisseph", "swisseph3") for n in _imports(p))]
    assert offenders == []


def test_calculation_code_does_not_read_the_licence():
    for p in (ROOT / "app" / "core").glob("*.py"):
        assert "licence" not in p.read_text(encoding="utf-8").lower(), p.name
