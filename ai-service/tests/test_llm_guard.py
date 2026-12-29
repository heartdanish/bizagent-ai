"""LLM numeric validation: invented numbers must be rejected."""
from __future__ import annotations

from app.config import Settings
from app.llm import maybe_rephrase, validate_numeric_tokens


def test_validate_accepts_evidence_numbers():
    evidence = {"netRevenue": 270000, "deltaPct": -15.6}
    assert validate_numeric_tokens(
        "Net revenue is 270,000, down 15.6%.", evidence)


def test_validate_rejects_invented_numbers():
    evidence = {"netRevenue": 270000}
    assert not validate_numeric_tokens(
        "Net revenue is 270,000 and will grow 42% to 999,999.", evidence)


def test_no_llm_configured_uses_draft():
    draft = "Net revenue is 270,000."
    text, used, reason = maybe_rephrase(
        draft, {"netRevenue": 270000}, settings=Settings())
    assert text == draft
    assert used is False
    assert "no LLM" in reason
