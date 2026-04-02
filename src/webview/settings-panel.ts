// The display settings panel: a small box in the top-right corner of the editor for changing the
// font size, spacing, and other settings without opening VS Code's settings. Changes show right
// away and are saved to the user's VS Code settings.

import type { EditorConfig, FontSizeAction, SettingKey } from '../protocol/settings';

export interface SettingsPanelHost {
  /** Show settings right away, before they're saved. */
  preview(values: Partial<EditorConfig>): void;
  /** Save settings. `null` removes a setting, so it goes back to its default. */
  save(values: Partial<Record<SettingKey, unknown>>): void;
  changeFontSize(action: FontSizeAction): void;
  runCommand(command: 'openSettings' | 'importObsidian' | 'editSnippets'): void;
  /** The text's font size in pixels right now. */
  currentFontSize(): number;
  /** Called when the panel closes from inside (Escape or the close button). */
  onClose(): void;
}

/** The entries of the cssSnippets setting that loaded, and those with no file. */
export interface SnippetStatus {
  loaded: string[];
  missing: string[];
}

type Control =
  | { kind: 'heading'; label: string }
  | { kind: 'fontSize'; label: string }
  | {
      kind: 'range';
      key: SettingKey;
      label: string;
      min: number;
      max: number;
      step: number;
      format: (value: number) => string;
      enabledWhen?: (config: EditorConfig) => boolean;
    }
  | { kind: 'toggle'; key: SettingKey; label: string }
  | { kind: 'select'; key: SettingKey; label: string; options: [string, string][] };

const CONTROLS: Control[] = [
  { kind: 'heading', label: 'Text' },
  { kind: 'fontSize', label: 'Font size' },
  {
    kind: 'range',
    key: 'lineHeight',
    label: 'Line height',
    min: 1,
    max: 2.4,
    step: 0.05,
    format: (v) => v.toFixed(2),
  },
  {
    kind: 'range',
    key: 'paragraphSpacing',
    label: 'Space after paragraphs',
    min: 0,
    max: 2,
    step: 0.1,
    format: (v) => `${v.toFixed(1)} em`,
  },
  {
    kind: 'range',
    key: 'listSpacing',
    label: 'Space after list items',
    min: 0,
    max: 1,
    step: 0.05,
    format: (v) => `${v.toFixed(2)} em`,
  },
  { kind: 'toggle', key: 'headingColors', label: 'Colored headings' },
  { kind: 'heading', label: 'Layout' },
  { kind: 'toggle', key: 'readableLineLength', label: 'Limit text width' },
  {
    kind: 'range',
    key: 'maxLineWidth',
    label: 'Text width',
    min: 400,
    max: 1600,
    step: 20,
    format: (v) => `${v} px`,
    enabledWhen: (c) => c.readableLineLength,
  },
  { kind: 'toggle', key: 'lineNumbers', label: 'Line numbers' },
  { kind: 'toggle', key: 'folding', label: 'Folding arrows' },
  { kind: 'heading', label: 'Editing' },
  {
    kind: 'select',
    key: 'revealSyntax',
    label: 'Show Markdown',
    options: [
      ['line', 'On the cursor line'],
      ['element', 'Under the cursor'],
    ],
  },
  { kind: 'toggle', key: 'vimMode', label: 'Vim key bindings' },
  { kind: 'toggle', key: 'autoPairBrackets', label: 'Auto-pair brackets' },
  { kind: 'toggle', key: 'autoPairMarkdown', label: 'Wrap selection in * _ ` = ~' },
];

/** The settings that "Reset" puts back to their defaults. */
const RESET_KEYS: SettingKey[] = [
  'fontSize',
  'lineHeight',
  'paragraphSpacing',
  'listSpacing',
  'headingColors',
  'readableLineLength',
  'maxLineWidth',
];

const STYLES = `
.lp-settings {
  position: fixed; top: 8px; right: 16px; z-index: 50;
  width: 290px; max-height: calc(100vh - 16px); overflow-y: auto; box-sizing: border-box;
  padding: 8px 12px 10px;
  background: var(--vscode-editorWidget-background, #252526);
  color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #ccc));
  border: 1px solid var(--vscode-editorWidget-border, rgba(128, 128, 128, 0.35));
  border-radius: 6px;
  box-shadow: 0 4px 16px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.35));
  font: 13px/1.4 var(--vscode-font-family, sans-serif);
}
.lp-settings[hidden] { display: none; }
.lp-settings .lp-title { display: flex; align-items: center; justify-content: space-between; font-weight: 600; }
.lp-settings h3 {
  margin: 12px 0 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase;
  color: var(--vscode-descriptionForeground, #9d9d9d);
}
.lp-settings .lp-row { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 8px; min-height: 26px; }
.lp-settings .lp-row.lp-disabled { opacity: 0.5; }
.lp-settings .lp-row label { cursor: pointer; }
.lp-settings .lp-value { color: var(--vscode-descriptionForeground, #9d9d9d); font-variant-numeric: tabular-nums; text-align: right; }
.lp-settings input[type='range'] { grid-column: 1 / -1; width: 100%; margin: 0 0 4px; accent-color: var(--vscode-textLink-foreground, #3794ff); }
.lp-settings input[type='checkbox'] { margin: 0; accent-color: var(--vscode-textLink-foreground, #3794ff); cursor: pointer; }
.lp-settings select {
  font: inherit; padding: 1px 4px; border-radius: 3px;
  color: var(--vscode-dropdown-foreground, inherit);
  background: var(--vscode-dropdown-background, transparent);
  border: 1px solid var(--vscode-dropdown-border, rgba(128, 128, 128, 0.35));
}
.lp-settings button {
  font: inherit; min-width: 26px; padding: 2px 8px; border: none; border-radius: 3px; cursor: pointer;
  color: var(--vscode-button-secondaryForeground, inherit);
  background: var(--vscode-button-secondaryBackground, rgba(128, 128, 128, 0.2));
}
.lp-settings button:hover { background: var(--vscode-button-secondaryHoverBackground, rgba(128, 128, 128, 0.3)); }
.lp-settings button.lp-link { min-width: 0; padding: 2px 0; background: none; color: var(--vscode-textLink-foreground, #3794ff); }
.lp-settings button.lp-link:hover { background: none; text-decoration: underline; }
.lp-settings button.lp-close { min-width: 0; padding: 0 4px; background: none; font-size: 16px; line-height: 1; }
.lp-settings .lp-stepper { display: flex; align-items: center; gap: 4px; }
.lp-settings .lp-stepper .lp-value { min-width: 52px; text-align: center; }
.lp-settings .lp-footer {
  display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 10px; padding-top: 8px;
  border-top: 1px solid var(--vscode-editorWidget-border, rgba(128, 128, 128, 0.35));
}
.lp-settings .lp-snippets { color: var(--vscode-descriptionForeground, #9d9d9d); }
.lp-settings .lp-missing { color: var(--vscode-errorForeground, #f48771); overflow-wrap: anywhere; }
.lp-settings :focus-visible { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: 1px; }
`;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

export class SettingsPanel {
  private readonly root: HTMLElement;
  private config: EditorConfig;
  /** Refreshes each control from `config`. */
  private readonly refreshers: (() => void)[] = [];
  private readonly snippetSummary = element('span', { className: 'lp-snippets' });
  private readonly snippetsMissing = element('div', { className: 'lp-missing', hidden: true });

  constructor(
    config: EditorConfig,
    private readonly host: SettingsPanelHost,
  ) {
    this.config = config;
    if (!document.getElementById('lp-settings-styles')) {
      document.head.append(element('style', { id: 'lp-settings-styles', textContent: STYLES }));
    }

    this.root = element('div', { className: 'lp-settings', hidden: true });
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Display settings');
    const close = element('button', { className: 'lp-close', title: 'Close', textContent: '×' });
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => this.close(true));
    this.root.append(element('div', { className: 'lp-title' }, 'Display settings', close));

    for (const control of CONTROLS) this.root.append(this.build(control));
    this.root.append(this.snippetsSection(), this.footer());

    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close(true);
      }
    });
    // Clicking outside the panel closes it.
    document.addEventListener(
      'mousedown',
      (e) => {
        if (this.isOpen && e.target instanceof Node && !this.root.contains(e.target))
          this.close(false);
      },
      true,
    );
    document.body.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  toggle() {
    if (this.isOpen) this.close(true);
    else this.open();
  }

  open() {
    this.refresh();
    this.root.hidden = false;
    this.root.querySelector<HTMLElement>('button:not(.lp-close), input, select')?.focus();
  }

  close(returnFocus: boolean) {
    if (!this.isOpen) return;
    this.root.hidden = true;
    if (returnFocus) this.host.onClose();
  }

  update(config: EditorConfig) {
    this.config = config;
    if (this.isOpen) this.refresh();
  }

  setSnippets(status: SnippetStatus) {
    const count = status.loaded.length;
    this.snippetSummary.textContent =
      count === 0 ? 'None' : count === 1 ? '1 file loaded' : `${count} files loaded`;
    const names = status.missing.map((entry) => entry.split(/[\\/]/).pop() ?? entry);
    this.snippetsMissing.textContent = `Not found: ${names.join(', ')}`;
    this.snippetsMissing.hidden = names.length === 0;
  }

  private refresh() {
    for (const refresh of this.refreshers) refresh();
  }

  private change(key: SettingKey, value: unknown, save: boolean) {
    this.config = { ...this.config, [key]: value };
    this.host.preview({ [key]: value });
    if (save) this.host.save({ [key]: value });
    this.refresh();
  }

  private build(control: Control): HTMLElement {
    if (control.kind === 'heading') return element('h3', { textContent: control.label });

    const id = `lp-setting-${control.kind === 'fontSize' ? 'fontSize' : control.key}`;
    const label = element('label', { htmlFor: id, textContent: control.label });
    const row = element('div', { className: 'lp-row' }, label);

    if (control.kind === 'fontSize') {
      const value = element('span', { className: 'lp-value' });
      const button = (text: string, title: string, action: FontSizeAction) => {
        const b = element('button', { textContent: text, title });
        b.setAttribute('aria-label', title);
        b.addEventListener('click', () => this.host.changeFontSize(action));
        return b;
      };
      const smaller = button('−', 'Smaller (Cmd/Ctrl + -)', 'decrease');
      smaller.id = id;
      row.append(
        element(
          'div',
          { className: 'lp-stepper' },
          smaller,
          value,
          button('+', 'Larger (Cmd/Ctrl + =)', 'increase'),
          button('↺', 'Reset (Cmd/Ctrl + 0)', 'reset'),
        ),
      );
      this.refreshers.push(() => {
        const size = this.config.fontSize > 0 ? this.config.fontSize : this.host.currentFontSize();
        value.textContent = this.config.fontSize > 0 ? `${size} px` : `${size} px auto`;
      });
      return row;
    }

    if (control.kind === 'range') {
      const value = element('span', { className: 'lp-value' });
      const input = element('input', {
        id,
        type: 'range',
        min: String(control.min),
        max: String(control.max),
        step: String(control.step),
      });
      // Show the change while dragging; save it when the slider is let go.
      input.addEventListener('input', () => this.change(control.key, Number(input.value), false));
      input.addEventListener('change', () => this.change(control.key, Number(input.value), true));
      row.append(value, input);
      this.refreshers.push(() => {
        const current = this.config[control.key] as number;
        if (document.activeElement !== input) input.value = String(current);
        value.textContent = control.format(current);
        const enabled = control.enabledWhen?.(this.config) ?? true;
        input.disabled = !enabled;
        row.classList.toggle('lp-disabled', !enabled);
      });
      return row;
    }

    if (control.kind === 'toggle') {
      const input = element('input', { id, type: 'checkbox' });
      input.addEventListener('change', () => this.change(control.key, input.checked, true));
      row.append(input);
      this.refreshers.push(() => {
        input.checked = this.config[control.key] === true;
      });
      return row;
    }

    const select = element('select', { id });
    for (const [value, text] of control.options) {
      select.append(element('option', { value, textContent: text }));
    }
    select.addEventListener('change', () => this.change(control.key, select.value, true));
    row.append(select);
    this.refreshers.push(() => {
      select.value = String(this.config[control.key]);
    });
    return row;
  }

  private snippetsSection(): DocumentFragment {
    const edit = element('button', { className: 'lp-link', textContent: 'Edit list' });
    edit.addEventListener('click', () => this.host.runCommand('editSnippets'));
    const fragment = document.createDocumentFragment();
    fragment.append(
      element('h3', { textContent: 'CSS snippets' }),
      element('div', { className: 'lp-row' }, this.snippetSummary, edit),
      this.snippetsMissing,
    );
    return fragment;
  }

  private footer(): HTMLElement {
    const link = (text: string, onClick: () => void) => {
      const b = element('button', { className: 'lp-link', textContent: text });
      b.addEventListener('click', onClick);
      return b;
    };
    return element(
      'div',
      { className: 'lp-footer' },
      link('Reset text and layout', () =>
        this.host.save(Object.fromEntries(RESET_KEYS.map((key) => [key, null]))),
      ),
      link('All settings', () => this.host.runCommand('openSettings')),
      link('Use settings from Obsidian…', () => this.host.runCommand('importObsidian')),
    );
  }
}
