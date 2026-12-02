// CSS snippets from the cssSnippets setting, and the parts of Obsidian's page that snippets
// written for Obsidian expect to find: classes around the editor and on <body>.

import type { CssSnippet } from '../protocol/messages';

/** The classes Obsidian's Live Preview editor has on the element around CodeMirror. */
const OBSIDIAN_EDITOR_CLASSES = [
  'markdown-source-view',
  'cm-s-obsidian',
  'mod-cm6',
  'is-live-preview',
];

export function addObsidianEditorClasses(container: HTMLElement) {
  container.classList.add(...OBSIDIAN_EDITOR_CLASSES);
}

/**
 * Obsidian marks the theme with `theme-dark` or `theme-light` on <body>; snippets often set their
 * colors for one of them. `toggle` with a second argument changes nothing when the class is
 * already right, so a MutationObserver on <body> doesn't run again because of it.
 */
export function setObsidianThemeClass(dark: boolean) {
  document.body.classList.toggle('theme-dark', dark);
  document.body.classList.toggle('theme-light', !dark);
}

/**
 * Replace the snippet styles. They go after all other styles, so a snippet wins over the
 * editor's own rules when its selectors are as specific.
 */
export function applySnippets(snippets: CssSnippet[]) {
  for (const old of document.querySelectorAll('style[data-lp-snippet]')) old.remove();
  for (const snippet of snippets) {
    const style = document.createElement('style');
    style.dataset.lpSnippet = snippet.name;
    style.textContent = snippet.css;
    document.head.append(style);
  }
}
