# Packaging and publishing

Markdown Live Preview is published as one `.vsix` file that works on every platform, because all the code is bundled into `dist/`. The same file goes to the VS Code Marketplace and to Open VSX, which serves Cursor, Windsurf, and VSCodium.

## Before the first release

These are open, and each one blocks publishing:

| Item       | Now                                    | What to do                                                                                                                                                                                                                                                                                                 |
| ---------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name       | `Markdown Live Preview`                | Check the Marketplace for extensions with the same or a close name, and pick the final name. "Obsidian" is another company's trademark, so it can't be part of it. If the ID changes too, update `name` and the ID in `test/integration/extension.test.ts`.                                                |
| Publisher  | `md-live-preview-dev` (not registered) | Create a publisher at https://marketplace.visualstudio.com/manage and put its ID in `publisher`. The extension's ID is `<publisher>.<name>`; update it in `test/integration/extension.test.ts`.                                                                                                            |
| Repository | none                                   | Create the repository and set `repository`, `bugs`, and `homepage` in `package.json`. Then remove `--allow-missing-repository` from the `package` script, and turn on private vulnerability reporting, which `SECURITY.md` asks people to use. The release notes link to the user guide in the repository. |
| Icon       | none                                   | Add a 128×128 PNG in `media/`, set `icon` in `package.json`, and add `!media/**` to `.vscodeignore`.                                                                                                                                                                                                       |
| `private`  | `true`                                 | Remove it. It only keeps the package off npm, but it reads as "not for release".                                                                                                                                                                                                                           |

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

5. The tag starts the **Release** workflow. It checks that the tag matches `package.json`, runs CI, and publishes a GitHub release with the `.vsix` and the changelog section. While `package.json` has `"preview": true`, the release is marked as a prerelease. Follow it under the repository's **Actions** tab.
6. Download the `.vsix` from the release, install it in VS Code, and try it on real notes (see below).
7. Publish that file to both registries (see below).

## Building a package

```bash
pnpm run package
```

This runs `vscode:prepublish` (`build:prod`): it empties `dist/`, builds minified code without source maps, writes the licenses of the bundled npm packages to `dist/ThirdPartyNotices.txt`, and writes `md-live-preview-<version>.vsix`. `.vscodeignore` keeps everything but `dist/`, the README, the changelog, and the license out of the package. To see what goes in:

```bash
npx vsce ls --no-dependencies
```

CI builds the package in Docker, from the `Dockerfile`. The same build works on any computer with Docker, without Node.js or pnpm. It runs every check, then writes `md-live-preview-<version>.vsix` into the current folder:

```bash
docker build --output type=local,dest=. .
```

## Installing a build locally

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
