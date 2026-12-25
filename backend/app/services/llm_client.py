"""Free-tier LLM client: Gemini primary, Groq fallback (model names from config).

Reliability & latency optimizations:
- Gemini (`gemini-2.5-flash`) uses JSON MIME output + thinking_budget=0 and retries
  transient 503/504 errors with exponential backoff before falling back to Groq.
- Groq (`qwen/qwen3.8-27b`) uses response_format={"type": "json_object"} to avoid
  tool_use_failed 400 errors; falls back to `openai/gpt-oss-120b` on 400/parse errors.
- Per-call timeouts prevent a single stalled request from exhausting the run budget.
"""

import json
import re
import time
from typing import Any

from app.core.config import get_settings

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
DEFAULT_GROQ_MODEL = "qwen/qwen3.8-27b"
GROQ_SECONDARY_FALLBACK_MODEL = "openai/gpt-oss-120b"


class LLMUnavailableError(RuntimeError):
    """Raised when neither Gemini nor Groq can complete a request."""


def _extract_json(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.DOTALL)
    if fence:
        cleaned = fence.group(1)
    else:
        brace = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if brace:
            cleaned = brace.group(0)
    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError("LLM response JSON must be an object")
    return data


def _is_retryable_gemini_error(exc: Exception) -> bool:
    txt = f"{type(exc).__name__}: {exc}".lower()
    return any(tok in txt for tok in ("503", "unavailable", "504", "deadline_exceeded", "high demand"))


def _call_gemini(prompt: str, model_name: str, api_key: str) -> str:
    from google import genai
    from google.genai import types

    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=20_000),
    )
    cfg = types.GenerateContentConfig(
        response_mime_type="application/json",
        temperature=0.0,
        thinking_config=types.ThinkingConfig(thinking_budget=0),
    )
    last_exc: Exception | None = None
    for attempt, delay_s in enumerate((0.0, 0.8, 1.6)):
        if delay_s > 0:
            time.sleep(delay_s)
        try:
            resp = client.models.generate_content(model=model_name, contents=prompt, config=cfg)
            return resp.text or ""
        except Exception as exc:
            last_exc = exc
            if attempt < 2 and _is_retryable_gemini_error(exc):
                continue
            raise
    assert last_exc is not None
    raise last_exc


def _call_groq(prompt: str, model_name: str, api_key: str) -> str:
    from groq import Groq

    client = Groq(api_key=api_key, timeout=20.0)
    resp = client.chat.completions.create(
        model=model_name,
        messages=[
            {
                "role": "system",
                "content": "Output exactly one valid JSON object. Never call native tools or functions.",
            },
            {"role": "user", "content": prompt},
        ],
        temperature=0.0,
        response_format={"type": "json_object"},
    )
    return (resp.choices[0].message.content or "") if resp.choices else ""


def _classify_llm_error(err_text: str) -> str:
    low = err_text.lower()
    if "429" in low or "rate" in low or "quota" in low or "resourceexhausted" in low:
        return "rate_limit"
    if "timeout" in low or "timed out" in low:
        return "timeout"
    if "503" in low or "unavailable" in low:
        return "rate_limit"
    return "provider_error"


def generate_structured_assessment(
    prompt: str,
    on_fallback=None,
) -> dict[str, Any]:
    """Call Gemini free tier (with 503 backoff) then Groq fallback (with 400 retry).

    Returns dict with keys: data, model_used, provider, fell_back, fallback_reason.
    """
    settings = get_settings()
    gemini_key = settings.gemini_api_key.strip()
    groq_key = settings.groq_api_key.strip()
    gemini_model = settings.llm_model.strip() or DEFAULT_GEMINI_MODEL
    groq_model = settings.groq_model.strip() or DEFAULT_GROQ_MODEL

    gemini_err: str | None = None
    if gemini_key:
        try:
            raw = _call_gemini(prompt, gemini_model, gemini_key)
            return {
                "data": _extract_json(raw),
                "model_used": gemini_model,
                "provider": "gemini",
                "fell_back": False,
                "fallback_reason": None,
            }
        except Exception as exc:
            gemini_err = f"{type(exc).__name__}: {str(exc)[:180]}"
            if on_fallback is not None:
                on_fallback(gemini_model, groq_model, gemini_err)
    else:
        gemini_err = "GEMINI_API_KEY not configured"

    if groq_key:
        groq_candidates = [groq_model]
        if groq_model != GROQ_SECONDARY_FALLBACK_MODEL:
            groq_candidates.append(GROQ_SECONDARY_FALLBACK_MODEL)
        last_groq_err = ""
        for g_model in groq_candidates:
            try:
                raw = _call_groq(prompt, g_model, groq_key)
                return {
                    "data": _extract_json(raw),
                    "model_used": g_model,
                    "provider": "groq",
                    "fell_back": True,
                    "fallback_reason": gemini_err,
                }
            except Exception as exc:
                last_groq_err = f"{type(exc).__name__}: {str(exc)[:180]}"
                continue
        cause = _classify_llm_error(f"{gemini_err} {last_groq_err}")
        raise LLMUnavailableError(
            f"[{cause}] Gemini failed ({gemini_err}); Groq fallback failed ({last_groq_err})"
        )

    cause = _classify_llm_error(gemini_err)
    raise LLMUnavailableError(f"[{cause}] Gemini failed ({gemini_err}); GROQ_API_KEY not configured")
