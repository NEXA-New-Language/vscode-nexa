# Changelog

## 1.1.0 — 2026-12-11

- `nexa check` now reports every error: the parser returns all diagnostics in the output (was: first one only), and the extension shows them all, grouped per file.
- Parser tests grew to 12: two new fixtures use real multi-error `nexa check` output (four errors in one file; errors across an imported file and the entry file).

## 1.0.0 — 2026-12-11

- Added `nexa check` integration: the real compiler runs on save and on open, and its errors appear as editor diagnostics with exact file, line, and column; status bar shows `NEXA ✓` / `NEXA ✗` / `NEXA …`.
- Added the `NEXA: Check current project` command (`nexa.check`).
- Added settings: `nexa.executablePath`, `nexa.checkOnSave`, `nexa.checkOnOpen`.
- The `nexa check` output parser is unit-tested against real compiler output (`test/parser.test.mjs`, 10 tests).
- Syntax highlighting for `.nexa` files (from 0.1.0).

## 0.1.0 — 2026-12-10

- Syntax highlighting for `.nexa` files only.
