import * as child_process from 'child_process';
import * as path from 'path';
import * as vscode from 'vscode';
import {
  findProjectRoot,
  isNoProjectError,
  parseCheckOutput,
  resolveDiagnosticFile,
} from './check';

const CHECK_TIMEOUT_MS = 30000;
const SAVE_DEBOUNCE_MS = 300;

let diagnostics: vscode.DiagnosticCollection;
let output: vscode.OutputChannel;
let statusBar: vscode.StatusBarItem;
let currentProcess: child_process.ChildProcess | undefined;
let pendingTimer: NodeJS.Timeout | undefined;

export function activate(context: vscode.ExtensionContext): void {
  diagnostics = vscode.languages.createDiagnosticCollection('nexa');
  output = vscode.window.createOutputChannel('NEXA');
  statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = 'nexa.check';
  statusBar.text = 'NEXA';
  statusBar.tooltip = 'NEXA: run ilico check';
  statusBar.show();

  context.subscriptions.push(diagnostics, output, statusBar);
  context.subscriptions.push(
    vscode.commands.registerCommand('nexa.check', () => {
      const editor = vscode.window.activeTextEditor;
      if (editor && editor.document.languageId === 'nexa') {
        void runCheck(editor.document);
      }
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.languageId === 'nexa' && getConfig().checkOnSave) {
        scheduleCheck(doc);
      }
    }),
    vscode.workspace.onDidOpenTextDocument((doc) => {
      if (doc.languageId === 'nexa' && getConfig().checkOnOpen) {
        scheduleCheck(doc);
      }
    }),
  );

  // Check the .nexa file that is already open, if any.
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.languageId === 'nexa' && getConfig().checkOnOpen) {
    void runCheck(editor.document);
  }
}

export function deactivate(): void {
  currentProcess?.kill();
  if (pendingTimer) {
    clearTimeout(pendingTimer);
  }
}

interface NexaConfig {
  executablePath: string;
  checkOnSave: boolean;
  checkOnOpen: boolean;
}

function getConfig(): NexaConfig {
  const cfg = vscode.workspace.getConfiguration('nexa');
  return {
    executablePath: cfg.get<string>('executablePath', 'ilico') || 'ilico',
    checkOnSave: cfg.get<boolean>('checkOnSave', true),
    checkOnOpen: cfg.get<boolean>('checkOnOpen', true),
  };
}

function scheduleCheck(doc: vscode.TextDocument): void {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
  }
  pendingTimer = setTimeout(() => {
    void runCheck(doc);
  }, SAVE_DEBOUNCE_MS);
}

function setStatus(text: string, tooltip: string): void {
  statusBar.text = text;
  statusBar.tooltip = tooltip;
}

async function runCheck(doc: vscode.TextDocument): Promise<void> {
  const projectRoot = findProjectRoot(path.dirname(doc.uri.fsPath));
  if (!projectRoot) {
    output.appendLine(
      `[ilico] ${doc.uri.fsPath} is not inside a NEXA project (no ilico.toml found above it). ` +
        'ilico check needs a project — run `ilico init` to create one.',
    );
    setStatus('NEXA —', 'Not in a NEXA project (ilico.toml not found)');
    return;
  }

  // A new check cancels the one still running.
  currentProcess?.kill();
  setStatus('NEXA …', 'Running ilico check…');

  const exe = getConfig().executablePath;
  const result = await runProcess(exe, ['check'], projectRoot);

  if (result.spawnError) {
    output.appendLine(`[ilico] Could not run '${exe}': ${result.spawnError}`);
    setStatus('NEXA ?', `'${exe}' not found — install ilico or set nexa.executablePath`);
    void vscode.window
      .showWarningMessage(
        `NEXA: '${exe}' not found. Install ilico or set nexa.executablePath.`,
        'Open Settings',
      )
      .then((choice) => {
        if (choice === 'Open Settings') {
          void vscode.commands.executeCommand(
            'workbench.action.openSettings',
            'nexa.executablePath',
          );
        }
      });
    return;
  }

  if (result.code === 0) {
    clearDiagnosticsUnder(projectRoot);
    setStatus('NEXA ✓', 'ilico check: no errors');
    return;
  }

  const combined = `${result.stdout}\n${result.stderr}`;
  if (isNoProjectError(combined)) {
    output.appendLine('[ilico] ilico check could not find ilico.toml. Is this file in a NEXA project?');
    setStatus('NEXA —', 'ilico check: no ilico.toml found');
    return;
  }

  const parsed = parseCheckOutput(result.stderr);
  if (parsed.length === 0) {
    output.appendLine('[ilico] ilico check failed, but its output could not be parsed:');
    output.appendLine(result.stderr || result.stdout);
    output.show(true);
    setStatus('NEXA ?', 'ilico check failed (unparsed output — see NEXA output)');
    return;
  }

  clearDiagnosticsUnder(projectRoot);
  // Group by file: diagnostics.set replaces a file's entries, so
  // several errors in one file must be set together.
  const byFile = new Map<string, vscode.Diagnostic[]>();
  for (const d of parsed) {
    const filePath = resolveDiagnosticFile(d.file, projectRoot);
    const start = new vscode.Position(Math.max(0, d.line - 1), Math.max(0, d.col - 1));
    const end = new vscode.Position(
      Math.max(0, d.line - 1),
      Math.max(0, d.col - 1) + Math.max(1, d.length),
    );
    const severity =
      d.severity === 'warning'
        ? vscode.DiagnosticSeverity.Warning
        : vscode.DiagnosticSeverity.Error;
    const list = byFile.get(filePath) ?? [];
    list.push(
      new vscode.Diagnostic(new vscode.Range(start, end), `${d.kind}: ${d.message}`, severity),
    );
    byFile.set(filePath, list);
  }
  for (const [filePath, diags] of byFile) {
    diagnostics.set(vscode.Uri.file(filePath), diags);
  }
  setStatus(
    'NEXA ✗',
    `ilico check: ${parsed.length} error${parsed.length > 1 ? 's' : ''} — ${parsed[0].kind}`,
  );
}

function clearDiagnosticsUnder(projectRoot: string): void {
  diagnostics.forEach((uri) => {
    if (uri.fsPath === projectRoot || uri.fsPath.startsWith(projectRoot + path.sep)) {
      diagnostics.delete(uri);
    }
  });
}

interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
  spawnError?: string;
}

function runProcess(exe: string, args: string[], cwd: string): Promise<ProcessResult> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (r: ProcessResult): void => {
      if (!settled) {
        settled = true;
        resolve(r);
      }
    };
    let child: child_process.ChildProcess;
    try {
      child = child_process.spawn(exe, args, { cwd });
    } catch (err) {
      finish({ code: null, stdout, stderr, spawnError: String(err) });
      return;
    }
    currentProcess = child;
    const timer = setTimeout(() => {
      child.kill();
      finish({ code: null, stdout, stderr, spawnError: 'timed out' });
    }, CHECK_TIMEOUT_MS);
    child.stdout?.on('data', (d: Buffer) => {
      stdout += d.toString();
    });
    child.stderr?.on('data', (d: Buffer) => {
      stderr += d.toString();
    });
    child.on('error', (err: Error) => {
      clearTimeout(timer);
      finish({ code: null, stdout, stderr, spawnError: err.message });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (currentProcess === child) {
        currentProcess = undefined;
      }
      finish({ code, stdout, stderr });
    });
  });
}
