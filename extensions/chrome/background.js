chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== "CODECURE_HEAL") return;

  const { apiBaseUrl, payload } = message;
  const endpoint = `${apiBaseUrl.replace(/\/$/, "")}/api/v1/heal`;

  fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
    .then(async (res) => {
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`API ${res.status}: ${text}`);
      }
      return res.json();
    })
    .then((data) => sendResponse({ ok: true, data }))
    .catch((err) => sendResponse({ ok: false, error: err.message }));

  return true; // Keeps async message channel open
});