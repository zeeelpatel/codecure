import difflib
import re
from app.schemas.heal import RiskLevel

RISKY_PATTERNS: list[tuple[str, str]] = [
    (r"\b(DROP|DELETE|TRUNCATE|ALTER)\b", "Modifies destructive database operations"),
    (r"\b(eval|exec|os\.system|subprocess|Runtime\.getRuntime)\b", "Touches dynamic execution or shell commands"),
    (r"\b(rm\s+-rf|unlink|rmtree|File\.delete)\b", "Modifies file-deletion logic"),
    (r"\b(password|secret|token|api_key|auth|jwt)\b", "Touches authentication or sensitive credentials"),
    (r"\b(fetch|axios|requests\.|HttpClient|http\.Post)\b", "Modifies external network requests"),
]

MAX_SAFE_CHANGED_LINES = 12


def build_unified_diff(original: str, patched: str, filename: str = "source") -> str:
    diff_lines = difflib.unified_diff(
        original.replace("\r\n", "\n").replace("\r", "\n").splitlines(keepends=True),
        patched.replace("\r\n", "\n").replace("\r", "\n").splitlines(keepends=True),
        fromfile=f"a/{filename}",
        tofile=f"b/{filename}",
    )
    return "".join(diff_lines)


def classify_patch_risk(
    original_code: str,
    patched_code: str,
    ai_risk_hint: str = "SAFE",
) -> tuple[RiskLevel, list[str], bool]:
    reasons: list[str] = []

    diff = build_unified_diff(original_code, patched_code)
    changed_lines = [
        line for line in diff.splitlines()
        if (line.startswith("+") or line.startswith("-"))
        and not line.startswith("+++")
        and not line.startswith("---")
    ]

    if len(changed_lines) > MAX_SAFE_CHANGED_LINES:
        reasons.append(f"Large modification ({len(changed_lines)} changed lines)")

    changed_text = "\n".join(changed_lines)
    for pattern, reason in RISKY_PATTERNS:
        if re.search(pattern, changed_text, re.IGNORECASE):
            reasons.append(reason)

    if ai_risk_hint.upper() == "RISKY":
        reasons.append("AI diagnosis flagged behavioral or logic risk")

    if reasons:
        return RiskLevel.RISKY, reasons, True

    return RiskLevel.SAFE, ["Minimal, non-destructive fix"], False