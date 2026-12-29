// Optional real-browser checks. Use only a fresh Playwright profile, even
// for the published URL. No user browser, downloaded backup or server writes.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright-core');

const storage = 'skatetree-progress-v3';
const ollie = 'regular|ollie|base';
const goal = 'regular|shove_flip|bs_kick';
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

async function localServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
      if (!/^(fonts\/)?[\w-]+\.\w+$/.test(file) || !types[path.extname(file)]) throw Error();
      const data = await fs.readFile(path.join(__dirname, '..', file));
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] });
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server;
}

async function verify(browser, url) {
  const context = await browser.newContext({ reducedMotion: 'reduce', hasTouch: true });
  const errors = [];
  context.on('page', p => p.on('pageerror', e => errors.push(e.message)));
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const text = id => page.locator('#' + id).textContent();
  const tap = async (id, n = 1) => {
    for (let i = 0; i < n; i++) await page.locator('#' + id).tap();
  };
  const save = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storage);
  const importFile = async (data, confirm = true) => {
    await tap('menu');
    const message = new Promise(resolve => page.once('dialog', async d => {
      const type = d.type();
      if (confirm) await d.accept();
      else await d.dismiss();
      resolve(type);
    }));
    await page.locator('#file').setInputFiles({
      name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
    });
    const type = await message;
    if (type !== 'confirm' || !confirm) await tap('close');
    else await page.locator('#sheet').waitFor({ state: 'hidden' });
    return type;
  };

  await page.goto(url);
  await page.locator('#goalAction').waitFor();
  assert.equal(await page.locator('.node').count(), 32);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 640], [360, 720], [390, 844], [768, 1024],
    [812, 375], [1024, 768], [1280, 720], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const fits = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const main = document.querySelector('main');
      return document.documentElement.scrollWidth <= innerWidth && main.scrollWidth <= main.clientWidth &&
        main.scrollHeight <= main.clientHeight && box('h1').right <= box('nav').left &&
        box('nav').right <= box('.tools').left && box('#land').height >= 44;
    });
    assert.ok(fits, `Initial tree at ${width} × ${height}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await tap('goalAction');
  await tap('land', 2);
  await tap('bail');
  assert.equal((await save()).progress[ollie], 0);
  assert.deepEqual((await save()).sessions[0].tricks[ollie], { attempts: 3, lands: 2 });
  await tap('undo');
  assert.deepEqual((await save()).sessions[0].tricks[ollie], { attempts: 2, lands: 2 });
  assert.equal((await save()).progress[ollie], 2);
  await tap('consistency');
  assert.match(await page.locator('.journal-score').textContent(), /2\/2 landed/);
  await tap('close');
  await tap('land');
  assert.equal(await text('xp'), '25 XP');
  await tap('undo');
  assert.equal(await text('xp'), '0 XP');
  await tap('land');
  assert.equal(await page.locator('#burst i').count(), 0);
  assert.equal((await save()).goal, goal);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto(url + 'index.html?offline=1');
  assert.equal(await text('name'), 'BS shove-it');
  await tap('goalInfo');
  assert.equal(await page.locator('#checklist button').count(), 4);
  await page.keyboard.press('Escape');
  for (const trick of ['BS shove-it', 'Kickflip', 'Varial kickflip']) {
    assert.equal(await text('name'), trick);
    await tap('land', 3);
    if (trick !== 'Varial kickflip') await tap('goalAction');
  }
  assert.equal(await text('xp'), '200 XP');
  assert.match(await text('goalLabel'), /Goal complete.*4\/4/);
  await context.setOffline(false);
  const before = await save();
  await tap('stats');
  assert.equal(await page.locator('.badges .earned').count(), 2);
  await tap('statsLine');
  assert.equal(await page.locator('#lineMoves li').count(), 3);
  await tap('lineLand', 2);
  await tap('lineBail');
  assert.match(await text('lineStatus'), /Bail/);
  await tap('lineUndo');
  await tap('lineLand');
  assert.match(await text('lineStatus'), /Line complete/);
  assert.deepEqual(await save(), before);
  await tap('close');

  await tap('menu');
  const [download] = await Promise.all([page.waitForEvent('download'), tap('export')]);
  const exported = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
  assert.deepEqual(exported, before);
  await tap('close');
  assert.equal(await importFile({ ...before, goal: 'unknown' }), 'alert');
  await importFile({ version: 2, progress: {} }, false);
  assert.deepEqual(await save(), before);
  await importFile({ version: 1, progress: { [ollie]: 2, [goal]: 1 } });
  assert.deepEqual((await save()).progress, { [ollie]: 3, [goal]: 0 });
  await importFile(exported);
  assert.deepEqual(await save(), before);
  await tap('goalAction');
  await page.locator('#goalStance').selectOption('switch');
  await page.locator('#findGoal').fill('hardflip');
  await page.locator('#goals button').first().tap();
  assert.equal(await text('name'), 'Switch ollie');
  await tap('land', 3);
  await page.locator('[data-stance="switch"] [data-family="shove"]').tap();
  assert.match(await page.locator('.option').first().textContent(), /FS shove-it.*On route/s);
  await tap('close');
  await tap('listView');
  await page.locator('#search').fill('bs shuvit');
  assert.ok(await page.locator('#rows tr:visible').count() > 0);
  await tap('treeView');
  const peer = await context.newPage();
  await peer.goto(url);
  await tap('menu');
  await tap('openSkate');
  await page.locator('#skateName1').fill('Still typing');
  await peer.locator('#land').focus();
  await peer.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#undo').disabled);
  assert.ok(await page.locator('#skateSetup').isVisible());
  assert.equal(await page.locator('#skateName1').inputValue(), 'Still typing');
  await tap('close');
  await tap('goalAction');
  assert.match(await text('message'), /1\/3/);
  await peer.close();

  const full = await page.evaluate(async () => {
    const { tricks } = await import('./game.js');
    return Object.fromEntries(tricks.map(t => [t.id, 3]));
  });
  const longest = 'regular|shove_bodyvarial_flip|bs_fs_kick';
  await importFile({ version: 2, progress: { ...full, [longest]: 2 }, goal: longest });
  await page.setViewportSize({ width: 320, height: 640 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await tap('land');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  assert.equal(await text('xp'), '8100 XP');
  await tap('stats');
  const toolRows = await page.locator('.stats-tools button').evaluateAll(buttons =>
    buttons.map(button => [button.offsetTop, button.offsetHeight]));
  assert.equal(new Set(toolRows.map(([top]) => top)).size, 1);
  assert.ok(toolRows.every(([, height]) => height >= 44));
  assert.equal(await page.locator('.badges .earned').count(), 8);
  await tap('close');

  // A v2 flatground completion keeps every award. A switch of track must
  // update the practice controls before a tap can log the wrong trick.
  await tap('parkView');
  assert.equal(await text('name'), 'Manual');
  const track = id => page.locator(`#parkTabs [data-stance="${id}"]`).tap();
  await track('grinds');
  assert.equal(await text('name'), 'FS 50-50');
  await track('transition');
  assert.equal(await text('name'), 'Pump to fakie');
  await track('manuals');
  const manual = 'park|manuals|manual';
  await tap('bail', 3);
  await tap('menu');
  await tap('openSession');
  assert.match(await page.locator('#recommendations button').first().textContent(), /Manual.*0 of 3/s);
  await tap('history');
  await page.locator('#sessionRows summary').first().tap();
  assert.match(await page.locator('#sessionRows details[open] button').last().textContent(), /0\/3 landed/);
  await tap('backJournal');
  await tap('finishSession');
  assert.equal((await save()).sessions.at(-1).ended, true);
  await page.locator('#recommendations button').first().tap();
  await tap('land', 3);
  assert.equal((await save()).sessions.length, 2);
  await tap('review');
  await tap('bail');
  assert.equal((await save()).progress[manual], 3);
  assert.equal(await text('xp'), '8125 XP');
  assert.match(await text('message'), /3\/7 landed/);
  await tap('undo');
  assert.match(await text('message'), /3\/6 landed/);
  await tap('endReview');
  await tap('brandDeck');
  assert.ok(await page.locator('#decks [data-id="tide"]').isDisabled());
  await page.locator('#decks [data-id="race"]').tap();
  const practiced = await save();
  assert.equal(practiced.deck, 'race');
  await page.reload();
  await page.locator('#brandDeck [data-deck="race"]').waitFor();
  assert.deepEqual(await save(), practiced);

  await tap('menu');
  await tap('openSkate');
  await page.locator('#skateName1').fill('<Ash>');
  await tap('skateStart');
  await tap('skateChoose');
  await page.locator('#skateGroup').selectOption('grinds');
  assert.equal(await page.locator('#skateChoices button').count(), 8);
  await page.locator('#skateChoices button').first().tap();
  await tap('skateLand');
  assert.match(await text('skateTrick'), /FS 50-50/);
  await tap('skateBail');
  await tap('skateUndo');
  assert.equal(await text('skateTurn'), 'Player 2 matches');
  await tap('close');
  await tap('menu');
  await tap('openSkate');
  await tap('skateBail');
  for (let i = 0; i < 4; i++) {
    await tap('skateLand');
    await tap('skateBail');
  }
  assert.match(await text('skateHint'), /Final try/);
  await tap('skateBail');
  assert.equal(await text('skateWinner'), '<Ash> wins!');
  await tap('skateRematch');
  assert.equal(await page.locator('#skateScores .marked').count(), 0);
  assert.deepEqual(await save(), practiced);
  await tap('close');

  const complete = await page.evaluate(async () => {
    const { allTricks } = await import('./game.js');
    return Object.fromEntries(allTricks.map(t => [t.id, 3]));
  });
  await importFile({ ...practiced, progress: complete });
  assert.equal(await text('rank'), 'Lv 12');
  assert.equal(await text('xp'), '9450 XP');
  await tap('stats');
  assert.equal(await page.locator('.badges .earned').count(), 10);
  await tap('statsDeck');
  assert.equal(await page.locator('#decks button:enabled').count(), 6);
  await tap('close');
  await page.evaluate(key => localStorage.setItem(key, '{bad'), storage);
  await page.reload();
  await tap('land');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), storage), '{bad');
  assert.ok(await page.locator('#notice').isVisible());
  await importFile(exported);
  assert.deepEqual(await save(), before);
  assert.deepEqual(errors, []);
  await context.close();
  console.log('Passed layout, touch, keyboard, goals, XP, lines, Park, sessions, suggestions, decks, S.K.A.T.E., offline, tabs, backups and recovery.');
}

async function main() {
  const browser = await chromium.launch(process.env.CHROME
    ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const server = process.env.BASE_URL ? null : await localServer();
  try {
    await verify(browser, process.env.BASE_URL || `http://127.0.0.1:${server.address().port}/`);
  } finally {
    server?.close();
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
