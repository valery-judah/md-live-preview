import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  redo,
  selectAll,
  undo,
} from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { Annotation, Compartment, EditorState, Transaction } from '@codemirror/state';
import {
  type Command,
  drawSelection,
  dropCursor,
  EditorView,
  keymap,
  type ViewUpdate,
} from '@codemirror/view';
import { type FormatOptions, formatMarkdown } from '../markdown/format';
import { lineChanges } from '../markdown/line-diff';
import { Frontmatter, Highlight, WikiLink } from '../markdown/markdown-extensions';
import type { TextChange, ToWebview } from '../protocol/messages';
import { DEFAULT_CONFIG, type EditorConfig, type FontSizeAction } from '../protocol/settings';
import { toggleBold, toggleItalic } from './commands';
import { createFindPanel } from './find-panel';
import { livePreview } from './live-preview';
import { applyCssSettings, optionExtensions, reconfigureOptions } from './options';
import { receiveResource } from './resources';
import { type FontSizeKey, SettingsPanel, type SnippetStatus } from './settings-panel';
import { addObsidianEditorClasses, applySnippets, setObsidianThemeClass } from './snippets';
import { codeSize, editorTheme, globalStyles, markdownHighlight, obsidianClasses } from './theme';
import { vscode } from './vscode-api';

/** Marks changes that came from VS Code, so they are not sent back. */
const fromExtension = Annotation.define<boolean>();

let view: EditorView | undefined;

// Number of edits sent to the extension that it hasn't applied yet.
let pendingEdits = 0;
// The document changed outside this editor while our own edits were in flight.
let needsResync = false;

const darkMode = new Compartment();
const isDark = () =>
  document.body.classList.contains('vscode-dark') ||
  (document.body.classList.contains('vscode-high-contrast') &&
    !document.body.classList.contains('vscode-high-contrast-light'));

function sendChanges(update: ViewUpdate) {
  if (!update.docChanged) return;
  if (update.transactions.some((tr) => tr.annotation(fromExtension))) return;

  const start = update.startState.doc;
  const changes: TextChange[] = [];
  update.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
    const fromLine = start.lineAt(fromA);
    const toLine = start.lineAt(toA);
    changes.push({
      start: [fromLine.number - 1, fromA - fromLine.from],
      end: [toLine.number - 1, toA - toLine.from],
      text: inserted.toString(),
    });
  });
  pendingEdits++;
  vscode.postMessage({ type: 'edit', changes });
}

/** Replace the editor text with `text`, changing only the part that differs. */
function applyExternalText(text: string) {
  if (!view) return;
  const current = view.state.doc.toString();
  if (current === text) return;

  let start = 0;
  const minLength = Math.min(current.length, text.length);
  while (start < minLength && current.charCodeAt(start) === text.charCodeAt(start)) start++;
  let endCurrent = current.length;
  let endText = text.length;
  while (
    endCurrent > start &&
    endText > start &&
    current.charCodeAt(endCurrent - 1) === text.charCodeAt(endText - 1)
  ) {
    endCurrent--;
    endText--;
  }
  view.dispatch({
    changes: { from: start, to: endCurrent, insert: text.slice(start, endText) },
    annotations: [fromExtension.of(true), Transaction.addToHistory.of(false)],
  });
}

// The line the extension last heard the cursor is on, counted from 0. The Outline view follows it.
let cursorLine = -1;

function sendCursorLine(state: EditorState) {
  const line = state.doc.lineAt(state.selection.main.head).number - 1;
  if (line === cursorLine) return;
  cursorLine = line;
  vscode.postMessage({ type: 'cursorLine', line });
}

/** Format the text as one edit, which undo takes back. Only the lines that change are replaced. */
function formatDocument(options: FormatOptions) {
  if (!view) return;
  const text = view.state.doc.toString();
  const changes = lineChanges(text, formatMarkdown(text, options));
  if (changes.length > 0) view.dispatch({ changes, userEvent: 'input.format' });
}

/** Put the cursor at the end of a line (counted from 0) and scroll the line to the top. */
function revealLine(lineIndex: number) {
  if (!view) return;
  const { doc } = view.state;
  const line = doc.line(Math.min(Math.max(lineIndex + 1, 1), doc.lines));
  view.dispatch({
    selection: { anchor: line.to },
    effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 16 }),
  });
}

let config: EditorConfig = DEFAULT_CONFIG;

function applyConfig(next: EditorConfig) {
  config = next;
  applyCssSettings(config);
  view?.dispatch({ effects: reconfigureOptions(config) });
  panel?.update(config);
}

function changeFontSize(action: FontSizeAction) {
  vscode.postMessage({ type: 'fontSize', action });
}

/** The font size of the text or of code in pixels right now. */
function currentFontSize(key: FontSizeKey): number {
  if (!view) return 16;
  const pixels = (el: Element) => Math.round(Number.parseFloat(getComputedStyle(el).fontSize));
  if (key === 'fontSize') return pixels(view.dom);
  // Code may have no element on screen, so measure an empty one with the code's font size.
  const probe = document.createElement('span');
  probe.style.fontSize = codeSize;
  view.dom.append(probe);
  const size = pixels(probe);
  probe.remove();
  return size;
}

let panel: SettingsPanel | undefined;
let snippetStatus: SnippetStatus = { loaded: [], missing: [] };

function settingsPanel(): SettingsPanel {
  panel ??= new SettingsPanel(config, {
    preview: (values) => applyConfig({ ...config, ...values }),
    save: (values) => vscode.postMessage({ type: 'setSettings', values }),
    changeFontSize,
    runCommand: (command) => vscode.postMessage({ type: 'command', command }),
    currentFontSize,
    onClose: () => view?.focus(),
  });
  panel.setSnippets(snippetStatus);
  return panel;
}

function createEditor(text: string, initialConfig: EditorConfig) {
  view?.destroy();
  config = initialConfig;
  applyCssSettings(config);
  pendingEdits = 0;
  needsResync = false;

  const state = EditorState.create({
    doc: text,
    extensions: [
      history(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      EditorView.lineWrapping,
      markdown({
        base: markdownLanguage,
        codeLanguages: languages,
        extensions: [WikiLink, Highlight, Frontmatter],
      }),
      syntaxHighlighting(markdownHighlight),
      syntaxHighlighting(obsidianClasses),
      search({ top: true, createPanel: createFindPanel }),
      highlightSelectionMatches(),
      keymap.of([
        { key: 'Mod-b', run: toggleBold },
        { key: 'Mod-i', run: toggleItalic },
        indentWithTab,
        ...searchKeymap,
        ...historyKeymap,
        ...defaultKeymap,
      ]),
      livePreview(),
      optionExtensions(config),
      editorTheme,
      darkMode.of(EditorView.darkTheme.of(isDark())),
      EditorView.updateListener.of((update) => {
        sendChanges(update);
        if (update.selectionSet || update.docChanged) sendCursorLine(update.state);
      }),
    ],
  });

  view = new EditorView({ state, parent: document.getElementById('editor') ?? document.body });
  cursorLine = -1;
  sendCursorLine(state);
  // Handy when debugging with the webview developer tools.
  (window as unknown as { editorView: EditorView }).editorView = view;
  panel?.update(config);
  if (document.hasFocus()) view.focus();
}

// VS Code also reacts to some shortcuts typed in a webview: Cmd+Z runs its own
// undo, Cmd+A selects the page, Cmd+B toggles the sidebar, Cmd+= zooms the
// window. Handle these here first (capture phase) and stop them from reaching VS Code.
const exclusiveKeys: Record<string, Command> = {
  z: undo,
  'shift+z': redo,
  y: redo,
  a: selectAll,
  b: toggleBold,
  i: toggleItalic,
};

/** Cmd/Ctrl with = (or +), - and 0 change the font size, as in Obsidian. */
const fontSizeKeys: Record<string, FontSizeAction> = {
  Equal: 'increase',
  NumpadAdd: 'increase',
  Minus: 'decrease',
  NumpadSubtract: 'decrease',
  Digit0: 'reset',
  Numpad0: 'reset',
};

window.addEventListener(
  'keydown',
  (e) => {
    if (!view || !(e.target instanceof Node) || !view.contentDOM.contains(e.target)) return;

    // Shift+Alt+F formats the document, as in VS Code's text editor. The extension sends the
    // options back with a `format` message.
    if (e.shiftKey && e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyF') {
      e.preventDefault();
      e.stopImmediatePropagation();
      vscode.postMessage({ type: 'command', command: 'format' });
      return;
    }

    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;

    const fontSizeAction = fontSizeKeys[e.code];
    if (fontSizeAction) {
      e.preventDefault();
      e.stopImmediatePropagation();
      changeFontSize(fontSizeAction);
      return;
    }

    // Use the physical key when the layout doesn't produce a Latin letter.
    const letter = /^[a-z]$/i.test(e.key)
      ? e.key.toLowerCase()
      : e.code.replace(/^Key/, '').toLowerCase();
    const command = exclusiveKeys[(e.shiftKey ? 'shift+' : '') + letter];
    if (!command) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // In a table cell's editor, Cmd+A selects the cell's text. The other commands work on the main
    // editor, whose selection follows the cell's.
    const cell =
      e.target instanceof Element ? e.target.closest<HTMLElement>('.cm-lp-cell-editor') : null;
    command((letter === 'a' && cell && EditorView.findFromDOM(cell)) || view);
  },
  true,
);

// When the editor tab gets focus, put the keyboard focus in the text.
window.addEventListener('focus', () => {
  if (view && (document.activeElement === document.body || !document.activeElement)) view.focus();
});

// Follow VS Code theme changes (light/dark).
new MutationObserver(() => {
  setObsidianThemeClass(isDark());
  view?.dispatch({ effects: darkMode.reconfigure(EditorView.darkTheme.of(isDark())) });
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });
setObsidianThemeClass(isDark());
addObsidianEditorClasses(document.getElementById('editor') ?? document.body);

window.addEventListener('message', (event: MessageEvent<ToWebview>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'init':
      createEditor(msg.text, msg.config);
      break;
    case 'update':
      if (pendingEdits > 0) {
        // Wait until our own edits are applied, then ask for the final text.
        needsResync = true;
      } else {
        applyExternalText(msg.text);
      }
      break;
    case 'ack':
      pendingEdits = Math.max(0, pendingEdits - 1);
      if (pendingEdits === 0 && needsResync) {
        needsResync = false;
        vscode.postMessage({ type: 'requestText' });
      }
      break;
    case 'config':
      applyConfig(msg.config);
      break;
    case 'resource':
      receiveResource(msg.id, msg.uri);
      break;
    case 'toggleSettings':
      settingsPanel().toggle();
      break;
    case 'revealLine':
      revealLine(msg.line);
      break;
    case 'format':
      formatDocument(msg.options);
      break;
    case 'cssSnippets':
      applySnippets(msg.snippets);
      snippetStatus = { loaded: msg.snippets.map((s) => s.name), missing: msg.missing };
      panel?.setSnippets(snippetStatus);
      break;
  }
});

document.head.append(Object.assign(document.createElement('style'), { textContent: globalStyles }));

vscode.postMessage({ type: 'ready' });
