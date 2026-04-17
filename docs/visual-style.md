# Visual style of the webview's controls

This page lists how the editor's own controls look: the display settings panel, the find bar, the outline map, the buttons in table headers, and CodeMirror's Go to Line box. The rules are the ones Lineage's webviews follow (`src/webview/styles.css` in Lineage), so both extensions look like VS Code and like each other. The rendered Markdown is styled separately, in `src/webview/theme.ts`, with Obsidian's CSS variables first.

The shared pieces are in `src/webview/controls.ts` and `src/webview/controls.css`. Use them for new controls instead of writing new styles.

## Colors

Every color comes from a VS Code theme variable (`--vscode-*`), with a fallback for themes that don't set it. Don't use fixed colors on their own.

| What                               | Variable                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------ |
| Floating box (settings panel)      | `editorWidget-background`, `editorWidget-foreground`, `editorWidget-border`                |
| List item under the pointer        | `list-hoverBackground`, `list-hoverForeground`                                             |
| Current list item (outline map)    | `list-inactiveSelectionBackground`, `list-inactiveSelectionForeground`                     |
| Outline map marks                  | `descriptionForeground` at half opacity; `editor-foreground` for the current one           |
| Bar at the top (find bar)          | `editorWidget-background`, with an `editorWidget-border` line under it                     |
| Muted text: titles, values, counts | `descriptionForeground`                                                                    |
| Icons                              | `icon-foreground`                                                                          |
| Button under the pointer           | `toolbar-hoverBackground`                                                                  |
| Toggle that's on                   | `inputOption-activeBorder`, `inputOption-activeBackground`, `inputOption-activeForeground` |
| Text box                           | `input-background`, `input-foreground`, `input-border`, `input-placeholderForeground`      |
| Text that isn't valid              | `inputValidation-errorBorder`                                                              |
| Dropdown                           | `dropdown-background`, `dropdown-foreground`, `dropdown-border`                            |
| Checkbox                           | `checkbox-background`, `checkbox-foreground`, `checkbox-border`                            |
| Link                               | `textLink-foreground`, and `textLink-activeForeground` under the pointer                   |
| Keyboard focus                     | `focusBorder`                                                                              |
| Shadow                             | `widget-shadow`                                                                            |
| Errors                             | `errorForeground`                                                                          |

## Icons

Icons are VS Code's codicons (`@vscode/codicons`), the icon font VS Code uses. Pick the icon VS Code uses for the same action, such as `case-sensitive` for Match Case or `discard` for a reset. The [codicon list](https://microsoft.github.io/vscode-codicons/) has the names.

## Sizes and shapes

| Control                       | Size and shape                                                       |
| ----------------------------- | -------------------------------------------------------------------- |
| Icon button                   | 22 × 22 px, corner radius 5 px, no background until pointed at       |
| Icon button inside a text box | 20 × 20 px, corner radius 3 px                                       |
| Icon button in a table header | 20 × 20 px, corner radius 3 px, shown while pointing at the table    |
| Text box, dropdown            | 26 px high (24 px for the font size box), corner radius 2 px         |
| Floating box                  | corner radius 4 px, shadow `0 2px 8px`                               |
| Section title                 | 0.9em, weight 600, muted, in sentence case                           |
| Row in the settings panel     | at least 28 px high                                                  |
| Outline map mark              | 2 px thick, 6 to 16 px long by heading level, 8 px apart at most     |
| Gaps                          | 2 px between buttons in a group, 8 px between a name and its control |

Text uses VS Code's UI font (`--vscode-font-family`, `--vscode-font-size`). Counts and values use `font-variant-numeric: tabular-nums`, so their digits don't shift as they change.

## States

- **Pointed at:** icon buttons get `toolbar-hoverBackground`. Links get underlined.
- **On:** a toggle gets the `inputOption-active*` border and background, as the Match Case button in VS Code's find box.
- **Turned off:** buttons get `opacity: 0.4`; a row whose setting doesn't apply gets `opacity: 0.5`.
- **Keyboard focus:** a 1 px `focusBorder` outline inside the control (`outline-offset: -1px`). A text box shows it around the whole box, buttons included.
- **Not valid:** a text box gets a 1 px `inputValidation-errorBorder` outline, such as for a broken regular expression in the find bar.

## Checking a change

Check the controls in the preview (`pnpm run preview`) in its dark and light themes. The preview sets the theme variables listed in `scripts/preview-webview.mjs`; add a variable there when a control starts using it.
