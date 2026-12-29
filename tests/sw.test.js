import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const scope = 'https://example.org/SkateMindMapp/';

// Exercise the actual worker handlers with small stand-ins for browser events.
function worker(caches, fetch = () => assert.fail('Unexpected network request')) {
  const handlers = {};
  const self = {
    registration: { scope },
    clients: { claim() {} },
    addEventListener(type, handler) { handlers[type] = handler; },
  };
  runInNewContext(source, { URL, Request, self, caches, fetch });
  return (type, path = './', method = 'GET') => {
    let response;
    const capture = promise => { response = promise; };
    const request = new Request(new URL(path, scope), { method });
    handlers[type]({ request, waitUntil: capture, respondWith: capture });
    return response;
  };
}

test('install requests every runtime asset together, bypassing stale HTTP cache entries', async () => {
  const files = readdirSync(new URL('../', import.meta.url))
    .filter(name => name !== 'sw.js' && /\.(js|css|svg|png|webmanifest)$/.test(name));
  const fonts = readdirSync(new URL('../fonts/', import.meta.url))
    .filter(name => name.endsWith('.woff2')).map(name => 'fonts/' + name);
  const expected = new Set(['./', ...files, ...fonts].map(path => new URL(path, scope).href));
  let batch;
  const dispatch = worker({ open: async () => ({ addAll(requests) { batch = requests; } }) });
  await dispatch('install');
  assert.equal(batch.length, expected.size);
  for (const request of batch) {
    assert.ok(expected.delete(request.url), request.url);
    assert.equal(request.cache, 'reload');
    assert.equal(request.redirect, 'error');
  }
});

test('a failed install rejects without deleting the working release', async () => {
  const dispatch = worker({
    open: async () => ({ async addAll() { throw new Error('incomplete'); } }),
    delete: () => assert.fail('Old cache removed during install'),
  });
  await assert.rejects(dispatch('install'), /incomplete/);
});

test('activation retires only this installation’s caches and preserves shared v1 data', async () => {
  const old = 'skatetree-offline-v1';
  const prior = 'skatetree-offline:' + scope + ':v1';
  const removed = [];
  let current;
  const legacy = [{ url: scope }];
  const dispatch = worker({
    open: async name => {
      if (name === old) return { keys: async () => legacy };
      current = name;
      return { addAll() {} };
    },
    keys: async () => [old, prior, current, 'skatetree-offline:https://example.org/other/:v1', 'unrelated'],
    delete: async name => removed.push(name),
  });
  await dispatch('install');
  await dispatch('activate');
  assert.deepEqual(removed, [old, prior]);
  removed.length = 0;
  legacy.push({ url: 'https://example.org/other/' });
  await dispatch('activate');
  assert.deepEqual(removed, [prior]);
});

test('offline aliases use the installed cache, unrelated requests pass through, evicted files use network', async () => {
  let installed;
  const dispatch = worker({
    open: async name => { installed = name; return { addAll() {} }; },
    match: async (url, { cacheName }) => {
      assert.equal(cacheName, installed);
      return url.endsWith('app.js') ? undefined : url;
    },
  }, request => 'network ' + request.url);
  await dispatch('install');
  assert.equal(await dispatch('fetch', 'index.html?from=home'), scope);
  assert.equal(await dispatch('fetch', './'), scope);
  assert.equal(await dispatch('fetch', 'icons.svg#tree'), scope + 'icons.svg');
  assert.equal(await dispatch('fetch', 'app.js'), 'network ' + scope + 'app.js');
  assert.equal(dispatch('fetch', 'app.js', 'POST'), undefined);
  assert.equal(dispatch('fetch', 'https://other.example/SkateMindMapp/app.js'), undefined);
  assert.equal(dispatch('fetch', '../app.js'), undefined);
  assert.equal(dispatch('fetch', 'private.json'), undefined);
});
