import { HighlightStyle } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags as t, tagHighlighter } from '@lezer/highlight';
import { highlightTag } from '../markdown/markdown-extensions';
import { LONG_CELL_LINES } from './table-layout';

// Colors come from VS Code's theme through CSS variables, so the editor follows whatever color
// theme is active. Where Obsidian has a CSS variable for the same thing (`--h1-color`,
// `--link-color`), it comes first, so CSS snippets written for Obsidian can set it.

const muted = 'var(--text-muted, var(--vscode-descriptionForeground))';
const border = 'var(--vscode-editorWidget-border, rgba(128, 128, 128, 0.35))';
// The --lp-* variables are set from the settings in options.ts (applyCssSettings). The font ones
// are set only when the setting has a value.
const codeFont =
  'var(--lp-code-font-family, var(--font-monospace, var(--vscode-editor-font-family, monospace)))';
/** The font size of code: the codeFontSize setting, then Obsidian's variable. */
export const codeSize = 'var(--lp-code-font-size, var(--code-size, 0.87em))';
const background = 'var(--background-primary, var(--vscode-editor-background))';
const foreground = 'var(--text-normal, var(--vscode-editor-foreground))';
// Code sits on the text's background with a little of the text color mixed in, as in Obsidian:
// a little lighter in a dark theme, a little darker in a light one. VS Code's
// textCodeBlock.background is darker than the text's in a dark theme that doesn't set it.
// The text color is see-through rather than mixed into an opaque color, so the selection, which
// CodeMirror draws behind the text, still shows through inline code.
const codeBg = `var(--code-background, color-mix(in srgb, ${foreground} 4%, transparent))`;
const linkColor = 'var(--link-color, var(--vscode-textLink-foreground))';
const highlightBg =
  'var(--text-highlight-bg, var(--vscode-editor-findMatchHighlightBackground, rgba(255, 210, 0, 0.35)))';
// Line numbers are small and faint, so they stay out of the way of the text: the color theme's
// line number color, faded a little more, or Obsidian's faint text color. The cursor line's
// number is muted, like other secondary text.
const lineNumberSize = 0.7;
const lineNumberColor = `var(--text-faint, color-mix(in srgb, var(--vscode-editorLineNumber-foreground, ${muted}) 70%, transparent))`;

export const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    color: foreground,
    backgroundColor: background,
    fontSize: 'var(--lp-font-size)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'var(--lp-font-family, var(--font-text, var(--vscode-font-family, sans-serif)))',
    lineHeight: 'var(--lp-line-height)',
  },
  '.cm-content': {
    maxWidth: 'var(--lp-max-width)',
    margin: '0 auto',
    // Words wrap as a whole; a word is only broken when it's longer than the line.
    hyphens: 'none',
    padding: '40px 32px 45vh',
    caretColor: 'var(--vscode-editorCursor-foreground)',
  },
  '.cm-line': { padding: '0 2px' },
  // With line numbers or folding arrows, the gutter stays next to the centered text.
  '.cm-gutters': {
    marginLeft: 'auto',
    backgroundColor: 'transparent',
    border: 'none',
    color: muted,
  },
  '.cm-gutters ~ .cm-content': { marginLeft: '0' },
  '.cm-lineNumbers': { color: lineNumberColor },
  '.cm-lineNumbers .cm-gutterElement': {
    padding: '0 10px 0 6px',
    fontSize: `${lineNumberSize}em`,
    // As tall as a line of text, so the smaller number sits in the middle of the line.
    lineHeight: `calc(var(--lp-line-height) / ${lineNumberSize})`,
    fontVariantNumeric: 'tabular-nums',
  },
  '.cm-activeLineGutter': { backgroundColor: 'transparent' },
  '.cm-lineNumbers .cm-activeLineGutter': { color: muted },
  '.cm-foldGutter .cm-gutterElement': { padding: '0 4px', cursor: 'pointer', opacity: '0.6' },
  '.cm-foldGutter .cm-gutterElement:hover': { opacity: '1' },
  // Heading lines: move the line number and folding arrow down to the middle of the heading
  // text. Both are as tall as a line of text, so the space above them is the heading's padding
  // plus half of what the heading's line has beyond a line of text (font size × line height).
  '.cm-gutterElement[class*="cm-lp-gutter-h"]': { boxSizing: 'border-box' },
  '.cm-gutter .cm-gutterElement.cm-lp-gutter-h1': {
    paddingTop: 'calc(var(--lp-font-size) * (0.925 + (2.405 - var(--lp-line-height)) / 2))',
  },
  '.cm-gutter .cm-gutterElement.cm-lp-gutter-h2': {
    paddingTop: 'calc(var(--lp-font-size) * (0.6975 + (2.015 - var(--lp-line-height)) / 2))',
  },
  '.cm-gutter .cm-gutterElement.cm-lp-gutter-h3': {
    paddingTop: 'calc(var(--lp-font-size) * (0.52 + (1.69 - var(--lp-line-height)) / 2))',
  },
  '.cm-gutter .cm-gutterElement.cm-lp-gutter-h4': {
    paddingTop: 'calc(var(--lp-font-size) * (0.345 + (1.495 - var(--lp-line-height)) / 2))',
  },
  '.cm-gutter .cm-gutterElement.cm-lp-gutter-h5': {
    paddingTop: 'calc(var(--lp-font-size) * (0.21 + (1.365 - var(--lp-line-height)) / 2))',
  },
  '.cm-gutter .cm-gutterElement.cm-lp-gutter-h6': {
    paddingTop: 'calc(var(--lp-font-size) * (0.2 + (1.3 - var(--lp-line-height)) / 2))',
  },
  '.cm-foldPlaceholder': {
    backgroundColor: codeBg,
    border: 'none',
    color: muted,
    padding: '0 6px',
    margin: '0 4px',
  },
  // Spacing settings
  '.cm-lp-paragraph-end': { paddingBottom: 'var(--lp-paragraph-spacing) !important' },
  '.cm-lp-list-item-end': { paddingBottom: 'var(--lp-list-spacing) !important' },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--vscode-editorCursor-foreground)',
    borderLeftWidth: '2px',
  },
  '.cm-selectionBackground': {
    background: 'var(--vscode-editor-inactiveSelectionBackground) !important',
  },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
    background: 'var(--vscode-editor-selectionBackground) !important',
  },

  // Headings
  '.cm-lp-heading': { fontWeight: '700', lineHeight: '1.3' },
  '.cm-lp-h1': {
    fontSize: 'var(--h1-size, 1.85em)',
    color: 'var(--h1-color, inherit)',
    paddingTop: '0.5em',
    paddingBottom: '0.15em',
  },
  '.cm-lp-h2': {
    fontSize: 'var(--h2-size, 1.55em)',
    color: 'var(--h2-color, inherit)',
    paddingTop: '0.45em',
    paddingBottom: '0.1em',
  },
  '.cm-lp-h3': {
    fontSize: 'var(--h3-size, 1.3em)',
    color: 'var(--h3-color, inherit)',
    paddingTop: '0.4em',
  },
  '.cm-lp-h4': {
    fontSize: 'var(--h4-size, 1.15em)',
    color: 'var(--h4-color, inherit)',
    paddingTop: '0.3em',
  },
  '.cm-lp-h5': {
    fontSize: 'var(--h5-size, 1.05em)',
    color: 'var(--h5-color, inherit)',
    paddingTop: '0.2em',
  },
  '.cm-lp-h6': {
    fontSize: 'var(--h6-size, 1em)',
    color: `var(--h6-color, ${muted})`,
    paddingTop: '0.2em',
  },

  // Links
  '.cm-lp-link, .cm-lp-link span': {
    color: linkColor,
    textDecoration: 'var(--link-decoration, underline)',
    textDecorationColor: `color-mix(in srgb, ${linkColor} 40%, transparent)`,
    textUnderlineOffset: '2px',
  },
  '.cm-lp-rendered': { cursor: 'pointer' },
  '.cm-lp-rendered:hover': { textDecorationColor: 'var(--vscode-textLink-activeForeground)' },

  // Inline code and code blocks. Code in a table is a <code> element, which VS Code's own style
  // for webviews colors with textPreformat.foreground (yellow in some themes); this sets it back.
  '.cm-lp-inline-code, .cm-lp-table code, .cm-lp-cell-peek code': {
    fontFamily: codeFont,
    fontSize: codeSize,
    color: 'var(--code-normal, inherit)',
    backgroundColor: codeBg,
    borderRadius: '4px',
    padding: '0.1em 0.25em',
  },
  '.cm-lp-codeblock': {
    position: 'relative',
    fontFamily: codeFont,
    fontSize: codeSize,
    lineHeight: '1.55',
    padding: '0 16px !important',
  },
  // CodeMirror draws the selection in layers behind the text (z-index -1 and lower). A background
  // on the line would cover it, so the block's background is drawn under those layers instead.
  // This way the selection shows in a code block even when a snippet sets an opaque
  // --code-background.
  '.cm-lp-codeblock::before': {
    content: '""',
    position: 'absolute',
    inset: '0',
    zIndex: '-10',
    borderRadius: 'inherit',
    backgroundColor: codeBg,
    pointerEvents: 'none',
  },
  '.cm-lp-codeblock-begin': {
    borderTopLeftRadius: '6px',
    borderTopRightRadius: '6px',
    paddingTop: '6px !important',
  },
  '.cm-lp-codeblock-end': {
    borderBottomLeftRadius: '6px',
    borderBottomRightRadius: '6px',
    paddingBottom: '6px !important',
  },
  '.cm-lp-code-lang': {
    display: 'inline-block',
    width: '100%',
    textAlign: 'right',
    fontFamily: 'var(--vscode-font-family)',
    fontSize: '0.85em',
    color: muted,
  },

  // Quotes and callouts
  '.cm-lp-blockquote': {
    borderLeft:
      'var(--blockquote-border-thickness, 3px) solid var(--blockquote-border-color, var(--vscode-textBlockQuote-border, rgba(128, 128, 128, 0.5)))',
    paddingLeft: '16px !important',
    color: 'var(--blockquote-color, inherit)',
  },
  '.cm-lp-callout': {
    borderLeft: '3px solid var(--lp-callout-color)',
    backgroundColor: 'color-mix(in srgb, var(--lp-callout-color) 10%, transparent)',
    paddingLeft: '16px !important',
    paddingRight: '12px !important',
  },
  '.cm-lp-callout-title': {
    fontWeight: '600',
    color: 'var(--lp-callout-color)',
    paddingTop: '4px !important',
  },
  '.cm-lp-callout-label': { textTransform: 'none' },
  '.cm-lp-callout-blue': { '--lp-callout-color': 'var(--vscode-charts-blue, #3794ff)' },
  '.cm-lp-callout-cyan': { '--lp-callout-color': 'var(--vscode-terminal-ansiCyan, #29b8db)' },
  '.cm-lp-callout-green': { '--lp-callout-color': 'var(--vscode-charts-green, #89d185)' },
  '.cm-lp-callout-orange': { '--lp-callout-color': 'var(--vscode-charts-orange, #d18616)' },
  '.cm-lp-callout-red': { '--lp-callout-color': 'var(--vscode-charts-red, #f14c4c)' },
  '.cm-lp-callout-purple': { '--lp-callout-color': 'var(--vscode-charts-purple, #b180d7)' },
  '.cm-lp-callout-gray': { '--lp-callout-color': 'var(--vscode-descriptionForeground, #8b949e)' },

  // Lists and tasks. The bullet is drawn by ::after, as in Obsidian, so snippets that restyle
  // `.list-bullet::after` work.
  '.cm-lp-bullet': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '0.8em',
    height: '1lh',
    verticalAlign: 'top',
    color: `var(--list-marker-color, ${muted})`,
  },
  '.cm-lp-bullet::after': {
    content: '""',
    width: '0.3em',
    height: '0.3em',
    borderRadius: '50%',
    backgroundColor: 'currentColor',
  },
  '.cm-lp-task input': {
    margin: '0 0.35em 0 0',
    verticalAlign: 'middle',
    position: 'relative',
    top: '-1px',
    cursor: 'pointer',
    accentColor: 'var(--checkbox-color, var(--vscode-textLink-foreground))',
  },
  '.cm-lp-task-done': { color: muted, textDecoration: 'line-through' },

  // Rules, images, tables, frontmatter
  '.cm-lp-hr': {
    display: 'inline-block',
    width: '100%',
    verticalAlign: 'middle',
    borderTop: `var(--hr-thickness, 1px) solid var(--hr-color, ${border})`,
  },
  '.cm-lp-image': { display: 'inline-block', maxWidth: '100%', verticalAlign: 'bottom' },
  '.cm-lp-image img': { display: 'block', maxWidth: '100%', margin: '4px 0', borderRadius: '4px' },
  '.cm-lp-image-missing': {
    color: 'var(--vscode-errorForeground)',
    fontSize: '0.85em',
    fontStyle: 'italic',
  },
  // A table wider than the text scrolls on its own. `contain` keeps its width from widening the
  // text column, which would push the right side of every line out of view.
  '.cm-lp-table': { padding: '6px 0', overflowX: 'auto', cursor: 'text', contain: 'inline-size' },
  // Cells wrap between words. Line wrapping would break words anywhere, which squeezes columns
  // down to a letter or two.
  '.cm-lp-table table': {
    borderCollapse: 'collapse',
    margin: '0',
    whiteSpace: 'normal',
    wordBreak: 'normal',
    overflowWrap: 'normal',
  },
  '.cm-lp-table th, .cm-lp-table td': { border: `1px solid ${border}`, padding: '4px 12px' },
  '.cm-lp-table th': { backgroundColor: codeBg, fontWeight: '600', textAlign: 'left' },
  // Highlighted text in a rendered cell, as in the text.
  '.cm-lp-table mark, .cm-lp-cell-peek mark': {
    backgroundColor: highlightBg,
    color: 'inherit',
    borderRadius: '2px',
  },
  // A cell much longer than the rest of its column (table-fit.ts) shows its first lines. Its row
  // can give it more lines (set on the element).
  '.cm-lp-table .cm-lp-long-text': {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: String(LONG_CELL_LINES),
    overflow: 'hidden',
  },
  // The button in the header of a column with long cells, which shows all their text (table-fit.ts).
  // It floats at the right of the first line, and shows while the pointer is over the table. Its
  // place is kept while it's hidden, so the header doesn't move.
  '.cm-lp-table .cm-lp-column-toggle': {
    float: 'right',
    width: '20px',
    height: '20px',
    margin: 'calc((1lh - 20px) / 2) -8px 0 4px',
    borderRadius: '3px',
    visibility: 'hidden',
  },
  '.cm-lp-table:hover .cm-lp-column-toggle': { visibility: 'visible' },
  // All of a long cell, over the cell, while the pointer rests on it.
  '.cm-lp-cell-peek': {
    position: 'absolute',
    zIndex: '200',
    boxSizing: 'border-box',
    width: 'max-content',
    padding: '4px 12px',
    overflowY: 'auto',
    whiteSpace: 'normal',
    wordBreak: 'normal',
    overflowWrap: 'normal',
    cursor: 'text',
    backgroundColor: `var(--vscode-editorWidget-background, ${background})`,
    border: `1px solid ${border}`,
    borderRadius: '4px',
    boxShadow: '0 2px 8px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36))',
  },
  '.cm-lp-table .cm-lp-active-cell': {
    outline: '1px solid var(--vscode-focusBorder)',
    outlineOffset: '-1px',
  },
  // The editor of the cell being edited (tables.ts) sits in the cell like its rendered text did.
  // These undo the main editor's rules that also reach it.
  '.cm-lp-cell-editor.cm-focused': { outline: 'none' },
  '.cm-lp-cell-editor .cm-scroller': {
    fontFamily: 'inherit',
    lineHeight: 'inherit',
    overflow: 'visible',
  },
  '.cm-lp-cell-editor .cm-content': {
    maxWidth: 'none',
    margin: '0',
    padding: '0',
    // Break between words, like the rendered cells.
    overflowWrap: 'normal',
    wordBreak: 'normal',
  },
  '.cm-lp-cell-editor .cm-line': { padding: '0' },
  '.cm-lp-cell-editor.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
    background: 'var(--vscode-editor-selectionBackground) !important',
  },
  // The main editor's selection is inside the cell; the cell editor draws it, and the cursor too.
  '&:has(.cm-lp-cell-editor) > .cm-scroller > .cm-selectionLayer': { display: 'none' },
  '&:has(.cm-lp-cell-editor) > .cm-scroller > .cm-vimCursorLayer': { display: 'none' },
  // In Vim mode, the main editor's Normal mode hides every plain cursor in it. The cell editor in
  // Insert mode shows its own.
  '.cm-lp-cell-editor > .cm-scroller:not(.cm-vimMode) > .cm-cursorLayer:not(.cm-vimCursorLayer)': {
    display: 'block',
  },
  '.cm-lp-table-raw': { fontFamily: codeFont, fontSize: codeSize },
  '.cm-lp-frontmatter': { fontFamily: codeFont, fontSize: codeSize, color: muted },

  // Panels: the find bar (find-panel.ts) at the top, and the Vim command line at the bottom.
  '.cm-panels': {
    backgroundColor: 'var(--vscode-editorWidget-background)',
    color: 'var(--vscode-editorWidget-foreground)',
    fontFamily: 'var(--vscode-font-family, sans-serif)',
    fontSize: 'var(--vscode-font-size, 13px)',
  },
  '.cm-panels.cm-panels-top': { borderBottom: `1px solid ${border}` },
  '.cm-panels.cm-panels-bottom': { borderTop: `1px solid ${border}` },
  // CodeMirror's own text boxes and buttons, as in the Go to Line box (Cmd/Ctrl+Alt+G). They look
  // like the ones in controls.css.
  '.cm-textfield': {
    backgroundColor: 'var(--vscode-input-background)',
    color: 'var(--vscode-input-foreground)',
    border: '1px solid var(--vscode-input-border, transparent)',
    borderRadius: '2px',
    padding: '2px 6px',
    font: 'inherit',
  },
  '.cm-textfield:focus': {
    outline: '1px solid var(--vscode-focusBorder)',
    outlineOffset: '-1px',
  },
  '.cm-button': {
    backgroundImage: 'none',
    backgroundColor: 'var(--vscode-button-secondaryBackground)',
    color: 'var(--vscode-button-secondaryForeground)',
    border: '1px solid var(--vscode-button-border, transparent)',
    borderRadius: '2px',
    padding: '2px 8px',
    font: 'inherit',
    cursor: 'pointer',
  },
  '.cm-button:hover': {
    backgroundColor: 'var(--vscode-button-secondaryHoverBackground)',
  },
  // Vim mode: the block cursor and the status line at the bottom.
  '.cm-fat-cursor': {
    background: 'var(--vscode-editorCursor-foreground) !important',
    color: 'var(--vscode-editor-background) !important',
  },
  '&:not(.cm-focused) .cm-fat-cursor': {
    background: 'none !important',
    outline: '1px solid var(--vscode-editorCursor-foreground) !important',
    color: 'transparent !important',
  },
  '.cm-vim-panel': {
    fontFamily: codeFont,
    fontSize: '12px',
    padding: '2px 8px',
    color: 'var(--vscode-editorWidget-foreground)',
  },
  '.cm-vim-panel input': { color: 'inherit', fontFamily: 'inherit' },
  '.cm-searchMatch': { backgroundColor: 'var(--vscode-editor-findMatchHighlightBackground)' },
  '.cm-searchMatch.cm-searchMatch-selected': {
    backgroundColor: 'var(--vscode-editor-findMatchBackground)',
  },
});

const code = {
  keyword: 'var(--vscode-symbolIcon-keywordForeground, #c586c0)',
  string: 'var(--vscode-debugTokenExpression-string, #ce9178)',
  number: 'var(--vscode-debugTokenExpression-number, #b5cea8)',
  comment: 'var(--vscode-descriptionForeground, #6a9955)',
  func: 'var(--vscode-symbolIcon-functionForeground, #dcdcaa)',
  type: 'var(--vscode-symbolIcon-classForeground, #4ec9b0)',
  variable: 'var(--vscode-symbolIcon-variableForeground, #9cdcfe)',
  property: 'var(--vscode-symbolIcon-propertyForeground, #9cdcfe)',
};

export const markdownHighlight = HighlightStyle.define([
  // Markdown
  { tag: t.heading, fontWeight: '700' },
  { tag: t.strong, fontWeight: 'var(--bold-weight, 700)', color: 'var(--bold-color, inherit)' },
  { tag: t.emphasis, fontStyle: 'italic', color: 'var(--italic-color, inherit)' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: highlightTag, backgroundColor: highlightBg, borderRadius: '2px' },
  { tag: [t.processingInstruction, t.contentSeparator], color: muted },
  { tag: t.url, color: muted },
  { tag: t.link, color: linkColor },
  { tag: t.monospace, fontFamily: codeFont },
  { tag: t.meta, color: muted },

  // Code inside fenced blocks
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.moduleKeyword], color: code.keyword },
  { tag: [t.string, t.special(t.string), t.regexp], color: code.string },
  { tag: [t.number, t.bool, t.null, t.atom], color: code.number },
  { tag: [t.comment, t.lineComment, t.blockComment], color: code.comment, fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: code.func },
  { tag: [t.typeName, t.className, t.namespace], color: code.type },
  { tag: [t.propertyName, t.attributeName], color: code.property },
  { tag: [t.definition(t.variableName)], color: code.variable },
  { tag: [t.tagName], color: code.keyword },
  { tag: t.invalid, color: 'var(--vscode-errorForeground)' },
]);

/**
 * Obsidian's class names for Markdown text (`cm-header-1`, `cm-strong`), added next to the
 * editor's own styles, so CSS snippets written for Obsidian find the same text.
 */
export const obsidianClasses = tagHighlighter([
  { tag: t.heading1, class: 'cm-header cm-header-1' },
  { tag: t.heading2, class: 'cm-header cm-header-2' },
  { tag: t.heading3, class: 'cm-header cm-header-3' },
  { tag: t.heading4, class: 'cm-header cm-header-4' },
  { tag: t.heading5, class: 'cm-header cm-header-5' },
  { tag: t.heading6, class: 'cm-header cm-header-6' },
  { tag: t.strong, class: 'cm-strong' },
  { tag: t.emphasis, class: 'cm-em' },
  { tag: t.strikethrough, class: 'cm-strikethrough' },
  { tag: highlightTag, class: 'cm-highlight' },
  { tag: t.quote, class: 'cm-quote' },
  { tag: t.url, class: 'cm-url' },
  { tag: t.processingInstruction, class: 'cm-formatting' },
]);

// Colored headings (the headingColors setting). Plain CSS, because it depends on the VS Code
// theme kind, which is a class on <body>.
const darkHeadings = ['#e07a5f', '#d4b987', '#8ba7b2', '#6d9dc5', '#8d8bbd', '#c3a6d6'];
const lightHeadings = ['#bf5339', '#94752c', '#3f7182', '#2f6c9e', '#5a57a0', '#8a5aa8'];
const dark = 'body:not(.vscode-light):not(.vscode-high-contrast-light)';
const light = 'body.vscode-light, body.vscode-high-contrast-light';

export const globalStyles = [
  ...darkHeadings.map(
    (color, i) => `${dark} .lp-heading-colors .cm-lp-h${i + 1} { color: ${color}; }`,
  ),
  ...lightHeadings.map(
    (color, i) => `:is(${light}) .lp-heading-colors .cm-lp-h${i + 1} { color: ${color}; }`,
  ),
].join('\n');
