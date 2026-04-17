# Markdown Live Preview

Edit Markdown files the way Obsidian's live preview works: the text is shown rendered, and the line with the cursor shows its Markdown so you can edit it. Click away and the line is rendered again.

Markdown files open in this editor by default. Saving, auto save, undo, and Git work as they do in VS Code's text editor.

## Installing

The extension isn't on the Marketplace yet. These commands download the newest release from GitHub and install it. Run them again to update.

macOS or Linux:

```bash
curl -fsSL -o /tmp/md-live-preview.vsix https://github.com/valery-judah/md-live-preview/releases/latest/download/md-live-preview.vsix && code --install-extension /tmp/md-live-preview.vsix --force
```

Windows (PowerShell):

```powershell
Invoke-WebRequest https://github.com/valery-judah/md-live-preview/releases/latest/download/md-live-preview.vsix -OutFile "$env:TEMP\md-live-preview.vsix"; code --install-extension "$env:TEMP\md-live-preview.vsix" --force
```

Then run **Developer: Reload Window** in VS Code windows that were already open. For Cursor or VSCodium, use `cursor` or `codium` in place of `code`. Older versions and the changes in each one are on the [Releases](https://github.com/valery-judah/md-live-preview/releases) page.

## Features

- **Text**: headings, bold, italic, strikethrough, `==highlight==`, inline code, and escaped characters.
- **Links**: Markdown links, bare URLs, and Obsidian `[[wikilinks]]` with aliases. Click a rendered link to open it. Following a wikilink to a note that doesn't exist offers to create it.
- **Lists**: bullets, numbers, and task lists with checkboxes you can click.
- **Blocks**: quotes, Obsidian callouts such as `> [!note]`, code blocks with syntax colors, horizontal rules, and YAML frontmatter.
- **Tables**: edited one cell at a time, as in Obsidian. Click a cell to see its Markdown; the rest of the table stays rendered. Tab, Enter, and the arrow keys move between cells. A cell much longer than the rest of its column, or a column of long text, shows its first lines, so it doesn't squeeze the other columns; point at a cell to see all of it, or click the button in the column's header to show the whole column.
- **Images**: Markdown images and Obsidian `![[image.png]]` embeds, with an optional width.
- **Shortcuts**: Cmd/Ctrl+B for bold, Cmd/Ctrl+I for italic, Cmd/Ctrl+F to search, Tab and Shift+Tab to indent list items. Typing `*`, `_`, a backtick, `=`, or `~` with text selected wraps the text.
- **Display settings**: the **Aa** button in the editor title bar opens a panel to change the font size, the code font size, line height, spacing, text width, and more, and see the change right away. Cmd/Ctrl + `=` and Cmd/Ctrl + `-` change the font size.
- **Outline**: the **Outline** view in the secondary side bar, where Chat is, lists the headings of the open file. Click a heading to go to it. The heading the cursor is under is highlighted. When the side bar shows something else, move the pointer to the right edge of the editor: a mark shows for each heading, and pointing at the marks lists the headings.
- **Obsidian options**: line numbers, folding, Vim key bindings, automatic brackets, and tab settings. **Use Settings from Obsidian...** copies the matching settings and the CSS snippets from an Obsidian vault.
- **Formatting**: Shift+Alt+F formats the file: blank lines around blocks, trailing spaces, list markers and indentation, numbered lists, code fences, and (optionally) dashes, quotes, and arrows. **Format Markdown Files...** formats a whole folder after listing what would change.
- **CSS snippets**: add your own CSS files to the editor with `cssSnippets`. The editor has Obsidian's class names and reads Obsidian's CSS variables, so most snippets written for Obsidian's Live Preview work unchanged.
- **Your theme**: colors come from your VS Code color theme. Headings can have a color for each level.

To edit a file as plain text, click **Open as Plain Text** in the editor title bar. In the text editor, **Open in Live Preview** switches back.

## Settings

All settings are under `mdLivePreview` in VS Code's settings. The display settings panel changes the most used ones.

| Setting                   | Default | Description                                                                                                                                    |
| ------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `fontSize`                | `0`     | The font size in pixels. `0` uses `editor.fontSize` plus 3.                                                                                    |
| `fontFamily`              | `""`    | The font for text. Empty uses the VS Code interface font.                                                                                      |
| `lineHeight`              | `1.6`   | The line height, as a multiple of the font size.                                                                                               |
| `paragraphSpacing`        | `0`     | Extra space after each paragraph, as a multiple of the font size.                                                                              |
| `listSpacing`             | `0`     | Extra space after each list item, as a multiple of the font size.                                                                              |
| `codeFontFamily`          | `""`    | The font for code. Empty uses `editor.fontFamily`.                                                                                             |
| `codeFontSize`            | `0`     | The font size of code in pixels. `0` makes code a little smaller than the text.                                                                |
| `headingColors`           | `false` | Give each heading level its own color.                                                                                                         |
| `readableLineLength`      | `true`  | Limit the text width and center it.                                                                                                            |
| `lineWidthPercent`        | `100`   | The text width as a percentage of the editor's width.                                                                                          |
| `minLineWidth`            | `0`     | The narrowest the text gets, in pixels. `0` sets no minimum.                                                                                   |
| `maxLineWidth`            | `760`   | The widest the text gets, in pixels.                                                                                                           |
| `lineNumbers`             | `false` | Show line numbers.                                                                                                                             |
| `folding`                 | `false` | Show arrows to fold the text under a heading, and lists, quotes, and code blocks.                                                              |
| `outlineMap`              | `true`  | Show a mark for each heading at the right edge of the editor, and list the headings when you point at the marks.                               |
| `revealSyntax`            | `line`  | `line` shows the Markdown of the whole line with the cursor. `element` shows it only for the element under it.                                 |
| `vimMode`                 | `false` | Use Vim key bindings.                                                                                                                          |
| `autoPairBrackets`        | `true`  | Type the closing bracket or quote when you type an opening one.                                                                                |
| `autoPairMarkdown`        | `true`  | With text selected, typing `*`, `_`, a backtick, `=`, or `~` wraps the text.                                                                   |
| `indentWithTabs`          | `true`  | Indent with tabs. Off indents with spaces.                                                                                                     |
| `tabSize`                 | `4`     | How wide a tab is, in spaces.                                                                                                                  |
| `format.punctuation`      | `true`  | When formatting, write dashes, quotes, ellipses, and arrows as ASCII.                                                                          |
| `format.tightLists`       | `true`  | When formatting, remove blank lines between list items.                                                                                        |
| `format.numberDelimiters` | `true`  | When formatting, write list and heading numbers as `1.`.                                                                                       |
| `format.listIndentation`  | `true`  | When formatting, indent nested list levels by one tab (or `tabSize` spaces).                                                                   |
| `format.exclude`          | `[]`    | Glob patterns that **Format Markdown Files...** skips.                                                                                         |
| `cssSnippets`             | `[]`    | CSS files to add to the editor, such as Obsidian CSS snippets. A path can be absolute, start with `~`, or be relative to the workspace folder. |

## Requirements

VS Code 1.107 or later.
