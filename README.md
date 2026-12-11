# @xpleria/bit-flow

Reactive TypeScript data stores synchronized with an ASP.NET Core SignalR hub.

## Install

```sh
npm install @xpleria/bit-flow rxjs
```

Pair with the `Xpleria.BitFlow.SignalR` NuGet package on the server. Map one hub per data type at an application-chosen URL. The protocol is SignalR's default JSON with camelCase properties; dates are ISO-8601 strings. Authentication/authorization are configured by the application.

```ts
import { DataService, DataStore } from '@xpleria/bit-flow';
interface Note {
  id: string;
  lastUpdated: string;
  text: string;
}
const store = new DataStore<string, Note>('Notes');
const notes = new DataService('/hubs/notes', store, (note) => note.id, {
  accessTokenFactory: () => 'application-token',
  autoReconnect: true,
});
const subscription = store.onAdded((note) => console.log(note));
await notes.start();
await notes.initialized; // first InitialList; reconnects replace the store again
await notes.add({ id: '1', lastUpdated: new Date().toISOString(), text: 'Hello' });
// Events from the server, including our own writes, update the store.
subscription.unsubscribe();
await notes.stop();
```

For a read-only hub use `ReadOnlyDataService` and `ReadOnlyDataStore`. Both receive all broadcast events; read-only services do not expose writes. `getAll()` invokes the server; read the local snapshot with `store.copyMap()` or `store.items`. The initialization promise waits indefinitely if no InitialList arrives. `hub.state$` observes SignalR connection state. A pre-built SignalR `HubConnection` can be supplied as `connection` for testing or custom setup.

## Wire contract

| Client invocation | Arguments                                  | Result  |
| ----------------- | ------------------------------------------ | ------- |
| GetAll            | none                                       | T[]     |
| GetMultiple       | lastUpdated: string \| null, count: number | T[]     |
| Add               | item: T                                    | TKey    |
| AddRange          | items: T[]                                 | number  |
| Update            | item: T                                    | boolean |
| Delete            | id: TKey                                   | boolean |

GetMultiple returns records strictly later than lastUpdated, in ascending timestamp order; null means all and count <= 0 means no limit. Errors reject the promise; invoking while disconnected rejects with an Error. No optimistic updates are made.

| Server event | Payload | Store effect                                                |
| ------------ | ------- | ----------------------------------------------------------- |
| InitialList  | T[]     | Replace all contents; resolves initialized on first receipt |
| Added        | T       | Set by getId                                                |
| AddedRange   | T[]     | Set each by getId                                           |
| Updated      | T       | Set by getId, including previously absent keys              |
| Deleted      | T       | Remove by getId                                             |

Events arriving before InitialList are applied, then replaced by the list. InitialList is also applied after reconnect. The server broadcasts its writes to all clients, including the writer.

## Changes from the legacy client

The store no longer handles UI selection, visibility, their events, name pluralization/camelization, or DOM-based JSON download. Core map operations and reactive store notifications remain. Service construction now takes a `getId` function and options; `getAll` is asynchronous and invokes the hub rather than returning local values. GetMultiple always sends its two contract arguments; the read-only service no longer has `remove`. Updating an absent store key emits `added` rather than `updated`.

## License

MIT, Copyright Neil Patrao. See [LICENSE](LICENSE).
