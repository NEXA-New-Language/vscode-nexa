import * as fs from 'fs';
import * as path from 'path';

export type CheckSeverity = 'error' | 'warning';

export interface ParsedDiagnostic {
  /** File path exactly as reported by nexa (absolute or relative). */
  file: string;
  /** 1-based line number. */
  line: number;
  /** 1-based column number. */
  col: number;
  /** Length of the underlined span, from the caret run. */
  length: number;
  severity: CheckSeverity;
  /** e.g. "Syntax Error", "Semantic Error". */
  kind: string;
  /** Message plus hint, if any, joined with newlines. */
  message: string;
}

const KIND_RE = /^(Error|Warning): (.+)$/;
const LOC_RE = /^(.+):(\d+):(\d+)$/;
const CARET_RE = /(\^+)/;
const NO_PROJECT_RE = /Could not find 'nexa\.toml'/;

/**
 * True when nexa check failed because no NEXA project (nexa.toml) was found.
 * The extension shows a hint for this instead of a diagnostic.
 */
export function isNoProjectError(output: string): boolean {
  return NO_PROJECT_RE.test(output);
}

/**
 * Parse the stderr of a failed `nexa check` run.
 *
 * The compiler renders one diagnostic (it stops at the first error):
 *
 *   Error: Semantic Error
 *
 *   /path/to/main.nexa:2:7
 *
 *   print(y)
 *         ^
 *
 *   Undefined variable 'y'.
 *   Declare the variable before using it.
 *
 * Returns [] when the output holds no diagnostic (success output, a
 * no-project error, or an unrecognized shape).
 */
export function parseCheckOutput(output: string): ParsedDiagnostic[] {
  const lines = output.split(/\r?\n/);

  let kindIdx = -1;
  let severity: CheckSeverity = 'error';
  let kind = '';
  for (let i = 0; i < lines.length; i++) {
    const m = KIND_RE.exec(lines[i]);
    if (m) {
      kindIdx = i;
      severity = m[1] === 'Warning' ? 'warning' : 'error';
      kind = m[2].trim();
      break;
    }
  }
  if (kindIdx < 0) {
    return [];
  }

  // The `file:line:col` line follows the kind line (with a blank line).
  let locIdx = -1;
  let file = '';
  let line = 1;
  let col = 1;
  for (let i = kindIdx + 1; i < Math.min(lines.length, kindIdx + 6); i++) {
    const m = LOC_RE.exec(lines[i].trim());
    if (m) {
      locIdx = i;
      file = m[1];
      line = parseInt(m[2], 10);
      col = parseInt(m[3], 10);
      break;
    }
  }
  if (locIdx < 0) {
    return [];
  }

  // Skip blanks, then the source line, then the caret line.
  let i = locIdx + 1;
  while (i < lines.length && lines[i].trim() === '') {
    i++;
  }
  i++; // the source line
  let length = 1;
  let msgStart = i;
  if (i < lines.length) {
    const caret = CARET_RE.exec(lines[i]);
    if (caret) {
      length = Math.max(1, caret[1].length);
      msgStart = i + 1;
    }
  }
  const message = lines.slice(msgStart).join('\n').trim();

  return [{ file, line, col, length, severity, kind, message: message || kind }];
}

/**
 * Walk up from a directory looking for nexa.toml, mirroring the
 * compiler's own project-root search. Returns undefined when none is found.
 */
export function findProjectRoot(startDir: string): string | undefined {
  let dir = path.resolve(startDir);
  for (;;) {
    if (fs.existsSync(path.join(dir, 'nexa.toml'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return undefined;
    }
    dir = parent;
  }
}

/** Resolve a diagnostic's file path against the project root when relative. */
export function resolveDiagnosticFile(file: string, projectRoot: string): string {
  return path.isAbsolute(file) ? file : path.resolve(projectRoot, file);
}
