import httpx
from app.core.config import settings
from app.schemas.heal import VerificationResult

LANGUAGE_ALIASES: dict[str, str] = {
    "py": "python",
    "python3": "python",
    "js": "javascript",
    "node": "javascript",
    "ts": "typescript",
    "cpp": "c++",
    "c++": "c++",
    "cs": "csharp",
    "c#": "csharp",
    "rb": "ruby",
    "rs": "rust",
    "kt": "kotlin",
}


def normalize_language(language: str) -> str:
    key = language.strip().lower()
    return LANGUAGE_ALIASES.get(key, key)


async def execute_in_sandbox(language: str, code: str, stdin: str = "") -> VerificationResult:
    piston_lang = normalize_language(language)
    payload = {
        "language": piston_lang,
        "version": "*",
        "files": [{"content": code}],
        "stdin": stdin,
        "compile_timeout": 10000,
        "run_timeout": 5000,
    }

    headers = {"Content-Type": "application/json"}
    if settings.piston_api_key.strip():
        headers["Authorization"] = settings.piston_api_key.strip()

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.post(
                f"{settings.piston_api_url.rstrip('/')}/execute",
                json=payload,
                headers=headers,
            )
            response.raise_for_status()
            data = response.json()
    except httpx.HTTPError as exc:
        return VerificationResult(
            verified=False,
            stderr=f"Sandbox unavailable or execution failed: {exc}",
            exit_code=-1,
            runtime_used=piston_lang,
        )

    compile_stage = data.get("compile") or {}
    run_stage = data.get("run") or {}

    compile_code = compile_stage.get("code", 0)
    run_code = run_stage.get("code", 0)

    stdout = run_stage.get("stdout", "")
    stderr = "\n".join(
        part for part in [compile_stage.get("stderr", ""), run_stage.get("stderr", "")] if part
    ).strip()

    exit_code = compile_code if compile_code != 0 else run_code
    runtime_used = f"{data.get('language', piston_lang)} {data.get('version', '')}".strip()

    return VerificationResult(
        verified=(exit_code == 0),
        stdout=stdout,
        stderr=stderr,
        exit_code=exit_code,
        runtime_used=runtime_used,
    )