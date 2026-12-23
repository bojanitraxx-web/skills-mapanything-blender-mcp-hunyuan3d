import type { Asset, Creation, Project } from '../core/types.ts';

/** Everything stays on the user's device, in IndexedDB. Falls back to memory when it is not available. */
type Store = 'assets' | 'creations' | 'project';
let opening: Promise<IDBDatabase | null> | undefined;
const mem: Record<Store, Map<string, unknown>> = { assets: new Map(), creations: new Map(), project: new Map() };

function db() {
  return opening ??= new Promise(ok => {
    try {
      const r = indexedDB.open('linx', 1);
      r.onupgradeneeded = () => { for (const s of ['assets', 'creations'] as const) r.result.createObjectStore(s, { keyPath: 'id' }); r.result.createObjectStore('project', { keyPath: 'id' }); };
      r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
    } catch { ok(null); }
  });
}
async function run<T>(store: Store, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const d = await db(); if (!d) return undefined;
  return new Promise((ok, no) => { const t = d.transaction(store, mode), r = f(t.objectStore(store)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error ?? new Error('IndexedDB')); });
}
async function put(store: Store, v: { id: string }) {
  mem[store].set(v.id, v);
  try { await run(store, 'readwrite', s => s.put(v)); return true; } catch { return false; }
}
async function get<T>(store: Store, id: string): Promise<T | undefined> { return mem[store].get(id) as T ?? await run(store, 'readonly', s => s.get(id)).catch(() => undefined) as T | undefined; }

export const putAsset = (a: Asset) => put('assets', a);
export const getAsset = (id: string) => get<Asset>('assets', id);
export const putCreation = (c: Creation) => put('creations', c);
export async function listCreations(): Promise<Creation[]> {
  const all = new Map<string, Creation>(); for (const c of await run('creations', 'readonly', s => s.getAll()).catch(() => []) as Creation[] ?? []) all.set(c.id, c);
  for (const c of mem.creations.values()) all.set((c as Creation).id, c as Creation); return [...all.values()].sort((a, b) => b.created - a.created);
}
export async function removeCreation(id: string) { mem.creations.delete(id); await run('creations', 'readwrite', s => s.delete(id)).catch(() => {}); }
export const saveProject = (p: Project) => put('project', { ...p, id: 'current', real: p.id } as never);
export async function loadProject(): Promise<Project | undefined> { const p = await get<Project & { real: string }>('project', 'current'); if (!p) return undefined; const { real, ...rest } = p; return { ...rest, id: real }; }
