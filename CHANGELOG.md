# Changelog

All notable changes to Markdown Live Preview are listed here.

## 0.2.0 (2026-12-02)

### Changed

- The display settings panel looks like VS Code's own widgets: its checkboxes, dropdown, sliders, and buttons use the color theme's colors, and its buttons show VS Code's icons. **Reset text and layout** is now the reset button next to the panel's title.

### Fixed

- Clicking **Font size** in the display settings panel no longer makes the font smaller.

## 0.1.0 (2026-12-02)

The first release.

### Added

- A live preview editor that opens `.md` and `.markdown` files by default. Text is rendered, and the line with the cursor shows its Markdown.
- Rendering of headings, bold, italic, strikethrough, highlights, inline code, links, bare URLs, wikilinks, lists, task lists, quotes, callouts, code blocks, tables, images, horizontal rules, and frontmatter.
- An **Outline** view in the secondary side bar that lists the headings of the open Markdown file. Clicking a heading goes to it, and the heading the cursor is under is highlighted.
- Clickable links and checkboxes. Following a wikilink to a missing note offers to create it.
- Bold and italic shortcuts, search, and list indenting.
- **Open as Plain Text** and **Open in Live Preview** to switch editors in the same tab.
- A display settings panel (the **Aa** button in the editor title bar) that changes the font size, line height, spacing, text width, and other settings, and shows each change right away.
- Cmd/Ctrl + `=`, `-`, and `0` to change the font size, and commands for the same.
- Settings for the font, code font and size, line height, space after paragraphs and list items, colored headings, the text width, and when to show Markdown syntax.
- Line numbers, folding of headings and lists, Vim key bindings (`:w` saves), automatic brackets, wrapping the selection in Markdown marks, and tabs or spaces for indenting. These match Obsidian's editor settings.
- **Use Settings from Obsidian...**, which copies the matching settings and the CSS snippets of an Obsidian vault.
- A Markdown formatter: Shift+Alt+F or **Format Document** formats the file in the live preview or the text editor, and **Format Markdown Files...** formats a folder after listing what would change. It's a port of the Obsidian vault's `format_markdown.py`, `normalize_number_delimiters.py`, and `normalize_list_indents.py`, with settings to turn off the punctuation, list, number, and indentation rules.
- A `cssSnippets` setting that adds CSS files to the editor, such as Obsidian CSS snippets. A file loads again when it changes, and the display settings panel shows which files loaded.
- Obsidian's class names and CSS variables in the editor, so most CSS snippets written for Obsidian's Live Preview work unchanged.
