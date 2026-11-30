from __future__ import annotations

import asyncio
import json
import logging
import re
from functools import lru_cache
from pathlib import Path

from pydantic import BaseModel

from app.config import Settings, get_settings
from app.models.schemas import LlmAtsAnalysis, LlmTailorResult

logger = logging.getLogger("outly.llm")
PROMPTS_DIR = Path(__file__).resolve().parent.parent / "prompts"

FALLBACK_MODELS = (
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-1.5-flash",
)


def _read_prompt(name: str) -> str:
    return (PROMPTS_DIR / name).read_text(encoding="utf-8")


def _extract_json_text(raw: str) -> str:
    text = raw.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, re.IGNORECASE)
    if fence_match:
        text = fence_match.group(1).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        return text[start : end + 1]
    return text


class LlmClient:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    @property
    def available(self) -> bool:
        return self.settings.has_gemini_key

    def _model_candidates(self) -> list[str]:
        candidates: list[str] = []
        for name in (self.settings.gemini_model, *FALLBACK_MODELS):
            cleaned = (name or "").strip()
            if cleaned and cleaned not in candidates:
                candidates.append(cleaned)
        return candidates

    async def _invoke_structured(
        self,
        schema: type[BaseModel],
        system_prompt: str,
        human_prompt: str,
        variables: dict[str, str],
        temperature: float,
    ) -> BaseModel | None:
        if not self.available:
            return None

        from langchain_core.prompts import ChatPromptTemplate
        from langchain_google_genai import ChatGoogleGenerativeAI

        timeout_seconds = min(max(1.0, self.settings.llm_timeout_seconds), 16.0)
        prompt = ChatPromptTemplate.from_messages(
            [
                ("system", system_prompt),
                ("human", human_prompt),
            ]
        )
        schema_json = json.dumps(schema.model_json_schema(), ensure_ascii=True)
        json_prompt = ChatPromptTemplate.from_messages(
            [
                (
                    "system",
                    system_prompt
                    + "\n\nRespond with valid JSON ONLY (no markdown) matching this JSON schema:\n"
                    + schema_json.replace("{", "{{").replace("}", "}}"),
                ),
                ("human", human_prompt),
            ]
        )

        last_error: Exception | None = None
        for model_name in self._model_candidates():
            model = ChatGoogleGenerativeAI(
                model=model_name,
                google_api_key=self.settings.gemini_api_key,
                temperature=temperature,
                max_retries=0,
            )

            # 1. Primary: structured output
            try:
                structured = model.with_structured_output(schema)
                chain = prompt | structured
                result = await asyncio.wait_for(
                    chain.ainvoke(variables),
                    timeout=timeout_seconds,
                )
                if result is not None:
                    if isinstance(result, schema):
                        return result
                    return schema.model_validate(result)
            except Exception as exc:  # noqa: BLE001
                last_error = exc
                logger.warning(
                    "llm_structured_failed model=%s error=%s detail=%s",
                    model_name,
                    type(exc).__name__,
                    str(exc)[:200],
                )

            # 2. Fallback: raw JSON response parsed by Pydantic
            try:
                raw_chain = json_prompt | model
                raw_msg = await asyncio.wait_for(
                    raw_chain.ainvoke(variables),
                    timeout=timeout_seconds,
                )
                content = getattr(raw_msg, "content", raw_msg)
                if isinstance(content, list):
                    content = "".join(
                        part.get("text", "") if isinstance(part, dict) else str(part)
                        for part in content
                    )
                cleaned = _extract_json_text(str(content or ""))
                if cleaned:
                    return schema.model_validate_json(cleaned)
            except Exception as exc:  # noqa: BLE001
                last_error = exc
                logger.warning(
                    "llm_json_fallback_failed model=%s error=%s detail=%s",
                    model_name,
                    type(exc).__name__,
                    str(exc)[:200],
                )

        logger.error(
            "llm_call_exhausted error=%s detail=%s",
            type(last_error).__name__ if last_error else "unknown",
            str(last_error)[:200] if last_error else "",
        )
        return None

    async def analyse_resume(
        self,
        resume: str,
        jd: str,
        deterministic_notes: str,
    ) -> LlmAtsAnalysis | None:
        return await self._invoke_structured(  # type: ignore[return-value]
            LlmAtsAnalysis,
            _read_prompt("ats_system.txt"),
            _read_prompt("ats_human.txt"),
            {
                "resume": resume[: self.settings.max_text_chars],
                "jd": jd[: self.settings.max_text_chars] or "No target job description provided.",
                "deterministic_notes": deterministic_notes[:4000],
            },
            temperature=0.1,
        )

    async def tailor_resume(self, resume: str, jd: str, relevant_context: str = "") -> LlmTailorResult | None:
        return await self._invoke_structured(  # type: ignore[return-value]
            LlmTailorResult,
            _read_prompt("tailor_system.txt"),
            _read_prompt("tailor_human.txt"),
            {
                "resume": resume[: self.settings.max_text_chars],
                "jd": jd[: self.settings.max_text_chars],
                "relevant_context": relevant_context[:16000],
            },
            temperature=0.25,
        )


@lru_cache
def get_llm_client() -> LlmClient:
    return LlmClient(get_settings())
