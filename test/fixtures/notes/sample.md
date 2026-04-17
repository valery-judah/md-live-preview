---
title: Live preview sample
tags: [demo, markdown]
---

# Markdown Live Preview

This file shows everything the editor renders. Click any line to see its **Markdown syntax**, then click away to see it *rendered* again.

## Text formatting

Plain text with **bold**, *italic*, ***bold italic***, ~~strikethrough~~, ==highlighted== and `inline code`. Escaped \*asterisks\* stay as text.

Links: [VS Code](https://code.visualstudio.com), <https://obsidian.md>, a bare URL https://example.com, a wikilink to [[Another note]] or [[Another note|with an alias]], a [[Missing note]], and a link to the [table](#table) below.

### Lists

- First item
- Second item with **bold**
  - Nested item
  - Another nested item
- Third item

1. Numbered one
2. Numbered two

- [ ] Task to do
- [x] Finished task
- [ ] Another task with `code`

> A plain quote.
> It spans two lines.

> [!note]
> This is an Obsidian callout.

> [!warning] Custom title
> Something to be careful about.

---

## Code

```typescript
function greet(name: string): string {
  // Say hello
  return `Hello, ${name}!`;
}
```

## Table

| Feature | Supported | Notes |
| --- | :---: | --- |
| Headings | yes | H1 to H6 |
| **Bold** text | yes | `**text**` |
| Tables | yes | click a cell to edit |
| Links | yes | [[Another note]], [[Another note\|an alias]], [VS Code](https://code.visualstudio.com), [Images](#images) |
| Highlights | yes | ==highlighted== text |
| Images | yes | ![Diagram\|120](diagram.svg) ![[diagram.svg\|80]] |

A table wider than the text scrolls sideways:

| Mon | Tue | Wed | Thu | Fri | Sat | Sun | Week | Month | Quarter | Year | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1,200 | 1,350 | 1,410 | 1,380 | 1,520 | 980 | 870 | 8,710 | 36,400 | 109,200 | 436,800 | `weekly-report-2026` |

A cell much longer than the rest of its column shows its first lines; point at it to read all of it:

| Task | Owner | Status | Due | Notes |
| --- | --- | --- | --- | --- |
| Write the release notes | Dana Whitfield | In review | Apr 12 | Waiting for the last fix |
| Update the screenshots | Sam Ortiz | Done | Apr 10 | Light and dark themes |
| Fix the table layout | Alex Morgan | In progress | Apr 14 | Columns used to take their width from their longest cell, so one long note like this one squeezed every other column down to a word or two per line. Now the widths come from the usual cells of each column, and a cell much longer than the rest shows its first lines only. Point at it to read all of it, or click it to edit it. The row stays about as tall as the others. |
| Publish to the Marketplace | Dana Whitfield | Waiting | Apr 15 | After the review |

A column of long text shows the first lines of each cell. The button in a column's header shows all of them:

| Phase | Weeks | Plan |
| --- | --- | --- |
| Research | 1–2 | Talk to people who keep their notes in Markdown every day. Ask how they write tables, what they put in them, and where tables get in their way. Keep a copy of each table they show us, with the width of its columns and the length of its longest cells, so that the rules can be tried on real tables first. |
| Design | 3 | Sketch three ways to show a table that is wider than the text: cells that wrap, a table that scrolls sideways, and cells that show their first lines with the rest on hover. Try each one on the tables from the research, in a narrow editor and in a wide one, and keep the one that reads best. |
| Build | 4–6 | Build the chosen design in the editor, with tests for the width rules. Check it in a dark and a light theme, with a large font and a small one, and with images and links in the cells. Write down what each rule does in the user guide, so that a table that looks odd can be explained. |
| Ship | 7 | Release |

## Images

![Diagram|300](diagram.svg)

![[diagram.svg|200]]

![Missing image](missing.png)

#### Heading 4
##### Heading 5
###### Heading 6

The end.
