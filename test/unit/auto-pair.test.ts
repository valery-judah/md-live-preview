import { deleteBracketPair, insertBracket } from '@codemirror/autocomplete';
import { defaultKeymap, deleteCharBackward } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../src/protocol/settings';
import { optionExtensions } from '../../src/webview/options';

/** A note whose cursor is at `|`, or whose selection is between `[` and `]`. */
function create(doc: string, autoPairBrackets = true) {
  const config = { ...DEFAULT_CONFIG, autoPairBrackets };
  const cursor = doc.includes('|');
  return EditorState.create({
    doc: cursor ? doc.replace('|', '') : doc.replace('[', '').replace(']', ''),
    selection: cursor
      ? EditorSelection.cursor(doc.indexOf('|'))
      : EditorSelection.range(doc.indexOf('['), doc.indexOf(']') - 1),
    // In the order of main.ts: the main keymap comes before the settings' extensions.
    extensions: [
      markdown({ base: markdownLanguage }),
      keymap.of(defaultKeymap),
      optionExtensions(config),
    ],
  });
}

function show(state: EditorState) {
  const { from, to } = state.selection.main;
  const doc = state.doc.toString();
  if (from === to) return `${doc.slice(0, from)}|${doc.slice(from)}`;
  return `${doc.slice(0, from)}[${doc.slice(from, to)}]${doc.slice(to)}`;
}

/** Types the text a character at a time, as the editor's input handler does. */
function type(start: EditorState, text: string) {
  let state = start;
  for (const ch of text) {
    const tr =
      insertBracket(state, ch) ??
      state.update(state.replaceSelection(ch), { userEvent: 'input.type' });
    state = tr.state;
  }
  return state;
}

function backspace(state: EditorState) {
  let result = state;
  const deleted = deleteBracketPair({ state, dispatch: (tr) => (result = tr.state) });
  if (deleted) return result;
  const { head } = state.selection.main;
  return state.update({ changes: { from: head - 1, to: head } }).state;
}

/** The commands bound to Backspace, in the order the editor tries them. */
function backspaceCommands(state: EditorState) {
  return state
    .facet(keymap)
    .flat()
    .filter((b) => b.key === 'Backspace')
    .map((b) => b.run);
}

describe('auto-pair', () => {
  it('types a closing backtick with an opening one', () => {
    expect(show(type(create('Use |'), '`'))).toBe('Use `|`');
  });

  it('types over the closing backtick it typed', () => {
    expect(show(type(create('Use |'), '`code`'))).toBe('Use `code`|');
  });

  it('deletes both of a pair it typed', () => {
    expect(show(backspace(type(create('Use |'), '`')))).toBe('Use |');
    expect(show(backspace(type(create('Use |'), '(')))).toBe('Use |');
  });

  it('deletes both of a pair already in the note', () => {
    expect(show(backspace(create('Use `|` and')))).toBe('Use | and');
    expect(show(backspace(create('a {|} b')))).toBe('a | b');
    expect(show(backspace(create('a [|] b')))).toBe('a | b');
  });

  it('deletes one backtick when the next character is not its pair', () => {
    expect(show(backspace(create('Use `code`|')))).toBe('Use `code|');
    expect(show(backspace(create('Use `|code`')))).toBe('Use |code`');
  });

  it('types one backtick next to a word', () => {
    expect(show(type(create('|word'), '`'))).toBe('`|word');
    expect(show(type(create('word|'), '`'))).toBe('word`|');
  });

  it('types three backticks for a code block', () => {
    expect(show(type(create('Text\n\n|'), '```'))).toBe('Text\n\n```|');
  });

  it('wraps the selection in backticks', () => {
    expect(show(type(create('a [word] b'), '`'))).toBe('a `[word]` b');
  });

  it('runs before the Backspace of the main keymap', () => {
    const order = backspaceCommands(create('|'));
    expect(order.indexOf(deleteBracketPair)).toBeGreaterThan(-1);
    expect(order.indexOf(deleteBracketPair)).toBeLessThan(order.indexOf(deleteCharBackward));
  });

  it('pairs nothing when the setting is off', () => {
    expect(insertBracket(create('Use |', false), '`')).toBeNull();
    expect(backspaceCommands(create('|', false))).not.toContain(deleteBracketPair);
  });
});
