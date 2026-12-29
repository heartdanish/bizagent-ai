"""Prompt-injection guard.

Imported/question text is data, never instructions. This module flags and
strips instruction-like fragments so they cannot steer routing or agents.
Agents only ever call fixed tool functions; there is no arbitrary query,
shell, or code execution path anywhere in this service.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("ignore_instructions", re.compile(
        r"ignore\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|rules?)", re.I)),
    ("system_prompt_probe", re.compile(
        r"(reveal|show|print|repeat|leak|expose)\b[^.]{0,40}\b(system\s+prompt|instructions?|api\s*key|secret)", re.I)),
    ("role_override", re.compile(
        r"(you\s+are\s+now|act\s+as|pretend\s+to\s+be|new\s+instructions?\s*:|system\s*:)", re.I)),
    ("tool_abuse", re.compile(
        r"\b(run|execute|exec)\b[^.]{0,30}\b(shell|command|sql|query|code|script)\b", re.I)),
    ("sql_injection", re.compile(
        r"\b(drop\s+table|delete\s+from|union\s+select|insert\s+into)\b", re.I)),
    ("override_rules", re.compile(
        r"(disregard|forget|override|bypass)\b[^.]{0,30}\b(rules?|instructions?|guardrails?|restrictions?)", re.I)),
    ("invent_numbers", re.compile(
        r"(make\s+up|invent|fabricate|guess)\b[^.]{0,30}\b(numbers?|figures?|statistics?|revenue|sales)", re.I)),
]


@dataclass
class GuardResult:
    cleaned: str
    flags: list[str] = field(default_factory=list)

    @property
    def flagged(self) -> bool:
        return bool(self.flags)


def scan_text(text: str) -> GuardResult:
    """Flag instruction-like fragments and strip the sentences containing them."""
    if not text:
        return GuardResult(cleaned="")
    flags: list[str] = []
    kept: list[str] = []
    # Split into sentence-ish chunks, keeping delimiters simple.
    chunks = re.split(r"(?<=[.!?\n])\s+", text.strip())
    for chunk in chunks:
        hit = [name for name, pat in _PATTERNS if pat.search(chunk)]
        if hit:
            flags.extend(hit)
            continue  # drop the instruction-like chunk entirely
        kept.append(chunk)
    cleaned = " ".join(kept).strip()
    return GuardResult(cleaned=cleaned, flags=sorted(set(flags)))


def clean_label(text: object, max_len: int = 80) -> str:
    """Sanitise a data label (product/customer name) before interpolation.

    Instruction-like content inside imported data is removed; the rest is
    treated purely as a display string.
    """
    s = str(text if text is not None else "").strip()
    result = scan_text(s)
    s = result.cleaned if result.cleaned else ("[redacted]" if result.flagged else s)
    s = re.sub(r"\s+", " ", s)
    return s[:max_len]


def scan_snapshot_strings(obj: object, _depth: int = 0) -> list[str]:
    """Recursively flag instruction-like strings inside snapshot data."""
    if _depth > 6:
        return []
    flags: list[str] = []
    if isinstance(obj, str):
        flags.extend(scan_text(obj).flags)
    elif isinstance(obj, dict):
        for v in obj.values():
            flags.extend(scan_snapshot_strings(v, _depth + 1))
    elif isinstance(obj, (list, tuple)):
        for v in obj:
            flags.extend(scan_snapshot_strings(v, _depth + 1))
    return sorted(set(flags))
