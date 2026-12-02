import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  enabledSnippetFiles,
  obsidianConfigFile,
  settingsFromObsidian,
  vaultsFromConfig,
} from '../../src/extension/obsidian-settings';

describe('settingsFromObsidian', () => {
  it('maps the settings found in appearance.json and app.json', () => {
    const appearance = {
      baseFontSize: 21,
      textFontFamily: 'Avenir',
      monospaceFontFamily: 'JetBrains Mono',
      interfaceFontFamily: '',
      cssTheme: 'Things',
    };
    const app = {
      readableLineLength: false,
      foldHeading: false,
      foldIndent: false,
      vimMode: true,
      spellcheck: true,
      useTab: true,
      tabSize: 4,
      livePreview: true,
    };
    expect(settingsFromObsidian(appearance, app)).toEqual({
      fontSize: 21,
      fontFamily: 'Avenir',
      codeFontFamily: 'JetBrains Mono',
      readableLineLength: false,
      folding: false,
      vimMode: true,
      indentWithTabs: true,
      tabSize: 4,
    });
  });

  it('turns folding on when either kind of folding is on', () => {
    expect(settingsFromObsidian({}, { foldHeading: true })).toEqual({ folding: true });
    expect(settingsFromObsidian({}, { foldIndent: true, foldHeading: false })).toEqual({
      folding: true,
    });
  });

  it('leaves out settings that are missing, empty, or of the wrong type', () => {
    expect(settingsFromObsidian({ textFontFamily: '  ', baseFontSize: '21' }, {})).toEqual({});
  });

  it('keeps numbers within the limits', () => {
    expect(settingsFromObsidian({ baseFontSize: 99 }, { tabSize: 0 })).toEqual({
      fontSize: 48,
      tabSize: 1,
    });
  });
});

describe('enabledSnippetFiles', () => {
  it('lists the snippets turned on, as file names', () => {
    const appearance = { enabledCssSnippets: ['00-vars', 'remove link arrows', '', 7, '../x'] };
    expect(enabledSnippetFiles(appearance)).toEqual(['00-vars.css', 'remove link arrows.css']);
    expect(enabledSnippetFiles({})).toEqual([]);
  });
});

describe('obsidianConfigFile', () => {
  it('finds obsidian.json on each platform', () => {
    expect(obsidianConfigFile('darwin', '/Users/me', {})).toBe(
      join('/Users/me', 'Library', 'Application Support', 'obsidian', 'obsidian.json'),
    );
    expect(obsidianConfigFile('win32', 'C:\\Users\\me', { APPDATA: 'D:\\AppData' })).toBe(
      join('D:\\AppData', 'obsidian', 'obsidian.json'),
    );
    expect(obsidianConfigFile('linux', '/home/me', {})).toBe(
      join('/home/me', '.config', 'obsidian', 'obsidian.json'),
    );
    expect(obsidianConfigFile('linux', '/home/me', { XDG_CONFIG_HOME: '/cfg' })).toBe(
      join('/cfg', 'obsidian', 'obsidian.json'),
    );
  });
});

describe('vaultsFromConfig', () => {
  it('lists the open vault first, then the most recent', () => {
    const config = {
      vaults: {
        a: { path: '/old', ts: 1 },
        b: { path: '/recent', ts: 5 },
        c: { path: '/open', ts: 2, open: true },
        d: { ts: 9 },
      },
    };
    expect(vaultsFromConfig(config)).toEqual(['/open', '/recent', '/old']);
  });

  it('returns nothing for a missing or broken file', () => {
    expect(vaultsFromConfig(undefined)).toEqual([]);
    expect(vaultsFromConfig({ vaults: 'x' })).toEqual([]);
  });
});
