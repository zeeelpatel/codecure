from fastapi import APIRouter, HTTPException
from app.core.autonomy import build_unified_diff, classify_patch_risk
from app.engine.patch_generator import generate_patch
from app.sandbox.piston_client import execute_in_sandbox
from app.schemas.heal import HealRequest, HealResponse, VerifyRequest, VerificationResult

router = APIRouter(prefix="/api/v1", tags=["CodeCure Engine"])


@router.post("/verify", response_model=VerificationResult)
async def verify_code(request: VerifyRequest):
    return await execute_in_sandbox(
        language=request.language,
        code=request.code,
        stdin=request.stdin,
    )


@router.post("/heal", response_model=HealResponse)
async def heal_code(request: HealRequest):
    detected_error = (request.error_message or "").strip()

    if not detected_error and request.auto_verify:
        initial_run = await execute_in_sandbox(
            language=request.language,
            code=request.code,
            stdin=request.stdin,
        )
        if not initial_run.verified and initial_run.stderr:
            detected_error = initial_run.stderr

    try:
        ai_result = generate_patch(
            language=request.language,
            code=request.code,
            error_message=detected_error,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Patch generation failed: {exc}") from exc

    patched_code = ai_result.get("patched_code", request.code)
    unified_diff = build_unified_diff(request.code, patched_code)

    risk_level, risk_reasons, requires_approval = classify_patch_risk(
        original_code=request.code,
        patched_code=patched_code,
        ai_risk_hint=ai_result.get("risk_hint", "SAFE"),
    )

    verification = None
    if request.auto_verify:
        verification = await execute_in_sandbox(
            language=request.language,
            code=patched_code,
            stdin=request.stdin,
        )

    return HealResponse(
        language=request.language,
        detected_error=detected_error,
        root_cause=ai_result.get("root_cause", "Unknown error"),
        explanation=ai_result.get("explanation", ""),
        patched_code=patched_code,
        unified_diff=unified_diff,
        risk_level=risk_level,
        risk_reasons=risk_reasons,
        requires_approval=requires_approval,
        verification=verification,
    )