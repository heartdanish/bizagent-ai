"""Runtime configuration read from environment variables.

No LLM configuration is required. When LLM_PROVIDER is unset/empty the
service uses evidence-grounded templated explanations only.
"""
from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    port: int = 8000
    llm_provider: str = ""          # "" | "ollama" | "openrouter" | "openai-compatible"
    llm_base_url: str = ""
    llm_model: str = ""
    llm_api_key: str = ""
    llm_timeout_seconds: float = 10.0

    @classmethod
    def from_env(cls) -> "Settings":
        try:
            timeout = float(os.getenv("LLM_TIMEOUT_SECONDS", "10"))
        except ValueError:
            timeout = 10.0
        try:
            port = int(os.getenv("AI_SERVICE_PORT", "8000"))
        except ValueError:
            port = 8000
        provider = os.getenv("LLM_PROVIDER", "").strip().lower()
        base_url = os.getenv("LLM_BASE_URL", "").strip().rstrip("/")
        if provider == "openrouter" and not base_url:
            base_url = "https://openrouter.ai/api/v1"
        return cls(
            port=port,
            llm_provider=provider,
            llm_base_url=base_url,
            llm_model=os.getenv("LLM_MODEL", "").strip(),
            llm_api_key=os.getenv("LLM_API_KEY", "").strip(),
            llm_timeout_seconds=timeout,
        )

    @property
    def llm_enabled(self) -> bool:
        return bool(self.llm_provider and self.llm_base_url and self.llm_model)
