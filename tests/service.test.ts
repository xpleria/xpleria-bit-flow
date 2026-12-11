import { describe, expect, it, vi } from 'vitest';
import { HubConnectionState, type HubConnection } from '@microsoft/signalr';
import { DataService, DataStore, HubService, ReadOnlyDataService, ReadOnlyDataStore } from '../src/index.js';

type Item = { id: number; value: string };
class FakeConnection {
  state = HubConnectionState.Disconnected;
  handlers = new Map<string, (...args: never[]) => void>();
  close?: () => void;
  reconnecting?: () => void;
  reconnected?: () => void;
  on(name: string, handler: (...args: never[]) => void): void {
    this.handlers.set(name, handler);
  }
  onclose(handler: () => void): void {
    this.close = handler;
  }
  onreconnecting(handler: () => void): void {
    this.reconnecting = handler;
  }
  onreconnected(handler: () => void): void {
    this.reconnected = handler;
  }
  async start(): Promise<void> {
    this.state = HubConnectionState.Connected;
  }
  async stop(): Promise<void> {
    this.state = HubConnectionState.Disconnected;
    this.close?.();
  }
  invoke = vi.fn(async (...args: unknown[]): Promise<unknown> => {
    void args;
    return 'result';
  });
  emit(name: string, payload: unknown): void {
    const handler = this.handlers.get(name);
    if (!handler) throw new Error('Missing handler: ' + name);
    handler(payload as never);
  }
  connection(): HubConnection {
    return this as unknown as HubConnection;
  }
}
const a: Item = { id: 1, value: 'a' };
const b: Item = { id: 2, value: 'b' };
function setup() {
  const fake = new FakeConnection();
  const store = new DataStore<number, Item>('items');
  const service = new DataService('url', store, (item) => item.id, { connection: fake.connection() });
  return { fake, store, service };
}
describe('server events', () => {
  it('applies every event by key and replaces on each initial list', async () => {
    const { fake, store, service } = setup();
    let initialized = false;
    void service.initialized.then(() => {
      initialized = true;
    });
    fake.emit('Added', a);
    expect(store.get(1)).toEqual(a);
    expect(initialized).toBe(false);
    fake.emit('InitialList', [b]);
    await service.initialized;
    expect(initialized).toBe(true);
    expect(service.isInitialized).toBe(true);
    expect([...store.items.values()]).toEqual([b]);
    fake.emit('AddedRange', [a, { ...b, value: 'new' }]);
    expect(store.get(2)?.value).toBe('new');
    fake.emit('Updated', { ...a, value: 'changed' });
    expect(store.get(1)?.value).toBe('changed');
    fake.emit('Updated', { id: 3, value: 'missing' });
    expect(store.get(3)?.value).toBe('missing');
    fake.emit('Deleted', { ...a, value: 'server item' });
    expect(store.has(1)).toBe(false);
    fake.emit('Deleted', a);
    expect(store.size).toBe(2);
    fake.emit('InitialList', [a]);
    expect([...store.items.values()]).toEqual([a]);
  });
  it('read-only clients receive all mutations without exposing write methods', () => {
    const fake = new FakeConnection();
    const store = new ReadOnlyDataStore<number, Item>();
    const service = new ReadOnlyDataService('url', store, (x) => x.id, { connection: fake.connection() });
    fake.emit('AddedRange', [a, b]);
    fake.emit('Updated', { ...a, value: 'updated' });
    fake.emit('Deleted', b);
    expect(store.get(1)?.value).toBe('updated');
    expect(store.size).toBe(1);
    expect('update' in service).toBe(false);
    expect('delete' in service).toBe(false);
    expect('remove' in service).toBe(false);
  });
});
describe('invocations', () => {
  it('invokes exact names and arguments without optimistic mutations', async () => {
    const { fake, store, service } = setup();
    await service.start();
    await service.getAll();
    await service.getMultiple(null, -1);
    await service.getMultiple('2026-01-01T00:00:00Z', 5);
    await service.add(a);
    await service.addRange([a, b]);
    await service.update(b);
    await service.delete(2);
    expect(fake.invoke.mock.calls).toEqual([
      ['GetAll'],
      ['GetMultiple', null, -1],
      ['GetMultiple', '2026-01-01T00:00:00Z', 5],
      ['Add', a],
      ['AddRange', [a, b]],
      ['Update', b],
      ['Delete', 2],
    ]);
    expect(store.size).toBe(0);
    await service.stop();
  });
  it('rejects with Error while disconnected and propagates hub errors', async () => {
    const { fake, service } = setup();
    await expect(service.getAll()).rejects.toThrow('disconnected');
    await service.start();
    fake.invoke.mockRejectedValueOnce(new Error('server error'));
    await expect(service.getAll()).rejects.toThrow('server error');
  });
  it('publishes connection lifecycle states', async () => {
    const fake = new FakeConnection();
    const hub = new HubService('url', { connection: fake.connection() });
    const states: HubConnectionState[] = [];
    hub.state$.subscribe((s) => states.push(s));
    await hub.start();
    fake.state = HubConnectionState.Reconnecting;
    fake.reconnecting?.();
    fake.state = HubConnectionState.Connected;
    fake.reconnected?.();
    await hub.stop();
    expect(states).toContain(HubConnectionState.Reconnecting);
    expect(states.at(-1)).toBe(HubConnectionState.Disconnected);
    expect(hub.isConnected).toBe(false);
  });
});
