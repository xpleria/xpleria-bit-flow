import { Subject, type Subscription } from 'rxjs';

export class ReadOnlyDataStore<TKey, TObject> {
  readonly items: Map<TKey, TObject>;
  protected readonly added = new Subject<TObject>();
  protected readonly updated = new Subject<TObject>();
  protected readonly deleted = new Subject<TObject>();
  protected readonly cleared = new Subject<void>();
  protected readonly initialized = new Subject<TObject[]>();
  protected readonly storeUpdated = new Subject<void>();
  constructor(
    public readonly name = '- override or set store name -',
    map = new Map<TKey, TObject>(),
  ) {
    this.items = new Map(map);
  }
  get size(): number {
    return this.items.size;
  }
  get(key: TKey): TObject | undefined {
    return this.items.get(key);
  }
  has(key: TKey): boolean {
    return this.items.has(key);
  }
  forEach(callback: (value: TObject, key: TKey, map: Map<TKey, TObject>) => void, thisArg?: unknown): void {
    this.items.forEach(callback, thisArg);
  }
  copyMap(): Map<TKey, TObject> {
    return new Map(this.items);
  }
  copyObject(obj: TObject): TObject {
    return JSON.parse(JSON.stringify(obj)) as TObject;
  }
  find(object: TObject): TKey | undefined {
    for (const [key, value] of this.items) if (value === object) return key;
    return undefined;
  }
  add(key: TKey, object: TObject): this {
    this.items.set(key, object);
    this.added.next(object);
    this.storeUpdated.next();
    return this;
  }
  /** Apply an update as an upsert, emitting added for an unknown key. */
  applyUpdate(key: TKey, object: TObject): this {
    const exists = this.items.has(key);
    this.items.set(key, object);
    (exists ? this.updated : this.added).next(object);
    this.storeUpdated.next();
    return this;
  }
  delete(key: TKey): boolean {
    if (!this.items.has(key)) return false;
    const value = this.items.get(key) as TObject;
    this.items.delete(key);
    this.deleted.next(value);
    this.storeUpdated.next();
    return true;
  }
  clear(): void {
    this.items.clear();
    this.cleared.next();
    this.storeUpdated.next();
  }
  initialList(map: Map<TKey, TObject>): void {
    const entries = [...map];
    this.items.clear();
    this.cleared.next();
    for (const [key, value] of entries) this.items.set(key, value);
    this.initialized.next([...this.items.values()]);
    this.storeUpdated.next();
  }
  onAdded(callback: (data: TObject) => void): Subscription {
    return this.added.subscribe(callback);
  }
  onUpdated(callback: (data: TObject) => void): Subscription {
    return this.updated.subscribe(callback);
  }
  onDeleted(callback: (data: TObject) => void): Subscription {
    return this.deleted.subscribe(callback);
  }
  onCleared(callback: () => void): Subscription {
    return this.cleared.subscribe(callback);
  }
  onInitialized(callback: (data: TObject[]) => void): Subscription {
    return this.initialized.subscribe(callback);
  }
  onStoreUpdated(callback: () => void): Subscription {
    return this.storeUpdated.subscribe(callback);
  }
}
export class DataStore<TKey, TObject> extends ReadOnlyDataStore<TKey, TObject> {
  update(key: TKey, object: TObject): this {
    return this.applyUpdate(key, object);
  }
}
