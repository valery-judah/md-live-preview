# Tech stack and project layout

Terms used below:

- **Extension host**: the Node.js process where VS Code runs extensions.
- **Webview**: a web page embedded in a VS Code editor tab. It can't call VS Code or read files directly; it only exchanges messages with the extension host. The live preview editor is a webview.
- **Custom text editor**: a VS Code editor for a text file whose content is shown in a webview. VS Code keeps the file as a normal text document, so saving, undo in the text editor, and Git work as usual.

## Choices

| Area            | Choice                                                                                              | Why                                                                                                                                                                                                                                                                                         |
| --------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform        | VS Code custom text editor, the default editor for `*.md` and `*.markdown`                          | Opening a Markdown file opens the live preview with no extra step. The text document stays VS Code's, so nothing about saving or Git changes.                                                                                                                                               |
| Language        | TypeScript, strict mode                                                                             | One language for every part. Standard for VS Code extensions.                                                                                                                                                                                                                               |
| Editor          | CodeMirror 6                                                                                        | Obsidian's editor is built on it. Its decorations hide and replace text without changing the document, which is exactly what live preview needs. It draws only the visible lines, so long notes stay fast.                                                                                  |
| Markdown parser | `@lezer/markdown` (through `@codemirror/lang-markdown`) with GitHub Markdown and our own extensions | It parses as you type and gives a syntax tree with the position of every mark (`**`, `#`, `[`). Wikilinks, highlights, and frontmatter are small parser extensions in `src/markdown/markdown-extensions.ts`. The extension host uses the same parser to find headings for the Outline view. |
| Code colors     | `@codemirror/language-data`                                                                         | Loads the parser for the language named after the opening fence.                                                                                                                                                                                                                            |
| Vim mode        | `@replit/codemirror-vim`                                                                            | The Vim mode Obsidian uses. VS Code's Vim extension can't reach into a webview.                                                                                                                                                                                                             |
| Brackets        | `closeBrackets` from `@codemirror/autocomplete`                                                     | CodeMirror's own bracket pairing.                                                                                                                                                                                                                                                           |
| Tables          | `markdown-it`, with HTML turned off                                                                 | Renders the Markdown in each cell, with wikilinks and highlights added (`src/webview/cell-html.ts`). The table around the cells is built from the syntax tree, so each cell on screen matches a cell in the text.                                                                           |
| Theme           | VS Code's CSS variables (`--vscode-*`)                                                              | VS Code sets them in every webview, so the editor matches the current color theme with no theme loading.                                                                                                                                                                                    |
| Build           | esbuild for both the extension and the webview                                                      | Fast, and rebuilds on save (`watch`). The webview needs no framework, so it doesn't need Vite.                                                                                                                                                                                              |
| Package manager | pnpm                                                                                                | Fast, and fails on dependencies that aren't declared.                                                                                                                                                                                                                                       |
| Lint and format | Biome                                                                                               | One fast tool for both.                                                                                                                                                                                                                                                                     |
| Tests           | Vitest for unit tests; `@vscode/test-cli` for tests inside a real VS Code                           |                                                                                                                                                                                                                                                                                             |
| Packaging       | `@vscode/vsce` for the Marketplace, `ovsx` for Open VSX                                             | Everything is bundled into `dist/`, so one `.vsix` file works on all platforms.                                                                                                                                                                                                             |

## How the parts connect

```
VS Code text document (the .md file)
   │
Extension host: LivePreviewEditorProvider
   │  messages (types in src/protocol/messages.ts)
   │
Webview: CodeMirror 6 + live preview decorations
```

Opening a file:

1. VS Code calls `resolveCustomTextEditor` with the text document and a new webview panel.
2. The extension writes the webview's HTML, which loads `dist/webview.js` and `dist/webview.css`. esbuild writes the CSS that the webview code imports into `webview.css`: the styles of the display settings panel and the find bar, and VS Code's icon font (`@vscode/codicons`).
3. The webview sends `ready`. The extension answers with `init`: the text and the settings.

Keeping the text in sync:

- **Edits in the webview.** The webview sends each change as `edit`, with positions as line and character so that files with CRLF line endings work (the webview always uses `\n`). The extension applies edits one at a time, in order, with a `WorkspaceEdit`, and answers each with `ack`. While it applies an edit, the change event it causes is ignored, so the edit isn't sent back.
- **Changes from elsewhere.** Any other change to the document (another editor, undo in the text editor, the file changing on disk) is sent as `update` with the full text. The webview replaces only the part that differs, so the cursor stays where it was. If the webview has edits the extension hasn't applied yet, it waits for their `ack` messages and then asks for the text again (`requestText`).

Undo and redo in the live preview use the webview's own history. Edits from elsewhere don't go into that history.

Links and images: the webview can't read files, so it sends `resolveResource` for an image path and gets back a URL the webview may load, or `null`. Clicking a link sends `openLink`; the extension opens web links in the browser and files in VS Code, and offers to create missing wikilink notes.

Settings: the extension reads the `mdLivePreview.*` settings (`src/extension/settings.ts`), checks them against the defaults and limits in `src/protocol/settings.ts`, and sends them with `init`, and as `config` whenever they change. The webview applies them in `src/webview/options.ts`: fonts, sizes, and spacing as CSS variables, and features (line numbers, folding, Vim, brackets, indenting) as CodeMirror compartments, which switch on and off without recreating the editor. The display settings panel (`src/webview/settings-panel.ts`) shows a change right away, then sends `setSettings`. The extension saves it to the user settings (or to the workspace settings, when the workspace sets it), and the new `config` goes to every open editor. The font size keys and commands send `fontSize`; the extension works out the new size from the current setting and `editor.fontSize`.

Keyboard: VS Code also receives the shortcuts typed in a webview. For Cmd+Z, Cmd+Shift+Z, Cmd+Y, Cmd+A, Cmd+B, Cmd+I, Cmd+`=`, Cmd+`-`, and Cmd+`0`, the webview runs its own command and stops the key from reaching VS Code. Otherwise undo would run twice, Cmd+A would select only the visible lines, Cmd+B would toggle the sidebar, and Cmd+`=` would zoom the whole window.

Formatting: the formatter is in `src/markdown/format.ts`, with `number-delimiters.ts` and `list-indents.ts`. It's a port of three Python scripts from the Obsidian vault's `_scripts` folder, and `test/unit/format.test.ts` holds their tests, ported case for case. Run on the 2,011 notes of that vault, it gives the same result as the scripts, apart from the two documented changes. The formatter works on lines, without a syntax tree, so it runs the same in the extension host and in the webview. `src/markdown/line-diff.ts` turns the formatted text into small changes (Myers' diff on lines, then only the characters that differ within a changed line), so the cursor stays put. In the text editor, the extension returns these as the edits of a `DocumentFormattingEditProvider` (`src/extension/format.ts`). In the live preview, it sends `format` with the options, and the webview formats its own text, so the change goes into its undo history and is sent back as a normal `edit`. **Format Markdown Files...** writes files that aren't open with `workspace.fs`, and changes open files with a `WorkspaceEdit`.

CSS snippets: `src/extension/css-snippets.ts` reads the files listed in the `cssSnippets` setting, watches them, and sends their text to each editor as `cssSnippets`, again whenever a file or the setting changes. The webview puts each one in a `<style>` element after all other styles (`src/webview/snippets.ts`). So that snippets written for Obsidian work, the editor carries Obsidian's names next to its own: classes around the editor and on `<body>`, line classes such as `HyperMD-header-1` (added with the live preview decorations), text classes such as `cm-strong` (a second CodeMirror highlighter, `obsidianClasses` in `theme.ts`), and the bullet as `.list-bullet::after`. The theme reads Obsidian's CSS variables first (`var(--h1-color, …)`), with VS Code's colors as the fallback. Settings that have a value are set as `--lp-*` variables, which come before Obsidian's, so a setting you set wins over a snippet's variable.

Outline: VS Code's own Outline view can't show headings for a custom editor, so the extension has its own tree view in the secondary side bar (`src/extension/outline.ts`). It follows the active editor: a live preview editor, or a text editor with a Markdown file. The extension host finds the headings in the document text (`src/markdown/headings.ts`) with the same parser and extensions as the webview, so both agree on which lines are headings. It finds them again 300 ms after typing stops. The webview sends `cursorLine` when the cursor moves to another line, and the outline selects the heading above it. Clicking a heading sends `revealLine`; the webview moves the cursor to the end of that line and scrolls it to the top. For a text editor, the outline reads and sets the editor's selection directly.

Outline map: the live preview editor also has its own outline at its right edge (`src/webview/outline-map.ts`), for when the side bar shows something else. It's a CodeMirror view plugin that the `outlineMap` setting turns on and off. It finds the headings with the same `findHeadings` as the Outline view, 300 ms after typing stops, and moves their positions along with edits in between. The current heading is the one at the top of the editor (a quarter of the way down, or the last one in sight when scrolled to the end), so it follows scrolling, not the cursor. Clicking a heading moves the cursor and scrolls the same way as `revealLine`.

## How live preview works

The document text is never changed to show the preview. `src/webview/live-preview.ts` walks the syntax tree of the visible lines and adds decorations:

- **Hide**: Markdown marks (`**`, `#`, `[`, `](url)`, `>`) are replaced with nothing.
- **Replace with a widget**: bullets, checkboxes, images, horizontal rules, the code block's language label, the callout label, and tables.
- **Style**: line classes for headings, quotes, callouts, and code blocks; mark classes for links and inline code.

Each element is hidden only when the cursor isn't on it. The check is in `isRevealed`: by line, or by element, depending on the `revealSyntax` setting. When the editor doesn't have focus, nothing is revealed. While a mouse button is held down in the text, what's revealed stays as it was when it went down (`src/webview/press.ts`), so the text doesn't move under the pointer during a drag. The second press of a double or triple click reveals again what was revealed before the first press, because the first press's release has already revealed the line, and CodeMirror works out the clicked word from the text on screen. The decorations are rebuilt when the text, the selection, the focus, a press, the visible lines, or the syntax tree change.

Tables replace several whole lines, and CodeMirror accepts such block decorations only from a state field, so they're built separately (`tableField` in `src/webview/tables.ts`) over the whole document. A table stays rendered while the cursor is in it, and is edited one cell at a time, as in Obsidian. When the main editor's selection is inside a cell and the editor has focus, that cell holds a small CodeMirror editor of its own (`CellEditor`) with the cell's Markdown, and it takes the keyboard focus. Each change typed there is sent on to the main editor as a change at the cell's place, together with the selection, so undo, the outline, and the sync with VS Code see ordinary edits. A change to the cell from elsewhere, such as undo, is copied back into the cell editor. The widget updates its other cells in place while a cell is being edited, so the cell editor keeps the focus. Focus in a cell editor counts as focus in the editor (`src/webview/focus.ts`). The whole table shows as Markdown after Escape in a cell and while a selection covers more than one cell. In Vim mode a cell editor has Vim mode too, and its mode shows in the main editor's Vim status bar. Insert mode is handed between the main editor and the cell editors as the cursor moves, so only one editor is in Insert mode at a time. Keys that move to another cell, and the Vim keys whose commands need the whole document (search, undo, `:`), are handled before the cell's Vim sees them; the last ones run in the main editor. Vim's `j` and `k` move the cursor with CodeMirror's vertical motion, which skips a table's widget, so a key handler that comes before Vim's moves them into the table.

Left to the browser, a table wider than the text shares out its width by each column's longest cell, so one long cell squeezes the other columns. After a table is drawn, `src/webview/table-fit.ts` measures each cell with its text on one line. When the table is wider than the text, `table-layout.ts` works out the widths from each column's usual cells, and `table-fit.ts` sets them with a `<colgroup>`. Long cells show their first lines, and all of their text in a box over the cell on hover. A button in a column's header shows all the text of the column's cells; the columns turned on this way are kept in a state field by the table's position (`src/webview/table-columns.ts`), so they last while the table is edited or shown as Markdown. The widths are kept with the table's text, so a table drawn again keeps its shape, and they don't change while a cell is being edited.

## Project layout

One package, with each part in its own folder and its own `tsconfig.json`. The webview's `tsconfig.json` has no Node.js or VS Code types, so importing them there fails the type check. `src/markdown/` has no Node.js, VS Code, or DOM types, so both the extension and the webview can use it.

```
.
├── package.json                 extension manifest, scripts, all dependencies
├── tsconfig.base.json           shared compiler settings
├── esbuild.mjs                  builds the extension, the webview, and the integration tests
├── biome.json
├── Dockerfile                   the Linux environment that CI checks and packages the extension in
├── .github/workflows/           CI on every push and pull request; a GitHub release for each version tag
├── docs/                        user guide, architecture, publishing steps
├── scripts/
│   ├── preview-webview.mjs      shows the editor in a browser (pnpm run preview)
│   ├── third-party-notices.mjs  writes the licenses of the bundled packages into dist/
│   └── release-notes.mjs        the GitHub release notes, from CHANGELOG.md
├── src/
│   ├── protocol/
│   │   ├── messages.ts          the messages between the extension and the webview
│   │   └── settings.ts          the settings: defaults, limits, checking values, font size steps
│   ├── markdown/                Markdown parsing used by both the extension and the webview
│   │   ├── markdown-extensions.ts  parser extensions: wikilinks, highlights, frontmatter
│   │   ├── headings.ts          finds headings and nests them for the Outline view
│   │   ├── format.ts            the formatter (a port of format_markdown.py)
│   │   ├── number-delimiters.ts `1)` to `1.` (a port of normalize_number_delimiters.py)
│   │   ├── list-indents.ts      one tab per list level (a port of normalize_list_indents.py)
│   │   └── line-diff.ts         the smallest changes between two texts
│   ├── extension/               runs in the extension host
│   │   ├── extension.ts         activate, the editor provider, the commands that switch editors
│   │   ├── live-preview-editor.ts  the custom text editor: webview HTML, text sync, settings
│   │   ├── outline.ts           the Outline view: headings of the active editor, going to a heading
│   │   ├── format.ts            Format Document, the formatting provider, Format Markdown Files
│   │   ├── css-snippets.ts      loads and watches the files in the cssSnippets setting
│   │   ├── snippet-paths.ts     finds snippet files and merges a vault's snippets (no VS Code imports)
│   │   ├── settings.ts          reads and saves the settings; the font size commands
│   │   ├── obsidian-import.ts   Use Settings from Obsidian: picks a vault, confirms, saves
│   │   ├── obsidian-settings.ts reads Obsidian's settings files (no VS Code imports)
│   │   ├── links.ts             opens links, finds images and wikilink targets
│   │   └── link-targets.ts      link text helpers (no VS Code imports, so unit tests can load them)
│   └── webview/                 runs in the webview
│       ├── main.ts              creates the editor, syncs text with the extension, handles shortcuts
│       ├── live-preview.ts      the decorations that hide syntax and add widgets
│       ├── tables.ts            tables: the widget, and editing one cell at a time
│       ├── table-fit.ts         measures a table wider than the text and sets its column widths
│       ├── table-layout.ts      works out the column widths and long cells (no DOM, so unit tests load it)
│       ├── table-columns.ts     the columns whose cells show all their text, from the header buttons
│       ├── cell-html.ts         the HTML of a table cell's Markdown, with wikilinks, highlights, and images
│       ├── focus.ts             whether the editor, or a table cell in it, has the keyboard focus
│       ├── press.ts             holds what's revealed while a mouse button is down
│       ├── selection.ts         keeps the drawn selection within the text column
│       ├── options.ts           applies the settings: CSS variables and CodeMirror compartments
│       ├── settings-panel.ts    the display settings panel
│       ├── settings-panel.css   how the panel looks
│       ├── find-panel.ts        the find bar (Cmd/Ctrl+F), in place of CodeMirror's search panel
│       ├── find-panel.css       how the find bar looks
│       ├── outline-map.ts       the outline map: heading marks at the right edge and their list
│       ├── outline-map.css      how the outline map looks
│       ├── controls.ts          icon buttons, toggles, text boxes, and links for the panels
│       ├── controls.css         how they look: VS Code's colors and icons (see visual-style.md)
│       ├── snippets.ts          adds CSS snippets to the page, and Obsidian's classes around the editor
│       ├── widgets.ts           checkbox, bullet, image, and other widgets
│       ├── markdown-text.ts     text helpers (no DOM or CodeMirror imports)
│       ├── commands.ts          bold and italic
│       ├── links.ts             follows links: headings here, everything else in the extension
│       ├── resources.ts         asks the extension for image URLs and caches them
│       ├── theme.ts             editor styles and syntax colors from VS Code's CSS variables
│       └── vscode-api.ts        the webview's handle for messages to the extension
└── test/
    ├── unit/                    Vitest tests for the helpers, parser extensions, and commands
    ├── integration/             tests inside VS Code: opening files, switching editors
    ├── fixtures/notes/          notes for the preview and for trying the extension
    └── fixtures/snippets/       a CSS snippet written for Obsidian, for trying the cssSnippets setting
```
