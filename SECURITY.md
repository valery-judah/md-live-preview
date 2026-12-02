# Security Policy

## Supported versions

Security fixes go into the latest release. Older versions don't get fixes.

## Reporting a vulnerability

Don't open a public issue or post exploit details in public. Use the repository host's private vulnerability reporting when it's available. Otherwise, contact the maintainer through a private channel before sending details.

Include:

- What the problem is and what an attacker could do with it
- Steps to reproduce it, such as a Markdown file that triggers it
- The Markdown Live Preview and VS Code versions you used
- Any workaround you know of

## What Markdown Live Preview does with your data

The extension reads and edits the Markdown files you open, and reads the images they show. It collects no usage data and sends nothing anywhere itself.

Markdown files can come from other people, so the editor treats their content as untrusted:

- The editor shows Markdown as text. Tables are rendered with HTML turned off, so HTML in a file is never run.
- The webview runs under a content security policy that allows only the extension's own script.
- Images load only from the workspace, the file's folder, `data:` URLs, and `https:` URLs. An image with an `https:` address is downloaded from that server when the file is shown, as in VS Code's own Markdown preview.
- Links open only when you click them. Web links open in your browser.

**Use Settings from Obsidian...** reads Obsidian's list of vaults (`obsidian.json` in Obsidian's settings folder) and the chosen vault's `.obsidian/appearance.json` and `.obsidian/app.json`, and checks which of its CSS snippets exist, only when you run it. It changes your VS Code settings only after you confirm the list of changes.

**Format Markdown Files...** reads the Markdown files in the workspace or the chosen folder, lists the ones it would change, and writes them only after you confirm.

The `cssSnippets` setting makes the extension read the files it lists and add them to the editor's styles. Only files ending in `.css` and smaller than 1 MB are read. CSS can't run scripts in the editor. The content security policy above still applies, so a snippet can load images from `https:` addresses, as a note can, but not stylesheets or fonts from other servers. Settings can come from a workspace, so a workspace you open can list snippet files too.
