import * as vscode from 'vscode';
import { type FormatOptions, formatMarkdown } from '../markdown/format';
import { lineChanges } from '../markdown/line-diff';
import type { LivePreviewEditorProvider } from './live-preview-editor';
import { formatOptions } from './settings';

/** Folders and files that Format Markdown Files always skips, as the vault scripts do. */
const ALWAYS_EXCLUDED = ['**/.*/**', '**/.*', '**/node_modules/**'];

/** How many changed files the confirmation lists by name. */
const LISTED_FILES = 8;

/** The line and character of an offset in text whose lines end with `\n`. */
function positionAt(text: string, offset: number): vscode.Position {
  const before = text.slice(0, offset);
  const line = before.split('\n').length - 1;
  return new vscode.Position(line, offset - (before.lastIndexOf('\n') + 1));
}

/** The edits that format a Markdown document: only the lines that change. */
export function formatEdits(
  document: vscode.TextDocument,
  options: FormatOptions = formatOptions(document.uri),
): vscode.TextEdit[] {
  // The formatter writes "\n". Lines and characters are the same with "\r\n", and VS Code
  // writes the document's own line break in inserted text.
  const text = document.getText().replace(/\r\n?/g, '\n');
  return lineChanges(text, formatMarkdown(text, options)).map(
    (change) =>
      new vscode.TextEdit(
        new vscode.Range(positionAt(text, change.from), positionAt(text, change.to)),
        change.insert,
      ),
  );
}

/** Format Document for Markdown in the text editor, and format on save. */
export class MarkdownFormatter implements vscode.DocumentFormattingEditProvider {
  provideDocumentFormattingEdits(document: vscode.TextDocument): vscode.TextEdit[] {
    return formatEdits(document);
  }
}

/** Format the Markdown file in the active editor, live preview or text. */
export async function formatActiveDocument(previews: LivePreviewEditorProvider): Promise<void> {
  const preview = previews.activePanel();
  if (preview) {
    previews.format(preview.panel);
    return;
  }
  const editor = vscode.window.activeTextEditor;
  if (editor?.document.languageId !== 'markdown') return;
  const edits = formatEdits(editor.document);
  if (edits.length === 0) return;
  await editor.edit((builder) => {
    for (const edit of edits) builder.replace(edit.range, edit.newText);
  });
}

/** The glob of files to skip: the vault scripts' folders, files.exclude, and format.exclude. */
function excludeGlob(): string {
  const filesExclude = vscode.workspace
    .getConfiguration('files')
    .get<Record<string, unknown>>('exclude', {});
  const userExclude = vscode.workspace
    .getConfiguration('mdLivePreview')
    .get<unknown>('format.exclude', []);
  const patterns = [
    ...ALWAYS_EXCLUDED,
    ...Object.entries(filesExclude)
      .filter(([, on]) => on === true)
      .map(([pattern]) => pattern),
    ...(Array.isArray(userExclude) ? userExclude.filter((p) => typeof p === 'string' && p) : []),
  ];
  return `{${patterns.join(',')}}`;
}

interface PendingFile {
  uri: vscode.Uri;
  /** An open document gets edits; a file that isn't open is written. */
  document?: vscode.TextDocument;
  edits?: vscode.TextEdit[];
  text?: string;
}

/** The new text of a file that isn't open, or undefined when it's already formatted. */
async function formattedFile(uri: vscode.Uri): Promise<string | undefined> {
  const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
  // Keep the file's line breaks.
  const crlf = text.includes('\r\n');
  const formatted = formatMarkdown(text.replace(/\r\n/g, '\n'), formatOptions(uri));
  const result = crlf ? formatted.replace(/\n/g, '\r\n') : formatted;
  return result === text ? undefined : result;
}

/**
 * Format the Markdown files in the workspace, or in a folder or file chosen in the Explorer.
 * It lists the files that would change and asks first.
 */
export async function formatMarkdownFiles(target?: vscode.Uri): Promise<void> {
  if (!target && !vscode.workspace.workspaceFolders?.length) {
    await vscode.window.showInformationMessage('Open a folder to format its Markdown files.', {
      modal: true,
    });
    return;
  }

  let uris: vscode.Uri[];
  if (target && (await vscode.workspace.fs.stat(target)).type & vscode.FileType.File) {
    uris = [target];
  } else {
    const include = target
      ? new vscode.RelativePattern(target, '**/*.{md,markdown}')
      : '**/*.{md,markdown}';
    uris = await vscode.workspace.findFiles(include, excludeGlob());
  }

  const pending = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Window, title: 'Checking Markdown files' },
    async () => {
      const open = new Map(vscode.workspace.textDocuments.map((d) => [d.uri.toString(), d]));
      const found: PendingFile[] = [];
      for (const uri of uris) {
        const document = open.get(uri.toString());
        if (document) {
          const edits = formatEdits(document);
          if (edits.length > 0) found.push({ uri, document, edits });
          continue;
        }
        try {
          const text = await formattedFile(uri);
          if (text !== undefined) found.push({ uri, text });
        } catch (err) {
          console.error('[md-live-preview] could not read', uri.toString(), err);
        }
      }
      return found;
    },
  );

  const total = uris.length === 1 ? '1 Markdown file' : `${uris.length} Markdown files`;
  if (pending.length === 0) {
    await vscode.window.showInformationMessage(
      uris.length === 0 ? 'No Markdown files found.' : `Checked ${total}: all are formatted.`,
      { modal: true },
    );
    return;
  }

  const names = pending.slice(0, LISTED_FILES).map((f) => vscode.workspace.asRelativePath(f.uri));
  if (pending.length > LISTED_FILES) names.push(`and ${pending.length - LISTED_FILES} more`);
  const choice = await vscode.window.showInformationMessage(
    `Format ${pending.length} of ${total}?`,
    {
      modal: true,
      detail: `${names.join('\n')}\n\nFiles that aren't open are changed on disk. Files open in an editor are changed there, and saved unless they already had unsaved changes.`,
    },
    'Format Files',
  );
  if (choice !== 'Format Files') return;

  const edit = new vscode.WorkspaceEdit();
  const toSave: vscode.TextDocument[] = [];
  for (const file of pending) {
    if (file.document && file.edits) {
      edit.set(file.uri, file.edits);
      if (!file.document.isDirty) toSave.push(file.document);
    }
  }
  await vscode.workspace.applyEdit(edit);
  for (const document of toSave) await document.save();
  for (const file of pending) {
    if (file.text !== undefined) {
      await vscode.workspace.fs.writeFile(file.uri, new TextEncoder().encode(file.text));
    }
  }
  vscode.window.setStatusBarMessage(
    pending.length === 1
      ? 'Formatted 1 Markdown file'
      : `Formatted ${pending.length} Markdown files`,
    5000,
  );
}
