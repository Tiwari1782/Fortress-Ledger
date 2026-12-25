"""Free-tier LLM client: Gemini primary, Groq fallback (model names from config).

Latency optimizations:
- Gemini uses JSON MIME output + thinking_budget=0 for fast deterministic steps.
- Groq uses response_format={"type": "json_object"} to prevent tool-call parse errors.
- Per-call timeouts prevent a single stalled request from exhausting the run budget.
"""

import json
import re
from typing import Any

from app.core.config import get_settings

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b"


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
    resp = client.models.generate_content(model=model_name, contents=prompt, config=cfg)
    return resp.text or ""


def _call_groq(prompt: str, model_name: str, api_key: str) -> str:
    from groq import Groq

    client = Groq(api_key=api_key, timeout=20.0)
    resp = client.chat.completions.create(
        model=model_name,
        messages=[
            {
                "role": "system",
                "content": "Respond with a single valid JSON object only. Never call native tools.",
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
    return "provider_error"


def generate_structured_assessment(
    prompt: str,
    on_fallback=None,
) -> dict[str, Any]:
    """Call Gemini free tier first; fall back to Groq free tier on any error/rate limit.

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
        try:
            raw = _call_groq(prompt, groq_model, groq_key)
            return {
                "data": _extract_json(raw),
                "model_used": groq_model,
                "provider": "groq",
                "fell_back": True,
                "fallback_reason": gemini_err,
            }
        except Exception as exc:
            groq_err = f"{type(exc).__name__}: {str(exc)[:180]}"
            cause = _classify_llm_error(f"{gemini_err} {groq_err}")
            raise LLMUnavailableError(
                f"[{cause}] Gemini failed ({gemini_err}); Groq fallback failed ({groq_err})"
            ) from exc

    cause = _classify_llm_error(gemini_err)
    raise LLMUnavailableError(f"[{cause}] Gemini failed ({gemini_err}); GROQ_API_KEY not configured")
