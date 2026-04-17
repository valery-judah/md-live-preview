import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import {
  fullColumns,
  fullColumnsField,
  sameColumns,
  toggleFullColumn,
} from '../../src/webview/table-columns';

const doc = 'Text\n\n| a | b |\n| - | - |\n| 1 | 2 |\n';
const table = doc.indexOf('|');

function stateWith(...cols: number[]) {
  let state = EditorState.create({ doc, extensions: fullColumnsField });
  for (const col of cols) {
    state = state.update({ effects: toggleFullColumn.of({ table, col }) }).state;
  }
  return state;
}

describe('fullColumns', () => {
  it('has no columns at first', () => {
    expect(fullColumns(stateWith(), table)).toEqual([]);
  });

  it('turns a column on, and off again', () => {
    expect(fullColumns(stateWith(1), table)).toEqual([1]);
    expect(fullColumns(stateWith(1, 1), table)).toEqual([]);
  });

  it('keeps the columns in order', () => {
    expect(fullColumns(stateWith(2, 0, 1), table)).toEqual([0, 1, 2]);
  });

  it('keeps the columns of each table apart', () => {
    expect(fullColumns(stateWith(1), 0)).toEqual([]);
  });

  it('follows the table when text before it changes', () => {
    const state = stateWith(1).update({ changes: { from: 0, insert: 'More ' } }).state;
    expect(fullColumns(state, table + 5)).toEqual([1]);
  });

  it('follows the table when a line is added right before it', () => {
    const state = stateWith(1).update({ changes: { from: table, insert: '\n' } }).state;
    expect(fullColumns(state, table + 1)).toEqual([1]);
  });

  it('keeps the columns while a cell changes', () => {
    const cell = doc.indexOf('1 |');
    const state = stateWith(1).update({
      changes: { from: cell, to: cell + 1, insert: '10' },
    }).state;
    expect(fullColumns(state, table)).toEqual([1]);
  });

  it('forgets the table once it is deleted', () => {
    const state = stateWith(1).update({ changes: { from: 2, to: doc.length } }).state;
    expect(state.field(fullColumnsField)).toEqual([]);
  });
});

describe('sameColumns', () => {
  it('compares the columns in order', () => {
    expect(sameColumns([0, 2], [0, 2])).toBe(true);
    expect(sameColumns([0, 2], [0])).toBe(false);
    expect(sameColumns([0, 2], [0, 1])).toBe(false);
  });
});
