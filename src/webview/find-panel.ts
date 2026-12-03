// The find bar (Cmd/Ctrl+F) at the top of the editor. It replaces CodeMirror's own search panel,
// which has plain checkboxes and text buttons, with one that looks like VS Code's find box: a text
// box with the Match Case, Whole Word, and Regular Expression toggles inside it, the number of
// matches, and icon buttons. The replace row opens with the arrow at the left. find-panel.css and
// controls.css draw it.

import './find-panel.css';
import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  SearchQuery,
  selectMatches,
  setSearchQuery,
} from '@codemirror/search';
import type { EditorState } from '@codemirror/state';
import { type EditorView, type Panel, runScopeHandlers, type ViewUpdate } from '@codemirror/view';
import {
  element,
  icon,
  iconButton,
  isPressed,
  setPressed,
  textBox,
  toggleButton,
} from './controls';

/** Matches past this number show as "1000+", so a search in a long file stays fast. */
const MAX_COUNT = 1000;

/** Whether the replace row is open. Kept while the page is open, as VS Code keeps it. */
let replaceOpen = false;

/** The match count, as VS Code's find box shows it: "3 of 12", "? of 12", or "No results". */
export function matchCount(state: EditorState, query: SearchQuery): string {
  if (!query.search || !query.valid) return '';
  const { from, to } = state.selection.main;
  let total = 0;
  let current = 0;
  const cursor = query.getCursor(state);
  for (let match = cursor.next(); !match.done; match = cursor.next()) {
    total++;
    if (match.value.from === from && match.value.to === to) current = total;
    if (total > MAX_COUNT) return `${current || '?'} of ${MAX_COUNT}+`;
  }
  if (total === 0) return 'No results';
  return `${current || '?'} of ${total}`;
}

export function createFindPanel(view: EditorView): Panel {
  return new FindPanel(view);
}

class FindPanel implements Panel {
  readonly dom: HTMLElement;
  readonly top = true;
  private query: SearchQuery;
  private readonly searchBox: HTMLElement;
  private readonly searchField: HTMLInputElement;
  private readonly replaceField: HTMLInputElement;
  private readonly caseToggle: HTMLButtonElement;
  private readonly wordToggle: HTMLButtonElement;
  private readonly regexpToggle: HTMLButtonElement;
  private readonly count = element('span', { className: 'lp-count' });
  private readonly replaceRow: HTMLElement;
  private readonly expand: HTMLButtonElement;

  constructor(private readonly view: EditorView) {
    this.query = getSearchQuery(view.state);
    const commit = () => this.commit();

    this.caseToggle = toggleButton('case-sensitive', 'Match Case', commit);
    this.wordToggle = toggleButton('whole-word', 'Match Whole Word', commit);
    this.regexpToggle = toggleButton('regex', 'Use Regular Expression', commit);
    const search = textBox('Find', this.caseToggle, this.wordToggle, this.regexpToggle);
    this.searchBox = search.box;
    this.searchField = search.input;
    // openSearchPanel focuses the field with this attribute.
    this.searchField.setAttribute('main-field', 'true');
    this.searchField.addEventListener('input', commit);

    const replace = textBox('Replace');
    this.replaceField = replace.input;
    this.replaceField.addEventListener('input', commit);

    this.expand = iconButton('chevron-right', 'Toggle Replace', () => {
      replaceOpen = !replaceOpen;
      this.showReplace();
      (replaceOpen ? this.replaceField : this.searchField).focus();
    });
    this.expand.classList.add('lp-find-expand');

    const close = iconButton('close', 'Close (Escape)', () => closeSearchPanel(view));
    close.classList.add('lp-find-close');

    const findRow = element(
      'div',
      { className: 'lp-find-row' },
      this.searchBox,
      this.count,
      iconButton('arrow-up', 'Previous Match (Shift+Enter)', () => findPrevious(view)),
      iconButton('arrow-down', 'Next Match (Enter)', () => findNext(view)),
      iconButton('list-selection', 'Select All Matches', () => selectMatches(view)),
      close,
    );
    this.replaceRow = element(
      'div',
      { className: 'lp-find-row' },
      replace.box,
      iconButton('replace', 'Replace (Enter)', () => replaceNext(view)),
      iconButton('replace-all', 'Replace All (Cmd/Ctrl+Enter)', () => replaceAll(view)),
    );

    const readOnly = view.state.readOnly;
    this.dom = element(
      'div',
      { className: 'lp-find' },
      ...(readOnly ? [] : [this.expand]),
      element(
        'div',
        { className: 'lp-find-rows' },
        findRow,
        ...(readOnly ? [] : [this.replaceRow]),
      ),
    );
    this.dom.addEventListener('keydown', (e) => this.keydown(e));

    this.setQuery(this.query);
    this.showReplace();
  }

  mount() {
    this.searchField.select();
  }

  update(update: ViewUpdate) {
    let changed = false;
    for (const tr of update.transactions) {
      for (const effect of tr.effects) {
        if (effect.is(setSearchQuery)) {
          changed = true;
          if (!effect.value.eq(this.query)) this.setQuery(effect.value);
        }
      }
    }
    if (changed || update.docChanged || update.selectionSet) this.showCount();
  }

  private showReplace() {
    this.replaceRow.hidden = !replaceOpen;
    this.expand.replaceChildren(icon(replaceOpen ? 'chevron-down' : 'chevron-right'));
    this.expand.setAttribute('aria-expanded', String(replaceOpen));
  }

  private setQuery(query: SearchQuery) {
    this.query = query;
    this.searchField.value = query.search;
    this.replaceField.value = query.replace;
    setPressed(this.caseToggle, query.caseSensitive);
    setPressed(this.wordToggle, query.wholeWord);
    setPressed(this.regexpToggle, query.regexp);
    this.showCount();
  }

  private commit() {
    const query = new SearchQuery({
      search: this.searchField.value,
      replace: this.replaceField.value,
      caseSensitive: isPressed(this.caseToggle),
      wholeWord: isPressed(this.wordToggle),
      regexp: isPressed(this.regexpToggle),
    });
    if (query.eq(this.query)) return;
    this.query = query;
    this.view.dispatch({ effects: setSearchQuery.of(query) });
  }

  private showCount() {
    this.count.textContent = matchCount(this.view.state, this.query);
    const invalid = this.query.search !== '' && !this.query.valid;
    this.searchBox.setAttribute('aria-invalid', String(invalid));
  }

  private keydown(e: KeyboardEvent) {
    // Escape, Cmd/Ctrl+G, and F3 from the search keymap.
    if (runScopeHandlers(this.view, e, 'search-panel')) {
      e.preventDefault();
    } else if (e.key === 'Enter' && e.target === this.searchField) {
      e.preventDefault();
      (e.shiftKey ? findPrevious : findNext)(this.view);
    } else if (e.key === 'Enter' && e.target === this.replaceField) {
      e.preventDefault();
      (e.metaKey || e.ctrlKey ? replaceAll : replaceNext)(this.view);
    }
  }
}
