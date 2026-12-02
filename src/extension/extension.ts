import * as vscode from 'vscode';
import { CssSnippets } from './css-snippets';
import { formatActiveDocument, formatMarkdownFiles, MarkdownFormatter } from './format';
import { LivePreviewEditorProvider } from './live-preview-editor';
import { importObsidianSettings } from './obsidian-import';
import { OutlineView } from './outline';
import { changeFontSize, setExtensionId } from './settings';

export function activate(context: vscode.ExtensionContext) {
  setExtensionId(context.extension.id);
  const snippets = new CssSnippets();
  const provider = new LivePreviewEditorProvider(context, snippets);
  context.subscriptions.push(
    snippets,
    vscode.window.registerCustomEditorProvider(LivePreviewEditorProvider.viewType, provider, {
      // Keep the editor alive when its tab is hidden, so the cursor, scroll
      // position and undo history survive tab switches.
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: false,
    }),

    vscode.commands.registerCommand('mdLivePreview.openSource', async (uri?: vscode.Uri) => {
      await reopenWith(
        uri,
        'default',
        (input) =>
          input instanceof vscode.TabInputCustom &&
          input.viewType === LivePreviewEditorProvider.viewType,
      );
    }),

    vscode.commands.registerCommand('mdLivePreview.openLivePreview', async (uri?: vscode.Uri) => {
      await reopenWith(
        uri,
        LivePreviewEditorProvider.viewType,
        (input) => input instanceof vscode.TabInputText,
      );
    }),

    vscode.commands.registerCommand('mdLivePreview.toggleDisplaySettings', () => {
      provider.postToActive({ type: 'toggleSettings' });
    }),
    vscode.commands.registerCommand('mdLivePreview.increaseFontSize', () =>
      changeFontSize('increase'),
    ),
    vscode.commands.registerCommand('mdLivePreview.decreaseFontSize', () =>
      changeFontSize('decrease'),
    ),
    vscode.commands.registerCommand('mdLivePreview.resetFontSize', () => changeFontSize('reset')),
    vscode.commands.registerCommand('mdLivePreview.importObsidianSettings', () =>
      importObsidianSettings(),
    ),
    new OutlineView(provider),
    vscode.languages.registerDocumentFormattingEditProvider(
      { language: 'markdown' },
      new MarkdownFormatter(),
    ),
    vscode.commands.registerCommand('mdLivePreview.formatDocument', () =>
      formatActiveDocument(provider),
    ),
    vscode.commands.registerCommand('mdLivePreview.formatFiles', (uri?: vscode.Uri) =>
      formatMarkdownFiles(uri instanceof vscode.Uri ? uri : undefined),
    ),
  );
}

export function deactivate() {}

/** Open the file with another editor in the same tab group, then close the old tab. */
async function reopenWith(
  uri: vscode.Uri | undefined,
  editorId: string,
  isOldTab: (input: unknown) => boolean,
) {
  const group = vscode.window.tabGroups.activeTabGroup;
  const activeInput = group.activeTab?.input as { uri?: vscode.Uri } | undefined;
  const target = uri ?? activeInput?.uri;
  if (!target) {
    return;
  }

  await vscode.commands.executeCommand('vscode.openWith', target, editorId, group.viewColumn);

  // Opening first and closing second means the document always has an open
  // editor, so VS Code doesn't ask to save unsaved changes.
  const oldTabs = group.tabs.filter((tab) => {
    const input = tab.input as { uri?: vscode.Uri } | undefined;
    return isOldTab(tab.input) && input?.uri?.toString() === target.toString();
  });
  if (oldTabs.length) {
    await vscode.window.tabGroups.close(oldTabs, true);
  }
}
