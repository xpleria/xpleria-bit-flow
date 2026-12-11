import { spawn, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import { HttpTransportType } from '@microsoft/signalr';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DataService } from '../src/service.js';
import { DataStore } from '../src/store.js';

type Note = { id: number; name: string; lastUpdated: string };
const project = process.env.BITFLOW_E2E_SERVER_PROJECT;
const note = (id: number, name: string): Note => ({ id, name, lastUpdated: '2020-01-01T00:00:00Z' });
let server: ChildProcess;
let url: string;
let a: DataService<number, Note>;
let b: DataService<number, Note>;

async function waitFor(check: () => void): Promise<void> {
  await vi.waitFor(check, { timeout: 10000, interval: 20 });
}

async function write(action: string, value: Note): Promise<void> {
  const response = await fetch(`${url}/server-write`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, note: value }),
  });
  expect(response.ok).toBe(true);
}

if (!project) console.warn('E2E skipped: set BITFLOW_E2E_SERVER_PROJECT to the .NET server project path.');
describe.skipIf(!project)('SignalR over WebSockets', () => {
  beforeAll(async () => {
    server = spawn('dotnet', ['run', '--project', project!, '--no-launch-profile', '--verbosity', 'quiet'], {
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let diagnostics = '';
    server.stderr!.on('data', (data: Buffer) => {
      diagnostics += data.toString();
    });
    url = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Server startup timed out: ${diagnostics}`)), 120000);
      server.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      server.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Server exited ${code}: ${diagnostics}`));
      });
      createInterface({ input: server.stdout! }).on('line', (line) => {
        if (line.startsWith('LISTENING ')) {
          clearTimeout(timer);
          resolve(line.slice(10));
        } else diagnostics += `${line}\n`;
      });
    });
    const options = { httpOptions: { transport: HttpTransportType.WebSockets } };
    a = new DataService(`${url}/hubs/notes`, new DataStore<number, Note>(), (x) => x.id, options);
    b = new DataService(`${url}/hubs/notes`, new DataStore<number, Note>(), (x) => x.id, options);
    await Promise.all([a.start(), b.start()]);
    await Promise.all([a.initialized, b.initialized]);
  }, 150000);

  afterAll(async () => {
    await Promise.all([a?.stop(), b?.stop()]);
    if (server?.pid) {
      if (process.platform === 'win32') {
        await new Promise<void>((resolve) => {
          const killer = spawn('taskkill', ['/pid', String(server.pid), '/T', '/F']);
          killer.on('exit', () => resolve());
          killer.on('error', () => resolve());
        });
      } else {
        try {
          process.kill(-server.pid, 'SIGKILL');
        } catch {
          /* already stopped */
        }
      }
    }
  });

  it('initializes, invokes CRUD and queries, and broadcasts to both clients', async () => {
    expect(a.getOne(1)?.name).toBe('seed');
    expect(b.getOne(1)?.name).toBe('seed');
    expect(Object.keys(a.getOne(1)!).sort()).toEqual(['id', 'lastUpdated', 'name']);
    expect(await a.add(note(2, 'two'))).toBe(2);
    expect(await a.addRange([note(3, 'three'), note(4, 'four')])).toBe(2);
    await waitFor(() => {
      expect(a.dataStore.size).toBe(4);
      expect(b.dataStore.size).toBe(4);
    });
    expect(await a.update(note(2, 'changed'))).toBe(true);
    await waitFor(() => {
      expect(a.getOne(2)?.name).toBe('changed');
      expect(b.getOne(2)?.name).toBe('changed');
    });
    expect(await a.delete(2)).toBe(true);
    await waitFor(() => {
      expect(a.getOne(2)).toBeUndefined();
      expect(b.getOne(2)).toBeUndefined();
    });
    expect(await a.getAll()).toHaveLength(3);
    expect(await a.getMultiple(null, 0)).toHaveLength(3);
    expect(await a.getMultiple('9999-01-01T00:00:00Z', 0)).toEqual([]);
    const limited = await a.getMultiple('2019-01-01T00:00:00Z', 1);
    expect(limited).toHaveLength(1);
    expect(new Date(limited[0]!.lastUpdated).getTime()).toBeGreaterThan(
      new Date('2019-01-01T00:00:00Z').getTime(),
    );
    await expect(a.add(note(99, 'fail'))).rejects.toThrow();
  });

  it('delivers direct provider writes in order to both clients', async () => {
    const eventsA: string[] = [];
    const eventsB: string[] = [];
    for (const [service, events] of [
      [a, eventsA],
      [b, eventsB],
    ] as const) {
      service.dataStore.onAdded((x) => events.push(`add:${x.name}`));
      service.dataStore.onUpdated((x) => events.push(`update:${x.name}`));
      service.dataStore.onDeleted((x) => events.push(`delete:${x.name}`));
    }
    await write('add', note(5, 'server'));
    await write('update', note(5, 'server changed'));
    await write('delete', note(5, 'ignored'));
    await waitFor(() => {
      expect(eventsA).toEqual(['add:server', 'update:server changed', 'delete:server changed']);
      expect(eventsB).toEqual(eventsA);
    });
    expect(a.getOne(5)).toBeUndefined();
    expect(b.getOne(5)).toBeUndefined();
  });

  it('replaces stale state on reconnect', async () => {
    await b.stop();
    b.dataStore.add(777, note(777, 'stale'));
    await write('add', note(6, 'offline write'));
    const initial = new Promise<void>((resolve) => {
      const sub = b.dataStore.onInitialized(() => {
        sub.unsubscribe();
        resolve();
      });
    });
    await b.start();
    await initial;
    expect(b.getOne(777)).toBeUndefined();
    expect(b.getOne(6)?.name).toBe('offline write');
  });
});
