import * as vscode from 'vscode';
import type { FromWebview, TextChange, ToWebview } from '../protocol/messages';
import type { CssSnippets } from './css-snippets';
import { documentFolder, openLink, resolvePath, resolveWikiTarget } from './links';
import { importObsidianSettings } from './obsidian-import';
import { changeFontSize, formatOptions, openSettings, readConfig, saveSettings } from './settings';

/**
 * Opens Markdown files in a webview that runs a CodeMirror editor with
 * Obsidian-style live preview. The VS Code TextDocument stays the source of
 * truth: edits made in the webview are applied to it, so saving, dirty state,
 * auto save and git work as with the normal text editor.
 */
export class LivePreviewEditorProvider implements vscode.CustomTextEditorProvider {
  static readonly viewType = 'mdLivePreview.editor';

  /** The open live preview editors, with the line their cursor is on (counted from 0). */
  private readonly panels = new Map<
    vscode.WebviewPanel,
    { document: vscode.TextDocument; cursorLine: number }
  >();

  private readonly activeChanged = new vscode.EventEmitter<void>();
  /** Fires when a live preview editor opens, closes, or becomes active or inactive. */
  readonly onDidChangeActivePanel = this.activeChanged.event;

  private readonly cursorMoved = new vscode.EventEmitter<vscode.WebviewPanel>();
  /** Fires when the cursor moves to another line in a live preview editor. */
  readonly onDidMoveCursor = this.cursorMoved.event;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly snippets: CssSnippets,
  ) {
    context.subscriptions.push(this.activeChanged, this.cursorMoved);
  }

  /** The live preview editor in the active tab, if there is one. */
  activePanel(): { panel: vscode.WebviewPanel; document: vscode.TextDocument } | undefined {
    for (const [panel, { document }] of this.panels) {
      if (panel.active) return { panel, document };
    }
    return undefined;
  }

  /** Send a message to the live preview editor in the active tab, if there is one. */
  postToActive(message: ToWebview): boolean {
    const active = this.activePanel();
    active?.panel.webview.postMessage(message);
    return active !== undefined;
  }

  /** The line the cursor is on in a live preview editor, counted from 0. */
  cursorLine(panel: vscode.WebviewPanel): number {
    return this.panels.get(panel)?.cursorLine ?? 0;
  }

  /** Format the text in a live preview editor. The webview does it, so its undo can take it back. */
  format(panel: vscode.WebviewPanel) {
    const state = this.panels.get(panel);
    if (!state) return;
    panel.webview.postMessage({
      type: 'format',
      options: formatOptions(state.document.uri),
    } satisfies ToWebview);
  }

  /** Put the cursor at the end of a line and scroll the line to the top. */
  revealLine(panel: vscode.WebviewPanel, line: number) {
    panel.webview.postMessage({ type: 'revealLine', line } satisfies ToWebview);
  }

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    this.panels.set(panel, { document, cursorLine: 0 });
    const webview = panel.webview;
    const folder = documentFolder(document);
    webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.context.extensionUri, 'dist'),
        ...(vscode.workspace.workspaceFolders ?? []).map((f) => f.uri),
        ...(folder ? [folder] : []),
      ],
    };
    webview.html = this.getHtml(webview);

    const post = (message: ToWebview) => webview.postMessage(message);
    const currentText = () => document.getText().replace(/\r\n/g, '\n');
    const sendSnippets = async () => {
      post({ type: 'cssSnippets', ...(await this.snippets.load(document.uri)) });
    };

    // Edits from the webview are applied one at a time, in order. While one
    // is being applied, the resulting change event is ours and must not be
    // sent back to the webview.
    let applying = 0;
    let queue: Promise<void> = Promise.resolve();

    const applyChanges = (changes: TextChange[]) => {
      queue = queue.then(async () => {
        const edit = new vscode.WorkspaceEdit();
        for (const c of changes) {
          const range = new vscode.Range(c.start[0], c.start[1], c.end[0], c.end[1]);
          edit.replace(document.uri, range, c.text);
        }
        applying++;
        let ok = false;
        try {
          ok = await vscode.workspace.applyEdit(edit);
        } catch (err) {
          console.error('[md-live-preview] applyEdit failed', err);
        } finally {
          applying--;
        }
        if (!ok) {
          // The webview and the document no longer match. Send the document
          // text so the webview can reset to it.
          post({ type: 'update', text: currentText() });
        }
        post({ type: 'ack' });
      });
    };

    const subscriptions: vscode.Disposable[] = [
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() !== document.uri.toString()) return;
        if (e.contentChanges.length === 0 || applying > 0) return;
        // Changed outside this editor: undo in a text editor, git checkout,
        // file changed on disk, and so on.
        post({ type: 'update', text: currentText() });
      }),

      vscode.workspace.onDidChangeConfiguration((e) => {
        // editor.fontSize and editor.fontFamily are used when the font settings are empty.
        if (
          e.affectsConfiguration('mdLivePreview', document.uri) ||
          e.affectsConfiguration('editor.fontSize')
        ) {
          post({ type: 'config', config: readConfig(document.uri) });
        }
      }),

      webview.onDidReceiveMessage(async (msg: FromWebview) => {
        switch (msg.type) {
          case 'ready':
            post({ type: 'init', text: currentText(), config: readConfig(document.uri) });
            await sendSnippets();
            break;
          case 'edit':
            applyChanges(msg.changes);
            break;
          case 'requestText':
            post({ type: 'update', text: currentText() });
            break;
          case 'openLink':
            await openLink(document, msg.target, msg.kind, msg.toSide);
            break;
          case 'resolveResource': {
            const uri =
              msg.kind === 'wiki'
                ? await resolveWikiTarget(document, msg.target)
                : await resolvePath(document, msg.target);
            post({
              type: 'resource',
              id: msg.id,
              uri: uri ? webview.asWebviewUri(uri).toString() : null,
            });
            break;
          }
          case 'setSettings':
            await saveSettings(msg.values);
            break;
          case 'fontSize':
            await changeFontSize(msg.action);
            break;
          case 'command':
            if (msg.command === 'openSettings') await openSettings();
            else if (msg.command === 'importObsidian') await importObsidianSettings();
            else if (msg.command === 'save') await document.save();
            else if (msg.command === 'editSnippets') await openSettings('cssSnippets');
            else if (msg.command === 'format') this.format(panel);
            break;
          case 'cursorLine': {
            const state = this.panels.get(panel);
            if (state) {
              state.cursorLine = msg.line;
              this.cursorMoved.fire(panel);
            }
            break;
          }
        }
      }),

      panel.onDidChangeViewState(() => this.activeChanged.fire()),
      this.snippets.onDidChange(() => sendSnippets()),
    ];

    panel.onDidDispose(() => {
      this.panels.delete(panel);
      for (const s of subscriptions) s.dispose();
      this.activeChanged.fire();
    });
    this.activeChanged.fire();
  }

  private getHtml(webview: vscode.Webview): string {
    const dist = vscode.Uri.joinPath(this.context.extensionUri, 'dist');
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.js'));
    const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.css'));
    const nonce = makeNonce();
    const csp = [
      "default-src 'none'",
      `img-src ${webview.cspSource} https: data:`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `font-src ${webview.cspSource}`,
      `script-src 'nonce-${nonce}'`,
    ].join('; ');

    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${styleUri}">
  <style>
    html, body { height: 100%; margin: 0; padding: 0; overflow: hidden; }
    #editor { height: 100%; }
  </style>
</head>
<body>
  <div id="editor"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function makeNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 32; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}
