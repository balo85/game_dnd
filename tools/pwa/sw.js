// Service worker: keeps a whole version of the game on the device, so that it opens without a network.
// The build fills in VERSION, FILES and ENTRY, see tools/pwa/plugin.mjs.
/* global self, caches, clients */
const VERSION = '__VERSION__';
/** SHA-256 of every file, by address relative to the game. The page itself is './'. */
const FILES = __FILES__;
/** Script the page must refer to, which proves that page and files belong together. */
const ENTRY = '__ENTRY__';

const PREFIX = 'game-';
const CACHE = PREFIX + VERSION;
const PARALLEL = 6;
const scope = new URL(self.registration.scope);
/** Each browser plays one of the two music formats, so it downloads only that one. */
const skipped = new URL(self.location.href).searchParams.get('music') === 'ogg' ? '.mp3' : '.ogg';
const wanted = Object.keys(FILES).filter((file) => !file.endsWith(skipped));

/** The address in the cache carries the content hash, so an unchanged file is found again after an update. */
const keyOf = (file) => `${new URL(file, scope).href}?sha=${FILES[file]}`;

async function sha256(data) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Gets a file from an older version when it did not change, from the network otherwise. */
async function store(cache, file) {
  const key = keyOf(file);
  if (await cache.match(key)) return;
  const old = await caches.match(key);
  if (old) {
    await cache.put(key, old);
    return;
  }
  const answer = await fetch(new URL(file, scope), { cache: 'no-cache' });
  if (!answer.ok) throw new Error(`${file}: HTTP ${answer.status}`);
  const data = await answer.arrayBuffer();
  // A file of another version would break the game. The host may add its own script to the page, so that one is checked by its entry.
  const right = file === './' ? new TextDecoder().decode(data).includes(ENTRY) : (await sha256(data)) === FILES[file];
  if (!right) throw new Error(`${file}: not part of version ${VERSION}`);
  await cache.put(key, new Response(data, { headers: { 'Content-Type': answer.headers.get('Content-Type') ?? 'application/octet-stream' } }));
}

/** All the files or none: a failed download leaves the version in use, and the next attempt goes on from there. */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const queue = [...wanted];
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      while (queue.length) await store(cache, queue.shift());
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    await clients.claim();
  })());
});

/** The page asks for the switch, so the version never changes during a game. */
self.addEventListener('message', (event) => {
  if (event.data === 'update') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const file = url.pathname.slice(scope.pathname.length) || './';
  if (!Object.hasOwn(FILES, file)) return;
  event.respondWith((async () => (await (await caches.open(CACHE)).match(keyOf(file))) ?? fetch(request))());
});
