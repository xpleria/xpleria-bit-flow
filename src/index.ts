export interface BaseModel {
  lastUpdated: string;
}
export interface DataModel extends BaseModel {
  id: string;
}
export * from './hub.js';
export * from './store.js';
export * from './service.js';
