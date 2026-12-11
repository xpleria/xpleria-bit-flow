import { expect, it } from 'vitest';
import { DataStore } from '../src/index.js';
it('emits added when updating a missing key', () => {
  const store = new DataStore<number, string>('test');
  const added: string[] = [];
  store.onAdded((value) => added.push(value));
  store.update(1, 'one');
  expect(store.get(1)).toBe('one');
  expect(added).toEqual(['one']);
});
