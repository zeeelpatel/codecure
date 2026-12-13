export type RiskLevel = "SAFE" | "RISKY";

export interface VerificationResult {
  verified: boolean;
  stdout: string;
  stderr: string;
  exit_code: number;
  runtime_used: string;
}

export interface HealRequest {
  language: string;
  code: string;
  error_message?: string;
  stdin?: string;
  auto_verify: boolean;
}

export interface HealResponse {
  language: string;
  detected_error: string;
  root_cause: string;
  explanation: string;
  patched_code: string;
  unified_diff: string;
  risk_level: RiskLevel;
  risk_reasons: string[];
  requires_approval: boolean;
  verification?: VerificationResult | null;
}