import { expect, it } from 'vitest';
import { DataStore } from '../src/index.js';

it('provides map helpers and notifies subscribers of all store changes', () => {
  const store = new DataStore<number, { name: string }>('items', new Map([[1, { name: 'one' }]]));
  const events: string[] = [];
  store.onAdded((x) => events.push('added:' + x.name));
  store.onUpdated((x) => events.push('updated:' + x.name));
  store.onDeleted((x) => events.push('deleted:' + x.name));
  store.onCleared(() => events.push('cleared'));
  store.onInitialized((x) => events.push('initialized:' + x.length));
  store.onStoreUpdated(() => events.push('changed'));
  const two = { name: 'two' };
  store.add(2, two).update(2, { name: 'second' });
  expect(store.find(two)).toBeUndefined();
  expect(store.has(2)).toBe(true);
  const keys: number[] = [];
  store.forEach((_value, key) => keys.push(key));
  expect(keys).toEqual([1, 2]);
  expect(store.copyMap()).not.toBe(store.items);
  expect(store.copyObject(two)).toEqual(two);
  expect(store.delete(2)).toBe(true);
  expect(store.delete(2)).toBe(false);
  store.initialList(new Map([[3, two]]));
  expect(store.find(two)).toBe(3);
  store.clear();
  expect(store.size).toBe(0);
  expect(events).toEqual([
    'added:two',
    'changed',
    'updated:second',
    'changed',
    'deleted:second',
    'changed',
    'cleared',
    'initialized:1',
    'changed',
    'cleared',
    'changed',
  ]);
});
