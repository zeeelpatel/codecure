import * as vscode from "vscode";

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
    const apiBaseUrl = (config.get<string>("apiBaseUrl") || "https://codecure-api-5uri.onrender.com").replace(/\/$/, "");
    const autoApplySafe = config.get<boolean>("autoApplySafe") ?? true;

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

          // Hybrid Autonomy: Auto-apply SAFE fixes when enabled
          if (result.risk_level === "SAFE" && !result.requires_approval && autoApplySafe) {
            await applyFullDocumentEdit(document, result.patched_code);
            vscode.window.showInformationMessage(
              `CodeCure [SAFE | ${verifyTag}]: ${result.root_cause}`
            );
            return;
          }

          // RISKY or manual review: Show native VS Code Diff view and ask approval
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
            `CodeCure [${result.risk_level}]: ${result.root_cause} (${result.risk_reasons.join("; ")})`,
            "Approve & Apply",
            "Reject"
          );

          if (choice === "Approve & Apply") {
            await applyFullDocumentEdit(document, result.patched_code);
            vscode.window.showInformationMessage("CodeCure: Patch approved and applied.");
          } else {
            vscode.window.showInformationMessage("CodeCure: Patch rejected.");
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`CodeCure failed: ${msg}`);
        }
      }
    );
  });

  context.subscriptions.push(healCommand);
}

export function deactivate() {}