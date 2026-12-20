import { describe, expect, it } from 'vitest';
import { keyLayout, moveKey, typeKey, type Key } from '../src/ui/padKeyboard';

const text = (rows: Key[][]) => rows.map(r => r.map(k => ('ch' in k ? k.ch : `[${k.act}]`)).join(''));

describe('controller keyboard', () => {
  it('lays out the keys each text box can take', () => {
    expect(text(keyLayout('name'))).toEqual(['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ0123', '456789._-', '[shift][space][delete][done]']);
    expect(text(keyLayout('name', true))[0]).toBe('abcdefghij');
    expect(text(keyLayout('code'))).toEqual(['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ0123', '456789', '[delete][done]']);
    // a server address starts in lower case and has the marks a web address needs
    expect(text(keyLayout('url'))).toEqual(['abcdefghij', 'klmnopqrst', 'uvwxyz0123', '456789.:/-_', '[delete][done]']);
  });

  it('moves round the keys, wrapping at the edges and keeping its place between rows of different length', () => {
    const rows = keyLayout('code');
    expect(moveKey(rows, 0, 9, 'right')).toEqual([0, 0]);
    expect(moveKey(rows, 0, 0, 'left')).toEqual([0, 9]);
    expect(moveKey(rows, 0, 3, 'up')).toEqual([4, 0]);   // up from the top row: the action row, Delete under the left half
    expect(moveKey(rows, 0, 8, 'up')).toEqual([4, 1]);   // Done under the right half
    expect(moveKey(rows, 4, 1, 'down')).toEqual([0, 9]); // ...and back to the top, on the right
    expect(moveKey(rows, 2, 9, 'down')).toEqual([3, 5]); // onto the shorter digit row: its last key
    expect(moveKey(rows, 1, 4, 'down')).toEqual([2, 4]); // same length rows keep the column
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) for (const d of ['up', 'down', 'left', 'right'] as const) {
      const [nr, nc] = moveKey(rows, r, c, d);
      expect(rows[nr]?.[nc]).toBeDefined();
    }
  });

  it('types within the length, in capitals for room codes, with single spaces in names only', () => {
    const name = { max: 5, charset: 'name' as const }, code = { max: 4, charset: 'code' as const };
    expect(typeKey('Ab', { ch: 'c' }, name)).toBe('Abc');
    expect(typeKey('Abcde', { ch: 'f' }, name)).toBe('Abcde');
    expect(typeKey('ab', { ch: 'c' }, code)).toBe('abC');
    expect(typeKey('ABCD', { ch: 'E' }, code)).toBe('ABCD');
    expect(typeKey('Ab', { act: 'space' }, name)).toBe('Ab ');
    expect(typeKey('Ab ', { act: 'space' }, name)).toBe('Ab ');
    expect(typeKey('', { act: 'space' }, name)).toBe('');
    expect(typeKey('AB', { act: 'space' }, code)).toBe('AB');
    expect(typeKey('Abc', { act: 'delete' }, name)).toBe('Ab');
    expect(typeKey('', { act: 'delete' }, name)).toBe('');
    expect(typeKey('Ab', { act: 'done' }, name)).toBe('Ab');
  });
});
