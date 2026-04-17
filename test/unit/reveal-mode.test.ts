import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type EditorConfig } from '../../src/protocol/settings';
import { livePreview, revealMode } from '../../src/webview/live-preview';
import { optionExtensions, reconfigureOptions } from '../../src/webview/options';

function createState(revealSyntax: EditorConfig['revealSyntax']) {
  const config = { ...DEFAULT_CONFIG, revealSyntax };
  return EditorState.create({ extensions: [livePreview(), optionExtensions(config)] });
}

describe('revealMode', () => {
  it('starts in the configured mode', () => {
    expect(createState('element').facet(revealMode)).toBe('element');
    expect(createState('line').facet(revealMode)).toBe('line');
  });

  it('follows a settings change', () => {
    const state = createState('line');
    const effects = reconfigureOptions({ ...DEFAULT_CONFIG, revealSyntax: 'element' });
    expect(state.update({ effects }).state.facet(revealMode)).toBe('element');
  });
});
