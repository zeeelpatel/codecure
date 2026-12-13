# CodeCure — Self-Healing AI Code Assistant

**Diagnoses. Heals. Verifies.**

CodeCure automatically detects syntax and runtime errors in your active editor, generates a minimal fix using Gemini, verifies the patched code in an isolated sandbox, and displays a split-tab report with the root cause, sandbox output, and unified diff.

## Features
- **Status Bar Trigger:** Click `✦ CodeCure` in the bottom-right status bar or press `Ctrl+Alt+H`.
- **Safe vs. Risky Guardrails:** Automatically applies verified `SAFE` fixes and opens a side-by-side diff approval prompt for `RISKY` changes.
- **Split-Tab Healed Report:** View the exact detected error, root cause, fix explanation, and sandbox execution output beside your code.

## Links
- **Web Playground:** https://codecure-nine.vercel.app
- **Source Code:** https://github.com/zeeelpatel/codecure