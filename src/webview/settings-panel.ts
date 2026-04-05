// The display settings panel: a small box in the top-right corner of the editor for changing the
// font size, spacing, and other settings without opening VS Code's settings. Changes show right
// away and are saved to the user's VS Code settings. settings-panel.css and controls.css draw it like
// VS Code's own widgets.

import './settings-panel.css';
import {
  type EditorConfig,
  type FontSizeAction,
  nextFontSize,
  type SettingKey,
} from '../protocol/settings';
import { element, icon, iconButton, linkButton } from './controls';

export interface SettingsPanelHost {
  /** Show settings right away, before they're saved. */
  preview(values: Partial<EditorConfig>): void;
  /** Save settings. `null` removes a setting, so it goes back to its default. */
  save(values: Partial<Record<SettingKey, unknown>>): void;
  /** Change the text's font size, as the font size keys do. */
  changeFontSize(action: FontSizeAction): void;
  runCommand(command: 'openSettings' | 'importObsidian' | 'editSnippets'): void;
  /** The font size of the text or of code in pixels right now. */
  currentFontSize(key: FontSizeKey): number;
  /** Called when the panel closes from inside (Escape or the close button). */
  onClose(): void;
}

/** The entries of the cssSnippets setting that loaded, and those with no file. */
export interface SnippetStatus {
  loaded: string[];
  missing: string[];
}

export type FontSizeKey = 'fontSize' | 'codeFontSize';

type Control =
  | { kind: 'heading'; label: string }
  | {
      kind: 'fontSize';
      key: FontSizeKey;
      label: string;
      /** Shown under the name when the setting is 0. */
      hint: string;
      smallerTitle: string;
      largerTitle: string;
      resetTitle: string;
    }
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
  {
    kind: 'fontSize',
    key: 'fontSize',
    label: 'Font size',
    hint: 'Same as the editor',
    smallerTitle: 'Smaller (Cmd/Ctrl + -)',
    largerTitle: 'Larger (Cmd/Ctrl + =)',
    resetTitle: "Use the editor's font size (Cmd/Ctrl + 0)",
  },
  {
    kind: 'fontSize',
    key: 'codeFontSize',
    label: 'Code font size',
    hint: 'Follows the text size',
    smallerTitle: 'Smaller',
    largerTitle: 'Larger',
    resetTitle: 'Make code follow the text size',
  },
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
    key: 'lineWidthPercent',
    label: 'Text width',
    min: 30,
    max: 100,
    step: 5,
    format: (v) => `${v}% of the editor`,
    enabledWhen: (c) => c.readableLineLength,
  },
  {
    kind: 'range',
    key: 'minLineWidth',
    label: 'Minimum width',
    min: 0,
    max: 1200,
    step: 20,
    format: (v) => (v > 0 ? `${v} px` : 'None'),
    enabledWhen: (c) => c.readableLineLength,
  },
  {
    kind: 'range',
    key: 'maxLineWidth',
    label: 'Maximum width',
    min: 400,
    max: 1600,
    step: 20,
    format: (v) => `${v} px`,
    enabledWhen: (c) => c.readableLineLength,
  },
  { kind: 'toggle', key: 'lineNumbers', label: 'Line numbers' },
  { kind: 'toggle', key: 'folding', label: 'Folding arrows' },
  { kind: 'toggle', key: 'outlineMap', label: 'Outline map at the right edge' },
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
  'codeFontSize',
  'lineHeight',
  'paragraphSpacing',
  'listSpacing',
  'headingColors',
  'readableLineLength',
  'lineWidthPercent',
  'minLineWidth',
  'maxLineWidth',
];

/** Fill a slider's track up to its thumb. */
function fillTrack(input: HTMLInputElement) {
  const min = Number(input.min);
  const max = Number(input.max);
  const percent = ((Number(input.value) - min) / (max - min)) * 100;
  input.style.setProperty('--lp-fill', `${percent}%`);
}

export class SettingsPanel {
  private readonly root: HTMLElement;
  private config: EditorConfig;
  /** Refreshes each control from `config`. */
  private readonly refreshers: (() => void)[] = [];
  private readonly snippetSummary = element('span', { className: 'lp-value' });
  private readonly snippetsMissingText = element('span');
  private readonly snippetsMissing = element(
    'div',
    { className: 'lp-missing', hidden: true },
    icon('warning'),
    this.snippetsMissingText,
  );

  constructor(
    config: EditorConfig,
    private readonly host: SettingsPanelHost,
  ) {
    this.config = config;

    this.root = element('div', { className: 'lp-settings', hidden: true });
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-labelledby', 'lp-settings-title');
    this.root.append(
      element(
        'div',
        { className: 'lp-header' },
        element('h2', { className: 'lp-title', id: 'lp-settings-title' }, 'Display settings'),
        iconButton('discard', 'Reset text and layout', () =>
          this.host.save(Object.fromEntries(RESET_KEYS.map((key) => [key, null]))),
        ),
        iconButton('close', 'Close (Escape)', () => this.close(true)),
      ),
    );

    let section: HTMLElement | undefined;
    for (const control of CONTROLS) {
      if (control.kind === 'heading') {
        section = element('section', { className: 'lp-section' });
        section.append(element('h3', { textContent: control.label }));
        this.root.append(section);
      } else {
        section?.append(this.build(control));
      }
    }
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
    this.root.querySelector<HTMLElement>('.lp-section button, .lp-section input')?.focus();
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
    this.snippetsMissingText.textContent = `Not found: ${names.join(', ')}`;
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

  /** Step a font size setting. 0 means the automatic size, which removes the setting. */
  private stepFontSize(key: FontSizeKey, action: FontSizeAction) {
    // The text's font size goes through the extension, as the font size keys do.
    if (key === 'fontSize') {
      this.host.changeFontSize(action);
      return;
    }
    const next = nextFontSize(this.config[key], action, this.host.currentFontSize(key));
    this.config = { ...this.config, [key]: next };
    this.host.preview({ [key]: next });
    this.host.save({ [key]: next === 0 ? null : next });
    this.refresh();
  }

  private build(control: Exclude<Control, { kind: 'heading' }>): HTMLElement {
    const id = `lp-setting-${control.key}`;

    if (control.kind === 'fontSize') {
      const { key } = control;
      // A span, not a label: clicking a button's label would click the button.
      const name = element('span', { id, textContent: control.label });
      const hint = element('span', { className: 'lp-hint', textContent: control.hint });
      const value = element('span', { className: 'lp-value' });
      const step = (iconName: string, title: string, action: FontSizeAction) =>
        iconButton(iconName, title, () => this.stepFontSize(key, action));
      const stepper = element(
        'div',
        { className: 'lp-stepper' },
        step('remove', control.smallerTitle, 'decrease'),
        value,
        step('add', control.largerTitle, 'increase'),
      );
      stepper.setAttribute('role', 'group');
      stepper.setAttribute('aria-labelledby', id);
      const reset = step('discard', control.resetTitle, 'reset');
      this.refreshers.push(() => {
        const auto = !(this.config[key] > 0);
        value.textContent = `${auto ? this.host.currentFontSize(key) : this.config[key]} px`;
        hint.hidden = !auto;
        reset.disabled = auto;
      });
      return element(
        'div',
        { className: 'lp-row' },
        element('div', {}, name, hint),
        element('div', { className: 'lp-controls' }, stepper, reset),
      );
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
      const row = element(
        'div',
        { className: 'lp-row lp-range' },
        element('label', { htmlFor: id, textContent: control.label }),
        value,
        input,
      );
      this.refreshers.push(() => {
        const current = this.config[control.key] as number;
        if (document.activeElement !== input) input.value = String(current);
        fillTrack(input);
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
      this.refreshers.push(() => {
        input.checked = this.config[control.key] === true;
      });
      return element(
        'label',
        { className: 'lp-row lp-check' },
        element('span', { className: 'lp-checkbox' }, input, icon('check')),
        control.label,
      );
    }

    const select = element('select', { id });
    for (const [value, text] of control.options) {
      select.append(element('option', { value, textContent: text }));
    }
    select.addEventListener('change', () => this.change(control.key, select.value, true));
    this.refreshers.push(() => {
      select.value = String(this.config[control.key]);
    });
    return element(
      'div',
      { className: 'lp-row' },
      element('label', { htmlFor: id, textContent: control.label }),
      element('span', { className: 'lp-select' }, select, icon('chevron-down')),
    );
  }

  private snippetsSection(): HTMLElement {
    return element(
      'section',
      { className: 'lp-section' },
      element('h3', { textContent: 'CSS snippets' }),
      element(
        'div',
        { className: 'lp-row' },
        this.snippetSummary,
        linkButton('Edit list', () => this.host.runCommand('editSnippets')),
      ),
      this.snippetsMissing,
    );
  }

  private footer(): HTMLElement {
    return element(
      'div',
      { className: 'lp-footer' },
      linkButton('All settings', () => this.host.runCommand('openSettings')),
      linkButton('Use settings from Obsidian…', () => this.host.runCommand('importObsidian')),
    );
  }
}
