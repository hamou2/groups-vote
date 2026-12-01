// Short-lived read cache for backend functions.
// A burst of visitors hits the same few queries, so a few seconds of caching
// (with in-flight de-duplication) turns hundreds of reads into a handful.

type Entry = { at: number; value?: any };

const store = new Map<string, Entry>();
const MAX_ENTRIES = 400;

// Only settled values are cached. An in-flight promise belongs to the request that
// started it, so reusing it in another request makes that request fail as soon as
// the first one ends — which is what made the poll state drop out under a crowd.
export function memoize(key: string, ttlMs: number, loader: () => Promise<any>) {
  const entry = store.get(key);
  if (entry && entry.at && Date.now() - entry.at < ttlMs) return Promise.resolve(entry.value);
  if (store.size > MAX_ENTRIES) store.clear();

  return Promise.resolve()
    .then(loader)
    .then((value) => {
      store.set(key, { at: Date.now(), value });
      return value;
    });
}

export function dropMemo(key: string) {
  store.delete(key);
}

function readKey(entity: string, method: string, args: any[]) {
  return `${entity}:${method}:${JSON.stringify(args)}`;
}

export function cachedEntities(entities: any, ttlMs: number, names: string[]) {
  const readers: any = {};
  names.forEach((name) => {
    const entity = entities[name];
    readers[name] = {
      filter: (query: any, options?: any) =>
        memoize(readKey(name, 'filter', [query, options]), ttlMs, () => entity.filter(query, options)),
      list: (options?: any) =>
        memoize(readKey(name, 'list', [options]), ttlMs, () => entity.list(options)),
      count: (query: any) =>
        memoize(readKey(name, 'count', [query]), ttlMs, () => entity.count(query)),
      get: (id: string) => memoize(readKey(name, 'get', [id]), ttlMs, () => entity.get(id)),
    };
  });
  return readers;
}