// Parser tests for src/check.ts. Run with `npm test` (compiles first).
// Fixtures are real `nexa check` stderr, captured from the v1.5.0 release
// binary against a test project (except the Windows-path and warning cases,
// which are synthetic but follow the same rendered shape).
import assert from 'node:assert/strict';
import { findProjectRoot, isNoProjectError, parseCheckOutput, resolveDiagnosticFile } from '../out/check.js';

const SEMANTIC_ERR = `Error: Semantic Error

/tmp/nexa-check-probe/src/main.nexa:2:7

print(y)
      ^

Undefined variable 'y'.
Declare the variable before using it.
`;

const SYNTAX_ERR = `Error: Syntax Error

/tmp/nexa-check-probe/src/main.nexa:1:6

let x: Int = "hello"
     ^

Expected '=' after variable name.
`;

const SYNTAX_ERR_HINT = `Error: Syntax Error

/tmp/nexa-check-probe/src/main.nexa:1:8

let x =
       ^

Unexpected token 'Newline' in expression.
Check your expression syntax.
`;

const NO_PROJECT_ERR = `Error: Could not find 'nexa.toml' in current directory or any parent directory.
Hint: Run 'nexa init' to create a project here.
`;

const WINDOWS_ERR = `Error: Semantic Error

C:\\Users\\rintaro\\demo\\src\\main.nexa:3:10

print(total)
         ^

Undefined variable 'total'.
Declare the variable before using it.
`;

const WARNING_OUT = `Warning: Unused Variable

/tmp/nexa-check-probe/src/main.nexa:1:5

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
  assert.equal(d[0].file, '/tmp/nexa-check-probe/src/main.nexa');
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

// findProjectRoot mirrors the compiler: walks up to nexa.toml.
{
  assert.equal(findProjectRoot('/tmp/nexa-check-probe/src'), '/tmp/nexa-check-probe');
  assert.equal(findProjectRoot('/tmp/nexa-check-probe'), '/tmp/nexa-check-probe');
  assert.equal(findProjectRoot('/tmp'), undefined);
  check('findProjectRoot walks up to nexa.toml', () => {});
}

// Relative diagnostic paths resolve against the project root.
{
  assert.equal(
    resolveDiagnosticFile('src/main.nexa', '/tmp/nexa-check-probe'),
    '/tmp/nexa-check-probe/src/main.nexa',
  );
  assert.equal(
    resolveDiagnosticFile('/tmp/nexa-check-probe/src/main.nexa', '/tmp/nexa-check-probe'),
    '/tmp/nexa-check-probe/src/main.nexa',
  );
  check('resolveDiagnosticFile handles relative and absolute paths', () => {});
}

console.log(`\n${n}/${n} parser tests passed`);
