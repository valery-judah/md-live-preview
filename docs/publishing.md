# Packaging and publishing

Markdown Live Preview is published as one `.vsix` file that works on every platform, because all the code is bundled into `dist/`. The same file goes to the VS Code Marketplace and to Open VSX, which serves Cursor, Windsurf, and VSCodium.

## Before publishing to the registries

The code is at https://github.com/valery-judah/md-live-preview. CI checks every push to `main`, and each version tag publishes a GitHub release with the `.vsix` (see [Each release](#each-release)). The icon is `media/icon.png`, rendered from `media/icon.svg` (see [The icon](#the-icon)). These items are still open, and each one blocks publishing to the VS Code Marketplace and Open VSX:

| Item       | Now                                                     | What to do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name       | `Markdown Live Preview`                                 | The Marketplace already has an extension with this display name (`baryon.baryon-markdown-live-preview`) and about ten with close names, such as "Clean Markdown Live Preview" (`CleanSoftwareOne.md-live-preview`, the same `name` as ours) and "Markdown Live Preview Editor". Pick another name and set `displayName`. "Obsidian" is another company's trademark, so it can't be part of it. In December 2026 the Marketplace had no extension named "Proseline" or "Markwise". If the ID changes too, update `name`, the ID in `test/integration/extension.test.ts`, and the file names in this file. |
| Publisher  | `md-live-preview-dev` (not registered)                  | Create a publisher at https://marketplace.visualstudio.com/manage and put its ID in `publisher`. The extension's ID is `<publisher>.<name>`; update it in `test/integration/extension.test.ts`.                                                                                                                                                                                                                                                                                                                                                                                                          |
| Repository | https://github.com/valery-judah/md-live-preview, public | Turn on private vulnerability reporting (Settings → Security), which `SECURITY.md` asks people to use.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `private`  | `true`                                                  | Remove it. It only keeps the package off npm, but it reads as "not for release".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## Each release

1. Set `version` in `package.json`. Use SemVer; while the version starts with `0.`, a new minor version can change settings and behavior.
2. In `CHANGELOG.md`, give the Unreleased section the version and date, such as `## 0.2.0 (2026-12-20)`. The GitHub release notes come from this section.
3. Run the checks:

   ```bash
   pnpm run lint && pnpm run typecheck && pnpm test && pnpm run test:integration
   ```

4. Commit, tag the commit `v<version>`, and push both:

   ```bash
   git tag v0.2.0
   ```

   ```bash
   git push origin main v0.2.0
   ```

5. The tag starts the **Release** workflow. It checks that the tag matches `package.json`, runs CI, and publishes a GitHub release with the changelog section and the `.vsix` twice: as `md-live-preview-<version>.vsix`, and as `md-live-preview.vsix`. The install command in the README downloads the second one through GitHub's link to the latest release (`releases/latest/download/`). That link skips prereleases, so releases aren't marked as prereleases, even while `package.json` has `"preview": true` (the Marketplace's Preview badge). Follow the workflow under the repository's **Actions** tab.
6. Download the `.vsix` from the release, install it in VS Code, and try it on real notes (see below).
7. Once the items in [Before publishing to the registries](#before-publishing-to-the-registries) are done, publish that file to both registries (see below).

## Building a package

```bash
pnpm run package
```

This runs `vscode:prepublish` (`build:prod`): it empties `dist/`, builds minified code without source maps, writes the licenses of the bundled npm packages to `dist/ThirdPartyNotices.txt`, and writes `md-live-preview-<version>.vsix`. `.vscodeignore` keeps everything but `dist/`, `media/`, the README, the changelog, and the license out of the package. To see what goes in:

```bash
npx vsce ls --no-dependencies
```

CI builds the package in Docker, from the `Dockerfile`. The same build works on any computer with Docker, without Node.js or pnpm. It runs every check, then writes `md-live-preview-<version>.vsix` into the current folder:

```bash
docker build --output type=local,dest=. .
```

## The icon

`media/icon.svg` is the source: a page of rendered text in which one line shows its Markdown and the cursor. The Marketplace shows `media/icon.png`, a 256×256 PNG rendered from it. After changing the SVG, render the PNG again:

```bash
rsvg-convert -w 256 -h 256 media/icon.svg -o media/icon.png
```

`rsvg-convert` comes with librsvg (`brew install librsvg` on macOS). `galleryBanner` in `package.json` sets the color behind the icon on the Marketplace page.

## Installing a build locally

To install the newest release, run the command under **Installing** in the [README](../README.md#installing). For an older version, download its `.vsix` from its page under the repository's **Releases**, or with the GitHub CLI:

```bash
gh release download v0.1.0 --repo valery-judah/md-live-preview --pattern '*.vsix'
```

Then install it:

```bash
code --install-extension md-live-preview-0.1.0.vsix --force
```

Then run **Developer: Reload Window** in open windows. `--force` replaces an installed copy with the same version. To remove it:

```bash
code --uninstall-extension md-live-preview-dev.md-live-preview
```

## Publishing to the VS Code Marketplace

Sign in once with a personal access token from Azure DevOps (organization **All accessible organizations**, scope **Marketplace → Manage**). `vsce login` asks for the token and keeps it:

```bash
npx vsce login <publisher>
```

Then publish the file you tested:

```bash
pnpm run publish:marketplace md-live-preview-0.1.0.vsix
```

Instead of `vsce login`, the token can be in the `VSCE_PAT` environment variable. Add `--pre-release` to publish to the pre-release channel.

## Publishing to Open VSX

Once: sign in at https://open-vsx.org with GitHub, sign the publisher agreement, create an access token in your settings, and create the namespace:

```bash
npx ovsx create-namespace <publisher> -p <token>
```

Then:

```bash
OVSX_PAT=<token> pnpm run publish:openvsx md-live-preview-0.1.0.vsix
```

`package.json` requires VS Code 1.107 or later (`engines.vscode`). Editors built on an older VS Code, such as some Cursor or VSCodium versions, won't install it.
