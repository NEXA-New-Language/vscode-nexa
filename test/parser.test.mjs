// Parser tests for src/check.ts. Run with `npm test` (compiles first).
// Fixtures follow the real `ilico check` stderr shape (captured from the v1.5.0 `nexa check` release
// binary against a test project (except the Windows-path and warning cases,
// which are synthetic but follow the same rendered shape).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findProjectRoot, isNoProjectError, parseCheckOutput, resolveDiagnosticFile } from '../out/check.js';

const SEMANTIC_ERR = `Error: Semantic Error

/tmp/ilico-check-probe/src/main.nexa:2:7

print(y)
      ^

Undefined variable 'y'.
Declare the variable before using it.
`;

const SYNTAX_ERR = `Error: Syntax Error

/tmp/ilico-check-probe/src/main.nexa:1:6

let x: Int = "hello"
     ^

Expected '=' after variable name.
`;

const SYNTAX_ERR_HINT = `Error: Syntax Error

/tmp/ilico-check-probe/src/main.nexa:1:8

let x =
       ^

Unexpected token 'Newline' in expression.
Check your expression syntax.
`;

const NO_PROJECT_ERR = `Error: Could not find 'ilico.toml' in current directory or any parent directory.
Hint: Run 'ilico init' to create a project here.
`;

const WINDOWS_ERR = `Error: Semantic Error

C:\\Users\\rintaro\\demo\\src\\main.nexa:3:10

print(total)
         ^

Undefined variable 'total'.
Declare the variable before using it.
`;

const WARNING_OUT = `Warning: Unused Variable

/tmp/ilico-check-probe/src/main.nexa:1:5

let x = 5
    ^

Variable 'x' is never used.
`;

let n = 0;
function check(name, fn) {
  fn();
  n++;
  console.log(`ok ${n} - ${name}`);
}

// Semantic error: exact file, line, col, caret length, message + hint.
{
  const d = parseCheckOutput(SEMANTIC_ERR);
  assert.equal(d.length, 1);
  assert.equal(d[0].file, '/tmp/ilico-check-probe/src/main.nexa');
  assert.equal(d[0].line, 2);
  assert.equal(d[0].col, 7);
  assert.equal(d[0].length, 1);
  assert.equal(d[0].severity, 'error');
  assert.equal(d[0].kind, 'Semantic Error');
  assert.equal(d[0].message, "Undefined variable 'y'.\nDeclare the variable before using it.");
  check('semantic error parses exactly', () => {});
}

// Syntax error without a hint.
{
  const d = parseCheckOutput(SYNTAX_ERR);
  assert.equal(d.length, 1);
  assert.equal(d[0].line, 1);
  assert.equal(d[0].col, 6);
  assert.equal(d[0].length, 1);
  assert.equal(d[0].kind, 'Syntax Error');
  assert.equal(d[0].message, "Expected '=' after variable name.");
  check('syntax error parses exactly', () => {});
}

// Syntax error with a hint line after the message.
{
  const d = parseCheckOutput(SYNTAX_ERR_HINT);
  assert.equal(d.length, 1);
  assert.equal(d[0].line, 1);
  assert.equal(d[0].col, 8);
  assert.equal(
    d[0].message,
    "Unexpected token 'Newline' in expression.\nCheck your expression syntax.",
  );
  check('syntax error with hint parses exactly', () => {});
}

// Success output has no diagnostic.
{
  const d = parseCheckOutput('    Checking `demo` v1.0.0\n    Finished check: no syntax or semantic errors found.\n');
  assert.deepEqual(d, []);
  check('success output yields no diagnostics', () => {});
}

// No-project error is detected, not parsed as a diagnostic.
{
  assert.equal(isNoProjectError(NO_PROJECT_ERR), true);
  assert.deepEqual(parseCheckOutput(NO_PROJECT_ERR), []);
  assert.equal(isNoProjectError(SEMANTIC_ERR), false);
  check('no-project error detected separately', () => {});
}

// Windows drive-letter paths survive the file:line:col split.
{
  const d = parseCheckOutput(WINDOWS_ERR);
  assert.equal(d.length, 1);
  assert.equal(d[0].file, 'C:\\Users\\rintaro\\demo\\src\\main.nexa');
  assert.equal(d[0].line, 3);
  assert.equal(d[0].col, 10);
  check('windows path parses exactly', () => {});
}

// Warnings parse with warning severity.
{
  const d = parseCheckOutput(WARNING_OUT);
  assert.equal(d.length, 1);
  assert.equal(d[0].severity, 'warning');
  assert.equal(d[0].kind, 'Unused Variable');
  check('warning parses with warning severity', () => {});
}

// Empty / garbage output yields nothing (and never throws).
{
  assert.deepEqual(parseCheckOutput(''), []);
  assert.deepEqual(parseCheckOutput('something went wrong\nno format here\n'), []);
  check('empty and garbage output yield nothing', () => {});
}

// findProjectRoot mirrors the compiler: walks up to ilico.toml.
// (Builds its own fixture dir: the test must not depend on leftovers.)
{
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-parser-test-'));
  fs.mkdirSync(path.join(base, 'src'), { recursive: true });
  fs.writeFileSync(path.join(base, 'ilico.toml'), '[project]\nname = "t"\n');
  assert.equal(findProjectRoot(path.join(base, 'src')), base);
  assert.equal(findProjectRoot(base), base);
  assert.equal(findProjectRoot('/tmp'), undefined);
  fs.rmSync(base, { recursive: true, force: true });
  check('findProjectRoot walks up to ilico.toml', () => {});
}

// Relative diagnostic paths resolve against the project root.
{
  assert.equal(
    resolveDiagnosticFile('src/main.nexa', '/tmp/ilico-check-probe'),
    '/tmp/ilico-check-probe/src/main.nexa',
  );
  assert.equal(
    resolveDiagnosticFile('/tmp/ilico-check-probe/src/main.nexa', '/tmp/ilico-check-probe'),
    '/tmp/ilico-check-probe/src/main.nexa',
  );
  check('resolveDiagnosticFile handles relative and absolute paths', () => {});
}

const MULTI_ERR = `Error: Semantic Error

/tmp/nexa-multi-probe/src/main.nexa:1:7

print(missing_one)
      ^^^^^^^^^^^

Undefined variable 'missing_one'.
Declare the variable before using it.

Error: Semantic Error

/tmp/nexa-multi-probe/src/main.nexa:2:7

print(missing_two)
      ^^^^^^^^^^^

Undefined variable 'missing_two'.
Declare the variable before using it.

Error: Semantic Error

/tmp/nexa-multi-probe/src/main.nexa:4:7

print(x + "hello")
      ^^^^^^^^^^^

Addition requires two values of the same numeric type or two strings.

Error: Semantic Error

/tmp/nexa-multi-probe/src/main.nexa:5:7

print(missing_three)
      ^^^^^^^^^^^^^

Undefined variable 'missing_three'.
Declare the variable before using it.
`;

const MULTI_FILE_ERR = `Error: Semantic Error

/tmp/nexa-multi-probe2/src/helper.nexa:2:7

print(broken_helper)
      ^^^^^^^^^^^^^

Undefined variable 'broken_helper'.
Declare the variable before using it.

Error: Semantic Error

/tmp/nexa-multi-probe2/src/main.nexa:2:7

print(missing_here)
      ^^^^^^^^^^^^

Undefined variable 'missing_here'.
Declare the variable before using it.
`;

// Multiple errors in one file: all four come back, in program order.
{
  const d = parseCheckOutput(MULTI_ERR);
  assert.equal(d.length, 4);
  assert.deepEqual(
    d.map((x) => x.line),
    [1, 2, 4, 5],
  );
  assert.deepEqual(
    d.map((x) => x.col),
    [7, 7, 7, 7],
  );
  assert.deepEqual(
    d.map((x) => x.length),
    [11, 11, 11, 13],
  );
  assert.ok(d[0].message.includes("missing_one"));
  assert.ok(d[1].message.includes("missing_two"));
  assert.ok(d[2].message.includes("Addition requires"));
  assert.ok(d[3].message.includes("missing_three"));
  assert.ok(d.every((x) => x.file === '/tmp/nexa-multi-probe/src/main.nexa'));
  check('multiple errors in one file all parse', () => {});
}

// Errors across files: each keeps its own file (imported file first,
// since its statements splice in at the import point).
{
  const d = parseCheckOutput(MULTI_FILE_ERR);
  assert.equal(d.length, 2);
  assert.equal(d[0].file, '/tmp/nexa-multi-probe2/src/helper.nexa');
  assert.equal(d[0].line, 2);
  assert.ok(d[0].message.includes('broken_helper'));
  assert.equal(d[1].file, '/tmp/nexa-multi-probe2/src/main.nexa');
  assert.equal(d[1].line, 2);
  assert.ok(d[1].message.includes('missing_here'));
  check('errors across files keep their own file', () => {});
}

console.log(`\n${n}/${n} parser tests passed`);
