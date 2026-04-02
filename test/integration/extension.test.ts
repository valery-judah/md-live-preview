import * as assert from 'node:assert';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as vscode from 'vscode';

const EXTENSION_ID = 'md-live-preview-dev.md-live-preview';
const VIEW_TYPE = 'mdLivePreview.editor';

/** Wait until `check` returns something, or fail after `timeout` ms. */
async function waitFor<T>(check: () => T | undefined, what: string, timeout = 5000): Promise<T> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = check();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

function activeTabInput(): unknown {
  return vscode.window.tabGroups.activeTabGroup.activeTab?.input;
}

suite('Extension', () => {
  let noteUri: vscode.Uri;

  suiteSetup(async () => {
    const folder = await mkdtemp(join(tmpdir(), 'md-live-preview-'));
    const file = join(folder, 'note.md');
    await writeFile(file, '# Title\n\nSome **bold** text.\n');
    noteUri = vscode.Uri.file(file);
  });

  teardown(async () => {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  });

  test('activates and registers its commands', async () => {
    const extension = vscode.extensions.getExtension(EXTENSION_ID);
    assert.ok(extension, 'extension not found');
    await extension.activate();

    const commands = await vscode.commands.getCommands(true);
    const declared: { command: string }[] = extension.packageJSON.contributes.commands;
    assert.ok(declared.length > 0, 'package.json declares no commands');
    for (const { command } of declared) {
      assert.ok(commands.includes(command), `${command} is not registered`);
    }
  });

  test('opens Markdown files in the live preview editor by default', async () => {
    await vscode.commands.executeCommand('vscode.open', noteUri);
    const input = await waitFor(() => {
      const value = activeTabInput();
      return value instanceof vscode.TabInputCustom ? value : undefined;
    }, 'a custom editor tab');
    assert.strictEqual(input.viewType, VIEW_TYPE);
    assert.strictEqual(input.uri.toString(), noteUri.toString());
  });

  test('changes the font size setting with the font size commands', async () => {
    const config = () => vscode.workspace.getConfiguration('mdLivePreview');
    const automatic = vscode.workspace.getConfiguration('editor').get<number>('fontSize', 14) + 3;
    try {
      await vscode.commands.executeCommand('mdLivePreview.increaseFontSize');
      assert.strictEqual(config().get('fontSize'), automatic + 1);
      await vscode.commands.executeCommand('mdLivePreview.increaseFontSize');
      await vscode.commands.executeCommand('mdLivePreview.decreaseFontSize');
      assert.strictEqual(config().get('fontSize'), automatic + 1);
      await vscode.commands.executeCommand('mdLivePreview.resetFontSize');
      assert.strictEqual(config().inspect('fontSize')?.globalValue, undefined);
    } finally {
      await config().update('fontSize', undefined, vscode.ConfigurationTarget.Global);
    }
  });

  test('keeps diffs of Markdown files as text diffs', async () => {
    const other = vscode.Uri.joinPath(noteUri, '..', 'other.md');
    await vscode.workspace.fs.writeFile(other, new TextEncoder().encode('# Title\n\nChanged.\n'));
    await vscode.commands.executeCommand('vscode.diff', noteUri, other, 'note.md ↔ other.md');
    await waitFor(
      () => (activeTabInput() instanceof vscode.TabInputTextDiff ? true : undefined),
      'a text diff tab',
    );
  });

  test('switches between plain text and live preview in the same tab', async () => {
    await vscode.commands.executeCommand('vscode.open', noteUri);
    await waitFor(
      () => (activeTabInput() instanceof vscode.TabInputCustom ? true : undefined),
      'the live preview tab',
    );

    await vscode.commands.executeCommand('mdLivePreview.openSource');
    await waitFor(
      () => (activeTabInput() instanceof vscode.TabInputText ? true : undefined),
      'the text editor tab',
    );
    assert.strictEqual(vscode.window.tabGroups.activeTabGroup.tabs.length, 1);

    await vscode.commands.executeCommand('mdLivePreview.openLivePreview');
    await waitFor(
      () => (activeTabInput() instanceof vscode.TabInputCustom ? true : undefined),
      'the live preview tab again',
    );
    assert.strictEqual(vscode.window.tabGroups.activeTabGroup.tabs.length, 1);
  });

  test('shows the Outline view and moves the cursor to a clicked heading', async () => {
    const outlineUri = vscode.Uri.joinPath(noteUri, '..', 'outline.md');
    await vscode.workspace.fs.writeFile(
      outlineUri,
      new TextEncoder().encode('# One\n\ntext\n\n## Two words\n\ntext\n'),
    );
    // The view exists only if VS Code accepted its contribution.
    await vscode.commands.executeCommand('mdLivePreview.outline.focus');

    await vscode.commands.executeCommand('vscode.openWith', outlineUri, 'default');
    const editor = await waitFor(() => {
      const active = vscode.window.activeTextEditor;
      return active?.document.uri.toString() === outlineUri.toString() ? active : undefined;
    }, 'the text editor');

    // Clicking a heading runs this command with the heading's line. The outline follows the
    // active editor after a short wait, so try until the cursor moves.
    const end = Date.now() + 5000;
    while (editor.selection.active.line !== 4 && Date.now() < end) {
      await vscode.commands.executeCommand('mdLivePreview.revealHeading', 4);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.deepStrictEqual(
      [editor.selection.active.line, editor.selection.active.character],
      [4, '## Two words'.length],
    );
  });

  test('formats Markdown with Format Document and its own command', async () => {
    const messy = '# Title\nSome text \u2014 more…   \n* a\n\n* b\n1) one\n';
    const formatted = '# Title\n\nSome text -- more...\n\n- a\n- b\n1. one\n';
    const uri = vscode.Uri.joinPath(noteUri, '..', 'messy.md');
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(messy));
    const document = await vscode.workspace.openTextDocument(uri);

    // VS Code's Format Document finds the formatter for Markdown.
    const edits = await vscode.commands.executeCommand<vscode.TextEdit[]>(
      'vscode.executeFormatDocumentProvider',
      uri,
      { tabSize: 4, insertSpaces: false },
    );
    assert.ok(edits && edits.length > 0, 'no formatting edits');

    // The extension's own command formats the note open as plain text.
    await vscode.commands.executeCommand('vscode.openWith', uri, 'default');
    await waitFor(
      () => (vscode.window.activeTextEditor?.document === document ? true : undefined),
      'the text editor',
    );
    await vscode.commands.executeCommand('mdLivePreview.formatDocument');
    assert.strictEqual(document.getText(), formatted);
    await vscode.commands.executeCommand('workbench.action.files.revert');
  });

  test('formats in the live preview, which sends the change back to the document', async () => {
    const messy = '# Title\nText\n* a\n\n* b\n';
    const formatted = '# Title\n\nText\n\n- a\n- b\n';
    const uri = vscode.Uri.joinPath(noteUri, '..', 'messy-preview.md');
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(messy));
    const document = await vscode.workspace.openTextDocument(uri);
    await vscode.commands.executeCommand('vscode.open', uri);
    await waitFor(
      () => (activeTabInput() instanceof vscode.TabInputCustom ? true : undefined),
      'the live preview tab',
    );
    // The webview takes a moment to load; until then the format message has no editor to reach.
    const end = Date.now() + 10000;
    while (document.getText() !== formatted && Date.now() < end) {
      await vscode.commands.executeCommand('mdLivePreview.formatDocument');
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.strictEqual(document.getText(), formatted);
    await vscode.commands.executeCommand('workbench.action.files.revert');
  });
});
