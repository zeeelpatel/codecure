import type { HealRequest, HealResponse, VerificationResult } from "../types/codecure";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

export async function verifyCode(
  language: string,
  code: string,
  stdin = ""
): Promise<VerificationResult> {
  const res = await fetch(`${API_BASE}/api/v1/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language, code, stdin }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `Verify request failed (${res.status})`);
  }
  return res.json();
}

export async function healCode(payload: HealRequest): Promise<HealResponse> {
  const res = await fetch(`${API_BASE}/api/v1/heal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `Heal request failed (${res.status})`);
  }
  return res.json();
}