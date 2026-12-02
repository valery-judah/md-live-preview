import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  EXTENSION_SETTINGS,
  LIMITS,
  MIN_FONT_SIZE,
  nextFontSize,
  normalizeConfig,
  type SettingKey,
} from '../../src/protocol/settings';

interface SettingSchema {
  type: string;
  default: unknown;
  minimum?: number;
  maximum?: number;
  enum?: string[];
}

const manifest = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8'));
const schemas = new Map<string, SettingSchema>(
  manifest.contributes.configuration.flatMap((section: { properties: object }) =>
    Object.entries(section.properties).map(([key, schema]) => [
      key.replace(/^mdLivePreview\./, ''),
      schema,
    ]),
  ),
);

describe('package.json settings', () => {
  it('has a setting for every config key, with the same default', () => {
    expect([...schemas.keys()].sort()).toEqual(
      [...Object.keys(DEFAULT_CONFIG), ...EXTENSION_SETTINGS].sort(),
    );
    for (const [key, value] of Object.entries(DEFAULT_CONFIG)) {
      expect(schemas.get(key)?.default, key).toEqual(value);
      expect(schemas.get(key)?.type, key).toBe(typeof value);
    }
  });

  it('has the same limits as the code', () => {
    for (const [key, limit] of Object.entries(LIMITS)) {
      expect(schemas.get(key)?.minimum, key).toBe(limit.min);
      expect(schemas.get(key)?.maximum, key).toBe(limit.max);
    }
  });
});

describe('normalizeConfig', () => {
  it('fills in defaults', () => {
    expect(normalizeConfig({})).toEqual(DEFAULT_CONFIG);
  });

  it('keeps valid values and clamps numbers', () => {
    const config = normalizeConfig({ fontSize: 21, lineHeight: 9, tabSize: 0, vimMode: true });
    expect(config).toMatchObject({ fontSize: 21, lineHeight: 3, tabSize: 1, vimMode: true });
  });

  it('ignores values of the wrong type', () => {
    const raw: Partial<Record<SettingKey, unknown>> = {
      fontSize: '21',
      vimMode: 'yes',
      lineHeight: Number.NaN,
      revealSyntax: 'word',
    };
    expect(normalizeConfig(raw)).toEqual(DEFAULT_CONFIG);
  });
});

describe('nextFontSize', () => {
  it('steps from the automatic size when the setting is 0', () => {
    expect(nextFontSize(0, 'increase', 15)).toBe(16);
    expect(nextFontSize(0, 'decrease', 15)).toBe(14);
  });

  it('steps from the setting', () => {
    expect(nextFontSize(21, 'increase', 15)).toBe(22);
    expect(nextFontSize(21, 'decrease', 15)).toBe(20);
  });

  it('stays within the limits', () => {
    expect(nextFontSize(MIN_FONT_SIZE, 'decrease', 15)).toBe(MIN_FONT_SIZE);
    expect(nextFontSize(48, 'increase', 15)).toBe(48);
  });

  it('resets to the automatic size', () => {
    expect(nextFontSize(21, 'reset', 15)).toBe(0);
  });
});
