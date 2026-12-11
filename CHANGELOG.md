# Changelog

## 1.0.0 — 2026-12-11

- Added `nexa check` integration: the real compiler runs on save and on open, and its errors appear as editor diagnostics with exact file, line, and column; status bar shows `NEXA ✓` / `NEXA ✗` / `NEXA …`.
- Added the `NEXA: Check current project` command (`nexa.check`).
- Added settings: `nexa.executablePath`, `nexa.checkOnSave`, `nexa.checkOnOpen`.
- The `nexa check` output parser is unit-tested against real compiler output (`test/parser.test.mjs`, 10 tests).
- Syntax highlighting for `.nexa` files (from 0.1.0).

## 0.1.0 — 2026-12-10

- Syntax highlighting for `.nexa` files only.
