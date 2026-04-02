# Contributing

## Development setup

Needs Node.js 22.12 or later and pnpm 12. If pnpm isn't installed, `npx -y pnpm@12.25.1` runs it without installing it; the commands below then start with `npx -y pnpm@12.25.1` in place of `pnpm`.

```bash
pnpm install
pnpm run build
```

## Commands

| Command                                     | What it does                                                      |
| ------------------------------------------- | ----------------------------------------------------------------- |
| `pnpm run build`                            | Build the extension and the webview into `dist/`                  |
| `pnpm run watch`                            | Rebuild on save                                                   |
| `pnpm run typecheck`                        | Type-check every part                                             |
| `pnpm run lint` / `pnpm run format`         | Check / fix lint and formatting (Biome)                           |
| `pnpm test`                                 | Unit tests (Vitest)                                               |
| `pnpm run test:integration`                 | Tests inside VS Code. The first run downloads VS Code.            |
| `pnpm run preview`                          | Show the editor in a browser at http://localhost:5181 (see below) |
| `pnpm run package`                          | Build a production `.vsix` (see [publishing](docs/publishing.md)) |
| `docker build --output type=local,dest=. .` | Run every check and build the `.vsix` in Docker, the way CI does  |

## Running the extension

Open this folder in VS Code and press F5. A second VS Code window opens with the extension loaded. Use the **Run Extension (test notes)** launch configuration to open `test/fixtures/notes`, then click `sample.md` in the Explorer.

From a terminal:

```bash
code --new-window --disable-extensions --extensionDevelopmentPath="$PWD" test/fixtures/notes
```

Click the note in the Explorer. A file given on the command line can open before the extension is loaded, and then it opens as plain text.

The webview loads when a file opens, so after changing it, rebuild and reopen the file.

## Test notes

`test/fixtures/notes/sample.md` uses every element the editor renders, including links to a note that exists, a note that doesn't, and a missing image. When you add an element, add it there too.

Clicking a checkbox in VS Code changes the note, and auto save writes the change to disk. Restore the note when you're done.

`test/fixtures/snippets/obsidian-style.css` is a CSS snippet written with Obsidian's class names and variables; each rule changes something you can see in `sample.md`. To try it in VS Code, add `"mdLivePreview.cssSnippets": ["../snippets/obsidian-style.css"]` to `test/fixtures/notes/.vscode/settings.json`, and delete that file when you're done.

## Webview preview

`pnpm run preview` serves the editor outside VS Code, for working on it in a browser. Run `pnpm run build` first.

- The start page lists the notes in `test/fixtures/notes`. Each opens in a dark or a light theme, or with `revealSyntax` set to `element`.
- The page stands in for the extension. Edits stay in the page; the notes on disk don't change.
- Images load from the notes folder. Wikilinks to other notes open them in the preview.
- Every message the editor sends is logged to the browser console and kept in `window.previewHost.messages`.
- `window.previewHost.setText(text)` sends a new text the way VS Code does when the file changes outside the editor.
- The **Aa** button opens the display settings panel, which in VS Code opens from the editor title bar. Settings changed in the preview are kept in the browser's local storage, in place of the user settings. `window.previewHost.resetSettings()` clears them.
- `&snippets=obsidian-style.css` (the "with the sample CSS snippet" links on the start page) loads CSS snippets from `test/fixtures/snippets`, the way the `cssSnippets` setting does. `window.previewHost.setSnippets([{ name, css }])` sends any CSS.

The preview isn't VS Code's webview: VS Code's keyboard shortcuts, focus handling, and content security policy only apply in VS Code, so check those there.

## Continuous integration

The **CI** workflow (`.github/workflows/ci.yml`) runs on every push to `main` and on every pull request. It runs the Docker build from the `Dockerfile`: lint, type check, unit tests, the integration tests in VS Code, and the package. The `.vsix` it builds is kept with the run, under **Artifacts**.

To reproduce a CI failure on your computer, run the same build. It needs only Docker:

```bash
docker build --target checks .
```

Pushing a version tag runs the **Release** workflow (see [publishing](docs/publishing.md#each-release)).

## Project layout

See [docs/architecture.md](docs/architecture.md) for the tech stack, how the parts connect, and where each part lives.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/), such as `feat(editor): render math` or `fix(sync): keep CRLF line endings`. If you have the shared `agent-docs` link, its [commit conventions](agent-docs/conventions/commit-message-conventions.md) describe the full format.

## Pull requests

- Keep changes small and focused.
- Add or update tests for behavior changes.
- Make sure `pnpm run lint`, `pnpm run typecheck`, `pnpm test`, and `pnpm run build` pass.
- For a change to the webview, check it in the preview and in VS Code, in a light and a dark theme.
- When a change adds or changes a feature, update the [user guide](docs/user-guide.md), the [README](README.md) if the feature is listed there, and the Unreleased section of the [changelog](CHANGELOG.md).
