import { HubService, type HubOptions } from './hub.js';
import { ReadOnlyDataStore, DataStore } from './store.js';

export class BaseDataService<TKey, TDataType> {
  readonly hub: HubService;
  readonly initialized: Promise<void>;
  isInitialized = false;
  constructor(
    url: string,
    public readonly dataStore: ReadOnlyDataStore<TKey, TDataType>,
    protected readonly getId: (item: TDataType) => TKey,
    options: HubOptions = {},
  ) {
    this.hub = new HubService(url, options);
    let resolve!: () => void;
    this.initialized = new Promise<void>((r) => {
      resolve = r;
    });
    const connection = this.hub.connection;
    connection.on('InitialList', (items: TDataType[]) => {
      this.dataStore.initialList(new Map(items.map((item) => [this.getId(item), item])));
      this.isInitialized = true;
      resolve();
    });
    connection.on('Added', (item: TDataType) => this.dataStore.add(this.getId(item), item));
    connection.on('AddedRange', (items: TDataType[]) => {
      for (const item of items) this.dataStore.add(this.getId(item), item);
    });
    connection.on('Updated', (item: TDataType) => this.dataStore.applyUpdate(this.getId(item), item));
    connection.on('Deleted', (item: TDataType) => {
      this.dataStore.delete(this.getId(item));
    });
  }
  start(): Promise<void> {
    return this.hub.start();
  }
  stop(): Promise<void> {
    return this.hub.stop();
  }
  getAll(): Promise<TDataType[]> {
    return this.hub.invoke('GetAll');
  }
  getMultiple(lastUpdated: string | null, count: number): Promise<TDataType[]> {
    return this.hub.invoke('GetMultiple', lastUpdated, count);
  }
  getOne(id: TKey): TDataType | undefined {
    return this.dataStore.get(id);
  }
}
export class ReadOnlyDataService<TKey, TDataType> extends BaseDataService<TKey, TDataType> {}
export class DataService<TKey, TDataType> extends ReadOnlyDataService<TKey, TDataType> {
  declare readonly dataStore: DataStore<TKey, TDataType>;
  constructor(
    url: string,
    store: DataStore<TKey, TDataType>,
    getId: (item: TDataType) => TKey,
    options: HubOptions = {},
  ) {
    super(url, store, getId, options);
  }
  add(item: TDataType): Promise<TKey> {
    return this.hub.invoke('Add', item);
  }
  addRange(items: TDataType[]): Promise<number> {
    return this.hub.invoke('AddRange', items);
  }
  update(item: TDataType): Promise<boolean> {
    return this.hub.invoke('Update', item);
  }
  delete(id: TKey): Promise<boolean> {
    return this.hub.invoke('Delete', id);
  }
}
