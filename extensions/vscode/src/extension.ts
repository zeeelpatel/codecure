import * as vscode from "vscode";
import * as path from "path";

interface VerificationResult {
  verified: boolean;
  stdout: string;
  stderr: string;
  exit_code: number;
  runtime_used: string;
}

interface HealResponse {
  language: string;
  detected_error: string;
  root_cause: string;
  explanation: string;
  patched_code: string;
  unified_diff: string;
  risk_level: "SAFE" | "RISKY";
  risk_reasons: string[];
  requires_approval: boolean;
  verification?: VerificationResult | null;
}

const PATCH_SCHEME = "codecure-patch";
let reportPanel: vscode.WebviewPanel | undefined;

class PatchContentProvider implements vscode.TextDocumentContentProvider {
  private patches = new Map<string, string>();
  private onDidChangeEmitter = new vscode.EventEmitter<vscode.Uri>();
  onDidChange = this.onDidChangeEmitter.event;

  setPatch(uri: vscode.Uri, content: string) {
    this.patches.set(uri.toString(), content);
    this.onDidChangeEmitter.fire(uri);
  }

  provideTextDocumentContent(uri: vscode.Uri): string {
    return this.patches.get(uri.toString()) ?? "";
  }
}

class CodeCureQuickFixProvider implements vscode.CodeActionProvider {
  static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix];

  provideCodeActions(
    _document: vscode.TextDocument,
    _range: vscode.Range,
    context: vscode.CodeActionContext
  ): vscode.CodeAction[] {
    if (context.diagnostics.length === 0) {
      return [];
    }

    const action = new vscode.CodeAction(
      "CodeCure: Diagnose & Heal File",
      vscode.CodeActionKind.QuickFix
    );
    action.command = {
      command: "codecure.healFile",
      title: "CodeCure: Diagnose & Heal File",
    };
    action.isPreferred = true;
    return [action];
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDiffHtml(diff: string): string {
  if (!diff || !diff.trim()) {
    return `<div class="muted">No diff lines returned.</div>`;
  }
  return diff
    .split(/\r?\n/)
    .map((line) => {
      const safe = escapeHtml(line) || " ";
      if (line.startsWith("+") && !line.startsWith("+++")) {
        return `<div class="diff-line diff-add">${safe}</div>`;
      }
      if (line.startsWith("-") && !line.startsWith("---")) {
        return `<div class="diff-line diff-del">${safe}</div>`;
      }
      if (line.startsWith("@@")) {
        return `<div class="diff-line diff-hunk">${safe}</div>`;
      }
      return `<div class="diff-line">${safe}</div>`;
    })
    .join("");
}

function showHealReportSplitTab(
  fileName: string,
  statusLabel: string,
  result: HealResponse,
  verifyTag: string
) {
  const shortName = path.basename(fileName);

  if (reportPanel) {
    reportPanel.title = `CodeCure Report: ${shortName}`;
    reportPanel.reveal(vscode.ViewColumn.Beside, true);
  } else {
    reportPanel = vscode.window.createWebviewPanel(
      "codecureHealReport",
      `CodeCure Report: ${shortName}`,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: false }
    );
    reportPanel.onDidDispose(() => {
      reportPanel = undefined;
    });
  }

  const isSafe = result.risk_level === "SAFE";
  const isVerified = Boolean(result.verification?.verified);
  const stdout = result.verification?.stdout?.trim() || "";
  const stderr = result.verification?.stderr?.trim() || "";

  reportPanel.webview.html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  body {
    font-family: var(--vscode-font-family);
    color: var(--vscode-foreground);
    background: var(--vscode-editor-background);
    padding: 18px 20px;
    line-height: 1.5;
  }
  .header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    border-bottom: 1px solid var(--vscode-panel-border);
    padding-bottom: 12px;
    margin-bottom: 16px;
  }
  .title { font-size: 16px; font-weight: 700; }
  .meta { font-size: 12px; opacity: 0.75; margin-top: 2px; }
  .badges { display: flex; gap: 8px; flex-wrap: wrap; }
  .badge {
    font-size: 11px;
    font-weight: 600;
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid transparent;
  }
  .badge-safe { background: rgba(63, 185, 80, 0.16); color: #3fb950; border-color: rgba(63, 185, 80, 0.4); }
  .badge-risky { background: rgba(210, 153, 34, 0.16); color: #d29922; border-color: rgba(210, 153, 34, 0.4); }
  .badge-ok { background: rgba(47, 129, 247, 0.16); color: #58a6ff; border-color: rgba(47, 129, 247, 0.4); }
  .badge-fail { background: rgba(248, 81, 73, 0.16); color: #f85149; border-color: rgba(248, 81, 73, 0.4); }
  .card {
    background: var(--vscode-sideBar-background);
    border: 1px solid var(--vscode-panel-border);
    border-radius: 8px;
    padding: 12px 14px;
    margin-bottom: 14px;
  }
  .card-title {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    opacity: 0.75;
    margin-bottom: 6px;
  }
  pre {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-word;
    font-family: var(--vscode-editor-font-family);
    font-size: 12.5px;
  }
  .diff-box {
    font-family: var(--vscode-editor-font-family);
    font-size: 12.5px;
    border-radius: 6px;
    overflow-x: auto;
  }
  .diff-line { padding: 1px 8px; white-space: pre; }
  .diff-add { background: rgba(46, 160, 67, 0.22); color: #7ee787; }
  .diff-del { background: rgba(248, 81, 73, 0.22); color: #ffa198; }
  .diff-hunk { color: #58a6ff; opacity: 0.85; }
  .muted { opacity: 0.65; font-style: italic; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">CodeCure — ${escapeHtml(statusLabel)}</div>
      <div class="meta">${escapeHtml(shortName)} &bull; ${escapeHtml(result.language)}</div>
    </div>
    <div class="badges">
      <span class="badge ${isSafe ? "badge-safe" : "badge-risky"}">${escapeHtml(result.risk_level)}</span>
      <span class="badge ${isVerified ? "badge-ok" : "badge-fail"}">${escapeHtml(verifyTag)}</span>
    </div>
  </div>

  <div class="card">
    <div class="card-title">Detected Error</div>
    <pre>${escapeHtml(result.detected_error || "Auto-detected via AI/sandbox")}</pre>
  </div>

  <div class="card">
    <div class="card-title">Root Cause (Healed)</div>
    <div>${escapeHtml(result.root_cause)}</div>
  </div>

  <div class="card">
    <div class="card-title">What Was Fixed</div>
    <div>${escapeHtml(result.explanation)}</div>
  </div>

  ${
    stdout || stderr
      ? `<div class="card">
          <div class="card-title">Sandbox Output</div>
          <pre>${escapeHtml(stdout || stderr)}</pre>
        </div>`
      : ""
  }

  <div class="card">
    <div class="card-title">Changes Applied (Diff)</div>
    <div class="diff-box">${formatDiffHtml(result.unified_diff)}</div>
  </div>
</body>
</html>`;
}

async function applyFullDocumentEdit(document: vscode.TextDocument, newCode: string) {
  const edit = new vscode.WorkspaceEdit();
  const fullRange = new vscode.Range(
    document.positionAt(0),
    document.positionAt(document.getText().length)
  );
  edit.replace(document.uri, fullRange, newCode);
  await vscode.workspace.applyEdit(edit);
}

export function activate(context: vscode.ExtensionContext) {
  const patchProvider = new PatchContentProvider();
  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(PATCH_SCHEME, patchProvider)
  );

  context.subscriptions.push(
    vscode.languages.registerCodeActionsProvider(
      { scheme: "file" },
      new CodeCureQuickFixProvider(),
      { providedCodeActionKinds: CodeCureQuickFixProvider.providedCodeActionKinds }
    )
  );

  const statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100
  );
  statusBarItem.command = "codecure.healFile";
  statusBarItem.text = "$(sparkle) CodeCure";
  statusBarItem.tooltip = "CodeCure: Diagnose, Heal & Verify Active File (Ctrl+Alt+H)";
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  const healCommand = vscode.commands.registerCommand("codecure.healFile", async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage("CodeCure: Open a source code file first.");
      return;
    }

    const document = editor.document;
    const code = document.getText();
    const language = document.languageId;

    const diagnostics = vscode.languages
      .getDiagnostics(document.uri)
      .map((d) => `Line ${d.range.start.line + 1}: ${d.message}`)
      .join("\n");

    const config = vscode.workspace.getConfiguration("codecure");
    const apiBaseUrl = (
      config.get<string>("apiBaseUrl") || "https://codecure-api-5uri.onrender.com"
    ).replace(/\/$/, "");
    const autoApplySafe = config.get<boolean>("autoApplySafe") ?? true;

    statusBarItem.text = "$(sync~spin) CodeCure: Healing...";

    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: "CodeCure: Diagnosing, healing & verifying...",
        cancellable: false,
      },
      async () => {
        try {
          const response = await fetch(`${apiBaseUrl}/api/v1/heal`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              language,
              code,
              error_message: diagnostics || undefined,
              auto_verify: true,
            }),
          });

          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`API ${response.status}: ${errText}`);
          }

          const result = (await response.json()) as HealResponse;
          const verifyTag = result.verification
            ? result.verification.verified
              ? "Verified (Exit 0)"
              : `Sandbox Exit ${result.verification.exit_code}`
            : "Unverified";

          if (result.risk_level === "SAFE" && !result.requires_approval && autoApplySafe) {
            await applyFullDocumentEdit(document, result.patched_code);
            showHealReportSplitTab(document.fileName, "Auto-Healed", result, verifyTag);
            vscode.window.showInformationMessage(
              `CodeCure Healed [${verifyTag}]: ${result.root_cause}`
            );
            return;
          }

          const patchUri = vscode.Uri.parse(
            `${PATCH_SCHEME}:/CodeCure-Patch-${Date.now()}.${language}`
          );
          patchProvider.setPatch(patchUri, result.patched_code);

          await vscode.commands.executeCommand(
            "vscode.diff",
            document.uri,
            patchUri,
            `CodeCure Diff [${result.risk_level} | ${verifyTag}]`
          );

          const choice = await vscode.window.showWarningMessage(
            `CodeCure [${result.risk_level}]: ${result.root_cause}`,
            "Approve & Apply",
            "Show Report",
            "Reject"
          );

          if (choice === "Approve & Apply") {
            await applyFullDocumentEdit(document, result.patched_code);
            showHealReportSplitTab(document.fileName, "Approved & Healed", result, verifyTag);
            vscode.window.showInformationMessage(`CodeCure Healed: ${result.root_cause}`);
          } else if (choice === "Show Report") {
            showHealReportSplitTab(document.fileName, "Pending Approval", result, verifyTag);
          } else {
            vscode.window.showInformationMessage("CodeCure: Patch rejected.");
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`CodeCure failed: ${msg}`);
        } finally {
          statusBarItem.text = "$(sparkle) CodeCure";
        }
      }
    );
  });

  context.subscriptions.push(healCommand);
}

export function deactivate() {}