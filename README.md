# NEXA — VS Code extension

NEXA language support for Visual Studio Code — syntax highlighting for `.nexa` files.

## Install

GitHub-only for now: clone this repo and install it as a local extension (or build a `.vsix`). Marketplace publishing is a later step.

## Scope of v0.1.0

Syntax highlighting for `.nexa` files only. No `nexa check` integration yet — that is the natural next step, reusing the same grammar.

## What's inside

- `package.json` — extension manifest (`nexa`, publisher `NEXA-New-Language`, VS Code ^1.85.0, contributes the `nexa` language and the TextMate grammar).
- `syntaxes/nexa.tmLanguage.json` — TextMate grammar derived from Studio's CodeMirror tokenizer (`nexa-lang.ts`) and verified against the real compiler lexer (`src/syntax/token.rs`): keywords let/var/const/action/import/struct/if/else/while/repeat/return/app/state/and/or/not; types Int/Float/String/Bool; builtins print/assert/len; `//` comments, `"..."` strings with escapes, numbers, operators.
- `language-configuration.json` — `//` line comments, brackets, auto-closing pairs.
