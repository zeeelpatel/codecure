const langEl = document.getElementById("language");
const codeEl = document.getElementById("codeInput");
const errorEl = document.getElementById("errorInput");
const apiUrlEl = document.getElementById("apiUrl");
const statusEl = document.getElementById("status");
const resultBox = document.getElementById("resultBox");
const riskBadge = document.getElementById("riskBadge");
const verifyBadge = document.getElementById("verifyBadge");
const rootCauseEl = document.getElementById("rootCause");
const patchedCodeEl = document.getElementById("patchedCode");

const grabBtn = document.getElementById("grabBtn");
const healBtn = document.getElementById("healBtn");
const copyBtn = document.getElementById("copyBtn");

// Load saved API URL
chrome.storage.local.get(["apiBaseUrl"], (res) => {
  if (res.apiBaseUrl) apiUrlEl.value = res.apiBaseUrl;
});

apiUrlEl.addEventListener("change", () => {
  chrome.storage.local.set({ apiBaseUrl: apiUrlEl.value.trim() });
});

function showStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.className = isError ? "status error" : "status";
}

function hideStatus() {
  statusEl.className = "status hidden";
}

// Runs inside the active web IDE tab to extract code from Monaco, CodeMirror, Ace, or textarea
function extractCodeFromPage() {
  // 1. Monaco Editor (LeetCode, CodeSandbox, VS Code Web, CodeCure Web)
  const monacoLines = document.querySelectorAll(".view-lines .view-line");
  if (monacoLines.length > 0) {
    return Array.from(monacoLines)
      .map((line) => line.textContent)
      .join("\n");
  }

  // 2. CodeMirror 6 (Replit, modern web editors)
  const cm6Lines = document.querySelectorAll(".cm-content .cm-line");
  if (cm6Lines.length > 0) {
    return Array.from(cm6Lines)
      .map((line) => line.textContent)
      .join("\n");
  }

  // 3. Ace Editor (OnlineGDB, Programiz, JDoodle)
  const aceLines = document.querySelectorAll(".ace_line");
  if (aceLines.length > 0) {
    return Array.from(aceLines)
      .map((line) => line.textContent)
      .join("\n");
  }

  // 4. Fallback: largest visible textarea
  const areas = Array.from(document.querySelectorAll("textarea")).filter((t) => t.value.trim().length > 0);
  if (areas.length > 0) {
    areas.sort((a, b) => b.value.length - a.value.length);
    return areas[0].value;
  }

  return "";
}

grabBtn.addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractCodeFromPage,
    });

    const extracted = results?.[0]?.result || "";
    if (extracted.trim()) {
      codeEl.value = extracted;
      showStatus("Code captured from active page.");
    } else {
      showStatus("No supported editor detected on this page. Paste code manually.", true);
    }
  } catch (err) {
    showStatus(`Could not read page: ${err.message}`, true);
  }
});

healBtn.addEventListener("click", () => {
  const code = codeEl.value.trim();
  if (!code) {
    showStatus("Paste code or click 'Grab Code from Page' first.", true);
    return;
  }

  healBtn.disabled = true;
  resultBox.classList.add("hidden");
  showStatus("Diagnosing, healing & verifying in sandbox...");

  chrome.runtime.sendMessage(
    {
      type: "CODECURE_HEAL",
      apiBaseUrl: apiUrlEl.value.trim() || "https://codecure-api-5uri.onrender.com",
      payload: {
        language: langEl.value,
        code,
        error_message: errorEl.value.trim() || undefined,
        auto_verify: true,
      },
    },
    (response) => {
      healBtn.disabled = false;
      if (!response || !response.ok) {
        showStatus(response?.error || "Failed to reach CodeCure backend.", true);
        return;
      }

      const data = response.data;
      hideStatus();
      resultBox.classList.remove("hidden");

      riskBadge.textContent = `${data.risk_level} PATCH`;
      riskBadge.className = `badge ${data.risk_level === "SAFE" ? "badge-safe" : "badge-risky"}`;

      if (data.verification) {
        verifyBadge.textContent = data.verification.verified
          ? "VERIFIED (EXIT 0)"
          : `EXIT ${data.verification.exit_code}`;
        verifyBadge.className = `badge ${data.verification.verified ? "badge-safe" : "badge-err"}`;
      } else {
        verifyBadge.textContent = "UNVERIFIED";
        verifyBadge.className = "badge badge-risky";
      }

      rootCauseEl.textContent = data.root_cause;
      patchedCodeEl.textContent = data.patched_code;
    }
  );
});

copyBtn.addEventListener("click", async () => {
  await navigator.clipboard.writeText(patchedCodeEl.textContent || "");
  showStatus("Patched code copied to clipboard.");
});