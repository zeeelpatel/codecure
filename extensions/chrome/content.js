(() => {
  if (document.getElementById("codecure-floating-root")) return;

  // --- Extract code from Ace, CodeMirror 5/6, Monaco, or Textarea ---
  function extractEditorCode() {
    // 1. Ace Editor (Programiz, OnlineGDB, JDoodle)
    const aceLines = document.querySelectorAll(".ace_editor .ace_line");
    if (aceLines.length > 0) {
      return Array.from(aceLines).map((l) => l.innerText.replace(/\u00a0/g, " ")).join("\n");
    }

    // 2. CodeMirror 6 (Replit, OneCompiler, etc.)
    const cm6Lines = document.querySelectorAll(".cm-content .cm-line");
    if (cm6Lines.length > 0) {
      return Array.from(cm6Lines).map((l) => l.innerText.replace(/\u00a0/g, " ")).join("\n");
    }

    // 3. CodeMirror 5
    const cm5Lines = document.querySelectorAll(".CodeMirror-code .CodeMirror-line");
    if (cm5Lines.length > 0) {
      return Array.from(cm5Lines).map((l) => l.innerText.replace(/\u200B/g, "")).join("\n");
    }

    // 4. Monaco Editor (LeetCode, CodeChef, etc.)
    const monacoLines = document.querySelectorAll(".monaco-editor .view-lines .view-line");
    if (monacoLines.length > 0) {
      return Array.from(monacoLines).map((l) => l.innerText.replace(/\u00a0/g, " ")).join("\n");
    }

    // 5. Fallback: largest visible textarea
    const textareas = Array.from(document.querySelectorAll("textarea"))
      .filter((t) => t.offsetParent !== null && t.value.trim().length > 0)
      .sort((a, b) => b.value.length - a.value.length);

    if (textareas.length > 0) {
      return textareas[0].value;
    }

    return "";
  }

  // --- Detect programming language from URL / code heuristics ---
  function detectLanguage(code) {
    const url = window.location.href.toLowerCase();
    if (url.includes("python")) return "python";
    if (url.includes("cpp") || url.includes("c++")) return "cpp";
    if (url.includes("java") && !url.includes("javascript")) return "java";
    if (url.includes("javascript") || url.includes("js")) return "javascript";
    if (url.includes("typescript")) return "typescript";
    if (url.includes("golang") || url.includes("/go")) return "go";
    if (url.includes("rust")) return "rust";
    if (url.includes("/c-") || url.includes("/c/")) return "c";

    if (/#include\s*<iostream>/.test(code) || /std::/.test(code)) return "cpp";
    if (/#include\s*<stdio\.h>/.test(code) || /\bprintf\s*\(/.test(code)) return "c";
    if (/public\s+class\s+/.test(code) || /System\.out\.print/.test(code)) return "java";
    if (/\bdef\s+\w+\s*\(/.test(code) || /^\s*print\s*\(/m.test(code)) return "python";
    if (/\bconsole\.log\s*\(/.test(code) || /\bconst\s+\w+\s*=/.test(code)) return "javascript";

    return "python";
  }

  // --- Mount isolated Shadow DOM UI ---
  const host = document.createElement("div");
  host.id = "codecure-floating-root";
  host.style.position = "fixed";
  host.style.bottom = "22px";
  host.style.right = "22px";
  host.style.zIndex = "2147483647";
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .fab {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: linear-gradient(135deg, #2f81f7, #1f6feb);
        color: #ffffff;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 999px;
        padding: 10px 16px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      .fab:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(47, 129, 247, 0.45); }
      .fab:disabled { opacity: 0.75; cursor: wait; transform: none; }

      .panel {
        display: none;
        position: fixed;
        bottom: 72px;
        right: 22px;
        width: 420px;
        max-width: calc(100vw - 32px);
        max-height: 75vh;
        overflow-y: auto;
        background: #0d1117;
        color: #e6edf3;
        border: 1px solid #30363d;
        border-radius: 12px;
        box-shadow: 0 16px 48px rgba(0, 0, 0, 0.6);
        padding: 16px;
      }
      .panel.open { display: block; }
      .panel-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid #21262d;
        padding-bottom: 10px;
        margin-bottom: 12px;
      }
      .brand { font-weight: 700; font-size: 14px; color: #58a6ff; }
      .close-btn {
        background: transparent;
        border: none;
        color: #8b949e;
        font-size: 18px;
        cursor: pointer;
        line-height: 1;
      }
      .close-btn:hover { color: #ffffff; }
      .badges { display: flex; gap: 6px; margin-bottom: 12px; flex-wrap: wrap; }
      .badge {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 999px;
      }
      .safe { background: rgba(63, 185, 80, 0.18); color: #3fb950; border: 1px solid rgba(63, 185, 80, 0.4); }
      .risky { background: rgba(210, 153, 34, 0.18); color: #d29922; border: 1px solid rgba(210, 153, 34, 0.4); }
      .ok { background: rgba(47, 129, 247, 0.18); color: #58a6ff; border: 1px solid rgba(47, 129, 247, 0.4); }
      .err { background: rgba(248, 81, 73, 0.18); color: #f85149; border: 1px solid rgba(248, 81, 73, 0.4); }
      .section-label {
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #8b949e;
        margin: 10px 0 4px;
        font-weight: 700;
      }
      .text-box { font-size: 13px; line-height: 1.45; color: #c9d1d9; }
      pre {
        background: #161b22;
        border: 1px solid #30363d;
        border-radius: 8px;
        padding: 10px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px;
        overflow-x: auto;
        white-space: pre-wrap;
        word-break: break-word;
        margin: 6px 0 0;
        color: #e6edf3;
      }
      .actions { display: flex; gap: 8px; margin-top: 12px; }
      .btn {
        flex: 1;
        padding: 8px 12px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        border: 1px solid #30363d;
      }
      .btn-primary { background: #238636; color: #ffffff; border-color: #2ea043; }
      .btn-primary:hover { background: #2ea043; }
      .error-msg {
        background: rgba(248, 81, 73, 0.12);
        border: 1px solid rgba(248, 81, 73, 0.4);
        color: #ffa198;
        padding: 10px;
        border-radius: 8px;
        font-size: 12.5px;
      }
    </style>

    <div id="cc-panel" class="panel">
      <div class="panel-header">
        <span class="brand">&#10022; CodeCure Healed Report</span>
        <button id="cc-close" class="close-btn" title="Close">&times;</button>
      </div>
      <div id="cc-body"></div>
    </div>

    <button id="cc-fab" class="fab" title="Diagnose, Heal & Verify code on this page">
      <span>&#10022;</span>
      <span id="cc-fab-label">Heal with CodeCure</span>
    </button>
  `;

  const fab = shadow.getElementById("cc-fab");
  const fabLabel = shadow.getElementById("cc-fab-label");
  const panel = shadow.getElementById("cc-panel");
  const body = shadow.getElementById("cc-body");
  const closeBtn = shadow.getElementById("cc-close");

  closeBtn.addEventListener("click", () => panel.classList.remove("open"));

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  fab.addEventListener("click", () => {
    const code = extractEditorCode();
    if (!code || !code.trim()) {
      body.innerHTML = `<div class="error-msg">Could not detect code in the editor on this page. Try clicking inside the code editor first, or use the CodeCure toolbar popup.</div>`;
      panel.classList.add("open");
      return;
    }

    const language = detectLanguage(code);
    fab.disabled = true;
    fabLabel.textContent = "Healing...";

    chrome.runtime.sendMessage(
      { type: "CODECURE_HEAL", payload: { language, code } },
      (response) => {
        fab.disabled = false;
        fabLabel.textContent = "Heal with CodeCure";

        if (chrome.runtime.lastError || !response?.ok) {
          const msg = chrome.runtime.lastError?.message || response?.error || "Unknown error";
          body.innerHTML = `<div class="error-msg">CodeCure failed: ${escapeHtml(msg)}</div>`;
          panel.classList.add("open");
          return;
        }

        const r = response.data;
        const isSafe = r.risk_level === "SAFE";
        const verified = Boolean(r.verification?.verified);
        const verifyLabel = r.verification
          ? verified
            ? "Verified (Exit 0)"
            : `Exit ${r.verification.exit_code}`
          : "Unverified";

        body.innerHTML = `
          <div class="badges">
            <span class="badge ${isSafe ? "safe" : "risky"}">${escapeHtml(r.risk_level)}</span>
            <span class="badge ${verified ? "ok" : "err"}">${escapeHtml(verifyLabel)}</span>
            <span class="badge ok">${escapeHtml(r.language)}</span>
          </div>

          <div class="section-label">Root Cause (Healed)</div>
          <div class="text-box">${escapeHtml(r.root_cause)}</div>

          <div class="section-label">Explanation</div>
          <div class="text-box">${escapeHtml(r.explanation)}</div>

          ${
            r.verification?.stdout?.trim()
              ? `<div class="section-label">Sandbox Output</div><pre>${escapeHtml(r.verification.stdout.trim())}</pre>`
              : ""
          }

          <div class="section-label">Patched Code</div>
          <pre id="cc-patched">${escapeHtml(r.patched_code)}</pre>

          <div class="actions">
            <button id="cc-apply" class="btn btn-primary">Apply to Editor</button>
            <button id="cc-copy" class="btn" style="background:#21262d;color:#c9d1d9;">Copy</button>
          </div>
        `;

        const applyBtn = shadow.getElementById("cc-apply");
        applyBtn.addEventListener("click", () => {
          applyBtn.textContent = "Applying...";
          chrome.runtime.sendMessage(
            { type: "CODECURE_APPLY", code: r.patched_code },
            async (res) => {
              if (res?.ok && res.applied) {
                applyBtn.textContent = `Applied! (${res.editor})`;
                setTimeout(() => (applyBtn.textContent = "Apply to Editor"), 2500);
              } else {
                await navigator.clipboard.writeText(r.patched_code);
                applyBtn.textContent = "Copied (Press Ctrl+V)";
                setTimeout(() => (applyBtn.textContent = "Apply to Editor"), 2500);
              }
            }
          );
        });

        const copyBtn = shadow.getElementById("cc-copy");
        copyBtn.addEventListener("click", async () => {
          await navigator.clipboard.writeText(r.patched_code);
          copyBtn.textContent = "Copied!";
          setTimeout(() => (copyBtn.textContent = "Copy"), 2000);
        });

        panel.classList.add("open");
      }
    );
  });
})();