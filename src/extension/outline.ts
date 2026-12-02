import * as vscode from 'vscode';
import {
  buildOutline,
  findHeadings,
  type Heading,
  headingAtLine,
  type OutlineItem,
} from '../markdown/headings';
import type { LivePreviewEditorProvider } from './live-preview-editor';

/** The editor the outline shows: a live preview editor, or a text editor with a Markdown file. */
type Source =
  | { kind: 'preview'; document: vscode.TextDocument; panel: vscode.WebviewPanel }
  | { kind: 'text'; document: vscode.TextDocument; editor: vscode.TextEditor };

/** How long to wait after typing stops before finding the headings again, in milliseconds. */
const TYPING_DELAY = 300;

/**
 * The Outline view in the secondary side bar. It lists the headings of the Markdown file in the
 * active editor, highlights the heading the cursor is under, and moves the cursor to a heading
 * when it's clicked. VS Code's own Outline view can't do this for a custom editor.
 */
export class OutlineView implements vscode.TreeDataProvider<OutlineItem>, vscode.Disposable {
  static readonly viewId = 'mdLivePreview.outline';
  static readonly revealCommand = 'mdLivePreview.revealHeading';

  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;

  private readonly view: vscode.TreeView<OutlineItem>;
  private readonly disposables: vscode.Disposable[];

  private source: Source | undefined;
  private headings: Heading[] = [];
  private roots: OutlineItem[] = [];
  /** The items in heading order. */
  private items: OutlineItem[] = [];
  /** The headings must be found again before they're shown. */
  private stale = true;
  /** The item last selected to follow the cursor. */
  private selected: OutlineItem | undefined;

  private sourceTimer: ReturnType<typeof setTimeout> | undefined;
  private typingTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly previews: LivePreviewEditorProvider) {
    this.view = vscode.window.createTreeView(OutlineView.viewId, {
      treeDataProvider: this,
      showCollapseAll: true,
    });
    this.disposables = [
      this.view,
      this.changed,
      this.view.onDidChangeVisibility(() => {
        this.selected = undefined;
        this.followCursor();
      }),
      // Switching editors fires several events in a row (the old editor goes inactive, then the
      // new one becomes active). Wait for the last one, so the outline doesn't flash empty.
      vscode.window.onDidChangeActiveTextEditor(() => this.updateSourceSoon()),
      previews.onDidChangeActivePanel(() => this.updateSourceSoon()),
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() !== this.source?.document.uri.toString()) return;
        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => this.invalidate(), TYPING_DELAY);
      }),
      vscode.window.onDidChangeTextEditorSelection((e) => {
        if (this.source?.kind === 'text' && e.textEditor === this.source.editor)
          this.followCursor();
      }),
      previews.onDidMoveCursor((panel) => {
        if (this.source?.kind === 'preview' && this.source.panel === panel) this.followCursor();
      }),
      vscode.commands.registerCommand(OutlineView.revealCommand, (line: number) =>
        this.revealLine(line),
      ),
    ];
    this.updateSource();
  }

  dispose() {
    clearTimeout(this.sourceTimer);
    clearTimeout(this.typingTimer);
    for (const d of this.disposables) d.dispose();
  }

  getTreeItem(item: OutlineItem): vscode.TreeItem {
    const treeItem = new vscode.TreeItem(
      item.heading.text,
      item.children.length > 0
        ? vscode.TreeItemCollapsibleState.Expanded
        : vscode.TreeItemCollapsibleState.None,
    );
    treeItem.id = item.id;
    treeItem.command = {
      command: OutlineView.revealCommand,
      title: 'Go to Heading',
      arguments: [item.heading.line],
    };
    return treeItem;
  }

  getChildren(item?: OutlineItem): OutlineItem[] {
    if (item) return item.children;
    this.findHeadings();
    return this.roots;
  }

  getParent(item: OutlineItem): OutlineItem | undefined {
    return item.parent;
  }

  private updateSourceSoon() {
    clearTimeout(this.sourceTimer);
    this.sourceTimer = setTimeout(() => this.updateSource(), 50);
  }

  private updateSource() {
    const previous = this.source;
    const preview = this.previews.activePanel();
    const editor = vscode.window.activeTextEditor;
    if (preview) {
      this.source = { kind: 'preview', ...preview };
    } else if (editor?.document.languageId === 'markdown') {
      this.source = { kind: 'text', document: editor.document, editor };
    } else {
      this.source = undefined;
    }

    if (previous && this.source?.document.uri.toString() === previous.document.uri.toString()) {
      // Another editor of the same file: the headings are the same, only the cursor differs.
      this.selected = undefined;
      this.followCursor();
    } else {
      this.invalidate();
    }
  }

  /** The text or the editor changed: show the headings again. */
  private invalidate() {
    clearTimeout(this.typingTimer);
    this.stale = true;
    this.changed.fire();
    this.followCursor();
  }

  private findHeadings() {
    if (!this.stale) return;
    this.stale = false;
    this.headings = this.source ? findHeadings(this.source.document.getText()) : [];
    this.roots = buildOutline(this.headings);
    this.items = [];
    const add = (items: OutlineItem[]) => {
      for (const item of items) {
        this.items.push(item);
        add(item.children);
      }
    };
    add(this.roots);
    this.selected = undefined;
    this.view.message = !this.source
      ? 'Open a Markdown file to see its headings.'
      : this.headings.length === 0
        ? 'This file has no headings.'
        : undefined;
  }

  /** Select the heading the cursor is under. */
  private followCursor() {
    // Revealing an item opens the view, so leave a hidden view alone.
    if (!this.view.visible || !this.source) return;
    this.findHeadings();
    const line =
      this.source.kind === 'preview'
        ? this.previews.cursorLine(this.source.panel)
        : this.source.editor.selection.active.line;
    const item = this.items[headingAtLine(this.headings, line)];
    if (!item || item === this.selected) return;
    this.selected = item;
    this.view.reveal(item, { select: true, focus: false }).then(undefined, () => {
      // The tree changed before the item could be shown; the next cursor move tries again.
      this.selected = undefined;
    });
  }

  /** Put the cursor at the end of a heading line and scroll it to the top. Focus stays here. */
  private revealLine(line: number) {
    const source = this.source;
    if (!source) return;
    if (source.kind === 'preview') {
      this.previews.revealLine(source.panel, line);
      return;
    }
    const { document, editor } = source;
    const end = document.lineAt(Math.min(line, document.lineCount - 1)).range.end;
    editor.selection = new vscode.Selection(end, end);
    editor.revealRange(new vscode.Range(end, end), vscode.TextEditorRevealType.AtTop);
  }
}
