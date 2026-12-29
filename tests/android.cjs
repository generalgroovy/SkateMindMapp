// Exercise the web side of the Android bridge in disposable Chrome storage.
// With an APK argument, serve the exact embedded bytes. No device is needed.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright-core');

const origin = 'https://appassets.androidplatform.net';
const legacyKey = 'skatetree-progress-v1';
const legacy = { 'regular|ollie|base': 2, 'regular|flip|kick': 1 };
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

async function check(browser) {
  const root = path.join(__dirname, '..');
  const apk = process.argv[2];
  const bundle = apk && JSON.parse(execFileSync(process.env.PYTHON || 'python', [
    '-c', `import base64, json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    print(json.dumps({f[7:]: base64.b64encode(z.read(f)).decode()
                      for f in z.namelist() if f.startswith('assets/')}))`, apk,
  ], { encoding: 'utf8' }));
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  const errors = [];
  const prompts = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', async dialog => {
    prompts.push([dialog.type(), dialog.message()]);
    if (dialog.type() === 'confirm') await dialog.accept();
    else await dialog.dismiss();
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const file = url.pathname.slice(1);
    const contentType = types[path.extname(file)];
    if (url.origin !== origin || !/^(fonts\/)?[\w-]+\.\w+$/.test(file) || !contentType) {
      errors.push(url.href);
      return route.abort();
    }
    const source = await fs.readFile(path.join(root, file));
    const body = bundle ? Buffer.from(bundle[file], 'base64') : source;
    if (!source.equals(body)) errors.push('Stale asset ' + file);
    await route.fulfill({ contentType, body, headers: {
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'",
    } });
  });
  await page.addInitScript(([key, old]) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(old));
  }, [legacyKey, legacy]);
  const tap = id => page.locator('#' + id).tap();
  const backup = () => page.evaluate(() => window.takeBackup());
  const back = () => page.evaluate(() => window.goBack());
  const restore = data => page.evaluate(text => window.receiveBackup(text), data);
  await page.goto(origin + '/index.html');
  const migrated = JSON.parse(await backup());
  assert.deepEqual(migrated.progress, { 'regular|ollie|base': 3, 'regular|flip|kick': 0 });
  assert.deepEqual(migrated.sessions, []);
  assert.equal(await page.locator('#name').textContent(), 'Kickflip');
  await tap('land');
  const progress = await backup();
  await tap('parkView');
  await tap('menu');
  await tap('export');
  await tap('import');
  assert.deepEqual(prompts, [['prompt', 'skatetree:export'], ['prompt', 'skatetree:import']]);
  assert.ok(await back()); // menu
  assert.ok(await back()); // park
  assert.equal(await back(), false);
  await tap('bail');
  await restore('{bad');
  assert.equal(prompts.at(-1)[0], 'alert');
  assert.equal(JSON.parse(await backup()).progress['regular|flip|kick'], 0);
  await restore(progress);
  assert.equal(prompts.at(-1)[0], 'confirm');
  await page.reload();
  assert.equal(await backup(), progress);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), JSON.stringify(legacy));
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  assert.deepEqual(errors, []);
  console.log('Passed Android-origin Chrome migration, back, backup, recovery and reload using ' +
    (apk ? 'packaged assets.' : 'source files.'));
}

(async () => {
  const browser = await chromium.launch(process.env.CHROME
    ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
