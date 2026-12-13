const DEFAULT_API_URL = "https://codecure-api-5uri.onrender.com";

function applyCodeInPage(newCode) {
  // 1. Ace Editor (Programiz bundled env.editor, OnlineGDB, JDoodle)
  const aceEl = document.querySelector(".ace_editor");
  if (aceEl) {
    try {
      const editor = aceEl.env?.editor || (window.ace ? window.ace.edit(aceEl) : null);
      if (editor && typeof editor.setValue === "function") {
        editor.setValue(newCode, -1);
        return { applied: true, editor: "Ace" };
      }
    } catch (_) {}
  }

  // 2. Monaco Editor (LeetCode, CodeChef, OneCompiler)
  if (window.monaco?.editor?.getModels) {
    try {
      const models = window.monaco.editor.getModels();
      if (models.length > 0) {
        models[0].setValue(newCode);
        return { applied: true, editor: "Monaco" };
      }
    } catch (_) {}
  }

  // 3. CodeMirror 5
  const cm5 = document.querySelector(".CodeMirror");
  if (cm5 && cm5.CodeMirror) {
    try {
      cm5.CodeMirror.setValue(newCode);
      return { applied: true, editor: "CodeMirror 5" };
    } catch (_) {}
  }

  // 4. CodeMirror 6 (Replit, etc.)
  const cm6 = document.querySelector(".cm-content");
  if (cm6 && cm6.cmView && cm6.cmView.view) {
    try {
      const view = cm6.cmView.view;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: newCode }
      });
      return { applied: true, editor: "CodeMirror 6" };
    } catch (_) {}
  }

  // 5. Standard Textarea fallback
  const textareas = Array.from(document.querySelectorAll("textarea"))
    .filter((t) => t.offsetParent !== null)
    .sort((a, b) => b.value.length - a.value.length);

  if (textareas.length > 0) {
    const ta = textareas[0];
    ta.value = newCode;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    ta.dispatchEvent(new Event("change", { bubbles: true }));
    return { applied: true, editor: "Textarea" };
  }

  return { applied: false, editor: "Unknown" };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "CODECURE_HEAL") {
    (async () => {
      try {
        const stored = await chrome.storage.sync.get(["apiBaseUrl"]);
        const apiBaseUrl = (stored.apiBaseUrl || DEFAULT_API_URL).replace(/\/$/, "");

        const res = await fetch(`${apiBaseUrl}/api/v1/heal`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            language: message.payload.language,
            code: message.payload.code,
            auto_verify: true
          })
        });

        if (!res.ok) {
          const errText = await res.text();
          sendResponse({ ok: false, error: `API ${res.status}: ${errText}` });
          return;
        }

        const data = await res.json();
        sendResponse({ ok: true, data });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        });
      }
    })();
    return true;
  }

  if (message?.type === "CODECURE_APPLY") {
    (async () => {
      try {
        const tabId = sender.tab?.id;
        if (!tabId) {
          sendResponse({ ok: false, error: "No active tab found." });
          return;
        }
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          world: "MAIN",
          func: applyCodeInPage,
          args: [message.code]
        });
        const outcome = results?.[0]?.result || { applied: false, editor: "Unknown" };
        sendResponse({ ok: true, ...outcome });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        });
      }
    })();
    return true;
  }
});