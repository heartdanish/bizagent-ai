"""Optional LLM rephrasing — never a source of numbers.

The evidence-grounded templated draft is always produced first. If an LLM
provider is configured (LLM_PROVIDER=ollama|openrouter|openai-compatible), it may only
rephrase that draft. Every numeric token in the LLM output is validated
against evidence numbers; on any mismatch, error, or timeout the draft is
used unchanged. With no LLM configured the service works fully.
"""
from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from typing import Any

from .config import Settings
from .tools.analytics import collect_numbers

_NUMBER_RE = re.compile(r"-?\d[\d,]*(?:\.\d+)?")


def extract_numbers(text: str) -> list[float]:
    out = []
    for tok in _NUMBER_RE.findall(text or ""):
        try:
            out.append(float(tok.replace(",", "")))
        except ValueError:
            pass
    return out


def validate_numeric_tokens(text: str, evidence: Any) -> bool:
    """True iff every number in text matches an evidence number.

    A small tolerance allows legitimate rounding (e.g. 12.34 -> 12.3) but
    rejects invented figures.
    """
    evidence_numbers = collect_numbers(evidence)
    for value in extract_numbers(text):
        if not any(abs(value - ev) <= max(0.51, 0.005 * abs(ev))
                   or abs(abs(value) - abs(ev)) <= max(0.51, 0.005 * abs(ev))
                   for ev in evidence_numbers):
            return False
    return True


def _post_json(url: str, payload: dict, headers: dict, timeout: float) -> dict:
    req = urllib.request.Request(
        url, data=json.dumps(payload).encode("utf-8"), method="POST",
        headers={"Content-Type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 (configured provider URL)
        return json.loads(resp.read().decode("utf-8"))


def _call_provider(settings: Settings, prompt: str) -> str:
    if settings.llm_provider == "ollama":
        data = _post_json(
            f"{settings.llm_base_url}/api/generate",
            {"model": settings.llm_model, "prompt": prompt, "stream": False},
            {}, settings.llm_timeout_seconds)
        return str(data.get("response") or "").strip()
    if settings.llm_provider in ("openai-compatible", "openrouter"):
        headers = {}
        if settings.llm_provider == "openrouter":
            headers["X-Title"] = "BizAgent AI"
        if settings.llm_api_key:
            headers["Authorization"] = f"Bearer {settings.llm_api_key}"
        data = _post_json(
            f"{settings.llm_base_url}/chat/completions",
            {"model": settings.llm_model,
             "messages": [{"role": "user", "content": prompt}],
             "temperature": 0},
            headers, settings.llm_timeout_seconds)
        choices = data.get("choices") or []
        if choices:
            return str((choices[0].get("message") or {}).get("content") or "").strip()
        return ""
    return ""


def maybe_rephrase(draft: str, evidence: Any,
                   settings: Settings | None = None) -> tuple[str, bool, str]:
    """Return (text, llm_used, reason). Falls back to draft on any problem."""
    settings = settings or Settings.from_env()
    if not settings.llm_enabled:
        return draft, False, "no LLM configured; templated draft used"
    prompt = (
        "Rephrase the following business summary for clarity. Keep every "
        "number exactly as written. Do not add, remove, or change any "
        "number, and do not add new claims.\n\n" + draft)
    try:
        candidate = _call_provider(settings, prompt)
    except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
        return draft, False, f"LLM call failed ({type(exc).__name__}); draft used"
    if not candidate:
        return draft, False, "LLM returned empty text; draft used"
    if not validate_numeric_tokens(candidate, evidence):
        return draft, False, "LLM output contained numbers not in evidence; draft used"
    return candidate, True, "LLM rephrase accepted after numeric validation"
