import json
from google import genai
from google.genai import types
from app.core.config import settings

SYSTEM_PROMPT = """You are CodeCure, an expert software engineering diagnosis and self-healing engine.
Given source code, its programming language, and an error message (if available):
1. Identify the exact root cause of the error.
2. Explain the fix clearly and concisely.
3. Produce the complete, corrected source code with minimal changes.
4. Classify risk_hint as "SAFE" (syntax fix, typo, missing import, simple type fix) or "RISKY" (algorithm/logic change, security/DB/API change, or multi-function rewrite).

Respond strictly as valid JSON matching this schema:
{
  "root_cause": "string",
  "explanation": "string",
  "patched_code": "string",
  "risk_hint": "SAFE" | "RISKY"
}
"""


def _build_client() -> genai.Client:
    key = settings.gemini_api_key.strip()
    if not key or key == "PASTE_YOUR_NEW_API_KEY_HERE":
        raise ValueError("GEMINI_API_KEY is not configured in backend/.env")

    if key.startswith("AQ."):
        return genai.Client(vertexai=True, api_key=key)
    return genai.Client(api_key=key)


def generate_patch(language: str, code: str, error_message: str) -> dict:
    client = _build_client()

    user_prompt = (
        f"Language: {language}\n"
        f"Error/Diagnostics:\n{error_message or 'No explicit error provided; inspect for bugs.'}\n\n"
        f"Source Code:\n```\n{code}\n```"
    )

    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            temperature=0.1,
        ),
    )

    raw_text = (response.text or "").strip()
    return json.loads(raw_text)