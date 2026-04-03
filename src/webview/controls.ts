// Pieces of the webview's own UI (the display settings panel and the find bar) that look like
// VS Code's own widgets: icon buttons, toggles, text boxes, and links. controls.css draws them with
// the theme colors VS Code sets as CSS variables in the webview. docs/visual-style.md has the rules.

import '@vscode/codicons/dist/codicon.css';
import './controls.css';

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

/** One of VS Code's icons by its name, such as "close" (https://microsoft.github.io/vscode-codicons/). */
export function icon(name: string): HTMLElement {
  const span = element('span', { className: `codicon codicon-${name}` });
  span.setAttribute('aria-hidden', 'true');
  return span;
}

/** A button that shows an icon, as in VS Code's toolbars. */
export function iconButton(name: string, title: string, onClick: () => void): HTMLButtonElement {
  const button = element('button', { type: 'button', className: 'lp-icon-button', title });
  button.append(icon(name));
  button.setAttribute('aria-label', title);
  button.addEventListener('click', onClick);
  return button;
}

/**
 * An icon button that stays pressed while it's on, as the Match Case button in VS Code's find box.
 * Clicking it calls `onChange` with the new state.
 */
export function toggleButton(
  name: string,
  title: string,
  onChange: (on: boolean) => void,
): HTMLButtonElement {
  const button = iconButton(name, title, () => {
    const on = !isPressed(button);
    setPressed(button, on);
    onChange(on);
  });
  setPressed(button, false);
  return button;
}

export function isPressed(button: HTMLButtonElement): boolean {
  return button.getAttribute('aria-pressed') === 'true';
}

export function setPressed(button: HTMLButtonElement, on: boolean) {
  button.setAttribute('aria-pressed', String(on));
}

/**
 * A text box, with `buttons` inside it at the right, as VS Code's find box. Set `aria-invalid` on
 * `box` to mark the text as not valid.
 */
export function textBox(
  label: string,
  ...buttons: HTMLButtonElement[]
): { box: HTMLElement; input: HTMLInputElement } {
  const input = element('input', { type: 'text', placeholder: label, spellcheck: false });
  input.setAttribute('aria-label', label);
  const box = element('div', { className: 'lp-input' }, input, ...buttons);
  return { box, input };
}

/** A text button that looks like a link. */
export function linkButton(text: string, onClick: () => void): HTMLButtonElement {
  const button = element('button', { type: 'button', className: 'lp-link', textContent: text });
  button.addEventListener('click', onClick);
  return button;
}
