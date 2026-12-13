import { useState } from "react";
import Editor, { DiffEditor } from "@monaco-editor/react";
import {
  Play,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  Check,
  X,
  Terminal,
  Code2,
  GitCompare,
} from "lucide-react";
import { LANGUAGES } from "./data/samples";
import { healCode, verifyCode } from "./services/api";
import type { HealResponse, VerificationResult } from "./types/codecure";
import "./App.css";

export default function App() {
  const [selectedLang, setSelectedLang] = useState(LANGUAGES[0]);
  const [code, setCode] = useState(LANGUAGES[0].sampleCode);
  const [stdin, setStdin] = useState("");
  const [autoApplySafe, setAutoApplySafe] = useState(true);

  const [loadingAction, setLoadingAction] = useState<"verify" | "heal" | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerificationResult | null>(null);
  const [healResult, setHealResult] = useState<HealResponse | null>(null);
  const [viewMode, setViewMode] = useState<"editor" | "diff">("editor");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const handleLanguageChange = (langId: string) => {
    const found = LANGUAGES.find((l) => l.id === langId) || LANGUAGES[0];
    setSelectedLang(found);
    setCode(found.sampleCode);
    setVerifyResult(null);
    setHealResult(null);
    setViewMode("editor");
    setApiError(null);
    setStatusBanner(null);
  };

  const handleRunVerify = async () => {
    setLoadingAction("verify");
    setApiError(null);
    setStatusBanner(null);
    try {
      const result = await verifyCode(selectedLang.id, code, stdin);
      setVerifyResult(result);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Failed to verify code");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleDiagnoseAndHeal = async () => {
    setLoadingAction("heal");
    setApiError(null);
    setStatusBanner(null);
    try {
      const result = await healCode({
        language: selectedLang.id,
        code,
        stdin,
        auto_verify: true,
      });

      setHealResult(result);
      if (result.verification) {
        setVerifyResult(result.verification);
      }

      if (result.risk_level === "SAFE" && !result.requires_approval && autoApplySafe) {
        setCode(result.patched_code);
        setViewMode("editor");
        setStatusBanner("Auto-healed safe fix and verified in sandbox.");
      } else {
        setViewMode("diff");
        setStatusBanner(
          result.requires_approval
            ? "Risky patch detected — review the diff and approve before applying."
            : "Patch ready — review the diff and apply."
        );
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Failed to heal code");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleApprovePatch = () => {
    if (!healResult) return;
    setCode(healResult.patched_code);
    setViewMode("editor");
    setStatusBanner("Patch approved and applied to editor.");
  };

  const handleRejectPatch = () => {
    setViewMode("editor");
    setStatusBanner("Patch rejected. Original code kept.");
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Code2 size={24} className="brand-icon" />
          <div>
            <h1>CodeCure</h1>
            <span>Diagnoses. Heals. Verifies.</span>
          </div>
        </div>

        <div className="controls">
          <select
            className="lang-select"
            value={selectedLang.id}
            onChange={(e) => handleLanguageChange(e.target.value)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.label}
              </option>
            ))}
          </select>

          <label className="toggle-label">
            <input
              type="checkbox"
              checked={autoApplySafe}
              onChange={(e) => setAutoApplySafe(e.target.checked)}
            />
            Auto-apply SAFE fixes
          </label>

          <button
            className="btn btn-secondary"
            onClick={handleRunVerify}
            disabled={loadingAction !== null}
          >
            <Play size={16} />
            {loadingAction === "verify" ? "Running..." : "Run & Verify"}
          </button>

          <button
            className="btn btn-primary"
            onClick={handleDiagnoseAndHeal}
            disabled={loadingAction !== null}
          >
            <Sparkles size={16} />
            {loadingAction === "heal" ? "Healing..." : "Diagnose & Heal"}
          </button>
        </div>
      </header>

      {statusBanner && <div className="status-banner">{statusBanner}</div>}
      {apiError && <div className="error-banner">{apiError}</div>}

      <main className="workspace">
        <section className="editor-pane">
          <div className="pane-header">
            <div className="tab-group">
              <button
                className={`tab-btn ${viewMode === "editor" ? "active" : ""}`}
                onClick={() => setViewMode("editor")}
              >
                <Code2 size={14} /> Editor
              </button>
              {healResult && (
                <button
                  className={`tab-btn ${viewMode === "diff" ? "active" : ""}`}
                  onClick={() => setViewMode("diff")}
                >
                  <GitCompare size={14} /> Diff Review
                </button>
              )}
            </div>

            {viewMode === "diff" && healResult && (
              <div className="approval-actions">
                <button className="btn btn-approve" onClick={handleApprovePatch}>
                  <Check size={15} /> Approve & Apply
                </button>
                <button className="btn btn-reject" onClick={handleRejectPatch}>
                  <X size={15} /> Reject
                </button>
              </div>
            )}
          </div>

          <div className="monaco-wrapper">
            {viewMode === "editor" ? (
              <Editor
                height="100%"
                language={selectedLang.monacoLang}
                theme="vs-dark"
                value={code}
                onChange={(val) => setCode(val ?? "")}
                options={{
                  fontSize: 14,
                  minimap: { enabled: false },
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                }}
              />
            ) : (
              <DiffEditor
                height="100%"
                language={selectedLang.monacoLang}
                theme="vs-dark"
                original={code}
                modified={healResult?.patched_code ?? code}
                options={{
                  fontSize: 14,
                  readOnly: true,
                  renderSideBySide: true,
                  automaticLayout: true,
                }}
              />
            )}
          </div>

          <div className="stdin-bar">
            <span>stdin:</span>
            <input
              type="text"
              placeholder="Optional standard input for sandbox run..."
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
            />
          </div>
        </section>

        <aside className="side-pane">
          <div className="card">
            <div className="card-title">
              <Terminal size={16} /> Sandbox Verification
            </div>
            {verifyResult ? (
              <div className="verify-box">
                <div className={`badge ${verifyResult.verified ? "badge-safe" : "badge-err"}`}>
                  {verifyResult.verified ? "PASSED (Exit 0)" : `FAILED (Exit ${verifyResult.exit_code})`}
                </div>
                {verifyResult.runtime_used && (
                  <small className="meta">Runtime: {verifyResult.runtime_used}</small>
                )}
                {verifyResult.stdout && (
                  <pre className="console-out">{verifyResult.stdout}</pre>
                )}
                {verifyResult.stderr && (
                  <pre className="console-err">{verifyResult.stderr}</pre>
                )}
              </div>
            ) : (
              <p className="muted">Click "Run & Verify" or "Diagnose & Heal" to execute code in the sandbox.</p>
            )}
          </div>

          <div className="card">
            <div className="card-title">
              {healResult?.risk_level === "RISKY" ? (
                <ShieldAlert size={16} className="icon-risky" />
              ) : (
                <ShieldCheck size={16} className="icon-safe" />
              )}
              Diagnosis & Hybrid Autonomy
            </div>

            {healResult ? (
              <div className="diagnosis-box">
                <div className={`badge ${healResult.risk_level === "SAFE" ? "badge-safe" : "badge-risky"}`}>
                  {healResult.risk_level} PATCH
                </div>

                <h4>Root Cause</h4>
                <p>{healResult.root_cause}</p>

                <h4>Explanation</h4>
                <p>{healResult.explanation}</p>

                <h4>Autonomy Assessment</h4>
                <ul>
                  {healResult.risk_reasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="muted">No diagnosis yet. Submit buggy code to inspect root cause and patch risk.</p>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}