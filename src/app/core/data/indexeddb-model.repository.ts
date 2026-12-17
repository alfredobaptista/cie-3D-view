import { Injectable } from '@angular/core';
import { ModelRepository } from './model.repository';
import { ModelProject, ModelSummary } from './project.model';

const DB = 'civicop3d', STORE = 'models';

/** Implementação local (sem back-end). */
@Injectable()
export class IndexedDbModelRepository extends ModelRepository {
  private opened?: Promise<IDBDatabase>;

  async list(): Promise<ModelSummary[]> {
    const all = await this.run<ModelProject[]>('readonly', s => s.getAll());
    return all.map(({ files: _files, ...summary }) => summary).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async get(id: string): Promise<ModelProject | null> { return (await this.run<ModelProject | undefined>('readonly', s => s.get(id))) ?? null; }
  async save(p: ModelProject): Promise<void> { await this.run('readwrite', s => s.put(p)); }
  async remove(id: string): Promise<void> { await this.run('readwrite', s => s.delete(id)); }

  private db(): Promise<IDBDatabase> {
    return (this.opened ??= new Promise((ok, fail) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => fail(r.error);
    }));
  }
  private async run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
    const db = await this.db();
    return new Promise<T>((ok, fail) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => ok(req.result as T);
      req.onerror = () => fail(req.error);
    });
  }
}
