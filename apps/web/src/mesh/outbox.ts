import type { MeshEnvelope, OutboxItem, MeshDeliveryState } from './types';

const DB_NAME = 'denmushi-mesh';
const DB_VERSION = 1;
const OUTBOX_STORE = 'outbox';
const INBOX_STORE = 'inbox';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        db.createObjectStore(OUTBOX_STORE, { keyPath: 'envelope.id' });
      }
      if (!db.objectStoreNames.contains(INBOX_STORE)) {
        db.createObjectStore(INBOX_STORE, { keyPath: 'id' });
      }
    };
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const result = fn(store);
    tx.oncomplete = () => resolve(result instanceof IDBRequest ? result.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}

export async function outboxAdd(envelope: MeshEnvelope): Promise<void> {
  const item: OutboxItem = {
    envelope,
    state: 'pending',
    attempts: 0,
    createdAt: Date.now(),
  };
  await withStore(OUTBOX_STORE, 'readwrite', (s) => s.put(item));
}

export async function outboxList(): Promise<OutboxItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readonly');
    const req = tx.objectStore(OUTBOX_STORE).getAll();
    req.onsuccess = () => resolve(req.result as OutboxItem[]);
    req.onerror = () => reject(req.error);
  });
}

export async function outboxPending(): Promise<OutboxItem[]> {
  const all = await outboxList();
  return all.filter((i) => i.state === 'pending' || i.state === 'mesh_sent');
}

export async function outboxUpdateState(id: string, state: MeshDeliveryState): Promise<void> {
  const items = await outboxList();
  const item = items.find((i) => i.envelope.id === id);
  if (!item) return;
  item.state = state;
  if (state === 'mesh_sent') item.attempts += 1;
  await withStore(OUTBOX_STORE, 'readwrite', (s) => s.put(item));
}

export async function outboxRemove(id: string): Promise<void> {
  await withStore(OUTBOX_STORE, 'readwrite', (s) => s.delete(id));
}

export async function inboxAdd(envelope: MeshEnvelope): Promise<boolean> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INBOX_STORE, 'readwrite');
    const store = tx.objectStore(INBOX_STORE);
    const get = store.get(envelope.id);
    get.onsuccess = () => {
      if (get.result) {
        resolve(false);
        return;
      }
      store.put({ ...envelope, received_at: Date.now() });
    };
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function inboxList(): Promise<MeshEnvelope[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INBOX_STORE, 'readonly');
    const req = tx.objectStore(INBOX_STORE).getAll();
    req.onsuccess = () => {
      const rows = req.result as Array<MeshEnvelope & { received_at?: number }>;
      resolve(rows.map(({ received_at: _, ...env }) => env));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function inboxRemove(id: string): Promise<void> {
  await withStore(INBOX_STORE, 'readwrite', (s) => s.delete(id));
}
