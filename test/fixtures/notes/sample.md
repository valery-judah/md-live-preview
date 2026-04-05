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

## Images

![Diagram|300](diagram.svg)

![[diagram.svg|200]]

![Missing image](missing.png)

#### Heading 4
##### Heading 5
###### Heading 6

The end.
