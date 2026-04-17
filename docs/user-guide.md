# User guide

## Opening files

Markdown files (`.md` and `.markdown`) open in the live preview editor when you click them in the Explorer or open them any other way.

- **Open as Plain Text** in the editor title bar reopens the file in VS Code's text editor, in the same tab.
- **Open in Live Preview** in the text editor's title bar switches back.
- To choose an editor once, right-click the file and choose **Open With...**. To change the default, use **Configure default editor for '\*.md'...** in the same list.

The file is the same VS Code document in both editors. Saving, auto save, the unsaved-changes dot, and Git all work as usual. When the file changes outside the editor, such as after `git checkout` or an edit in another window, the live preview shows the new text.

Diffs of Markdown files, such as the changes in the Source Control view, open in VS Code's normal text diff.

## How editing works

The editor shows Markdown rendered: headings are large, `**bold**` is bold, links are blue, and so on. The Markdown syntax is hidden.

The line with the cursor shows its Markdown, so you can edit it. When the cursor leaves the line, the line is rendered again. When the editor doesn't have focus, every line is rendered.

When you click or drag, the Markdown shows when you let go of the mouse button, so the text doesn't move while you select it. Double-clicking a word selects the word you pointed at.

The `mdLivePreview.revealSyntax` setting changes how much is shown:

- `line` (default): every element on the cursor's line shows its syntax.
- `element`: only the element the cursor is in or next to shows its syntax, such as one bold word or one link. Headings, list bullets, quotes, and rules still show their syntax for the whole line. This is closer to Obsidian.

Code blocks show their Markdown when the cursor is anywhere inside them. A table stays rendered and shows the Markdown of only the cell with the cursor (see [Tables](#tables)).

## What the editor renders

| Element            | Markdown                                                 | Shown as                                              |
| ------------------ | -------------------------------------------------------- | ----------------------------------------------------- |
| Headings           | `# Title` to `###### Title`, or a line under `===`/`---` | Large bold text, by level                             |
| Bold, italic       | `**bold**`, `*italic*`, `***both***`                     | Formatted text                                        |
| Strikethrough      | `~~text~~`                                               | Struck-through text                                   |
| Highlight          | `==text==`                                               | Text with a colored background                        |
| Inline code        | `` `code` ``                                             | Code font on a shaded background                      |
| Escaped characters | `\*`                                                     | The character without the backslash                   |
| Links              | `[text](url)`, `<https://...>`, bare `https://...`       | Blue underlined text                                  |
| Wikilinks          | `[[Note]]`, `[[Note#Heading]]`, `[[Note\|alias]]`        | The note name or the alias, as a link                 |
| Bullet lists       | `-`, `*`, `+`                                            | A bullet                                              |
| Numbered lists     | `1.`                                                     | The number                                            |
| Task lists         | `- [ ]`, `- [x]`                                         | A checkbox; done items are struck through             |
| Quotes             | `> text`                                                 | Text with a bar on the left                           |
| Callouts           | `> [!note]`, `> [!warning] Title`                        | A colored box with the type or the title              |
| Code blocks        | ` ```lang ` ... ` ``` `                                  | A shaded box with syntax colors and the language name |
| Tables             | GitHub tables                                            | A table                                               |
| Images             | `![alt](path.png)`, `![alt\|300](path.png)`              | The image, 300 pixels wide when a width is given      |
| Embedded images    | `![[image.png]]`, `![[image.png\|300]]`                  | The image                                             |
| Horizontal rules   | `---`, `***`                                             | A line                                                |
| Frontmatter        | `---` ... `---` at the top of the file                   | Small gray code text                                  |

Code has a background a little lighter than the page in a dark theme and a little darker in a light one, as in Obsidian. Inline code and code in tables have the color of the text.

Callout colors follow their type: `note`, `info`, and `todo` are blue; `tip`, `abstract`, and `important` are cyan; `success` and `done` are green; `warning`, `question`, and `caution` are orange; `danger`, `error`, `bug`, and `failure` are red; `example` is purple; `quote` is gray. Other types are blue.

## Links

- Click a rendered link to open it. To edit a link instead, click next to it or move the cursor onto it with the keyboard.
- Cmd+click (Ctrl+click on Windows and Linux) opens a link while its Markdown is shown.
- Alt+click opens the file to the side.
- Web and `mailto:` links open in your browser or mail app. `www.example.com` and `name@example.com` work without `https://` or `mailto:`.
- Relative links open files relative to the current file. Links that start with `/` are relative to the workspace folder first.
- Links to a heading in the same file, such as `[see below](#table)`, move the cursor to that heading.
- Wikilinks look for the note in the current file's folder, then in the workspace folders, then anywhere in the workspace. `[[Note]]` finds `Note.md`.
- Following a wikilink to a note that doesn't exist asks whether to create it, in the current file's folder.

## Outline

The **Outline** view lists the headings of the open Markdown file, nested by level. It's in the secondary side bar, on the right, where Chat is. Option+Cmd+B (Ctrl+Alt+B on Windows and Linux) shows and hides that side bar. If you don't see the Outline tab there, click **Additional Views** (**...**) at the top of the side bar and pick **Outline**.

- Click a heading to go to it. The editor scrolls the heading to the top and puts the cursor at the end of it. The focus stays in the outline.
- As the cursor moves, the outline highlights the heading the cursor is under.
- The button in the view's title bar collapses all sections. Type while the outline has focus to find a heading.
- The outline also works for a Markdown file open as plain text.
- Headings inside quotes, callouts, and lists aren't listed.
- You can drag the view somewhere else, such as under the files in the Explorer.

VS Code's own Outline view, in the Explorer, can't list the headings of a file open in this editor: VS Code makes outlines only for its own text editors and notebooks.

### Outline map

When the side bar is taken by something else, such as Chat, the editor has its own small outline at its right edge:

- Move the pointer near the right edge of the editor. A short mark shows for each heading, one under the other. Higher headings have longer marks.
- The mark of the section at the top of the editor is longer and brighter. It follows as you scroll.
- Point at the marks to open the list of headings next to them. The heading under the pointer is highlighted in the list, and the current section has the same highlight as in the Outline view. A long list scrolls.
- Click a heading in the list, or its mark, to go to it. The editor scrolls the heading to the top and puts the cursor at the end of it.
- Notes with fewer than two headings don't show it.

Turn it off with `outlineMap`, or **Outline map at the right edge** in the display settings panel.

## Images

Image paths work like links: relative to the current file, or to the workspace folder when they start with `/`. `![[image.png]]` embeds are found the way wikilinks are. Web images (`https://`) load from the internet.

Images outside the workspace folders and the file's own folder can't be shown. A missing image shows "Image not found" and its path.

When the cursor is on an image's line, its Markdown shows above the image.

## Tables

Tables are edited one cell at a time, as in Obsidian. Click a cell to edit it: that cell shows its Markdown, with the cursor where you clicked, and the rest of the table stays rendered. The table keeps its place on the page, so the text around it doesn't move.

| Key            | In a table cell                                                    |
| -------------- | ------------------------------------------------------------------ |
| Tab, Shift+Tab | The next or previous cell, with its text selected                  |
| Enter          | The cell below, with its text selected. In the last row, a new row |
| Shift+Enter    | A line break in the cell (`<br>`)                                  |
| Up, Down       | On the cell's first or last line: the cell above or below          |
| Left, Right    | At the cell's start or end: the cell before or after               |
| Cmd/Ctrl+A     | Select the cell's text                                             |
| Escape         | Show the whole table as Markdown                                   |

Tab after the last cell adds a row too. Moving past the first or last row puts the cursor on the line above or below the table; at the start or end of the file, an empty line is added for it. Up and Down from the lines next to a table move into it.

A pipe typed or pasted into a cell becomes `\|`, and a line break becomes `<br>`, so the table keeps its columns. Undo works as anywhere else.

Links, images, and highlights in a table work as in the text. Wikilinks (`[[Note]]`), Markdown links (`[text](url)`), and bare addresses show as links, and clicking one opens it. To edit a cell with a link in it, click next to the link. In the cell being edited, Cmd+click (Ctrl+click on Windows and Linux) opens a link, and images stay shown after their Markdown. In a table, the pipe before a wikilink's alias or an image's width needs a backslash, `[[Note\|alias]]` or `![[image.png\|200]]`, so that it doesn't end the cell.

To change the table itself, such as adding a column, press Escape in a cell. The whole table shows as Markdown in a code font, with the cursor at the same place, until the cursor leaves the table. The whole table also shows as Markdown while a selection covers more than one cell.

In Vim mode, a cell has Vim keys too:

- `j` and `k` from the lines next to a table move into it, and in a cell they move to the cell below or above.
- A cell starts in the mode you were in: Insert mode stays on as you move between cells and out of the table.
- Escape leaves Insert mode as usual. Escape in Normal mode shows the whole table as Markdown.
- Tab, Shift+Tab, and Enter work as in the table above. In Vim mode they put the cursor at the start of the cell instead of selecting its text.
- Search (`/`, `?`, `n`, `N`, `*`, `#`), undo (`u`, Ctrl+R), and `:` commands work on the whole file.

Text in a cell wraps between words to keep the table within the text width. A table that is still wider, such as one with many columns, scrolls sideways on its own; the text around it keeps its width.

### Long cells

When a table is wider than the text, its columns share the width evenly. Each column gets what its usual cells need, up to the same limit for all columns, so short cells stay on one line. Width left over goes to the columns with long cells.

A cell much longer than the rest of its column doesn't widen its column. It's a long cell when it's more than three times as wide as the middle cell of its column (on one line), and wider than an even share of the table. A long cell shows its first three lines, ending in "…", or as many lines as the rest of its row has room for. Point at it to see all of it in a box over the cell, and click it, or the box, to edit it.

When many cells of a column are long, none of them stands out from the rest, so the whole column counts instead. A column is a long column when its middle cell would take more than three lines. Each of its cells shows its first lines in the same way, and the column gives way to the other columns, down to an even share of the table's width. A table with a single column is never cut.

To read a whole column, point at the table and click the button at the right of the column's header. Every cell in the column then shows all its text, and the button stays pressed. The column keeps its width, so its rows get taller and the other columns don't change. Click the button again to show the first lines again. Only columns with cut cells have the button. The column stays this way while you edit the table, even after Escape, until you close the note.

The widths stay the same while you edit a cell, and are worked out again when the cursor leaves the table or the text width changes. A table that fits within the text width keeps the widths the browser gives it. The header row is never cut short.

## Task lists

Click a checkbox to check or uncheck the task. The file changes from `[ ]` to `[x]` and back. Clicking the checkbox doesn't move the cursor.

## Keyboard shortcuts

| Shortcut                 | Action                                          |
| ------------------------ | ----------------------------------------------- |
| Cmd/Ctrl+B               | Bold                                            |
| Cmd/Ctrl+I               | Italic                                          |
| Cmd/Ctrl+Z               | Undo                                            |
| Cmd/Ctrl+Shift+Z, Ctrl+Y | Redo                                            |
| Cmd/Ctrl+F               | Find and replace in the file                    |
| Cmd/Ctrl + `=`           | Larger font                                     |
| Cmd/Ctrl + `-`           | Smaller font                                    |
| Cmd/Ctrl + `0`           | Font size back to the setting's default         |
| Shift+Alt+F              | Format the file (see [Formatting](#formatting)) |
| Tab, Shift+Tab           | Indent and outdent; in a table, the next cell   |
| Enter in a list          | Start the next list item, or end an empty list  |

These shortcuts work in the editor in place of VS Code's own shortcuts for the same keys: Cmd+B doesn't toggle the sidebar, and Cmd+`=` changes the editor's font size instead of zooming the whole window. Cmd+S saves, and other VS Code shortcuts work as usual.

Typing `(`, `[`, `{`, a quote, or a backtick types the closing one too, with the cursor between them. Typing the closing one steps over it, and Backspace between the two deletes both, whether you typed them that way or not. Before a word or after one, a quote or backtick is typed on its own. In a code block with a language, the language's own pairs apply. Turn this off with `autoPairBrackets`.

With text selected, typing `*`, `_`, or a backtick wraps the text in it, and `=` or `~` wraps it in `==` or `~~`. The text stays selected, so typing `*` twice makes it bold. Turn this off with `autoPairMarkdown`.

## Find and replace

Cmd/Ctrl+F opens the find bar at the top of the editor, with the selected text in it. It works like VS Code's find box:

- The buttons inside the box turn on **Match Case**, **Match Whole Word**, and **Use Regular Expression**. A regular expression that isn't valid gets a red outline.
- Next to the box, "3 of 12" counts the matches; "? of 12" means the cursor isn't on a match.
- Enter or the down arrow goes to the next match, and Shift+Enter or the up arrow to the one before. **Select All Matches** selects every match, so you can edit them all at once.
- The arrow at the left opens the replace box. Enter or **Replace** replaces the current match, and Cmd/Ctrl+Enter or **Replace All** replaces every match. The replace box stays open the next time you open the find bar.
- Escape closes the find bar.

## Formatting

The formatter cleans up a Markdown file's spacing, punctuation, and lists. It's a TypeScript version of three scripts from an Obsidian vault (`format_markdown.py`, `normalize_number_delimiters.py`, and `normalize_list_indents.py`), with the same rules.

- **Format one file**: press Shift+Alt+F, or run **Markdown Live Preview: Format Document**. It works in the live preview and in the text editor, and Cmd/Ctrl+Z undoes it in one step. In the text editor, VS Code's own **Format Document** and `editor.formatOnSave` use it too. If another extension also formats Markdown, VS Code asks which one to use.
- **Format many files**: run **Markdown Live Preview: Format Markdown Files...**, or right-click a folder or a Markdown file in the Explorer. It checks every `.md` and `.markdown` file, lists the ones that would change, and asks first. Hidden folders, `node_modules`, `files.exclude`, and the patterns in `format.exclude` are skipped. Files that aren't open are changed on disk, keeping their line endings. Open files are changed in their editor and saved, unless they had unsaved changes.

What it changes:

- **Blank lines**: one blank line around headings, lists, tables, code blocks, and HTML blocks, and between paragraphs. Two or more blank lines in a row become one. Blank lines between list items go, and so do blank lines between two headings.
- **Whitespace**: trailing spaces and invisible characters (zero-width spaces, non-breaking spaces at the end of a line) go. A non-breaking space inside a line becomes a normal space.
- **Punctuation** (`format.punctuation`): em dashes and spaced en dashes become `--`, other en dashes and Unicode hyphens become `-`, curly quotes become straight quotes, `…` becomes `...`, and `←` `→` `↔` become `<-` `->` `<->`. `a--b` between words gets spaces, and arrows get a space on each side. Inside code, math, links, URLs, and file names, dashes stay as they are.
- **List markers**: `•` and similar bullets become `-`, `1\.` and `1)` become `1.`, extra spaces after a marker go, and `-[]` becomes `- [ ]`.
- **Numbers** (`format.numberDelimiters`): `1)`, `1:`, `1.)`, and `1-` after a list or heading number become `1.`, also in compound numbers like `1.2)`. Dates, times, amounts, and ranges such as `2- 3 times` stay.
- **List indentation** (`format.listIndentation`): each level of a nested list is indented by one tab, or by `tabSize` spaces when `indentWithTabs` is off. The levels come from the list's own indents, so lists indented by 2 or 3 spaces come out right. `*` and `+` bullets become `-`.
- **Code fences**: spaces between the fence and the language go, and `txt` becomes `text`.

Front matter, the inside of code blocks, and display math are left as they are.

Differences from the scripts: a line indented with a tab inside a list item counts as part of the list, as a line indented with spaces does. The scripts put a blank line before the next item there. List indentation leaves front matter alone, since YAML can't be indented with tabs.

## Vim key bindings

Turn on `vimMode` (or **Vim key bindings** in the display settings panel) to edit with Vim keys. VS Code's Vim extension doesn't work inside this editor, so it has its own Vim mode, the same one Obsidian uses. The mode (`--NORMAL--`, `--INSERT--`) shows at the bottom of the editor. `:w` saves the file. Table cells have Vim keys too; see [Tables](#tables).

## Display settings

Click **Aa** (**Display Settings**) in the editor title bar to open a panel in the top-right corner of the editor. It changes:

- **Text**: font size, code font size, line height, space after paragraphs, space after list items, and colored headings.
- **Layout**: whether the text width is limited, the text width as a percentage of the editor, its minimum and maximum in pixels, line numbers, folding arrows, and the outline map.
- **Editing**: when Markdown syntax shows, Vim key bindings, automatic brackets, and wrapping the selection.

The reset button next to **Code font size** makes code follow the text size again (87% of it).

Each change shows right away and is saved to your VS Code user settings, so every Markdown file uses it. If the workspace sets the same setting, the change goes into the workspace settings instead, because those win. The reset button next to the panel's title (**Reset text and layout**) puts the text and layout settings back to their defaults. **All settings** opens VS Code's settings for this extension. Press Escape or click outside the panel to close it.

## Using your Obsidian settings

**Markdown Live Preview: Use Settings from Obsidian...** in the Command Palette (also at the bottom of the display settings panel) copies the settings an Obsidian vault uses into VS Code:

1. Choose a vault. The list shows the vaults Obsidian knows about and workspace folders that are vaults. **Choose a vault folder...** picks one by hand.
2. Check the settings it found, then click **Use Settings**.

It reads `.obsidian/appearance.json` and `.obsidian/app.json` in the vault and copies these:

| Obsidian setting                       | Setting here                   |
| -------------------------------------- | ------------------------------ |
| Font size                              | `fontSize`                     |
| Text font                              | `fontFamily`                   |
| Monospace font                         | `codeFontFamily`               |
| Readable line length                   | `readableLineLength`           |
| Line numbers                           | `lineNumbers`                  |
| Fold heading, Fold indent              | `folding` (on if either is on) |
| Vim key bindings                       | `vimMode`                      |
| Auto-pair brackets                     | `autoPairBrackets`             |
| Auto-pair Markdown syntax              | `autoPairMarkdown`             |
| Indent using tabs, Indent visual width | `indentWithTabs`, `tabSize`    |

It also adds the CSS snippets turned on in the vault to `cssSnippets` (see [CSS snippets](#css-snippets)). They're used from the vault's `.obsidian/snippets` folder, so changes you make to them in Obsidian show here too. Running it again replaces the snippets from that vault and keeps any others in the list. Snippets that are turned on but whose files are missing are listed in the confirmation and skipped.

Obsidian leaves settings at their default out of these files, so those aren't copied. Spellcheck isn't copied: VS Code turns off the spellchecker in its windows, so this editor can't underline misspelled words. Themes aren't copied.

## CSS snippets

`cssSnippets` lists CSS files to add to the editor's styles, like Obsidian's CSS snippets:

```json
"mdLivePreview.cssSnippets": [
  "~/notes/.obsidian/snippets/headings.css",
  "styles/editor.css"
]
```

- A path can be absolute, start with `~` for your home folder, or be relative to the workspace folder. Only `.css` files are loaded.
- When you save a snippet file, open editors use the new version right away.
- The display settings panel shows how many files loaded and which weren't found. **Edit list** opens the setting.
- Snippets come after the editor's own styles, so a snippet wins when its selector is as specific, and always with `!important`. Settings you set, such as `codeFontSize` or `headingColors`, win over the CSS variables a snippet sets.

### Snippets written for Obsidian

The editor has the class names Obsidian's Live Preview editor uses, next to its own, so snippets written for Obsidian find the same lines and text:

| Where                                    | Obsidian class names                                                                                                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Around the editor                        | `markdown-source-view`, `cm-s-obsidian`, `mod-cm6`, `is-live-preview`, and `is-readable-line-width` when the text width is limited                                                   |
| `<body>`                                 | `theme-dark` or `theme-light`                                                                                                                                                        |
| Heading lines                            | `HyperMD-header`, `HyperMD-header-1` to `HyperMD-header-6`                                                                                                                           |
| List lines                               | `HyperMD-list-line`, `HyperMD-list-line-1` and up by depth, `HyperMD-list-line-nobullet`; task lines also `HyperMD-task-line` and `data-task`                                        |
| Quote, code, rule, and frontmatter lines | `HyperMD-quote`, `HyperMD-codeblock` (with `-begin`, `-end`, and `-bg`), `HyperMD-hr`, `HyperMD-frontmatter`                                                                         |
| Text                                     | `cm-header-1` to `cm-header-6`, `cm-strong`, `cm-em`, `cm-strikethrough`, `cm-highlight`, `cm-inline-code`, `cm-link`, `cm-url`, `cm-hmd-internal-link`, `cm-quote`, `cm-formatting` |
| Bullets                                  | `list-bullet`, with the dot drawn by `::after` as in Obsidian                                                                                                                        |

The editor's colors and sizes also read these Obsidian CSS variables when a snippet sets them: `--text-normal`, `--text-muted`, `--text-faint` (line numbers), `--background-primary`, `--font-text`, `--font-monospace`, `--h1-color` to `--h6-color`, `--h1-size` to `--h6-size`, `--bold-color`, `--bold-weight`, `--italic-color`, `--text-highlight-bg`, `--link-color`, `--link-decoration`, `--code-size`, `--code-normal`, `--code-background`, `--list-marker-color`, `--blockquote-border-color`, `--blockquote-border-thickness`, `--blockquote-color`, `--hr-color`, `--hr-thickness`, and `--checkbox-color`. It sets `--font-text-size`, `--line-height-normal`, and `--file-line-width` from its settings, for snippets that work out sizes from them, such as `--code-size: calc(var(--font-text-size) - 2px)`.

Snippets for parts of Obsidian this editor doesn't have change nothing: Reading view (`.markdown-preview-view`), Obsidian's sidebars and menus, callout blocks (`.callout`), tags (`.tag`), and link icons. A theme file depends on many more of Obsidian's variables, so it works only in part.

## Settings

All settings are under `mdLivePreview` in VS Code's settings, in three groups.

**Text**

| Setting            | Default | Description                                                                                                       |
| ------------------ | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `fontSize`         | `0`     | The font size in pixels. `0` uses `editor.fontSize` plus 3.                                                       |
| `fontFamily`       | `""`    | The font for text, such as `Avenir` or `Georgia, serif`. Empty uses the VS Code interface font.                   |
| `lineHeight`       | `1.6`   | The line height, as a multiple of the font size (1 to 3).                                                         |
| `paragraphSpacing` | `0`     | Extra space after each paragraph, as a multiple of the font size.                                                 |
| `listSpacing`      | `0`     | Extra space after each list item, as a multiple of the font size.                                                 |
| `codeFontFamily`   | `""`    | The font for inline code, code blocks, tables shown as Markdown, and frontmatter. Empty uses `editor.fontFamily`. |
| `codeFontSize`     | `0`     | The font size of code in pixels. `0` makes code 87% of the text size.                                             |
| `headingColors`    | `false` | Give each heading level its own color: orange, gold, teal, blue, violet, and lilac.                               |

**Layout**

| Setting              | Default | Description                                                                                                                            |
| -------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `readableLineLength` | `true`  | Limit the text width and center it, like Obsidian's readable line length.                                                              |
| `lineWidthPercent`   | `100`   | The text width as a percentage of the editor's width, when readable line length is on.                                                 |
| `minLineWidth`       | `0`     | The narrowest the text gets, in pixels. It's never wider than the editor, and it wins over `maxLineWidth`. `0` sets no minimum.        |
| `maxLineWidth`       | `760`   | The widest the text gets, in pixels.                                                                                                   |
| `lineNumbers`        | `false` | Show small, faint line numbers next to the text. The cursor line's number is a little brighter.                                        |
| `folding`            | `false` | Show arrows to fold the text under a heading (up to the next heading of the same level or higher), and lists, quotes, and code blocks. |
| `outlineMap`         | `true`  | Show a mark for each heading at the right edge of the editor, with a list of the headings on hover (see [Outline map](#outline-map)).  |

For example, `lineWidthPercent` `80` with `minLineWidth` `600` and `maxLineWidth` `1200` keeps the text at 80% of the editor, but no narrower than 600 pixels and no wider than 1200.

**Editing**

| Setting            | Default | Description                                                                                 |
| ------------------ | ------- | ------------------------------------------------------------------------------------------- |
| `revealSyntax`     | `line`  | When to show Markdown syntax: on the cursor's whole line, or only for the element under it. |
| `vimMode`          | `false` | Use Vim key bindings.                                                                       |
| `autoPairBrackets` | `true`  | Type the closing bracket, quote, or backtick when you type an opening one.                  |
| `autoPairMarkdown` | `true`  | With text selected, typing `*`, `_`, a backtick, `=`, or `~` wraps the text.                |
| `indentWithTabs`   | `true`  | Tab indents with a tab character. Off indents with `tabSize` spaces.                        |
| `tabSize`          | `4`     | How wide a tab is shown, in spaces, and how many spaces Tab inserts when tabs are off.      |

**Formatting**

| Setting                   | Default | Description                                                                                 |
| ------------------------- | ------- | ------------------------------------------------------------------------------------------- |
| `format.punctuation`      | `true`  | Write dashes, quotes, ellipses, and arrows as ASCII.                                        |
| `format.tightLists`       | `true`  | Remove blank lines between list items, and put a blank line before and after each list.     |
| `format.numberDelimiters` | `true`  | Write list and heading numbers as `1.`.                                                     |
| `format.listIndentation`  | `true`  | Indent each nested list level by one tab, or `tabSize` spaces when `indentWithTabs` is off. |
| `format.exclude`          | `[]`    | Glob patterns that **Format Markdown Files...** skips, such as `sources/**`.                |

**CSS snippets**

| Setting       | Default | Description                                                                                                     |
| ------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| `cssSnippets` | `[]`    | CSS files to add to the editor. A path can be absolute, start with `~`, or be relative to the workspace folder. |

Changes to the settings apply to open editors right away. Settings that are empty or `0` follow VS Code's editor settings, so changing `editor.fontSize` changes the text size too.

## Not supported yet

- Math (`$...$`), Mermaid diagrams, and HTML are shown as text.
- Embedding another note (`![[Other note]]`) shows a link to it.
- Obsidian comments (`%% ... %%`), block references (`^id`), and tags are shown as text.
- The frontmatter is shown as text, not as Obsidian's Properties panel.
