// Editor features that settings turn on and off. Each one sits in a compartment, so a settings
// change reconfigures the open editor without recreating it (the cursor and undo history stay).

import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { markdownLanguage } from '@codemirror/lang-markdown';
import { codeFolding, foldGutter, foldKeymap, indentUnit } from '@codemirror/language';
import {
  Compartment,
  EditorSelection,
  EditorState,
  type Extension,
  Prec,
  type StateEffect,
} from '@codemirror/state';
import { EditorView, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { Vim, vim } from '@replit/codemirror-vim';
import type { EditorConfig } from '../protocol/settings';
import { revealMode } from './live-preview';
import { outlineMap } from './outline-map';
import { textWidthCss } from './text-width';
import { vscode } from './vscode-api';

/** Typed with text selected, these wrap the selection: `*` → `*text*`, `=` → `==text==`. */
const WRAP_MARKERS: Record<string, string> = { '*': '*', _: '_', '`': '`', '=': '==', '~': '~~' };

const wrapSelectionOnType = EditorView.inputHandler.of((view, _from, _to, text) => {
  const marker = WRAP_MARKERS[text];
  const { state } = view;
  if (!marker || state.readOnly || state.selection.ranges.every((r) => r.empty)) return false;
  view.dispatch(
    state.update(
      state.changeByRange((range) => {
        if (range.empty) {
          return {
            changes: { from: range.from, insert: text },
            range: EditorSelection.cursor(range.from + text.length),
          };
        }
        return {
          changes: [
            { from: range.from, insert: marker },
            { from: range.to, insert: marker },
          ],
          // Keep the text selected, so typing `*` again makes it bold.
          range: EditorSelection.range(range.from + marker.length, range.to + marker.length),
        };
      }),
      { userEvent: 'input.type', scrollIntoView: true },
    ),
  );
  return true;
});

/**
 * Typing one of these types its closing one too, as in VS Code, and Backspace between the two
 * deletes both. A code block uses its own language's list.
 */
export const PAIRED_BRACKETS = ['(', '[', '{', "'", '"', '`'];

const autoPairBrackets: Extension = [
  closeBrackets(),
  markdownLanguage.data.of({ closeBrackets: { brackets: PAIRED_BRACKETS } }),
  // Ahead of the main keymap, whose Backspace deletes one character.
  Prec.high(keymap.of(closeBracketsKeymap)),
];

// `:w` in Vim mode saves the file.
Vim.defineEx('write', 'w', () => vscode.postMessage({ type: 'command', command: 'save' }));

interface Option {
  compartment: Compartment;
  extension: (config: EditorConfig) => Extension;
}

const options: Option[] = [
  {
    compartment: new Compartment(),
    // Vim's keys must come before every other key binding. A table cell's editor has Vim mode
    // too when the main editor has it (see tables.ts).
    extension: (c) => (c.vimMode ? Prec.highest(vim({ status: true })) : []),
  },
  {
    compartment: new Compartment(),
    // The cursor line's number is a little brighter than the others (see theme.ts).
    extension: (c) => (c.lineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []),
  },
  {
    compartment: new Compartment(),
    extension: (c) =>
      c.folding
        ? [foldGutter({ openText: '⌄', closedText: '›' }), codeFolding(), keymap.of(foldKeymap)]
        : [],
  },
  {
    compartment: new Compartment(),
    extension: (c) => (c.outlineMap ? outlineMap() : []),
  },
  {
    compartment: new Compartment(),
    extension: (c) => (c.autoPairBrackets ? autoPairBrackets : []),
  },
  {
    compartment: new Compartment(),
    extension: (c) => (c.autoPairMarkdown ? wrapSelectionOnType : []),
  },
  {
    compartment: new Compartment(),
    extension: (c) => [
      EditorState.tabSize.of(c.tabSize),
      indentUnit.of(c.indentWithTabs ? '\t' : ' '.repeat(c.tabSize)),
    ],
  },
  {
    compartment: new Compartment(),
    extension: (c) => [
      EditorView.editorAttributes.of({ class: c.headingColors ? 'lp-heading-colors' : '' }),
    ],
  },
  {
    compartment: new Compartment(),
    extension: (c) => revealMode.of(c.revealSyntax),
  },
];

/** The extensions for the settings, for creating the editor. */
export function optionExtensions(config: EditorConfig): Extension[] {
  return options.map((o) => o.compartment.of(o.extension(config)));
}

/** The effects that switch an open editor to new settings. */
export function reconfigureOptions(config: EditorConfig): StateEffect<unknown>[] {
  return options.map((o) => o.compartment.reconfigure(o.extension(config)));
}

/**
 * Settings that are CSS: fonts, sizes, spacing, and the text width. The font settings are set
 * only when they have a value; otherwise the theme falls back to Obsidian's variables (from CSS
 * snippets) and then to VS Code's.
 */
export function applyCssSettings(config: EditorConfig) {
  const root = document.documentElement.style;
  const set = (name: string, value: string | null) => {
    if (value === null) root.removeProperty(name);
    else root.setProperty(name, value);
  };
  const fontSize =
    config.fontSize > 0
      ? `${config.fontSize}px`
      : 'calc(var(--vscode-editor-font-size, 13px) + 3px)';
  const width = textWidthCss(config);
  set('--lp-max-width', width);
  set(
    '--lp-font-family',
    config.fontFamily ? `${config.fontFamily}, var(--vscode-font-family, sans-serif)` : null,
  );
  set('--lp-font-size', fontSize);
  set('--lp-line-height', String(config.lineHeight));
  set('--lp-paragraph-spacing', `${config.paragraphSpacing}em`);
  set('--lp-list-spacing', `${config.listSpacing}em`);
  set(
    '--lp-code-font-family',
    config.codeFontFamily
      ? `${config.codeFontFamily}, var(--vscode-editor-font-family, monospace)`
      : null,
  );
  set('--lp-code-font-size', config.codeFontSize > 0 ? `${config.codeFontSize}px` : null);

  // Obsidian's names for the same values, for CSS snippets that use them, such as
  // `--code-size: calc(var(--font-text-size) - 2px)`.
  set('--font-text-size', fontSize);
  set('--line-height-normal', String(config.lineHeight));
  set('--file-line-width', config.readableLineLength ? width : `${config.maxLineWidth}px`);
  document
    .getElementById('editor')
    ?.classList.toggle('is-readable-line-width', config.readableLineLength);
}
