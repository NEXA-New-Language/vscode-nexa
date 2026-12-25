# NEXA — VS Code extension

NEXA language support for Visual Studio Code — syntax highlighting and `ilico check` diagnostics for `.nexa` files.

## Features

- **Syntax highlighting** for `.nexa` files (TextMate grammar).
- **`ilico check` diagnostics**: runs the real NEXA compiler on save and on open, and shows its errors as squiggles in the editor, with the exact file, line, and column. A status bar item shows `NEXA ✓` when clean, `NEXA ✗` on error, `NEXA …` while checking. Click it (or run the command below) to check again.
- **Command**: `NEXA: Check current project` (`nexa.check`).

## Requirements

The `ilico` command (NEXA v2.0.0+) must be on your `PATH` (install it from the [NEXA releases](https://github.com/NEXA-New-Language/nexa/releases)). If it lives elsewhere, set `nexa.executablePath` to its full path. Setting keys keep their `nexa.*` names, so existing settings keep working — only a hand-set path to the old `nexa` binary needs updating to `ilico`.

`ilico check` works on NEXA projects: the file must be inside a folder (or one of its parents) containing an `ilico.toml`. A lone `.nexa` file outside a project gets highlighting only, and the NEXA output channel explains why no check ran.

## Settings

- `nexa.executablePath` (default `"ilico"`): path to the `ilico` executable.
- `nexa.checkOnSave` (default `true`): run `ilico check` when a `.nexa` file is saved.
- `nexa.checkOnOpen` (default `true`): run `ilico check` when a `.nexa` file is opened.

## Honest limits

- `ilico check` reports every error it finds (since compiler v1.6); a syntax error still aborts loading, so a broken file reports one parse error. Errors in imported files are reported on the imported file itself.
- The parser is verified against real compiler output (fixtures captured from v1.5.0 `nexa check`, shape assumed unchanged for `ilico check`; see `test/parser.test.mjs`); the extension-host wiring is type-checked but has not been run inside VS Code here.

## Install

GitHub-only for now: download the `.vsix` from this repo's releases (or build one with `npm run package`), then in VS Code run **Extensions: Install from VSIX**. Marketplace publishing is a later step.

## What's inside

- `package.json` — extension manifest (`nexa`, publisher `NEXA-New-Language`, VS Code ^1.85.0, contributes the `nexa` language, the TextMate grammar, the `nexa.check` command, and the `nexa.*` settings).
- `src/extension.ts` — activation, `ilico check` runner, diagnostics, status bar.
- `src/check.ts` — pure `ilico check` output parser and project-root search (unit-tested, no VS Code dependency).
- `syntaxes/nexa.tmLanguage.json` — TextMate grammar derived from Studio's CodeMirror tokenizer (`nexa-lang.ts`) and verified against the real compiler lexer (`src/syntax/token.rs`): keywords let/var/const/action/import/struct/if/else/while/repeat/return/app/state/and/or/not; types Int/Float/String/Bool; builtins print/assert/len; `//` comments, `"..."` strings with escapes, numbers, operators.
- `language-configuration.json` — `//` line comments, brackets, auto-closing pairs.

## Development

```sh
npm install
npm test        # compiles, then runs the parser tests
npm run package # builds nexa-1.2.0.vsix
```
