# Agent Contract

Markdown Live Preview is a VS Code extension that opens Markdown files in an Obsidian-style live preview editor: text is shown rendered, and the line with the cursor shows its Markdown so it can be edited. It's built the same way as Lineage (`/Users/val/projects/var/gitlens`); when this file doesn't cover something, do what Lineage does.

## Canonical sources

- `README.md` - the Marketplace page: features in short, settings
- `docs/README.md` - docs index
- `docs/user-guide.md` - how each feature works, in full
- `docs/architecture.md` - tech stack, how the parts connect, project layout
- `docs/visual-style.md` - colors, icons, and sizes of the webview's own controls (the same rules as Lineage)
- `docs/publishing.md` - packaging, installing locally, and publishing
- `CONTRIBUTING.md` - setup, commands, preview, test notes
- `agent-docs/` - conventions shared across projects, when present. Git ignores it, so search it by path, such as `rg <pattern> agent-docs/`.

## Commands

- Use pnpm through the scripts in `package.json`. If `pnpm` isn't on the PATH, run `npx -y pnpm@12.25.1 run -s <script>`.
- Don't run `npm install` or `yarn`; the lockfile is `pnpm-lock.yaml`.
- Format with `pnpm run format` (Biome) before checking.

## Validation

- Code change: `pnpm run lint`, `pnpm run typecheck`, `pnpm test`, and `pnpm run build`.
- Change to how the extension opens files, its commands, or its settings: also `pnpm run test:integration`.
- Webview change: also check it in the preview (`pnpm run preview`, port 5181), in a dark and a light theme, and in a VS Code window started with `code --new-window --disable-extensions --extensionDevelopmentPath=<this folder> test/fixtures/notes`. Open the notes by clicking them in the Explorer: a file given on the command line can open before the extension is loaded, and then it opens as plain text. The webview loads when a file opens, so close and reopen the file after rebuilding.
- Docs-only change: check the links you changed.
- Packaging change: `pnpm run package`, then `npx vsce ls --no-dependencies` to see what goes into the `.vsix`.
- Dockerfile or workflow change: `docker build --output type=local,dest=<folder> .`, which runs the same build as CI.

## Test notes

- `test/fixtures/notes/` holds the notes for the preview and for trying the extension. `sample.md` uses every element the editor renders; add new elements to it.
- `test/fixtures/snippets/obsidian-style.css` is a CSS snippet written for Obsidian. Use it to check that Obsidian's class names and variables still work after changing the decorations or the theme.
- Restore any note you change while testing. Clicking a checkbox in VS Code saves the change when auto save is on.
- Don't add `mdLivePreview.*` entries to the user's VS Code settings while testing; use workspace settings in the test notes folder (`test/fixtures/notes/.vscode/settings.json`, deleted afterwards) or the preview.
- The display settings panel, the font size keys, and **Use Settings from Obsidian...** save to the user settings. A test window started with `--extensionDevelopmentPath` uses the user's real settings, so try these in the preview or in the integration tests, which run with their own settings.

## Docs

- When a feature changes, update `docs/user-guide.md`, the README if the feature is listed there, and the Unreleased section of `CHANGELOG.md`.
- Write plain, short sentences.
- The README is the Marketplace page. vsce turns its relative links into links to the GitHub repository. Images in it can't be SVG.

## Commits

- Use Conventional Commits. When `agent-docs` is present, follow `agent-docs/conventions/commit-message-conventions.md`.
- Commit only when asked.
