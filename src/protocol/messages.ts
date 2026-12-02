// Messages exchanged between the extension (Node side) and the webview (editor UI).
// Positions are sent as [line, character] so that CRLF files work: the webview
// always uses "\n", while VS Code may store "\r\n".

import type { FormatOptions } from '../markdown/format';
import type { EditorConfig, FontSizeAction } from './settings';

export type { EditorConfig } from './settings';

/** A CSS snippet file's contents. `name` is its entry in the cssSnippets setting. */
export interface CssSnippet {
  name: string;
  css: string;
}

export interface TextChange {
  start: [line: number, character: number];
  end: [line: number, character: number];
  text: string;
}

export type ToWebview =
  | { type: 'init'; text: string; config: EditorConfig }
  | { type: 'update'; text: string }
  | { type: 'ack' }
  | { type: 'config'; config: EditorConfig }
  | { type: 'resource'; id: number; uri: string | null }
  | { type: 'toggleSettings' }
  /** Put the cursor at the end of a line (counted from 0) and scroll the line to the top. */
  | { type: 'revealLine'; line: number }
  /** The CSS snippets to add, replacing earlier ones. `missing` lists entries with no file. */
  | { type: 'cssSnippets'; snippets: CssSnippet[]; missing: string[] }
  /** Format the text, as an edit the webview's undo can take back. */
  | { type: 'format'; options: FormatOptions };

export type FromWebview =
  | { type: 'ready' }
  | { type: 'edit'; changes: TextChange[] }
  | { type: 'requestText' }
  | { type: 'openLink'; target: string; kind: 'url' | 'wiki'; toSide: boolean }
  | { type: 'resolveResource'; id: number; target: string; kind: 'path' | 'wiki' }
  /** Save settings to the user's VS Code settings. `null` removes a setting (back to its default). */
  | { type: 'setSettings'; values: Partial<Record<keyof EditorConfig, unknown>> }
  | { type: 'fontSize'; action: FontSizeAction }
  | {
      type: 'command';
      command: 'openSettings' | 'importObsidian' | 'save' | 'editSnippets' | 'format';
    }
  /** The cursor moved to another line (counted from 0). The Outline view follows it. */
  | { type: 'cursorLine'; line: number };
