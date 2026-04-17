# Changelog

All notable changes to Markdown Live Preview are listed here.

## 0.6.0 (2026-04-17)

### Added

- A button in a table column's header shows all the text of the column's cells, for a column whose cells show only their first lines. It appears when you point at the table. The column keeps its width, and clicking the button again shows the first lines again.
- Typing a backtick types the closing one too, as brackets and quotes do, so typing `` `code` `` gives inline code. Before a word or after one, a backtick is typed on its own. The `autoPairBrackets` setting turns this off with the rest.

### Fixed

- Selected text in a code block shows as selected. The code block's background used to hide the selection, so double-clicking a word or selecting with Shift and the arrow keys seemed to do nothing. Selected inline code shows as selected too.
- A selection no longer reaches past the edges of the text, or out of a code block's background.
- Clicking the language name at the top of a code block puts the cursor in the block's first line, and double-clicking it selects the name. Clicks there used to do nothing.
- Double-clicking a word, or dragging, on a line that shows rendered text selects the text you pointed at. Clicking showed the line's Markdown right away, which moved the text, so the second click or the rest of the drag landed on other text: double-clicking a word in inline code could select the `==` of a highlight instead. Now the Markdown shows when you let go of the mouse button.
- Backspace between a pair of brackets, quotes, or backticks, such as `(|)`, deletes both. It used to delete only the opening one.
- A note opens with the `revealSyntax` setting in effect. With `element` set, a newly opened note used to show the Markdown of the cursor's whole line until a setting changed.

## 0.5.0 (2026-04-14)

### Added

- An outline map at the right edge of the editor, for when the Outline view isn't in sight. Moving the pointer near the edge shows a mark for each heading; the current section's mark is longer and brighter. Pointing at the marks lists the headings, and clicking one goes to it. The `outlineMap` setting and **Outline map at the right edge** in the display settings panel turn it off.
- The text width can be a percentage of the editor's width, with a minimum and a maximum in pixels: the `lineWidthPercent`, `minLineWidth`, and `maxLineWidth` settings, and the **Text width**, **Minimum width**, and **Maximum width** sliders in the display settings panel. The defaults keep the text at 760 pixels, as before.

### Changed

- Line numbers are smaller and fainter, so they stay out of the way of the text. The number of the line with the cursor is a little brighter. Each number sits in the middle of its line; they used to sit a little high.
- In a table wider than the text, the columns share the width evenly, so one long cell no longer squeezes every other column down to a word or two per line. A cell much longer than the rest of its column shows its first lines, ending in "…", and so does each cell of a column of mostly long text. Pointing at such a cell shows all of it in a box over the cell; clicking it edits it as before.
- Tables are edited one cell at a time, as in Obsidian. Clicking a cell shows the Markdown of that cell only, with the cursor where you clicked; the rest of the table stays rendered. Tab and Shift+Tab move between cells, Enter moves to the cell below and adds a row after the last one, and the arrow keys move to the next cell at a cell's edges. Escape shows the whole table as Markdown, to add a column for example. In Vim mode, a cell has Vim keys too, and `j` and `k` move into a table and between its rows.
- Code blocks and inline code have a background a little lighter than the page in a dark theme and a little darker in a light one, as in Obsidian. They used to take the color theme's code block color, which is darker than the page in dark themes that don't set it.

### Fixed

- Wikilinks, images, and `==highlights==` in a table show as in the text, and links in a table look and open as in the text. In a table, a wikilink's alias or an image's width after an escaped pipe, `[[Note\|alias]]` or `![[image.png\|200]]`, works. In the cell being edited, Cmd/Ctrl+click opens a link, and images stay shown after their Markdown.
- Code in a table is no longer yellow in some color themes. It has the color of the text, like inline code.
- Clicking a table no longer makes the page jump. The table used to turn into its Markdown, which has a different height, so the text below it moved.
- A table wider than the text no longer widens the whole page and cuts off the right side of every line. It scrolls sideways on its own. Cells wrap between words instead of splitting short words.

## 0.4.0 (2026-04-03)

### Added

- The display settings panel has a **Code font size** control. It changes the size of code blocks, inline code, and frontmatter, and its reset button makes code follow the text size again.

## 0.3.0 (2026-04-03)

### Changed

- The find bar (Cmd/Ctrl+F) looks like VS Code's find box: the Match Case, Whole Word, and Regular Expression toggles are buttons inside the text box, it counts the matches ("3 of 12"), and its buttons show VS Code's icons. A broken regular expression gets a red outline. The replace box opens with the arrow at the left.
- The display settings panel uses the same shapes as Lineage: a smaller corner radius and shadow, and section titles in sentence case.
- The Go to Line box (Cmd/Ctrl+Alt+G) uses VS Code's font and colors.

### Fixed

- The display settings panel shows above the find bar when both are open.

## 0.2.0 (2026-04-02)

### Changed

- The display settings panel looks like VS Code's own widgets: its checkboxes, dropdown, sliders, and buttons use the color theme's colors, and its buttons show VS Code's icons. **Reset text and layout** is now the reset button next to the panel's title.

### Fixed

- Clicking **Font size** in the display settings panel no longer makes the font smaller.

## 0.1.0 (2026-04-02)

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
