from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class RiskLevel(str, Enum):
    SAFE = "SAFE"
    RISKY = "RISKY"


class VerifyRequest(BaseModel):
    language: str = Field(..., examples=["python", "cpp", "javascript", "java"])
    code: str
    stdin: str = ""


class VerificationResult(BaseModel):
    verified: bool
    stdout: str = ""
    stderr: str = ""
    exit_code: int = -1
    runtime_used: str = ""


class HealRequest(BaseModel):
    language: str = Field(..., examples=["python", "cpp", "javascript", "java"])
    code: str
    error_message: Optional[str] = None
    stdin: str = ""
    auto_verify: bool = True


class HealResponse(BaseModel):
    language: str
    detected_error: str
    root_cause: str
    explanation: str
    patched_code: str
    unified_diff: str
    risk_level: RiskLevel
    risk_reasons: list[str]
    requires_approval: bool
    verification: Optional[VerificationResult] = None